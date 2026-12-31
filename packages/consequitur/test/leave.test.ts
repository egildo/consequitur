// The `leave` rule with a `from`: somebody records another person's answer, and the person named leaves the set, not
// the line's writer (#9). Marta asks Anna and Bruno, Anna answers by mail, and Marta writes the line that says so.

import { describe, expect, it } from 'vitest';
import { admit, consequitur, dryRun, emptyState, post, stamp, type EventLine, type LineDraft, type Payload, type Schema, type ThreadState, type Writer } from '../src/index.ts';
import { membersOf, strict, valuesOf } from './helpers.ts';

const NOW = '2026-12-31T10:00:00.000Z';

const JSON_SCHEMA = {
  opening: 'open',
  authority: 'system::host',
  sets: ['waiting', 'team'],
  records: { value: 'value_set', join: 'joined', leave: 'left' },
  judged: ['user'],
  guards: {},
  gists: [
    ...['value_set', 'joined', 'left'].map((gist) => ({ gist, writers: ['system'], rules: [] })),
    { gist: 'open', writers: ['user'], rules: [{ rule: 'join', set: 'waiting', from: 'people' }] },
    { gist: 'ask', writers: ['user'], rules: [{ rule: 'join', set: 'waiting', from: 'people', required: true }] },
    { gist: 'enrol', writers: ['user'], rules: [{ rule: 'join', set: 'team', from: 'people' }] },
    // only marta may record an answer, whoever gave it
    {
      gist: 'yes',
      writers: ['user'],
      rules: [{ rule: 'leave', set: 'waiting', from: 'of', required: true }, { rule: 'collect-writer', key: 'recorders' }],
      when: { is: { $writer: 'id' }, values: ['marta'] },
    },
    { gist: 'yes_revoke', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['yes'] }] },
    { gist: 'note', writers: ['user'], rules: [{ rule: 'leave', set: 'waiting', from: 'of' }] },
    { gist: 'quit', writers: ['user'], rules: [{ rule: 'leave', set: 'waiting' }] },
    { gist: 'fill', writers: ['user'], rules: [{ rule: 'value', keyFrom: 'key', from: 'value' }] },
    { gist: 'fill_revoke', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['fill'] }] },
  ],
  laws: [] as unknown[],
};
const SCHEMA: Schema = strict(JSON_SCHEMA);

const by = (writer: Writer, gist: string, payload: Payload = {}): LineDraft => ({ gist, writer, payload });
const marta = (gist: string, payload: Payload = {}): LineDraft => by('user::marta', gist, payload);
const ask = (...people: string[]): LineDraft => marta('ask', { people });
const yes = (of: Payload[string]): LineDraft => marta('yes', { of });
const fill = (key: string, value: Payload[string]): LineDraft => marta('fill', { key, value });
const ref = (key: string) => ({ $value: key });

/** Posts each draft in turn, on a thread already open or on a new one, and fails the test on a refusal. */
async function played(drafts: LineDraft[], start?: ThreadState): Promise<ThreadState> {
  let state = start ?? emptyState(SCHEMA);
  for (const next of start ? drafts : [marta('open'), ...drafts]) {
    const out = await post(state, next, SCHEMA, NOW);
    expect(out.refusal, `${next.gist} ${JSON.stringify(next.payload)}`).toBeUndefined();
    state = out.state;
  }
  return state;
}

const waiting = (state: ThreadState): string[] => membersOf(state.handles, 'waiting');
const lineOf = (state: ThreadState, gist: string): EventLine => state.lines.find((l) => l.gist === gist)!;

describe('an answer recorded by somebody else', () => {
  it('takes out the person who answered, and the others still wait', async () => {
    expect(waiting(await played([ask('anna', 'bruno'), yes('anna')]))).toEqual(['bruno']);
  });

  it('leaves its writer in the set, when the writer is waited for too', async () => {
    expect(waiting(await played([ask('anna', 'bruno', 'marta'), yes('anna')]))).toEqual(['bruno', 'marta']);
  });

  it('takes out its writer when the writer is the one named', async () => {
    expect(waiting(await played([ask('anna', 'marta'), yes('marta')]))).toEqual(['anna']);
  });

  it('waits again for a person a later line asks', async () => {
    expect(waiting(await played([ask('anna', 'bruno'), yes('anna'), ask('anna')]))).toEqual(['anna', 'bruno']);
  });
});

