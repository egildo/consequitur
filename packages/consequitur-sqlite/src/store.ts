// One SQLite file for many threads. A post is judged outside the database and written in one transaction, only if
// nothing was written since the thread was read.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { canonical, dryRun, emptyState, fingerprint, post, schemaJson, verifyThread } from 'consequitur';
import type { DryRun, EventLine, Handles, Json, LineDraft, Policy, Refusal, Review, Schema, Seal, ThreadState, Writer } from 'consequitur';

/** What a writer is told. `head` is the last line the request's batch wrote, the same each time that request is sent. */
export type Reply = { head: string } | Refused | { unknown: true };

/** A refusal: its code for the program, and a sentence for a person. */
export type Refused = { refused: string; detail: string };

/** One thread, kept in the database. Every call reads what is stored: nothing is remembered between calls. */
export interface Store {
  /** The lines and the handles, read as of one moment. */
  read(): ThreadState;
  /** Shows what a draft would do and keeps the review, so that another process can submit it. */
  preview(draft: LineDraft, now: string): Promise<{ ref: string; run: DryRun } | Refused>;
  /** The draft that a review of this thread is about, and the last line there was when it was made. */
  reviewed(ref: string): { draft: LineDraft; head: string | null } | undefined;
  /** Writes the reviewed draft: lines, handles and the answer to the request in one transaction, only if the last line has not moved. */
  submit(request: string, ref: string, writer: Writer, now: string): Promise<Reply>;
  /** Whether the lines are whole, agree with the handles and begin with exactly those of the second copy. */
  verify(): Promise<{ ok: true } | { ok: false; why: string }>;
  /** How the second copy stands to a thread that verifies: `behind` lacks its last lines, `none` was never made. */
  copied(): 'matches' | 'behind' | 'none';
  /** Writes the lines and the seal to the second copy. Rejects, and writes nothing, when the thread does not verify. */
  copy(): Promise<void>;
  close(): void;
}

export interface StoreOptions {
  /** The schema of the thread, with its contracts if it has any. A stored thread keeps the schema it was opened with. */
  schema: Schema;
  /** What the host leaves unanswered. Give the same one each time: the handles are checked against it. */
  policy?: Policy;
  /** The name of the code that judges, such as `consequitur@0.9.0`. It is kept with each line. */
  code: string;
  /** The folder of the second copy, which must exist. */
  copies: string;
  /** For tests: called in `submit` before each statement that writes, before the commit and after it. */
  step?: () => void;
}

// The code is kept with each line: it may change along a thread, and the schema may not.
const TABLES = `
  create table if not exists thread (
    thread text primary key,
    fingerprint text not null,
    schema text not null,
    handles text not null
  ) strict;
  create table if not exists line (
    thread text not null references thread,
    position integer not null,
    id text not null unique,
    line text not null,
    code text not null,
    primary key (thread, position)
  ) strict;
  create table if not exists review (
    ref text primary key,
    thread text not null,
    draft text not null,
    review text not null
  ) strict;
  create table if not exists answer (
    thread text not null references thread,
    writer text not null,
    request text not null,
    ref text not null unique references review,
    head text not null references line (id),
    primary key (thread, writer, request)
  ) strict;
`;

/** Runs the work while no other process can write, and keeps all of what it wrote or none. */
function locked<T>(db: DatabaseSync, work: () => T): T {
  db.exec('begin immediate');
  try {
    const done = work();
    db.exec('commit');
    return done;
  } catch (e) {
    try {
      db.exec('rollback');
    } catch {
      // SQLite has rolled back by itself, as on a full disk. `isTransaction` would tell, and Node has it only since 22.16.
    }
    throw e;
  }
}

