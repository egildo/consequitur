// Generated sequences of drafts on the editorial case (#6, how we evaluate): posts, refusals, revocations and goal
// outcomes, in whatever order fast-check draws them. Each draft is previewed and posted from the same state, and
// the properties are those the engine promises of any sequence: what it is given is not changed, a preview and a
// post agree, a reviewed post commits what the preview showed, and the order lines are stored in changes nothing.
// A failing run prints its seed and path: add them to REGRESSIONS, so the case is played on every run after.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { consequitur, dryRun, emptyState, inForce, post, verifyThread, type LineDraft, type ThreadState } from '../src/index.ts';
import { strict } from './helpers.ts';

const casePath = (file: string) => join(import.meta.dirname, '..', '..', '..', 'cases', 'editorial-review', file);
const SCHEMA = strict(JSON.parse(readFileSync(casePath('schema.json'), 'utf8')));
const T0 = Date.parse('2026-10-01T09:00:00.000Z');
const NONCE = 'cd'.repeat(16);

/** Failing runs kept, as fast-check prints them: `{ seed, path }`. */
const REGRESSIONS: { seed: number; path: string }[] = [];

const WHO = ['aconti', 'drusso', 'bgalli', 'cneri', 'estranei'];
const VERSIONS = ['v1', 'v2', 'v3'];
const REVIEWERS = ['bgalli', 'cneri'];
const PLAUSIBLE: Record<string, string[]> = {
  approve: REVIEWERS, approve_revoke: REVIEWERS, request_changes: REVIEWERS, leave_team: REVIEWERS,
  set_goal: ['drusso'], set_goal_revoke: ['drusso'], publish: ['drusso'], publish_override: ['drusso'], deadline: ['drusso'],
  submit: ['aconti'], revision: ['aconti'], request_review: ['aconti'], comment: ['aconti', 'drusso'],
};

/** What a draft will be, before the thread it is written to is known: `pick` chooses among what is there then. */
const intent = fc.record({
  gist: fc.constantFrom('submit', 'revision', 'request_review', 'request_review', 'approve', 'approve', 'approve', 'approve_revoke', 'approve_revoke', 'request_changes', 'comment', 'set_goal', 'set_goal_revoke', 'publish', 'publish_override', 'deadline', 'deadline_passed', 'leave_team'),
  who: fc.nat({ max: WHO.length - 1 }),
  // one draft in five from anyone, the others from a writer who may plausibly write the gist
  stray: fc.nat({ max: 4 }).map((n) => n === 0),
  pick: fc.nat({ max: 7 }),
  flag: fc.boolean(),
});
type Intent = typeof intent extends fc.Arbitrary<infer T> ? T : never;

/** The draft an intent makes on a thread: a revoke names a line in force of its gist, or, now and then, one the thread lacks. */
function draftOf({ gist, who, stray, pick, flag }: Intent, state: ThreadState): LineDraft {
  const likely = PLAUSIBLE[gist] ?? WHO;
  const writer = gist === 'deadline_passed' ? 'system::clock' : `user::${stray ? WHO[who] : likely[who % likely.length]}`;
  const version = VERSIONS[pick % VERSIONS.length];
  const target = (of: string) => {
    const lines = inForce(state.lines, SCHEMA.gists).inForce.filter((l) => l.gist === of);
    return lines.length === 0 || pick === 7 ? `sha256:${'0'.repeat(64)}` : lines[pick % lines.length]!.id;
  };
  const payload = {
    submit: { title: 'Le biblioteche', version, authors: ['aconti'], editor: 'drusso' },
    revision: { version },
    request_review: { reviewers: flag ? ['bgalli', 'cneri'] : ['bgalli'] },
    approve: { version: flag ? { $value: 'version' } : version },
    approve_revoke: { target: target('approve') },
    request_changes: {},
    comment: { text: 'nota' },
    set_goal: {
      name: `goal-${pick % 2}`,
      then: 'publish',
      when: { atLeast: 1 + (pick % 2), of: ['bgalli', 'cneri'].map((r) => ({ line: { gist: 'approve', writer: `user::${r}`, payload: { version: { $value: 'version' } } } })) },
      ...(flag ? { final: true } : {}),
    },
    set_goal_revoke: { target: target('set_goal') },
    publish: {},
    publish_override: flag ? { reason: 'il numero va in stampa' } : {},
    deadline: { date: `2026-10-0${1 + (pick % 3)}` },
    deadline_passed: {},
    leave_team: {},
  }[gist];
  return { gist, writer, payload } as LineDraft;
}

/** A shuffle drawn from a seed, so a failing order is printed with the run. */
function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const sequence = fc.tuple(fc.array(intent, { minLength: 1, maxLength: 16 }), fc.integer());

async function holds([intents, seed]: [Intent[], number]): Promise<void> {
  let state = emptyState(SCHEMA);
  let posted = 0;
  for (const [i, it] of intents.entries()) {
    const now = new Date(T0 + i * 3_600_000).toISOString();
    // a thread opens with its opening gist; drawn later, a submit is refused, which is a case too
    const draft = draftOf(state.lines.length === 0 ? { ...it, gist: 'submit', stray: false } : it, state);
    const before = structuredClone(state);
    const drafted = structuredClone(draft);
    const nonce = state.lines.length === 0 ? NONCE : undefined;

    const run = await dryRun(state, draft, SCHEMA, now, { nonce });
    const out = await post(state, draft, SCHEMA, now, { nonce, confirmed: true });

    // what it is given is not changed
    expect(state).toEqual(before);
    expect(draft).toEqual(drafted);

    // a preview and a post agree: the same refusal, or the post refuses only for a law the preview found broken
    if (run.refusal) expect(out.refusal).toEqual(run.refusal);
    else if (out.refusal) {
      expect(out.refusal.code).toBe('law');
      expect(run.verdicts.some((v) => v.strength === 'refuse')).toBe(true);
    } else {
      expect(out.added).toEqual(run.added);
      expect(out.state).toEqual(run.state);
      // the review the preview gave commits the same batch
      const reviewed = await post(state, draft, SCHEMA, now, { nonce, reviewed: run.review });
      expect(reviewed.refusal).toBeUndefined();
      expect(reviewed.added).toEqual(out.added);
      // and the order the lines are stored in does not change it
      const elsewhere = await post({ lines: shuffled(state.lines, seed), handles: state.handles }, draft, SCHEMA, now, { nonce, confirmed: true });
      expect(elsewhere.added).toEqual(out.added);
      expect(elsewhere.reading).toEqual(out.reading);
      state = out.state;
      posted++;
    }
  }
  if (posted === 0) return;

  // the order the lines are stored in changes nothing: the reading, and what verification says
  const stored = shuffled(state.lines, seed);
  expect(consequitur(stored, state.handles, SCHEMA)).toEqual(consequitur(state.lines, state.handles, SCHEMA));
  const verified = await verifyThread(stored, { schema: SCHEMA, handles: state.handles });
  expect(verified.findings).toEqual([]);
  expect(verified.claims).toMatchObject({ consistent: true, declaration: 'agrees', projection: 'agrees' });
}

describe('generated sequences on the editorial case', () => {
  it('leave what they are given, agree between preview and post, and read alike in any stored order', async () => {
    await fc.assert(fc.asyncProperty(sequence, holds), { numRuns: 500 });
  }, 60_000);

  it.each(REGRESSIONS)('keep failing no more: seed $seed', async ({ seed, path }) => {
    await fc.assert(fc.asyncProperty(sequence, holds), { seed, path, endOnFailure: true });
  });
});
