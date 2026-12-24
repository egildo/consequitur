// A confirmation bound to what the writer reviewed (#6, §3). The engine gives the review and checks it; the host
// below is the smallest one that keeps the rest of the protocol: the review kept server-side behind a reference,
// the writer and thread it was made for, the nonce of a new thread reserved, and a write that lands only on the
// head the post was made against. Its `between` hook lets a test put another client's write in each gap.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dryRun, emptyState, inOrder, post, readPolicy, type EventLine, type LineDraft, type Refusal, type Review, type Seal, type ThreadState } from '../src/index.ts';
import { playScenario, readScenarios, type Step } from 'consequitur-scenarios';
import { strict } from './helpers.ts';

const casePath = (file: string) => join(import.meta.dirname, '..', '..', '..', 'cases', 'editorial-review', file);
const SCHEMA = strict(JSON.parse(readFileSync(casePath('schema.json'), 'utf8')));
const SCENARIOS = new Map(readScenarios(readFileSync(casePath('scenarios.json'), 'utf8')).map((s) => [s.id, s]));
const T0 = '2026-10-02T10:00:00.000Z';
const NONCE = 'ab'.repeat(16);

const headOf = (lines: EventLine[]): string | null => inOrder(lines).at(-1)?.id ?? null;
const draft = (who: string, gist: string, payload: LineDraft['payload'] = {}): LineDraft => ({ gist, writer: `user::${who}`, payload });

/** One thread, kept in memory, posted to as an authority would. */
function host(start: ThreadState = emptyState(SCHEMA)) {
  let stored = start;
  const reviews = new Map<string, { draft: LineDraft; review: Review; nonce?: string }>();
  let made = 0;
  return {
    get stored() {
      return stored;
    },
    /** Previews a draft; the writer gets the review to show and a reference to hand back, never the review to send. */
    async preview(d: LineDraft, now: string): Promise<{ ref: string; review: Review } | { refusal: Refusal }> {
      const nonce = stored.lines.length === 0 ? NONCE : undefined;
      const run = await dryRun(stored, d, SCHEMA, now, { nonce });
      if (run.refusal) return { refusal: run.refusal };
      const ref = `review-${++made}`;
      reviews.set(ref, { draft: d, review: run.review!, ...(nonce ? { nonce } : {}) });
      return { ref, review: run.review! };
    },
    /** Submits what a reference names, for the writer authenticated now. `between` runs after the engine's check and before the write. */
    async submit(ref: string, writer: string, now: string, between?: () => Promise<void>): Promise<'committed' | 'unknown-review' | 'conflict' | Refusal> {
      const kept = reviews.get(ref);
      // a reference is the writer's own, and used once: a resubmit after a lost response finds it gone
      if (kept === undefined || kept.draft.writer !== writer) return 'unknown-review';
      const read = stored;
      const out = await post(read, kept.draft, SCHEMA, now, { reviewed: kept.review, nonce: kept.nonce });
      if (out.refusal) return out.refusal;
      await between?.();
      // the conditional write: the batch lands only on the head the post read
      if (headOf(stored.lines) !== headOf(read.lines)) return 'conflict';
      stored = out.state;
      reviews.delete(ref);
      return 'committed';
    },
    /** Another client's plain post, outside the protocol. */
    async write(d: LineDraft, now: string): Promise<void> {
      const out = await post(stored, d, SCHEMA, now, { nonce: stored.lines.length === 0 ? NONCE : undefined });
      if (out.refusal) throw new Error(out.refusal.detail);
      stored = out.state;
    },
  };
}

/** A thread played to the step labelled `until`, that step included. */
async function playedTo(id: string, until: string, now = T0): Promise<ThreadState> {
  const steps: Step[] = SCENARIOS.get(id)!.steps;
  const h = host();
  await playScenario(steps.slice(0, steps.findIndex((s) => s.label === until) + 1), {
    lines: () => h.stored.lines,
    async send(d) {
      await h.write(d, now);
      return undefined;
    },
  });
  return h.stored;
}

const reviewed = (r: Awaited<ReturnType<ReturnType<typeof host>['preview']>>) => {
  if ('refusal' in r) throw new Error(r.refusal.detail);
  return r;
};

