// The host example (#6). One thread of the editorial case, kept in memory by the smallest host that keeps the
// protocol: the review held server-side behind a reference, the writer checked on submit, the batch written only
// on the head the post read, and a checkpoint kept apart from the lines. cneri's final approval goes through it
// with something happening at each boundary; the last two runs take one of the host's guarantees away.
//
//   node packages/consequitur/examples/host.ts          every run
//   node packages/consequitur/examples/host.ts gap      one run, by name

import { readFileSync } from 'node:fs';
import { BASE_KIT, inOrder, playScenario, post, dryRun, readSchema, readScenarios, verifyThread, emptyState, type LineDraft, type Review, type Seal, type ThreadState, type Verification } from 'consequitur';

const CASE = new URL('../../../cases/editorial-review/', import.meta.url);
const { schema } = readSchema(JSON.parse(readFileSync(new URL('schema.json', CASE), 'utf8')), BASE_KIT);
const SCENARIO = readScenarios(readFileSync(new URL('scenarios.json', CASE), 'utf8')).find((s) => s.id === 'published')!;
// ponytail: a fixed nonce and clock, so every run prints the same; a real host draws the nonce and reads its clock
const NONCE = 'ab'.repeat(16);
const at = (minute: number) => `2026-10-02T10:${String(minute).padStart(2, '0')}:00.000Z`;

const head = (s: ThreadState) => inOrder(s.lines).at(-1)?.id ?? null;
const sealOf = (s: ThreadState): Seal | undefined => (s.lines.length === 0 ? undefined : { first: inOrder(s.lines)[0].id, last: head(s)! });
const gists = (review: Review) => review.actions.map((a) => (a as { gist: string }).gist).join(', ');
const short = (id: string | null) => id?.slice(7, 15) ?? 'none';

type Outcome = { committed: string[] } | { refused: string; detail: string } | { conflict: true } | { unknownReview: true };

/** One thread, its handles and a checkpoint, kept as an authority keeps them. */
function host(start: ThreadState, { conditionalWrite = true } = {}) {
  let stored = start;
  // kept apart from the lines: in a real host, another store, a witness, or a signed note the writer keeps
  let checkpoint = sealOf(start);
  const reviews = new Map<string, { draft: LineDraft; review: Review }>();
  let made = 0;
  const commit = (next: ThreadState) => {
    stored = next;
    checkpoint = sealOf(next);
  };
  return {
    get stored() {
      return stored;
    },
    get checkpoint() {
      return checkpoint;
    },
    /** Boundary 1: the writer sees the review and keeps only a reference to it. */
    async preview(draft: LineDraft, now: string) {
      const run = await dryRun(stored, draft, schema, now);
      if (run.refusal) return { refusal: run.refusal };
      const ref = `review-${++made}`;
      reviews.set(ref, { draft, review: run.review! });
      return { ref, review: run.review! };
    },
    /** Boundary 2 is before this call; `gap` is boundary 3, after the engine's check and before the write. */
    async submit(ref: string, writer: string, now: string, gap?: () => Promise<void>): Promise<Outcome> {
      const kept = reviews.get(ref);
      // the writer authenticated now, not the one the request names; a reference is used once
      if (kept === undefined || kept.draft.writer !== writer) return { unknownReview: true };
      const read = stored;
      const out = await post(read, kept.draft, schema, now, { reviewed: kept.review });
      if (out.refusal) return { refused: out.refusal.code, detail: out.refusal.detail };
      await gap?.();
      // the conditional write: the batch lands only on the head the post read, as If-Match does
      if (conditionalWrite && head(stored) !== head(read)) return { conflict: true };
      commit(out.state);
      reviews.delete(ref);
      return { committed: out.added.map((l) => l.gist) };
    },
    /** Another client's plain post, outside the review. */
    async write(draft: LineDraft, now: string) {
      const out = await post(stored, draft, schema, now, { nonce: stored.lines.length === 0 ? NONCE : undefined });
      if (out.refusal) throw new Error(out.refusal.detail);
      commit(out.state);
    },
    /** What someone with write access to the store can do behind the host's back. */
    tamper(next: ThreadState) {
      stored = next;
    },
  };
}

/** The thread as the scenario leaves it before cneri approves v2: bgalli has approved v2, the goal is set. */
async function opened() {
  const h = host(emptyState(schema));
  const steps = SCENARIO.steps.slice(0, SCENARIO.steps.findIndex((s) => s.label === 'cneri-v2'));
  let minute = 0;
  await playScenario(steps, { lines: () => h.stored.lines, send: async (d) => void (await h.write(d, at(minute++))) });
  return h.stored;
}

