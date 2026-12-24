// The host example (#6, #7). One thread of the editorial case, kept in memory by the smallest host that keeps the
// protocol: the review held server-side behind a reference, the writer checked on submit, the batch shown only on
// the head the post read and all at once, the answer to each request recorded in that same step, and a checkpoint
// kept apart from the lines. cneri's final approval goes through it with something happening at each boundary; the
// last four runs take one of the host's guarantees away.
//
//   node packages/consequitur/examples/host.ts          every run
//   node packages/consequitur/examples/host.ts gap      one run, by name

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { inOrder, post, dryRun, readSchema, verifyThread, emptyState, type LineDraft, type Review, type EventLine, type Seal, type ThreadState, type Verification } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';
import { playScenario, readScenarios } from 'consequitur-scenarios';

const CASE = new URL('../../../cases/editorial-review/', import.meta.url);
export const { schema } = readSchema(JSON.parse(readFileSync(new URL('schema.json', CASE), 'utf8')), BASE_KIT);
const SCENARIO = readScenarios(readFileSync(new URL('scenarios.json', CASE), 'utf8')).find((s) => s.id === 'published')!;
// ponytail: a fixed nonce and clock, so every run prints the same; a real host draws the nonce and reads its clock
const NONCE = 'ab'.repeat(16);
const at = (minute: number) => `2026-10-02T10:${String(minute).padStart(2, '0')}:00.000Z`;

const head = (s: ThreadState) => inOrder(s.lines).at(-1)?.id ?? null;
const sealOf = (s: ThreadState): Seal | undefined => (s.lines.length === 0 ? undefined : { first: inOrder(s.lines)[0].id, last: head(s)! });
const gists = (review: Review) => review.actions.map((a) => (a as { gist: string }).gist).join(', ');
const short = (id: string | null) => id?.slice(7, 15) ?? 'none';

type Committed = { committed: string[]; head: string };
type Outcome = Committed | { before: Committed; now: string } | { refused: string; detail: string } | { conflict: true } | { unknown: true };

/** What outlives the host's process: data only. A real host keeps it in its database, the checkpoint apart from the rest. */
interface Disk {
  /** Every line written, by id: a line no reader reaches from the head does no harm. */
  rows: Map<string, EventLine>;
  /** The last line of the thread as readers see it. Moving it is what shows a batch, as moving a branch does in git. */
  head: string | null;
  handles: ThreadState['handles'];
  checkpoint: Seal | undefined;
  reviews: Map<string, { draft: LineDraft; review: Review }>;
  made: number;
  /** What each request that committed was told, by its writer and the name the writer's client gave it. */
  answers: Map<string, { ref: string; told: Committed }>;
}
export const fresh = (state: ThreadState): Disk => ({ rows: new Map(state.lines.map((l) => [l.id, l])), head: head(state), handles: state.handles, checkpoint: sealOf(state), reviews: new Map(), made: 0, answers: new Map() });

/** The thread a reader sees: from the head back to the first line. */
function seen(disk: Disk): ThreadState {
  const lines: EventLine[] = [];
  for (let id = disk.head; id !== null; id = lines[0].previous) lines.unshift(disk.rows.get(id)!);
  return { lines, handles: disk.handles };
}

/** The host's process stops here: what is on disk stays, and nobody gets a response. */
class Stopped extends Error {}