describe('a review', () => {
  it('is the same for two dry runs of one decision made at two times, and names the batch\'s own lines by place', async () => {
    const state = await playedTo('published', 'bgalli-v2');
    const final = draft('cneri', 'approve', { version: 'v2' });
    const early = (await dryRun(state, final, SCHEMA, T0)).review!;
    const later = (await dryRun(state, final, SCHEMA, '2026-10-02T10:05:00.000Z')).review!;
    expect(later).toEqual(early);
    expect(early.head).toBe(headOf(state.lines));
    expect(early.actions.map((a) => (a as { gist: string }).gist)).toContain('publish');
    expect(JSON.stringify(early)).not.toContain('timestamp');
  });
});

describe('the reviewed post', () => {
  it('commits when nothing changed: the batch the writer reviewed is the one stored', async () => {
    const h = host(await playedTo('published', 'bgalli-v2'));
    const { ref, review } = reviewed(await h.preview(draft('cneri', 'approve', { version: 'v2' }), T0));
    const before = h.stored.lines.length;
    expect(await h.submit(ref, 'user::cneri', '2026-10-02T10:01:00.000Z')).toBe('committed');
    expect(h.stored.lines.length - before).toBe(review.actions.length);
  });

  it('another client writes between preview and submit: stale-review, with the review as it stands, and nothing appended', async () => {
    const h = host(await playedTo('published', 'bgalli-v2'));
    const { ref, review } = reviewed(await h.preview(draft('cneri', 'approve', { version: 'v2' }), T0));
    await h.write(draft('aconti', 'comment', { text: 'Pronto?' }), T0);
    const stored = h.stored.lines.length;
    const out = await h.submit(ref, 'user::cneri', T0);
    expect(out).toMatchObject({ code: 'stale-review', review: { head: headOf(h.stored.lines) } });
    expect((out as Refusal).review!.head).not.toBe(review.head);
    expect(h.stored.lines.length).toBe(stored);
  });

  it('a deadline passes between preview and submit, and no line was written: the refusal of now wins', async () => {
    const h = host(await playedTo('late', 'deadline'));
    const late = '2026-10-02T15:30:00.000Z'; // the deadline is 17:00 at +02:00, 15:00 UTC
    const { ref } = reviewed(await h.preview(draft('aconti', 'revision', { version: 'v2' }), '2026-10-02T14:00:00.000Z'));
    const stored = h.stored.lines.length;
    expect(await h.submit(ref, 'user::aconti', late)).toMatchObject({ code: 'not-now' });
    expect(h.stored.lines.length).toBe(stored);
  });

  it('a write lands after the engine\'s check and before the host\'s: the conditional write refuses, and nothing is appended', async () => {
    const h = host(await playedTo('published', 'bgalli-v2'));
    const { ref } = reviewed(await h.preview(draft('cneri', 'approve', { version: 'v2' }), T0));
    let stored = 0;
    const out = await h.submit(ref, 'user::cneri', T0, async () => {
      await h.write(draft('aconti', 'comment', { text: 'Nel mezzo.' }), T0);
      stored = h.stored.lines.length;
    });
    expect(out).toBe('conflict');
    expect(h.stored.lines.length).toBe(stored);
    expect(h.stored.lines.at(-1)!.gist).toBe('comment');
  });

  it('two clients open the same empty thread: one opening is stored, the other is refused, whichever gap it falls in', async () => {
    const opening = (who: string) => draft(who, 'submit', { title: 'T', version: 'v1', authors: [who], editor: 'drusso' });
    // the second submits after the first committed
    const h = host();
    const a = reviewed(await h.preview(opening('aconti'), T0));
    const b = reviewed(await h.preview(opening('bgalli'), T0));
    expect(await h.submit(a.ref, 'user::aconti', T0)).toBe('committed');
    expect(await h.submit(b.ref, 'user::bgalli', T0)).toMatchObject({ code: 'unreconcilable' });
    expect(h.stored.lines.filter((l) => l.gist === 'submit')).toHaveLength(1);
    // the second passes the engine's check while the first is being written
    const g = host();
    const c = reviewed(await g.preview(opening('aconti'), T0));
    const d = reviewed(await g.preview(opening('bgalli'), T0));
    expect(await g.submit(d.ref, 'user::bgalli', T0, async () => void (await g.submit(c.ref, 'user::aconti', T0)))).toBe('conflict');
    expect(g.stored.lines.filter((l) => l.gist === 'submit').map((l) => l.writer)).toEqual(['user::aconti']);
  });

  it('a response lost after the commit: the resubmit finds the reference gone, and nothing is written twice', async () => {
    const h = host(await playedTo('published', 'bgalli-v2'));
    const { ref } = reviewed(await h.preview(draft('cneri', 'approve', { version: 'v2' }), T0));
    expect(await h.submit(ref, 'user::cneri', T0)).toBe('committed');
    const stored = h.stored.lines.length;
    expect(await h.submit(ref, 'user::cneri', T0)).toBe('unknown-review');
    expect(h.stored.lines.length).toBe(stored);
  });

  it('a review changed on its way back is stale, as one that no longer holds', async () => {
    const state = await playedTo('published', 'bgalli-v2');
    const final = draft('cneri', 'approve', { version: 'v2' });
    const review = (await dryRun(state, final, SCHEMA, T0)).review!;
    const out = await post(state, final, SCHEMA, T0, { reviewed: { ...review, actions: review.actions.slice(0, 1) } });
    expect(out.refusal?.code).toBe('stale-review');
    expect(out.state).toBe(state);
  });

  it('does not carry another decision: the same review with another payload or another writer is stale', async () => {
    const state = await playedTo('published', 'bgalli-v2');
    const shown = draft('aconti', 'comment', { text: 'Pronto?' });
    const review = (await dryRun(state, shown, SCHEMA, T0)).review!;
    // both would be admitted if they were what the writer had reviewed
    for (const sent of [draft('aconti', 'comment', { text: 'Ritirate tutto.' }), draft('bgalli', 'comment', { text: 'Pronto?' })]) {
      expect((await dryRun(state, sent, SCHEMA, T0)).refusal).toBeUndefined();
      const out = await post(state, sent, SCHEMA, T0, { reviewed: review });
      expect(out.refusal).toMatchObject({ code: 'stale-review' });
      expect(out.state).toBe(state);
    }
    expect((await post(state, shown, SCHEMA, T0, { reviewed: review })).refusal).toBeUndefined();
  });

  it('of an opening names the threads it comes from: with another `from`, or none, it is stale', async () => {
    const opening = draft('aconti', 'submit', { title: 'T', version: 'v1', authors: ['aconti'], editor: 'drusso' });
    const seal = (n: number): Seal => ({ first: `sha256:${'0'.repeat(63)}${n}`, last: `sha256:${'1'.repeat(63)}${n}` });
    const state = emptyState(SCHEMA);
    const review = (await dryRun(state, opening, SCHEMA, T0, { nonce: NONCE, from: [seal(1)] })).review!;
    for (const from of [[seal(2)], undefined]) {
      expect((await post(state, opening, SCHEMA, T0, { nonce: NONCE, from, reviewed: review })).refusal).toMatchObject({ code: 'stale-review' });
    }
    expect((await post(state, opening, SCHEMA, T0, { nonce: NONCE, from: [seal(1)], reviewed: review })).refusal).toBeUndefined();
  });
});

