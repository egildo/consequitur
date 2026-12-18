// What an authority promises between one evaluation and the next (#7), as checks any host can run on itself.
// A check acts as the host's clients do: it previews, submits, reads, and sees the process restart. It knows
// nothing of where the host keeps its lines or how it orders its work, so two hosts built differently run the same
// list. Nothing here is part of the package: copy the file, or import it from a clone.

import { dryRun, emptyState, inOrder, verifyThread, type LineDraft, type Policy, type Schema, type ThreadState } from 'consequitur';

/** What a writer is told. `head` is the last line the request's batch wrote, the same each time that request is sent. */
export type Reply = { head: string } | { refused: string } | { unknown: true };

/** A host as its clients meet it. Wrap your own entry points in these; they describe no storage. */
export interface Authority {
  /** Shows the writer what the draft would do, and gives a reference to that review. */
  preview(draft: LineDraft, now: string): Promise<{ ref: string } | { refused: string }>;
  /** Sends the reviewed draft. `request` is the name the client gave this send, `writer` the one authenticated. */
  submit(request: string, ref: string, writer: string, now: string): Promise<Reply>;
  /** The thread and the handles, as a reader finds them. */
  read(): Promise<ThreadState>;
  /** Stops the process and starts another on what was kept. */
  restart(): Promise<void>;
  /** Makes the next submission stop, and reject, after that many of its writes. Leave it out, and the stops are not checked. */
  stopAfter?(writes: number): void;
}

/** The material for the checks, from a domain of yours. */
export interface Fixture {
  schema: Schema;
  policy?: Policy;
  /** The thread on which `decision` may be written. */
  start: ThreadState;
  /** The line a writer reviews, best one that sets off more lines. It may be written once. */
  decision: LineDraft;
  /** A line by the same writer that may be written before the decision, after it, and twice. */
  note: LineDraft;
  /** Someone else. */
  stranger: string;
  /** Two drafts that each open a thread for the same case. */
  openings: [LineDraft, LineDraft];
  /** An instant at which all of these may be written, with ten minutes to spare. */
  now: string;
  /** A draft the thread takes at `now` and no longer at `after`, with nothing written in between. */
  late?: { start: ThreadState; draft: LineDraft; now: string; after: string };
}

export interface Checked {
  check: string;
  /** `publication`: what every authority needs for the thread to be coherent. `retry`: only for a host that promises safe retries. */
  promise: 'publication' | 'retry';
  result: 'holds' | 'fails' | 'not checked';
  why?: string;
}

class NotChecked extends Error {}
function must(holds: boolean, why: string): asserts holds {
  if (!holds) throw new Error(why);
}