/** One thread and what the authority keeps beside it. */
export function host(disk: Disk, { conditionalWrite = true, record = true, headLast = true } = {}) {
  /**
   * Writes a batch made on `read`, one line at a time, then shows it: false when the head moved meanwhile. `stop` is
   * the number of writes after which the process stops.
   */
  const commit = (read: ThreadState, out: { state: ThreadState; added: EventLine[] }, also: Partial<Disk> = {}, stop = Infinity): boolean => {
    let basis = head(read);
    for (const [i, line] of out.added.entries()) {
      if (i === stop) throw new Stopped();
      disk.rows.set(line.id, line);
      // without the guarantee, each line is shown as it is written
      if (!headLast) disk.head = basis = line.id;
    }
    if (stop === out.added.length) throw new Stopped();
    // the conditional write: the head moves only from the line the post read, as If-Match does
    if (conditionalWrite && disk.head !== basis) return false;
    // a thread put back to before the checkpoint: writing on it would move the checkpoint, the one thing that shows it
    const { checkpoint } = disk;
    if (checkpoint && !seen(disk).lines.some((l) => l.id === checkpoint.last)) throw new Error('The stored thread does not reach its checkpoint.');
    // one step: the head, the handles and the answer all change, or none does
    disk = { ...disk, head: head(out.state), handles: out.state.handles, checkpoint: sealOf(out.state), ...also };
    if (stop === out.added.length + 1) throw new Stopped();
    return true;
  };
  return {
    get stored() {
      return seen(disk);
    },
    /** The lines on disk that no reader reaches. */
    get unseen() {
      return disk.rows.size - seen(disk).lines.length;
    },
    get checkpoint() {
      return disk.checkpoint;
    },
    /** The process stops and another starts: nothing is left but a copy of the data. */
    restarted: () => host(structuredClone(disk), { conditionalWrite, record, headLast }),
    /** Boundary 1: the writer sees the review and keeps only a reference to it. */
    async preview(draft: LineDraft, now: string) {
      const run = await dryRun(seen(disk), draft, schema, now);
      if (run.refusal) return { refusal: run.refusal };
      const ref = `review-${++disk.made}`;
      disk.reviews.set(ref, { draft, review: run.review! });
      return { ref, review: run.review! };
    },
    /**
     * `request` is the name the writer's client gave this send; it sends again under the same name. `writer` is the one
     * authenticated now, not one the request states. Boundary 2 is before this call; `gap` is boundary 3, after the
     * engine's check and before the write; `stop` stops the host while it writes.
     */
    async submit(request: string, ref: string, writer: string, now: string, { gap, stop }: { gap?: () => Promise<void>; stop?: number } = {}): Promise<Outcome> {
      const key = JSON.stringify([writer, request]);
      const answered = (): Outcome | undefined => {
        const kept = disk.answers.get(key);
        if (kept === undefined) return undefined;
        if (kept.ref !== ref) return { refused: 'request-reused', detail: `The request "${request}" was for another review.` };
        return { before: kept.told, now: disk.head! };
      };
      const attempt = async (): Promise<Outcome> => {
        const kept = disk.reviews.get(ref);
        // a reference is used once, by the writer it was given to
        if (kept === undefined || kept.draft.writer !== writer) return { unknown: true };
        const read = seen(disk);
        const out = await post(read, kept.draft, schema, now, { reviewed: kept.review });
        if (out.refusal) return { refused: out.refusal.code, detail: out.refusal.detail };
        await gap?.();
        const told = { committed: out.added.map((l) => l.gist), head: head(out.state)! };
        const reviews = new Map(disk.reviews);
        reviews.delete(ref);
        const answers = record ? new Map(disk.answers).set(key, { ref, told }) : disk.answers;
        if (!commit(read, out, { reviews, answers }, stop)) return { conflict: true };
        return told;
      };
      const before = answered();
      if (before !== undefined) return before;
      const outcome = await attempt();
      // another copy of this request may have committed meanwhile: look again before saying no
      return 'committed' in outcome ? outcome : (answered() ?? outcome);
    },
    /** Another client's plain post, outside the review. */
    async write(draft: LineDraft, now: string) {
      const read = seen(disk);
      const out = await post(read, draft, schema, now, { nonce: read.lines.length === 0 ? NONCE : undefined });
      if (out.refusal) throw new Error(out.refusal.detail);
      if (!commit(read, out)) throw new Error('The head moved.');
    },
    /** What someone with write access to the store can do behind the host's back. */
    tamper(next: ThreadState) {
      disk = { ...disk, head: head(next), handles: next.handles };
    },
  };
}
type Host = ReturnType<typeof host>;

/** The thread as the scenario leaves it before cneri approves v2: bgalli has approved v2, the goal is set. */
export async function opened() {
  const h = host(fresh(emptyState(schema)));
  const steps = SCENARIO.steps.slice(0, SCENARIO.steps.findIndex((s) => s.label === 'cneri-v2'));
  let minute = 0;
  await playScenario(steps, { lines: () => h.stored.lines, send: async (d) => void (await h.write(d, at(minute++))) });
  return h.stored;
}

export const APPROVE: LineDraft = { gist: 'approve', writer: 'user::cneri', payload: { version: 'v2' } };
export const COMMENT: LineDraft = { gist: 'comment', writer: 'user::cneri', payload: { text: 'Bene così.' } };
const say = (step: string, text: string) => console.log(`  ${step.padEnd(9)} ${text}`);
const told = (o: Outcome): string => {
  if ('committed' in o) return `committed: ${o.committed.join(', ')}; head ${short(o.head)}`;
  if ('before' in o) return `already ${told(o.before)}; the thread is now at ${short(o.now)}`;
  if ('refused' in o) return `refused, ${o.refused}: ${o.detail}`;
  return 'conflict' in o ? 'conflict: the head moved, nothing appended' : 'unknown: the host holds neither this request nor its review';
};
const approvals = (h: Host) => say('stored', `approvals of v2 by cneri: ${h.stored.lines.filter((l) => l.gist === 'approve' && l.writer === 'user::cneri' && l.payload.version === 'v2').length}`);
const claims = (v: Verification) => {
  const seal = v.findings.find((f) => f.at === 'checkpoint');
  return `consistent ${v.claims.consistent}, revision ${v.claims.revision}${seal ? ` (${seal.why})` : ''}, projection ${v.claims.projection}`;
};