function connect(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  try {
    // First of all: without it, two processes that open the file together lock each other out.
    db.exec('pragma busy_timeout = 10000');
    // No journal_mode: going over to wal does not wait its turn, and of four processes on a new file one was often refused.
    db.exec('pragma synchronous = full');
    // On a Mac, fsync alone leaves the last writes in the drive's own cache.
    db.exec('pragma fullfsync = on');
    locked(db, () => db.exec(TABLES));
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

/** The name of every thread the file holds. Throws when there is no such file, which would pass for one that holds none. */
export function threadsIn(file: string): string[] {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('pragma busy_timeout = 10000');
    return db.prepare('select thread from thread order by thread').all().map((row) => row.thread as string);
  } finally {
    db.close();
  }
}

/** The name of a thread's file in the second copy. */
export const copyName = (thread: string) => `${encodeURIComponent(thread)}.json`;

const refusal = ({ code, detail, verdicts = [] }: Refusal): Refused => ({ refused: code, detail: [detail, ...verdicts.map((v) => v.detail)].join(' ') });

/** Opens the thread of that name, new or stored. Refuses one written under another schema. */
export async function openStore(file: string, thread: string, { schema, policy, code, copies, step }: StoreOptions): Promise<Store> {
  const print = await fingerprint(schema);
  const conf = schemaJson(schema);
  const db = connect(file);

  /** Throws when the stored thread was opened under another schema. */
  const sameSchema = () => {
    const under = db.prepare('select fingerprint, schema from thread where thread = ?').get(thread) as { fingerprint: string; schema: string } | undefined;
    if (!under || under.fingerprint === print) return;
    const kept = JSON.parse(under.schema) as Record<string, Json>;
    const parts = [...new Set([...Object.keys(kept), ...Object.keys(conf)])].filter((key) => canonical(kept[key] ?? null) !== canonical(conf[key] ?? null));
    throw new Error(`The thread "${thread}" was written under the schema ${under.fingerprint}, and the one given is ${print}. They differ in: ${parts.join(', ') || 'the fingerprint alone'}.`);
  };
  try {
    sameSchema();
  } catch (e) {
    db.close();
    throw e;
  }

  // One statement, so the lines and the handles are of the same moment.
  const stored = (): ThreadState => {
    const rows = db.prepare('select line, handles from line join thread using (thread) where thread = ? order by position').all(thread) as { line: string; handles: string }[];
    return rows.length === 0 ? emptyState(schema) : { lines: rows.map((r) => JSON.parse(r.line) as EventLine), handles: JSON.parse(rows[0].handles) as Handles };
  };
  const last = () => db.prepare('select id from line where thread = ? order by position desc limit 1').get(thread)?.id;

  const copied = join(copies, copyName(thread));
  const kept = (): { thread?: string; seal?: Seal; lines?: EventLine[] } | undefined => {
    try {
      return Object(JSON.parse(readFileSync(copied, 'utf8')));
    } catch (e) {
      // Damaged: nothing in it can be trusted, and `verify` says so.
      if (e instanceof SyntaxError) return {};
      // No copy yet is nothing wrong. No folder is: it would pass for a thread that was never copied.
      if ((e as NodeJS.ErrnoException).code === 'ENOENT' && existsSync(copies)) return undefined;
      throw e;
    }
  };

  const store: Store = {
    read: stored,

    async preview(draft, now) {
      const run = await dryRun(stored(), draft, schema, now, { policy });
      if (run.refusal) return refusal(run.refusal);
      // A dry run shows a law's refusal among its verdicts, and only the post would refuse.
      const broken = run.verdicts.filter((v) => v.strength === 'refuse');
      if (broken.length > 0) return refusal({ code: 'law', detail: 'A law of the schema refuses the line.', verdicts: broken });
      const ref = crypto.randomUUID();
      // ponytail: reviews are never deleted; clear those with no answer if the file ever grows
      db.prepare('insert into review (ref, thread, draft, review) values (?, ?, ?, ?)').run(ref, thread, JSON.stringify(draft), JSON.stringify(run.review));
      return { ref, run };
    },

    reviewed(ref) {
      const kept = db.prepare('select draft, review from review where ref = ? and thread = ?').get(ref, thread) as { draft: string; review: string } | undefined;
      return kept && { draft: JSON.parse(kept.draft) as LineDraft, head: (JSON.parse(kept.review) as Review).head };
    },

    async submit(request, ref, writer, now) {
      const answered = (): Reply | undefined => {
        const told = db.prepare('select ref, head from answer where thread = ? and writer = ? and request = ?').get(thread, writer, request) as { ref: string; head: string } | undefined;
        return told && (told.ref === ref ? { head: told.head } : { refused: 'request-reused', detail: 'The request was already sent for another review.' });
      };
      const kept = db.prepare('select draft, review from review where ref = ? and thread = ?').get(ref, thread) as { draft: string; review: string } | undefined;
      const draft = kept && (JSON.parse(kept.draft) as LineDraft);
      if (!draft || draft.writer !== writer) return { unknown: true };

      const from = stored();
      const out = await post(from, draft, schema, now, { policy, reviewed: JSON.parse(kept.review) as Review });
      // A request sent again is always refused here, since its own lines moved the thread: look for its answer first.
      if (out.refusal) return answered() ?? refusal(out.refusal);
      const head = out.added.at(-1)!.id;

      step?.();
      const reply = locked(db, (): Reply => {
        const meanwhile = answered();
        if (meanwhile) return meanwhile;
        // another process may have opened the thread under another schema since
        sameSchema();
        if (last() !== from.lines.at(-1)?.id) return { refused: 'conflict', detail: 'Another line was written meanwhile.' };
        step?.();
        db.prepare('insert into thread (thread, fingerprint, schema, handles) values (?, ?, ?, ?) on conflict do update set handles = excluded.handles').run(thread, print, JSON.stringify(conf), JSON.stringify(out.state.handles));
        for (const [i, line] of out.added.entries()) {
          step?.();
          db.prepare('insert into line (thread, position, id, line, code) values (?, ?, ?, ?, ?)').run(thread, from.lines.length + i, line.id, JSON.stringify(line), code);
        }
        step?.();
        db.prepare('insert into answer (thread, writer, request, ref, head) values (?, ?, ?, ?, ?)').run(thread, writer, request, ref, head);
        step?.();
        return { head };
      });
      step?.();
      return reply;
    },

    async verify() {
      // The copy first: read after the lines, it could hold some that another process wrote meanwhile.
      const copy = kept();
      let state: ThreadState;
      try {
        state = stored();
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        return { ok: false, why: `The thread "${thread}" is damaged in ${file}: a line or the handles are not JSON. Put back the right database, then run this again.` };
      }
      const { lines, handles } = state;
      if (lines.length === 0 && db.prepare('select 1 from thread where thread = ?').get(thread)) {
        return { ok: false, why: `The thread "${thread}" has lost every line in ${file}. Put back the right database, then run this again.` };
      }
      if (copy?.thread !== undefined && copy.thread !== thread) {
        return { ok: false, why: `${copied} is the second copy of "${copy.thread}", and not of "${thread}". On a disk that does not tell capitals from small letters, two names that differ only in them cannot both be open: give one of the threads another name.` };
      }
      const held = copy?.lines?.length ?? 0;
      if (copy && !(held > 0 && copy.lines?.[0]?.id === copy.seal?.first && copy.lines?.[held - 1]?.id === copy.seal?.last)) {
        return { ok: false, why: `The second copy ${copied} is damaged: it does not hold the lines it was sealed on. Put back the right one, then run this again.` };
      }
      const { findings } = await verifyThread(lines, { schema, handles, policy, checkpoint: copy?.seal });
      const same = () => canonical(copy!.lines as unknown as Json) === canonical(lines.slice(0, held) as unknown as Json);
      if (findings.length === 0 && copy && !same()) return { ok: false, why: `The second copy ${copied} is damaged: its lines are not those of the thread. Put back the right one, then run this again.` };
      if (findings.length === 0) return { ok: true };
      const cut = findings.some((f) => f.at === 'checkpoint') ? 'The thread does not hold the lines that the second copy was sealed on: it was cut, rolled back or replaced. ' : 'The lines and what is kept beside them do not agree: something other than this store changed them, or the policy is not the one they were written with. ';
      return { ok: false, why: `${cut}Put back the right database, then run this again. ${JSON.stringify(findings)}` };
    },

    copied() {
      const copy = kept();
      return !copy ? 'none' : copy.seal?.last === last() ? 'matches' : 'behind';
    },

    async copy() {
      // A thread that was rolled back must not overwrite the only evidence of it.
      const found = await store.verify();
      if (!found.ok) throw new Error(`Nothing was copied. ${found.why}`);
      // Under the lock, so that of two copies made at once the older never lands last.
      locked(db, () => {
        const { lines } = stored();
        if (lines.length === 0) return;
        const written = db.prepare('select code, position as "from" from (select code, position, lag(code) over (order by position) as before from line where thread = ?) where before is not code order by position').all(thread);
        const copy = { thread, seal: { first: lines[0].id, last: lines.at(-1)!.id }, written, fingerprint: print, schema: conf, lines };
        writeFileSync(`${copied}.new`, `${JSON.stringify(copy, null, 2)}\n`, { flush: true });
        renameSync(`${copied}.new`, copied);
      });
    },

    close: () => db.close(),
  };
  return store;
}