describe('who leaves', () => {
  const asked = [ask('anna', 'bruno', 'marta')];

  it('without a from, is the writer alone, whatever the payload holds', async () => {
    expect(waiting(await played([...asked, marta('quit', { of: 'anna' })]))).toEqual(['anna', 'bruno']);
  });

  it.each<[string, LineDraft, string[]]>([
    ['somebody named', yes('anna'), ['marta']],
    ['the writer', marta('quit'), ['anna']],
  ])('stays in the sets the binding does not name: %s', async (_, draft, left) => {
    const state = await played([ask('anna', 'marta'), marta('enrol', { people: ['anna', 'marta'] }), draft]);
    expect(waiting(state)).toEqual(left);
    expect(membersOf(state.handles, 'team')).toEqual(['anna', 'marta']);
  });

  it.each<[string, Payload, string[]]>([
    ['every name of a list', { of: ['anna', 'bruno'] }, ['marta']],
    ['a name once, when the list repeats it', { of: ['anna', 'anna'] }, ['bruno', 'marta']],
    ['nobody else, when a name is not in the set', { of: ['zed', 'anna'] }, ['bruno', 'marta']],
    ['nobody, when the list is empty', { of: [] }, ['anna', 'bruno', 'marta']],
    ['nobody, when the key is optional and left out', {}, ['anna', 'bruno', 'marta']],
  ])('is %s', async (_, payload, left) => {
    const before = await played(asked);
    const after = await played([marta('note', payload)], before);
    expect(waiting(after)).toEqual(left);
    // one record for each person who left, and none for a name that changed nothing
    expect(after.lines.filter((l) => l.gist === 'left')).toHaveLength(3 - left.length);
  });

  it.each<[string, Payload]>([
    ['a number', { of: 7 }],
    ['a mixed list', { of: ['anna', 7] }],
    ['a nested list', { of: [['anna']] }],
    ['null', { of: null }],
    ['no key, though it is required', {}],
  ])('is nobody, in a stored line whose payload holds %s', async (_, payload) => {
    const state = await played(asked);
    const line = await stamp(marta('yes', payload), state.lines, NOW);
    expect(membersOf(consequitur([...state.lines, line], state.handles, SCHEMA).expected, 'waiting')).toEqual(['anna', 'bruno', 'marta']);
  });
});

describe('a draft', () => {
  const shape = 'The key "of" must hold a string or a list of strings';

  it.each<[string, Payload, string]>([
    ['without the key it requires', {}, 'The key "of" is required'],
    ['with a number', { of: 7 }, shape],
    ['with a mixed list', { of: ['anna', 7] }, shape],
    ['with a nested list', { of: [['anna']] }, shape],
    ['with null', { of: null }, shape],
    ['with a reference to a number', { of: ref('count') }, shape],
  ])('%s is refused, and the thread stays as it was', async (_, payload, detail) => {
    const state = await played([ask('anna', 'bruno'), fill('count', 7)]);
    const out = await post(state, marta('yes', payload), SCHEMA, NOW);
    expect(out.refusal?.code).toBe('invalid-payload');
    expect(out.refusal?.detail).toContain(detail);
    expect(out.added).toEqual([]);
    expect(out.state).toBe(state);
  });

  it('may leave out a key that is optional, but not put a number there', async () => {
    const { lines } = await played([ask('anna')]);
    expect(admit(lines, marta('note'), SCHEMA)).toBeUndefined();
    expect(admit(lines, marta('note', { of: 7 }), SCHEMA)?.detail).toContain(shape);
  });

  it('is refused from a kin the gist does not list, and from a writer its when does not admit', async () => {
    const { lines } = await played([ask('anna', 'bruno')]);
    expect(admit(lines, by('guest::marta', 'yes', { of: 'anna' }), SCHEMA)?.code).toBe('writer-not-allowed');
    // bruno may not say that anna answered
    expect(admit(lines, by('user::bruno', 'yes', { of: 'anna' }), SCHEMA)?.code).toBe('not-now');
  });
});

