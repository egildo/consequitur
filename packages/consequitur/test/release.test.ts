// The release, the workflow the decision «a denunciation names who answers it» was born from: one thread
// per package across its releases. The case (`cases/release/`) is read from its files; each scenario is
// played step by step, and the reading after each step says whether `system` is expected to write
// `published`, with the thread settled throughout. Version 2 (`cases/release-2/`) is told apart from version 1 at the
// end: what version 1 lets through, and what version 2 does about it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answer, consequitur, emptyState, post, readSchema, withContracts, type Condition, type Contract, type Denunciation, type GistSchema, type Json, type LineDraft, type Reading, type Refusal, type Schema, type ThreadState } from '../src/index.ts';
import { BASE_KIT } from 'consequitur-base-kit';
import { playScenario, readScenarios } from 'consequitur-scenarios';
import { strict, valuesOf } from './helpers.ts';

const NOW = '2026-10-20T10:00:00.000Z';
const casePath = (file: string, name = 'release') => join(import.meta.dirname, '..', '..', '..', 'cases', name, file);

const SCHEMA_JSON = JSON.parse(readFileSync(casePath('schema.json'), 'utf8')) as { gists: GistSchema[] };
const SCHEMA: Schema = strict(SCHEMA_JSON);
const SCENARIOS = new Map(readScenarios(readFileSync(casePath('scenarios.json'), 'utf8')).map((s) => [s.id, s]));
const SCHEMA_2 = strict(JSON.parse(readFileSync(casePath('schema.json', 'release-2'), 'utf8')));
/** Version 1's scenarios on version 2. One step is refused there for another reason: no `when` asks for the current tag, and the law refuses the target. */
const SCENARIOS_1_ON_2 = new Map(
  [...SCENARIOS].map(([id, s]) => [id, { ...s, steps: s.steps.map((step) => (step.label === 'retracted-unpublished' ? { ...step, refused: 'law' as const } : step)) }]),
);
const SCENARIOS_2 = new Map(readScenarios(readFileSync(casePath('scenarios.json', 'release-2'), 'utf8')).map((s) => [s.id, s]));

const PUBLISHED: Denunciation = { sort: 'line', gist: 'published', kin: 'system' };

/** Plays a scenario, and keeps the reading after each step, by the step's label. */
async function play(id: string, schema: Schema = SCHEMA, scenarios = SCENARIOS) {
  let state: ThreadState = emptyState(schema);
  const send = async (draft: LineDraft, confirmed: boolean): Promise<Refusal | undefined> => {
    const out = await post(state, draft, schema, NOW, { confirmed });
    if (out.refusal) return out.refusal;
    state = out.state;
    return undefined;
  };
  const readings: Array<[string, Reading, ThreadState]> = [];
  const played = await playScenario(scenarios.get(id)!.steps, { lines: () => state.lines, send }, {
    after: ({ step }) => void readings.push([step.label!, consequitur(state.lines, state.handles, schema), state]),
  });
  expect(played.failed, played.failed?.why).toBeUndefined();
  return { readings, state, refused: played.refused.map((r) => [r.step.label, r.refusal.code]) };
}

/**
 * Each step's label, with whether the publication is expected after it; and, at every step, that the
 * thread is settled, that `answer` leaves the expected line, and that the denunciations are that line
 * alone, last since it is the only one, or none.
 */
function expected(readings: Array<[string, Reading, ThreadState]>): Array<[string, boolean]> {
  return readings.map(([label, reading, state]) => {
    const owed = reading.denunciations.length > 0;
    expect(reading.denunciations, label).toEqual(owed ? [PUBLISHED] : []);
    expect(reading.settled, label).toBe(true);
    expect(answer(reading, state.handles), label).toEqual([]);
    return [label, owed];
  });
}

describe('the release: the schema', () => {
  it('is read by the base kit with no problem, and says its own words', () => {
    const { schema, problems } = readSchema(SCHEMA_JSON, BASE_KIT);
    expect(problems).toEqual([]);
    expect(schema).toMatchObject({ name: 'release', version: 1, opening: 'opened', sets: ['approvers'], judged: ['user'] });
    expect(schema.gists.filter((g) => g.expect).map((g) => [g.gist, g.expect!.kin])).toEqual([['published', 'system']]);
  });
});