async function previewed(h: Host, minute: number, draft = APPROVE) {
  const p = await h.preview(draft, at(minute));
  if ('refusal' in p) throw new Error(p.refusal!.detail);
  say('preview', `cneri sees ${gists(p.review)} on head ${short(p.review.head)}`);
  return p;
}

/** Stops the host after each write of the approval, restarts it, and says what a reader finds and what cneri is told on sending again. */
async function stops(options: Parameters<typeof host>[1]) {
  const before = await opened();
  const whole = (await previewed(host(fresh(before)), 20)).review.actions.length;
  for (let stop = 0; stop <= whole + 1; stop++) {
    let h = host(fresh(before), options);
    const p = await h.preview(APPROVE, at(20));
    await h.submit('request-1', p.ref!, 'user::cneri', at(21), { stop }).catch((e: unknown) => {
      if (!(e instanceof Stopped)) throw e;
    });
    h = h.restarted();
    const added = inOrder(h.stored.lines).slice(before.lines.length).map((l) => l.gist);
    const read = added.length === 0 ? 'the thread as it was' : added.length === whole ? 'the whole approval' : `part of it: ${added.join(', ')}`;
    say(`stop ${stop}`, `a reader finds ${read}; unseen lines ${h.unseen}; ${claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles }))}`);
    say('again', told(await h.submit('request-1', p.ref!, 'user::cneri', at(22))));
  }
}