describe('a reference to who answered', () => {
  it('removes nobody while no line states it, then the person a fill names, who is back when the fill is revoked', async () => {
    const hole = await played([ask('anna', 'bruno', 'marta'), yes(ref('who'))]);
    expect(waiting(hole)).toEqual(['anna', 'bruno', 'marta']);
    expect(consequitur(hole.lines, hole.handles, SCHEMA).holes).toEqual([{ key: 'who', lines: [lineOf(hole, 'yes').id] }]);

    const filled = await played([fill('who', 'anna')], hole);
    expect(waiting(filled)).toEqual(['bruno', 'marta']);

    const revoked = await played([marta('fill_revoke', { target: lineOf(filled, 'fill').id })], filled);
    expect(waiting(revoked)).toEqual(['anna', 'bruno', 'marta']);
  });

  it('may stand in a list, where the names beside it leave at once', async () => {
    const hole = await played([ask('anna', 'bruno', 'carla'), yes(['anna', ref('second')])]);
    expect(waiting(hole)).toEqual(['bruno', 'carla']);
    expect(waiting(await played([fill('second', 'bruno')], hole))).toEqual(['carla']);
  });

  it('acts at the place of its own line: a person asked again before the fill still waits', async () => {
    const again = await played([ask('anna', 'bruno'), yes(ref('who')), ask('anna'), fill('who', 'anna')]);
    expect(waiting(again)).toEqual(['anna', 'bruno']);
  });
});

describe('a reviewed answer', () => {
  it('names marta as the writer and anna as the one who left, and anna is back when it is revoked', async () => {
    const state = await played([ask('anna', 'bruno', 'marta')]);
    const { review } = await dryRun(state, yes('anna'), SCHEMA, NOW);
    expect(review!.actions).toEqual([
      { gist: 'yes', writer: 'user::marta', payload: { of: 'anna' } },
      { gist: 'value_set', writer: 'system::host', payload: { key: 'recorders', value: ['marta'] } },
      { gist: 'left', writer: 'system::host', payload: { set: 'waiting', member: 'anna' } },
    ]);
    expect(review!.changes.filter((c) => (c as { kind: string }).kind === 'set')).toEqual([{ kind: 'set', key: 'waiting', member: 'anna', change: 'leave' }]);

    const out = await post(state, yes('anna'), SCHEMA, NOW, { reviewed: review });
    expect(out.refusal).toBeUndefined();
    expect(out.added.map(({ gist, writer, payload }) => ({ gist, writer, payload }))).toEqual(review!.actions);
    expect(waiting(out.state)).toEqual(['bruno', 'marta']);
    expect(valuesOf(out.state.handles).recorders).toEqual(['marta']);

    const revoked = await played([marta('yes_revoke', { target: lineOf(out.state, 'yes').id })], out.state);
    expect(waiting(revoked)).toEqual(['anna', 'bruno', 'marta']);
    // the line that asked her is again the one she waits on
    expect(revoked.lines.at(-1)).toMatchObject({ gist: 'joined', payload: { set: 'waiting', member: 'anna', line: lineOf(state, 'ask').id } });
  });

  it('is refused by keeps-set when it takes out the last person', async () => {
    const schema = strict({ ...JSON_SCHEMA, laws: [{ law: 'keeps-set', set: 'waiting', strength: 'refuse' }] });
    const { state } = await post(emptyState(schema), marta('open', { people: ['anna'] }), schema, NOW);
    expect(waiting(state)).toEqual(['anna']);
    const out = await post(state, yes('anna'), schema, NOW);
    expect(out.refusal).toMatchObject({ code: 'law', verdicts: [{ law: 'keeps-set', set: 'waiting' }] });
    expect(out.state).toBe(state);
  });
});