describe('the release: the publication it expects', () => {
  it('«two releases»: expected from each approval until its publication, and from nothing else', async () => {
    const run = await play('two-releases');
    expect(expected(run.readings)).toEqual([
      ['open', false],
      ['tag-r1', false],
      ['build-r1', false],
      // the law `settles` does not refuse the approval that makes the publication expected
      ['approve-r1', true],
      ['publish-r1', false],
      // a new tag, then its build, leave the approved tag the published one
      ['tag-r2', false],
      ['build-r2', false],
      ['approve-r2', true],
      ['publish-r2', false],
    ]);
    expect(valuesOf(run.state.handles)).toEqual({ tag: 'R2.0', built: 'R2.0', approved: 'R2.0', published: 'R2.0', history: ['R1.0', 'R2.0'] });
  });

  it('«failed and retried»: the failure is a line, and the publication stands expected until the retry', async () => {
    const run = await play('failed-and-retried');
    expect(expected(run.readings)).toEqual([
      ['open', false],
      ['tag-r1', false],
      ['build-r1', false],
      ['approve-r1', true],
      ['failed-r1', true],
      ['publish-r1', false],
    ]);
    expect(run.state.lines.filter((l) => l.gist === 'publish_failed').map((l) => l.payload)).toEqual([{ tag: 'R1.0', why: 'the registry did not answer' }]);
  });

  it('«retracted»: what is out is R1.0 again, and R2.0, still approved, is not expected again', async () => {
    const run = await play('retracted');
    expect(expected(run.readings).slice(-3)).toEqual([
      ['approve-r2', true],
      ['publish-r2', false],
      ['retract-r2', false],
    ]);
    expect(valuesOf(run.state.handles)).toEqual({ tag: 'R2.0', built: 'R2.0', approved: 'R2.0', published: 'R1.0', history: ['R1.0'] });
  });

  it('«retracted»: without the condition\'s third child, the retraction would bring the expectation back for R2.0', async () => {
    const trap = strict({
      ...SCHEMA_JSON,
      gists: SCHEMA_JSON.gists.map((g) => {
        if (!g.expect) return g;
        const { all } = g.expect.while as { all: Condition[] };
        return { ...g, expect: { ...g.expect, while: { all: all.slice(0, 2) } } };
      }),
    });
    const [label, reading] = (await play('retracted', trap)).readings.at(-1)!;
    expect(label).toBe('retract-r2');
    expect(reading.denunciations).toEqual([PUBLISHED]);
  });

  it('«refused»: the five refusals, each `not-now`, and the publication still expected through the refused one', async () => {
    const run = await play('refused');
    expect(run.refused).toEqual([
      ['approved-unbuilt', 'not-now'],
      ['published-unapproved', 'not-now'],
      ['approved-by-other', 'not-now'],
      ['published-by-other', 'not-now'],
      ['retracted-unpublished', 'not-now'],
    ]);
    expect(expected(run.readings)).toEqual([
      ['open', false],
      ['tag-r1', false],
      ['approved-unbuilt', false],
      ['build-r1', false],
      ['published-unapproved', false],
      ['approved-by-other', false],
      ['approve-r1', true],
      ['published-by-other', true],
      ['publish-r1', false],
      ['retracted-unpublished', false],
    ]);
  });
});

/** Every line that states a tag states it outright: a reference would change its meaning with the thread. */
const TAG_OUTRIGHT: Contract = {
  '~standard': {
    version: 1,
    vendor: 'release',
    validate: (value) => (typeof (value as { tag?: unknown }).tag === 'string' ? { value } : { issues: [{ message: 'must be a string, not a reference', path: ['tag'] }] }),
  },
};
const CONTRACTED_2 = withContracts(SCHEMA_2, Object.fromEntries(['tagged', 'built', 'approved', 'published', 'publish_failed', 'retracted'].map((gist) => [gist, TAG_OUTRIGHT])));