const RUNS: Record<string, { title: string; run: () => Promise<void> }> = {
  quiet: {
    title: 'Nothing happens between preview and submit',
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit('request-1', ref, 'user::cneri', at(21))));
      say('why', 'the head is the one reviewed, the batch is the one shown, and the write landed on that head');
    },
  },
  gap: {
    title: 'Boundary 2: aconti comments between preview and submit',
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      await h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Pronto?' } }, at(21));
      say('between', 'aconti comments');
      say('submit', told(await h.submit('request-1', ref, 'user::cneri', at(22))));
      say('why', 'the head moved, so the approval is not what cneri reviewed: further evidence, a new review, is required');
      const again = await previewed(h, 23);
      say('submit', told(await h.submit('request-2', again.ref, 'user::cneri', at(24))));
    },
  },
  changes: {
    title: 'Boundary 2: bgalli asks for changes between preview and submit',
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      await h.write({ gist: 'request_changes', writer: 'user::bgalli', payload: {} }, at(21));
      say('between', 'bgalli asks for changes');
      say('submit', told(await h.submit('request-1', ref, 'user::cneri', at(22))));
      say('why', 'a refusal of now wins over a stale review: the review is moot, the thread no longer takes an approval');
    },
  },
  race: {
    title: "Boundary 3: aconti's comment lands after the engine's check and before the host's write",
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      const out = await h.submit('request-1', ref, 'user::cneri', at(21), { gap: () => h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Nel mezzo.' } }, at(21)) });
      say('between', 'aconti comments');
      say('submit', told(out));
      say('why', 'the engine judged a head that is no longer the last; the conditional write refuses, and cneri must review again');
    },
  },
  stopped: {
    title: 'Boundary 3: the host stops while it writes, after each write in turn, and cneri sends again',
    async run() {
      await stops({});
      say('why', 'the lines are written first and the head moves last, so a reader finds the approval whole or not at all, and the request is judged again or answered');
    },
  },
  lost: {
    title: 'Boundary 4: the response is lost after the commit, the host restarts, the thread goes on, and cneri sends again',
    async run() {
      let h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      say('submit', `${told(await h.submit('request-1', ref, 'user::cneri', at(21)))} (cneri never hears)`);
      h = h.restarted();
      await h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Grazie.' } }, at(22));
      say('between', 'the host restarts; aconti comments');
      say('again', told(await h.submit('request-1', ref, 'user::cneri', at(23))));
      approvals(h);
      say('why', 'the answer was kept in the same write as the lines, so it outlives the process and is given back as it was');
    },
  },
  copies: {
    title: 'Boundary 4: two copies of one request arrive at once',
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      const [one, two] = await Promise.all([h.submit('request-1', ref, 'user::cneri', at(21)), h.submit('request-1', ref, 'user::cneri', at(21))]);
      say('one', told(one));
      say('two', told(two));
      approvals(h);
      say('why', 'neither found an answer at first; the conditional write let one commit, and the other looked again before saying no');
    },
  },
  reused: {
    title: 'Boundary 4: the same request name is sent for another decision',
    async run() {
      const h = host(fresh(await opened()));
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit('request-1', ref, 'user::cneri', at(21))));
      const other = await previewed(h, 22, COMMENT);
      say('reused', told(await h.submit('request-1', other.ref, 'user::cneri', at(23))));
      say('why', 'the old answer would be about something else, and committing would leave one name for two decisions');
    },
  },
  same: {
    title: 'The same decision is sent twice on purpose, each under its own name',
    async run() {
      const h = host(fresh(await opened()));
      const first = await previewed(h, 20);
      const second = await previewed(h, 20);
      say('submit', told(await h.submit('request-1', first.ref, 'user::cneri', at(21))));
      say('second', told(await h.submit('request-2', second.ref, 'user::cneri', at(22))));
      for (const request of ['request-3', 'request-4']) {
        const { ref } = await previewed(h, 23, COMMENT);
        say('submit', told(await h.submit(request, ref, 'user::cneri', at(24))));
      }
      say('why', 'a new name is a new request, so the schema decides: it takes no second approval, and it takes the same comment twice');
    },
  },
  'no-conditional-write': {
    title: "Without the conditional write: the race again, and the host stores the batch anyway",
    async run() {
      const h = host(fresh(await opened()), { conditionalWrite: false });
      const { ref } = await previewed(h, 20);
      let kept: Seal | undefined;
      const out = await h.submit('request-1', ref, 'user::cneri', at(21), {
        async gap() {
          await h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Nel mezzo.' } }, at(21));
          kept = h.checkpoint;
        },
      });
      say('between', "aconti comments, and the host's checkpoint records it");
      say('submit', told(out));
      say('stored', `comments on the thread: ${h.stored.lines.filter((l) => l.gist === 'comment').length}`);
      say('alone', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles })));
      say('checked', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles, checkpoint: kept })));
      say('why', "the batch was written on the old head, over aconti's comment: the lines alone are consistent and say nothing; only a checkpoint taken after the comment shows it gone");
    },
  },
  'no-head-last': {
    title: 'Without moving the head last: each line is shown as it is written, and the host stops again',
    async run() {
      await stops({ headLast: false });
      say('why', 'the lines are one chain at every stop, so alone they hide it; only the handles, left behind, show it, and from the first line on cneri is refused an approval that is already on the thread');
    },
  },
  'no-record': {
    title: 'Without the record of requests, or after it expires: the lost response again',
    async run() {
      const h = host(fresh(await opened()), { record: false });
      const { ref } = await previewed(h, 20);
      say('submit', `${told(await h.submit('request-1', ref, 'user::cneri', at(21)))} (cneri never hears)`);
      say('again', told(await h.submit('request-1', ref, 'user::cneri', at(22))));
      approvals(h);
      say('why', 'the used reference still keeps a second approval out, but cneri cannot tell whether the first went through: unknown is not a refusal, and the thread must be read');
    },
  },
  'no-checkpoint': {
    title: 'Without a trusted checkpoint: the store is rolled back to before the approval',
    async run() {
      const before = await opened();
      const h = host(fresh(before));
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit('request-1', ref, 'user::cneri', at(21))));
      const kept = h.checkpoint;
      // a checkpoint taken one line before the approval was previewed
      const older: Seal = { first: kept!.first, last: inOrder(before.lines).at(-2)!.id };
      h.tamper(before);
      say('tamper', 'someone with access to the store puts back the lines and handles of before');
      say('alone', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles })));
      say('checked', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles, checkpoint: kept })));
      say('older', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles, checkpoint: older })));
      say('why', 'the lines show only that they agree with one another; whether they are the latest is unknown without a checkpoint kept apart, and an older one shows only that they extend it');
    },
  },
};

// run by name, not when a test imports the host
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv[2];
  if (only !== undefined && !(only in RUNS)) throw new Error(`No run is named "${only}". The runs: ${Object.keys(RUNS).join(', ')}.`);
  for (const [name, { title, run }] of Object.entries(RUNS)) {
    if (only !== undefined && name !== only) continue;
    console.log(`${name}: ${title}`);
    await run();
    console.log();
  }
}
