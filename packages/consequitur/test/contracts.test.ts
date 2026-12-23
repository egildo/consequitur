// Payload contracts (#6, §4), shown on the editorial case: what a payload may hold is a contract, what the thread
// must say for a line to be written is a `when`, and who may undo whose line is the schema's own word. The contracts
// are Standard Schema validators; the one here is written by hand, as any library's would be found.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dryRun, emptyState, post, withContracts, type Contract, type LineDraft, type Schema, type ThreadState } from '../src/index.ts';
import { playScenario, readScenarios } from 'consequitur-scenarios';
import { strict } from './helpers.ts';

const casePath = (file: string) => join(import.meta.dirname, '..', '..', '..', 'cases', 'editorial-review', file);
const JSON_SCHEMA = JSON.parse(readFileSync(casePath('schema.json'), 'utf8'));
const SCHEMA = strict(JSON_SCHEMA);
const STEPS = readScenarios(readFileSync(casePath('scenarios.json'), 'utf8')).find((s) => s.id === 'published')!.steps;
const T0 = '2026-10-02T10:00:00.000Z';

/** A Standard Schema validator from a function that names what is wrong, at a key, or nothing. */
const contract = (wrong: (payload: Record<string, unknown>) => [string, string] | undefined): Contract => ({
  '~standard': {
    version: 1,
    vendor: 'test',
    validate(value) {
      const found = wrong(value as Record<string, unknown>);
      return found ? { issues: [{ message: found[1], path: [found[0]] }] } : { value };
    },
  },
});

/** A version is `v` and a positive integer: a constraint on the payload alone. */
const VERSIONED = contract((p) => (typeof p.version === 'string' && /^v[1-9][0-9]*$/.test(p.version) ? undefined : ['version', 'must be v and a positive integer']));
const CONTRACTED = withContracts(SCHEMA, { submit: VERSIONED, revision: VERSIONED, approve: VERSIONED });

const draft = (who: string, gist: string, payload: LineDraft['payload'] = {}): LineDraft => ({ gist, writer: `user::${who}`, payload });

async function playedTo(until: string, schema: Schema = CONTRACTED): Promise<ThreadState> {
  let state = emptyState(schema);
  await playScenario(STEPS.slice(0, STEPS.findIndex((s) => s.label === until) + 1), {
    lines: () => state.lines,
    async send(d) {
      const out = await post(state, d, schema, T0, { nonce: 'ab'.repeat(16) });
      if (out.refusal) throw new Error(out.refusal.detail);
      state = out.state;
      return undefined;
    },
  });
  return state;
}

describe('three choices on the editorial case', () => {
  it('a payload constraint: a version that is not v and a positive integer is refused by the contract, in the preview and the post alike', async () => {
    const state = await playedTo('v2');
    const bad = draft('bgalli', 'approve', { version: 'v0' });
    const preview = await dryRun(state, bad, CONTRACTED, T0);
    const posted = await post(state, bad, CONTRACTED, T0);
    expect(preview.refusal).toEqual(posted.refusal);
    expect(posted.refusal).toMatchObject({ code: 'invalid-payload', detail: 'The payload breaks its contract (version: must be v and a positive integer) in a "approve" line.' });
    // without the contract the schema has nothing to say about it
    expect((await post(state, bad, SCHEMA, T0)).refusal).toBeUndefined();
  });

  it('a workflow condition: approving a version that is not on the table is not the contract\'s to see, and a `when` refuses it', async () => {
    const state = await playedTo('v2');
    const stale = draft('bgalli', 'approve', { version: 'v1' });
    // the contract judges the payload alone, and v1 is a version
    expect((await post(state, stale, CONTRACTED, T0)).refusal).toBeUndefined();
    // the thread's word is a `when`: the draft's version is the one the thread holds
    const json = structuredClone(JSON_SCHEMA);
    const approve = json.gists.find((g: { gist: string }) => g.gist === 'approve');
    approve.when = { all: [approve.when, { is: { $draft: 'version' }, values: [{ $value: 'version' }] }] };
    const onTable = withContracts(strict(json), { approve: VERSIONED });
    const refused = await post(await playedTo('v2', onTable), stale, onTable, T0);
    expect(refused.refusal?.code).toBe('not-now');
    expect((await post(await playedTo('v2', onTable), draft('bgalli', 'approve', { version: 'v2' }), onTable, T0)).refusal).toBeUndefined();
  });

  it('a domain decision: a reviewer may withdraw another reviewer\'s approval, because the editorial schema says any reviewer may', async () => {
    const state = await playedTo('bgalli-v2');
    const approval = state.lines.findLast((l) => l.gist === 'approve' && l.writer === 'user::bgalli')!;
    const out = await post(state, draft('cneri', 'approve_revoke', { target: approval.id }), CONTRACTED, T0);
    expect(out.refusal).toBeUndefined();
  });
});