/** Runs every check, each on hosts of its own that `open` starts on the thread it is given. Never throws. */
export async function checkAuthority(open: (start: ThreadState) => Authority | Promise<Authority>, fixture: Fixture): Promise<Checked[]> {
  const { schema, policy, start, decision, note, stranger, openings } = fixture;
  const writer = decision.writer;
  const at = (minute: number) => new Date(Date.parse(fixture.now) + minute * 60_000).toISOString();

  const review = async (host: Authority, draft: LineDraft, now: string): Promise<string> => {
    const shown = await host.preview(draft, now);
    must('ref' in shown, `The preview of "${draft.gist}" was refused: ${'refused' in shown ? shown.refused : ''}.`);
    return shown.ref;
  };
  const accepted = (reply: Reply, what: string): string => {
    must('head' in reply, `${what} was not accepted: ${JSON.stringify(reply)}.`);
    return reply.head;
  };
  const write = async (host: Authority, request: string, draft: LineDraft, now: string) =>
    accepted(await host.submit(request, await review(host, draft, now), draft.writer, now), `"${draft.gist}"`);
  /** The gists a decision made on `from` writes, as the engine alone computes them. */
  const batch = async (from: ThreadState, draft: LineDraft) => (await dryRun(from, draft, schema, at(0), { policy })).added.map((l) => l.gist);

  /** Reads the thread, which must be whole, agree with its handles and hold each head given, and returns the gists after `from`. */
  const read = async (host: Authority, from: ThreadState, heads: string[] = []) => {
    const { lines, handles } = await host.read();
    const { claims } = await verifyThread(lines, { schema, handles, policy });
    must(claims.consistent, 'A reader finds lines that are not one whole chain.');
    for (const head of heads) must(lines.some((l) => l.id === head), 'A decision the writer was told is accepted is not on the thread.');
    must(lines.length === 0 || claims.projection === 'agrees', 'A reader finds handles that do not agree with the lines.');
    return { gists: inOrder(lines).slice(from.lines.length).map((l) => l.gist), head: inOrder(lines).at(-1)?.id };
  };
  const same = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);

  /** Submits the decision on a new host that stops after 0, 1, 2… writes, until one runs to its end. */
  const eachStop = async (then: (host: Authority, ref: string, when: string) => Promise<void>) => {
    for (let writes = 0; ; writes++) {
      const host = await open(start);
      if (!host.stopAfter) throw new NotChecked('The host gives no way to stop it.');
      const ref = await review(host, decision, at(0));
      host.stopAfter(writes);
      const stopped = await host.submit('request', ref, writer, at(1)).then(() => false, () => true);
      if (!stopped) return must(writes > 0, 'The host was asked to stop and did not.');
      must(writes < 1000, 'The host stops however many writes it is given.');
      await host.restart();
      await then(host, ref, `Stopped after ${writes} writes: `);
    }
  };

  const checks: Array<[string, Checked['promise'], () => Promise<void>]> = [
    ['The batch on the thread is the one reviewed', 'publication', async () => {
      const host = await open(start);
      const head = await write(host, 'request', decision, at(0));
      const found = await read(host, start, [head]);
      must(same(found.gists, await batch(start, decision)) && found.head === head, `A reader finds ${found.gists.join(', ') || 'nothing new'}.`);
    }],
    ['A review the thread has moved past writes nothing', 'publication', async () => {
      const host = await open(start);
      const ref = await review(host, decision, at(0));
      const moved = await write(host, 'other', note, at(1));
      must(!('head' in (await host.submit('request', ref, writer, at(2)))), 'It was accepted.');
      must((await read(host, start, [moved])).head === moved, 'It was not accepted, and the thread changed.');
      await read(host, start, [moved, await write(host, 'again', decision, at(3))]);
    }],
    ['A review that time has overtaken writes nothing', 'publication', async () => {
      if (!fixture.late) throw new NotChecked('The fixture has no draft that comes too late.');
      const { late } = fixture;
      const host = await open(late.start);
      const ref = await review(host, late.draft, late.now);
      must(!('head' in (await host.submit('request', ref, late.draft.writer, late.after))), 'It was accepted.');
      must((await read(host, late.start)).gists.length === 0, 'It was not accepted, and the thread changed.');
    }],
    ['Of two decisions on one head, none that is accepted is lost', 'publication', async () => {
      const host = await open(start);
      const refs = [await review(host, decision, at(0)), await review(host, note, at(0))];
      const replies = await Promise.all(refs.map((ref, i) => host.submit(`request-${i}`, ref, writer, at(1))));
      const heads = replies.flatMap((r) => ('head' in r ? [r.head] : []));
      must(heads.length > 0, 'Neither was accepted.');
      await read(host, start, heads);
    }],
    ['Of two openings of one case, one is the thread', 'publication', async () => {
      const empty = emptyState(schema);
      const host = await open(empty);
      const refs = [await review(host, openings[0], at(0)), await review(host, openings[1], at(0))];
      const replies = await Promise.all(refs.map((ref, i) => host.submit(`request-${i}`, ref, openings[i].writer, at(1))));
      const heads = replies.flatMap((r) => ('head' in r ? [r.head] : []));
      must(heads.length === 1, `${heads.length} of the two were accepted.`);
      await read(host, empty, heads);
    }],
    ['Only the writer who reviewed may submit, or learn the outcome', 'publication', async () => {
      const host = await open(start);
      const ref = await review(host, decision, at(0));
      must(!('head' in (await host.submit('request', ref, stranger, at(1)))), 'Someone else submitted it.');
      must((await read(host, start)).gists.length === 0, 'Someone else was not accepted, and the thread changed.');
      accepted(await host.submit('request', ref, writer, at(2)), 'The decision');
      must(!('head' in (await host.submit('request', ref, stranger, at(3)))), 'Someone else was told the outcome.');
    }],
    ['Stopped at any write, a reader finds the decision whole or not at all', 'publication', async () => {
      const whole = await batch(start, decision);
      await eachStop(async (host, _ref, when) => {
        const { gists } = await read(host, start).catch((e: Error) => must(false, when + e.message) as never);
        must(gists.length === 0 || same(gists, whole), `${when}a reader finds ${gists.join(', ')}.`);
      });
    }],
    ['Stopped at any write, the request sent again is told the truth', 'retry', async () => {
      const whole = await batch(start, decision);
      await eachStop(async (host, ref, when) => {
        const before = inOrder((await host.read()).lines);
        const there = before.length > start.lines.length;
        const reply = await host.submit('request', ref, writer, at(2));
        const after = inOrder((await host.read()).lines);
        const written = after.slice(start.lines.length).map((l) => l.gist);
        if (there) must('head' in reply && reply.head === before.at(-1)!.id, `${when}the decision is on the thread, and the writer is told ${JSON.stringify(reply)}.`);
        must('head' in reply ? same(written, whole) && after.at(-1)!.id === reply.head : written.length === 0, `${when}the writer is told ${JSON.stringify(reply)}, and a reader finds ${written.join(', ') || 'nothing new'}.`);
      });
    }],
    ['A response lost is given again, after a restart and with the thread gone on', 'retry', async () => {
      const host = await open(start);
      const ref = await review(host, decision, at(0));
      const first = accepted(await host.submit('request', ref, writer, at(1)), 'The decision');
      await host.restart();
      const later = await write(host, 'other', note, at(2));
      const again = await host.submit('request', ref, writer, at(3));
      must('head' in again && again.head === first, `The writer is told ${JSON.stringify(again)}.`);
      must((await read(host, start, [first])).head === later, 'Sending again changed the thread.');
    }],
    ['Two copies of one request get one answer', 'retry', async () => {
      const host = await open(start);
      const ref = await review(host, decision, at(0));
      const [one, two] = await Promise.all([host.submit('request', ref, writer, at(1)), host.submit('request', ref, writer, at(2))]);
      must('head' in one && 'head' in two && one.head === two.head, `The writer is told ${JSON.stringify(one)} and ${JSON.stringify(two)}.`);
      must(same((await read(host, start, [one.head])).gists, await batch(start, decision)), 'The decision is not on the thread exactly once.');
    }],
    ['A request name used for another decision is not accepted', 'retry', async () => {
      const host = await open(start);
      const head = await write(host, 'request', decision, at(0));
      const other = await review(host, note, at(1));
      must(!('head' in (await host.submit('request', other, writer, at(2)))), 'It was accepted.');
      must((await read(host, start)).head === head, 'It was not accepted, and the thread changed.');
    }],
    ['The same line under two names is two requests', 'retry', async () => {
      const host = await open(start);
      const heads = [await write(host, 'request-1', note, at(0)), await write(host, 'request-2', note, at(1))];
      must(heads[0] !== heads[1], 'The second was given the answer of the first.');
      await read(host, start, heads);
    }],
  ];

  const done: Checked[] = [];
  for (const [check, promise, run] of checks) {
    const why = await run().then(() => undefined, (e: unknown) => (e instanceof Error ? e : new Error(String(e))));
    done.push({ check, promise, result: why === undefined ? 'holds' : why instanceof NotChecked ? 'not checked' : 'fails', ...(why && { why: why.message }) });
  }
  return done;
}