describe('a policy changed between preview and submit', () => {
  const final = draft('cneri', 'approve', { version: 'v2' });
  const policyOf = (json: unknown) => {
    const { policy, problems } = readPolicy(json, SCHEMA);
    if (problems.length > 0) throw new Error(problems.join(' '));
    return policy;
  };

  it('that changes the batch makes the review stale, and nothing is appended', async () => {
    const state = await playedTo('published', 'bgalli-v2');
    const { review } = await dryRun(state, final, SCHEMA, T0);
    // the authority stops enforcing the status: the batch would no longer write it
    const policy = policyOf([{ leave: { kind: 'value', key: 'status' } }]);
    const out = await post(state, final, SCHEMA, T0, { reviewed: review, policy });
    expect(out.refusal).toMatchObject({ code: 'stale-review' });
    expect(out.state).toBe(state);
    const shown = out.refusal!.review!.actions.map((a) => (a as { gist: string }).gist);
    expect(shown.length).toBeLessThan(review!.actions.length);
    // posted with the review it now shows, the batch is that one
    const again = await post(state, final, SCHEMA, T0, { reviewed: out.refusal!.review, policy });
    expect(again.added.map((l) => l.gist)).toEqual(shown);
  });

  it('that leaves the batch as it was commits the review: the decision is the same', async () => {
    const state = await playedTo('published', 'bgalli-v2');
    const { review } = await dryRun(state, final, SCHEMA, T0);
    const policy = policyOf([{ leave: { kind: 'set', key: 'team' } }]);
    const out = await post(state, final, SCHEMA, T0, { reviewed: review, policy });
    expect(out.refusal).toBeUndefined();
    expect(out.added.map((l) => l.gist)).toEqual(review!.actions.map((a) => (a as { gist: string }).gist));
  });
});