const APPROVE: LineDraft = { gist: 'approve', writer: 'user::cneri', payload: { version: 'v2' } };
const say = (step: string, text: string) => console.log(`  ${step.padEnd(9)} ${text}`);
const told = (o: Outcome) =>
  'committed' in o ? `committed: ${o.committed.join(', ')}` : 'refused' in o ? `refused, ${o.refused}: ${o.detail}` : 'conflict' in o ? 'conflict: the head moved, nothing appended' : 'unknown review: the reference is gone';
const claims = (v: Verification) => {
  const seal = v.findings.find((f) => f.at === 'checkpoint');
  return `consistent ${v.claims.consistent}, revision ${v.claims.revision}${seal ? ` (${seal.why})` : ''}, projection ${v.claims.projection}`;
};

async function previewed(h: ReturnType<typeof host>, minute: number) {
  const p = await h.preview(APPROVE, at(minute));
  if ('refusal' in p) throw new Error(p.refusal!.detail);
  say('preview', `cneri sees ${gists(p.review)} on head ${short(p.review.head)}`);
  return p;
}

const RUNS: Record<string, { title: string; run: () => Promise<void> }> = {
  quiet: {
    title: 'Nothing happens between preview and submit',
    async run() {
      const h = host(await opened());
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit(ref, 'user::cneri', at(21))));
      say('why', 'the head is the one reviewed, the batch is the one shown, and the write landed on that head');
    },
  },
  gap: {
    title: 'Boundary 2: aconti comments between preview and submit',
    async run() {
      const h = host(await opened());
      const { ref } = await previewed(h, 20);
      await h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Pronto?' } }, at(21));
      say('between', 'aconti comments');
      say('submit', told(await h.submit(ref, 'user::cneri', at(22))));
      say('why', 'the head moved, so the approval is not what cneri reviewed: further evidence, a new review, is required');
      const again = await previewed(h, 23);
      say('submit', told(await h.submit(again.ref, 'user::cneri', at(24))));
    },
  },
  changes: {
    title: 'Boundary 2: bgalli asks for changes between preview and submit',
    async run() {
      const h = host(await opened());
      const { ref } = await previewed(h, 20);
      await h.write({ gist: 'request_changes', writer: 'user::bgalli', payload: {} }, at(21));
      say('between', 'bgalli asks for changes');
      say('submit', told(await h.submit(ref, 'user::cneri', at(22))));
      say('why', 'a refusal of now wins over a stale review: the review is moot, the thread no longer takes an approval');
    },
  },
  race: {
    title: "Boundary 3: aconti's comment lands after the engine's check and before the host's write",
    async run() {
      const h = host(await opened());
      const { ref } = await previewed(h, 20);
      const out = await h.submit(ref, 'user::cneri', at(21), () => h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Nel mezzo.' } }, at(21)));
      say('between', 'aconti comments');
      say('submit', told(out));
      say('why', 'the engine judged a head that is no longer the last; the conditional write refuses, and cneri must review again');
    },
  },
  lost: {
    title: 'Boundary 4: the response is lost after the commit, and cneri sends again',
    async run() {
      const h = host(await opened());
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit(ref, 'user::cneri', at(21))));
      say('again', told(await h.submit(ref, 'user::cneri', at(22))));
      say('why', 'a reference is used once, so the second send writes nothing; telling cneri it was already committed is for the host to keep');
    },
  },
  'no-conditional-write': {
    title: "Without the conditional write: the race again, and the host stores the batch anyway",
    async run() {
      const h = host(await opened(), { conditionalWrite: false });
      const { ref } = await previewed(h, 20);
      let kept: Seal | undefined;
      const out = await h.submit(ref, 'user::cneri', at(21), async () => {
        await h.write({ gist: 'comment', writer: 'user::aconti', payload: { text: 'Nel mezzo.' } }, at(21));
        kept = h.checkpoint;
      });
      say('between', "aconti comments, and the host's checkpoint records it");
      say('submit', told(out));
      say('stored', `comments on the thread: ${h.stored.lines.filter((l) => l.gist === 'comment').length}`);
      say('alone', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles })));
      say('checked', claims(await verifyThread(h.stored.lines, { schema, handles: h.stored.handles, checkpoint: kept })));
      say('why', "the batch was written on the old head, over aconti's comment: the lines alone are consistent and say nothing; only a checkpoint taken after the comment shows it gone");
    },
  },
  'no-checkpoint': {
    title: 'Without a trusted checkpoint: the store is rolled back to before the approval',
    async run() {
      const before = await opened();
      const h = host(before);
      const { ref } = await previewed(h, 20);
      say('submit', told(await h.submit(ref, 'user::cneri', at(21))));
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

const only = process.argv[2];
if (only !== undefined && !(only in RUNS)) throw new Error(`No run is named "${only}". The runs: ${Object.keys(RUNS).join(', ')}.`);
for (const [name, { title, run }] of Object.entries(RUNS)) {
  if (only !== undefined && name !== only) continue;
  console.log(`${name}: ${title}`);
  await run();
  console.log();
}