describe('contracts', () => {
  it('see a reference as it is written: a field that may hold one must say so', async () => {
    const state = await playedTo('v2');
    const referring = draft('bgalli', 'approve', { version: { $value: 'version' } });
    expect((await post(state, referring, SCHEMA, T0)).refusal).toBeUndefined();
    expect((await post(state, referring, CONTRACTED, T0)).refusal?.code).toBe('invalid-payload');
  });

  it('judge a goal\'s `with` against the gist it will write, when the goal is posted', async () => {
    const noted = withContracts(SCHEMA, { publish: contract((p) => (p.note === undefined || typeof p.note === 'string' ? undefined : ['note', 'must be a string'])) });
    const state = await playedTo('request', noted);
    const goal = (note: unknown) => draft('drusso', 'set_goal', { name: 'Pubblicazione', then: 'publish', when: { line: { gist: 'approve' } }, with: { note } as LineDraft['payload'] });
    expect((await post(state, goal(3), noted, T0)).refusal).toMatchObject({
      code: 'invalid-payload',
      detail: 'The key "with" breaks the contract of the gist "publish" named by "then" (note: must be a string) in a "set_goal" line.',
    });
    expect((await post(state, goal('ok'), noted, T0)).refusal).toBeUndefined();
  });

  it('only judge: what a contract hands back is not what is stored', async () => {
    const shouting = withContracts(SCHEMA, { comment: { '~standard': { version: 1, vendor: 'test', validate: (v) => ({ value: { ...(v as object), text: 'LOUD' } }) } } });
    const state = await playedTo('request', shouting);
    const out = await post(state, draft('aconti', 'comment', { text: 'quiet' }), shouting, T0);
    expect(out.added[0]!.payload).toEqual({ text: 'quiet' });
  });

  it('answer at once: one that answers with a promise is the caller\'s mistake', async () => {
    const later = withContracts(SCHEMA, { comment: { '~standard': { version: 1, vendor: 'test', validate: async (v) => ({ value: v }) } } });
    const state = await playedTo('request', later);
    await expect(post(state, draft('aconti', 'comment', { text: 'x' }), later, T0)).rejects.toThrow(TypeError);
  });

  it('are looked up by the gist alone: one named like a member of every object has none unless it is given one', async () => {
    const named = strict({ ...JSON_SCHEMA, gists: [...JSON_SCHEMA.gists, { gist: 'constructor', writers: ['user'], rules: [] }] });
    const state = await playedTo('request', named);
    expect((await post(state, draft('aconti', 'constructor'), withContracts(named, {}), T0)).refusal).toBeUndefined();
  });

  it('are refused for a gist the schema lacks, for a record, and when they are not Standard Schemas', () => {
    expect(() => withContracts(SCHEMA, { aprove: VERSIONED })).toThrow('The gist "aprove" has no schema, so it takes no contract.');
    expect(() => withContracts(SCHEMA, { value_set: VERSIONED })).toThrow('is a record');
    expect(() => withContracts(SCHEMA, { approve: {} as Contract })).toThrow('is not a Standard Schema');
    expect(SCHEMA.contracts).toBeUndefined();
  });
});