describe('the release: a retraction and its target', () => {
  /** Both releases are out; the retraction states `tag` and points at the publication of `release`. */
  async function retract(schema: Schema, tag: Json, release: 'R1.0' | 'R2.0') {
    const { state } = await play('two-releases', schema);
    const target = state.lines.find((l) => l.gist === 'published' && l.payload.tag === release)!.id;
    return { target, before: state, out: await post(state, { gist: 'retracted', writer: 'user::lbianchi', payload: { tag, target } }, schema, NOW) };
  }
  const REFERENCE = { $value: 'published' };

  it('version 1 takes the retraction of R2.0 that points at R1.0: R1.0 is withdrawn, and R2.0 is still out', async () => {
    const { out } = await retract(SCHEMA, 'R2.0', 'R1.0');
    expect(out.refusal).toBeUndefined();
    expect(valuesOf(out.state.handles)).toMatchObject({ published: 'R2.0', history: ['R2.0'] });
  });

  it.each<[string, Json]>([['outright', 'R2.0'], ['by reference', REFERENCE]])('version 2 refuses it and adds nothing, and takes the one that points at R2.0, the tag stated %s', async (_, tag) => {
    const wrong = await retract(SCHEMA_2, tag, 'R1.0');
    expect(wrong.out.refusal).toMatchObject({ code: 'law', detail: 'The line would break: matches-target.' });
    expect(wrong.out.refusal!.verdicts).toEqual([
      { law: 'matches-target', strength: 'refuse', detail: `The key "tag" is "R2.0" in the line and "R1.0" in its target, the "published" line "${wrong.target}".` },
    ]);
    expect(wrong.out.added).toEqual([]);
    expect(wrong.out.state).toEqual(wrong.before);

    const right = await retract(SCHEMA_2, tag, 'R2.0');
    expect(right.out.refusal).toBeUndefined();
    expect(valuesOf(right.out.state.handles)).toMatchObject({ published: 'R1.0', history: ['R1.0'] });
  });

  it('the law leaves alone a line that does not state the key, and is broken when the target does not', async () => {
    const only = (gists: GistSchema[], from: string) =>
      strict({ ...SCHEMA_JSON, gists: SCHEMA_JSON.gists.map((g) => gists.find((o) => o.gist === g.gist) ?? g), laws: [{ law: 'matches-target', from, strength: 'refuse' }] });
    const retracted = { ...SCHEMA_JSON.gists.find((g) => g.gist === 'retracted')! };
    delete retracted.when;
    const sent = async (from: string, payload: Record<string, Json>) => {
      const schema = only([retracted], from);
      const { state } = await play('two-releases', schema);
      const target = state.lines.find((l) => l.gist === 'published')!.id;
      return (await post(state, { gist: 'retracted', writer: 'user::lbianchi', payload: { ...payload, target } }, schema, NOW)).refusal;
    };
    expect(await sent('tag', {})).toBeUndefined();
    expect((await sent('why', { why: 'broken' }))?.verdicts?.[0].detail).toMatch(/^The key "why" is "broken" in the line and not stated in its target/);
    expect((await sent('tag', { tag: { $value: 'nothing' } }))?.verdicts?.[0].detail).toMatch(/^The key "tag" is not stated in the line and "R1.0" in its target/);
  });
});

describe('the release, version 2', () => {
  it.each([...SCENARIOS.keys()])('plays «%s» of version 1 to the same lines and readings, and refuses the same steps', async (id) => {
    const [one, two] = [await play(id), await play(id, CONTRACTED_2, SCENARIOS_1_ON_2)];
    const said = (run: Awaited<ReturnType<typeof play>>) => run.state.lines.map(({ gist, writer }) => [gist, writer]);
    expect(said(two)).toEqual(said(one));
    expect(expected(two.readings)).toEqual(expected(one.readings));
    expect(two.refused).toEqual(one.refused.map(([label, code]) => [label, label === 'retracted-unpublished' ? 'law' : code]));
    expect(two.state.handles).toEqual(one.state.handles);
  });

  it('«wrong target»: refused by the law, and the publications stand until the right one is named', async () => {
    const run = await play('wrong-target', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['retract-r2-wrong', 'law']]);
    expect(valuesOf(run.state.handles)).toMatchObject({ published: 'R1.0', history: ['R1.0'] });
  });

  it('«published once»: refused at once and after the retraction, and not expected again', async () => {
    const run = await play('published-once', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['publish-r2-twice', 'not-now'], ['publish-r2-again', 'not-now']]);
    expect(expected(run.readings).slice(-4).map(([, owed]) => owed)).toEqual([false, false, false, false]);
  });

  it('«approved again»: the publication that would be refused is not expected, or it would be owed for ever', async () => {
    const run = await play('approved-again', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['publish-r1-again', 'not-now']]);
    expect(expected(run.readings).slice(-2)).toEqual([['approve-r1-again', false], ['publish-r1-again', false]]);
    expect(valuesOf(run.state.handles)).toMatchObject({ approved: 'R1.0', published: 'R2.0' });
  });

  it('«older retracted»: R1.0 is withdrawn while R2.0 stays out, once, and is not expected again', async () => {
    const run = await play('older-retracted', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['retract-r1-twice', 'not-revocable']]);
    expect(expected(run.readings).slice(-2)).toEqual([['retract-r1', false], ['retract-r1-twice', false]]);
    expect(valuesOf(run.state.handles)).toMatchObject({ approved: 'R2.0', published: 'R2.0', history: ['R2.0'] });
  });

  it('a retraction that states no tag is refused, with the contract and without it', async () => {
    const sent = async (schema: Schema) => {
      const { state } = await play('two-releases', schema);
      const target = state.lines.find((l) => l.gist === 'published')!.id;
      return (await post(state, { gist: 'retracted', writer: 'user::lbianchi', payload: { target } }, schema, NOW)).refusal?.code;
    };
    expect(await sent(SCHEMA_2)).toBe('not-now');
    expect(await sent(CONTRACTED_2)).toBeDefined();
  });

  it('«approval waits»: R2.0 is approved once R1.0 is recorded, and neither publication is lost', async () => {
    const run = await play('approval-waits', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['approve-r2-early', 'not-now']]);
    expect(expected(run.readings).slice(-6)).toEqual([
      ['tag-r2', true],
      ['build-r2', true],
      ['approve-r2-early', true],
      ['publish-r1-late', false],
      ['approve-r2', true],
      ['publish-r2', false],
    ]);
    expect(valuesOf(run.state.handles)).toMatchObject({ published: 'R2.0', history: ['R1.0', 'R2.0'] });
  });

  it('«approved after failure»: a recorded failure lets the next approval through, and R1.0 can no longer be recorded', async () => {
    const run = await play('approved-after-failure', CONTRACTED_2, SCENARIOS_2);
    expect(run.refused).toEqual([['publish-r1-late', 'not-now']]);
    expect(valuesOf(run.state.handles)).toMatchObject({ published: 'R2.0', history: ['R2.0'] });
  });

  it('a version 1 thread is not read by version 2', async () => {
    const { state } = await play('two-releases');
    await expect(post(state, { gist: 'tagged', writer: 'system::git', payload: { tag: 'R3.0' } }, SCHEMA_2, NOW)).rejects.toThrow('The thread is declared for the schema "release" version 1, and is read by the schema "release" version 2.');
  });
});

