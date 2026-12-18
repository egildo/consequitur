// A second host (#7), built the other way from host.ts: it takes one request at a time and keeps everything in one
// document that it replaces whole. It compares no heads, since nothing can move between its read and its write, and
// it keeps its reviews in memory, so a restart forgets them and the writer previews again.

import { dryRun, emptyState, inOrder, post, type LineDraft, type Review, type Schema, type ThreadState } from 'consequitur';
import type { Authority, Reply } from './checks.ts';

interface Document {
  state: ThreadState;
  /** What each request that committed was told, by its writer and name. */
  answers: Record<string, { ref: string; head: string }>;
}

export function serialHost(schema: Schema, start: ThreadState = emptyState(schema), { oneAtATime = true } = {}): Authority {
  // stands for a file, or a row: text, written in one go
  let document = JSON.stringify({ state: start, answers: {} } satisfies Document);
  let reviews = new Map<string, { draft: LineDraft; review: Review }>();
  let stop = Infinity;
  let last: Promise<unknown> = Promise.resolve();
  /** Runs the work once everything asked before it has ended. */
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = oneAtATime ? last.then(work, work) : work();
    last = mine;
    return mine;
  };

  return {
    async preview(draft, now) {
      const { state } = JSON.parse(document) as Document;
      const run = await dryRun(state, draft, schema, now);
      if (run.refusal) return { refused: run.refusal.code };
      const ref = crypto.randomUUID();
      reviews.set(ref, { draft, review: run.review! });
      return { ref };
    },
    submit: (request, ref, writer, now) =>
      inTurn(async (): Promise<Reply> => {
        const { state, answers } = JSON.parse(document) as Document;
        const key = JSON.stringify([writer, request]);
        if (Object.hasOwn(answers, key)) return answers[key].ref === ref ? { head: answers[key].head } : { refused: 'request-reused' };
        const kept = reviews.get(ref);
        if (kept === undefined || kept.draft.writer !== writer) return { unknown: true };
        const out = await post(state, kept.draft, schema, now, { reviewed: kept.review });
        if (out.refusal) return { refused: out.refusal.code };
        const head = inOrder(out.state.lines).at(-1)!.id;
        if (stop === 0) throw new Error('Stopped.');
        document = JSON.stringify({ state: out.state, answers: { ...answers, [key]: { ref, head } } } satisfies Document);
        if (stop === 1) throw new Error('Stopped.');
        reviews.delete(ref);
        return { head };
      }),
    async read() {
      return (JSON.parse(document) as Document).state;
    },
    async restart() {
      reviews = new Map();
      stop = Infinity;
      last = Promise.resolve();
    },
    stopAfter(writes) {
      stop = writes;
    },
  };
}