describe('the release, version 2: a tag is stated outright', () => {
  const draft = (gist: string, writer: LineDraft['writer'], tag: Json, more = {}): LineDraft => ({ gist, writer, payload: { tag, ...more } });
  /** R1.0 is built and its approval says «the tag that was built»; then R2.0 is tagged and built, and nobody approves it. */
  async function approvedByReference(schema: Schema) {
    let state = (await play('two-releases', schema)).readings.find(([label]) => label === 'build-r1')![2];
    const out = await post(state, draft('approved', 'user::lbianchi', { $value: 'built' }), schema, NOW);
    if (out.refusal) return { refusal: out.refusal };
    state = out.state;
    for (const next of [draft('published', 'system::tabularium', 'R1.0'), draft('tagged', 'system::git', 'R2.0'), draft('built', 'system::mac', 'R2.0', { outputs: {} })]) {
      const sent = await post(state, next, schema, NOW);
      expect(sent.refusal).toBeUndefined();
      state = sent.state;
    }
    return { approved: valuesOf(state.handles).approved };
  }

  it('without the contract, an approval by reference approves whatever is built next', async () => {
    expect(await approvedByReference(SCHEMA_2)).toEqual({ approved: 'R2.0' });
  });

  it('the contract refuses it', async () => {
    expect(await approvedByReference(CONTRACTED_2)).toEqual({
      refusal: expect.objectContaining({ code: 'invalid-payload', detail: 'The payload breaks its contract (tag: must be a string, not a reference) in a "approved" line.' }),
    });
  });

  it('without the contract, a retraction by reference leaves the retracted release owed again; the contract refuses it', async () => {
    const sent = async (schema: Schema) => {
      const { state } = await play('two-releases', schema);
      const target = state.lines.findLast((l) => l.gist === 'published')!.id;
      return post(state, draft('retracted', 'user::lbianchi', { $value: 'published' }, { target }), schema, NOW);
    };
    expect((await sent(SCHEMA_2)).reading!.denunciations).toEqual([PUBLISHED]);
    expect((await sent(CONTRACTED_2)).refusal?.code).toBe('invalid-payload');
  });

  it('a publication by reference is refused too', async () => {
    const state = (await play('two-releases', CONTRACTED_2)).readings.find(([label]) => label === 'approve-r1')![2];
    expect((await post(state, draft('published', 'system::tabularium', { $value: 'approved' }), CONTRACTED_2, NOW)).refusal?.code).toBe('invalid-payload');
  });
});
