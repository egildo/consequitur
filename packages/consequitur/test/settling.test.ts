// How far one post goes: it settles whatever the goals and the policy make it do, and it stops at a handle kind whose
// answer does not make the handle equal. Then what a draft may hold: its depth, and the names of its keys.

import { describe, expect, it } from 'vitest';
import { BASE_KIT } from 'consequitur-base-kit';
import { admit, combineKits, dryRun, emptyState, post, readPolicy, readSchema, settle, verifyThread, type HandleDenunciation, type HandleKind, type Json, type LineDraft, type Payload, type Schema, type ThreadState } from '../src/index.ts';
import { MAX_DEPTH } from '../src/util.ts';
import { HEAD, RECORD_GISTS, strict, valuesOf } from './helpers.ts';

const NOW = '2026-12-24T10:00:00.000Z';
const { warning: _warning, ...records } = HEAD.records;
const draft = (gist: string, payload: Payload = {}): LineDraft => ({ gist, writer: 'user::ana', payload });

describe('one post settles the thread', () => {
  /**
   * `goals` goals, each waiting for the record of the count the one before it wrote, and `waits` keys, each left by the
   * policy until the key before it changes. Every outcome turns all the keys over, so each is answered again.
   */
  async function chain(goals: number, waits: number) {
    const keys = Array.from({ length: waits + 1 }, (_, i) => `s${i}`);
    const rules = [...keys.map((key) => ({ rule: 'value', key, from: 's' })), { rule: 'value', key: 'count', from: 'n' }];
    const schema = strict({
      ...HEAD, guards: {}, judged: ['user'], records, laws: [{ law: 'settles', strength: 'refuse' }],
      gists: [...RECORD_GISTS, { gist: 'create', writers: ['user'], rules }, { gist: 'go', writers: ['user'], rules: [] }, { gist: 'plan', writers: ['user'], rules: [{ rule: 'goal' }] }, { gist: 'step', writers: ['goal'], rules }],
    });
    const left = [...keys.slice(1).map((key, i) => ({ leave: { kind: 'value', key }, while: { values: { [keys[i]]: 0 } } })), ...(waits > 0 ? [{ leave: { kind: 'value', key: 'count' }, while: { values: { [keys.at(-1)!]: 0 } } }] : [])];
    const { policy, problems } = readPolicy(left, schema);
    expect(problems).toEqual([]);
    let state = emptyState(schema);
    const send = async (next: LineDraft) => {
      const out = await post(state, next, schema, NOW, { policy });
      expect(out.refusal).toBeUndefined();
      state = out.state;
      return out;
    };
    await send(draft('create', { s: 0, n: 0 }));
    for (let i = 1; i <= goals; i++) {
      const when: Json = i === 1 ? { line: { gist: 'go' } } : { line: { gist: records.value, payload: { key: 'count', value: i - 1 } } };
      await send(draft('plan', { name: `g${i}`, when, then: 'step', with: { s: i % 2, n: i } }));
    }
    const out = await send(draft('go'));
    return { fired: out.reading.goals.filter((g) => g.outcome !== undefined).length, settled: out.reading.settled, again: (await settle(state, schema, NOW, policy)).rounds.length };
  }

  it.each([[1, 0], [6, 0], [2, 3], [6, 6]])('%i goals in a row, %i keys that wait one for another', async (goals, waits) => {
    expect(await chain(goals, waits)).toEqual({ fired: goals, settled: true, again: 0 });
  });
});

describe('a handle kind whose answer does not make the handle equal', () => {
  /** A kind that says what differs from the handle alone, and answers by `next`. */
  const kindOf = (differs: (found: Json) => string[], next: (key: string, found: Json) => Json): HandleKind => ({
    kind: 'odd',
    roles: ['odd'],
    empty: () => 0,
    start: () => null,
    expected: () => 0,
    compare: (_acc, found) => differs(found).map((key): HandleDenunciation => ({ sort: 'handle', kind: 'odd', key, expected: true })),
    answer: (d, found) => ({ handle: next(d.key, found), role: 'odd', payload: { key: d.key } }),
    diff: () => [],
  });
  const opened = async (kind: HandleKind) => {
    const schema = strict({
      ...HEAD, guards: {}, judged: ['user'], records: { ...records, odd: 'odd_set' }, laws: [],
      gists: [...RECORD_GISTS, { gist: 'odd_set', writers: ['system'], rules: [] }, { gist: 'create', writers: ['user'], rules: [] }],
    }, combineKits(BASE_KIT, { handles: [kind], rules: [] }));
    const { reading, rounds } = await post(emptyState(schema), draft('create'), schema, NOW);
    return { settled: reading.settled, answered: rounds.map((round) => round.map((d) => d.sort === 'handle' && d.key)) };
  };

  it('is answered once for each part', async () => {
    expect(await opened(kindOf(() => ['same'], (_key, found) => found))).toEqual({ settled: false, answered: [['same']] });
  });

  it('nor does it run for ever by naming a new part each time', async () => {
    expect(await opened(kindOf((found) => [`part-${String(found)}`], (_key, found) => Number(found) + 1))).toEqual({ settled: false, answered: [['part-0']] });
  });

  it('settles when each answer does its work', async () => {
    expect(await opened(kindOf((found) => (found === 0 ? ['a'] : []), () => 1))).toEqual({ settled: true, answered: [['a']] });
  });
});

const SCHEMA: Schema = strict({
  ...HEAD, guards: {}, judged: ['user'], records, laws: [],
  gists: [
    ...RECORD_GISTS,
    { gist: 'create', writers: ['user'], rules: [] },
    { gist: 'fill', writers: ['user'], rules: [{ rule: 'value', keyFrom: 'key', from: 'value' }] },
    { gist: 'copy', writers: ['user'], rules: [{ rule: 'value', key: 'copy', from: 'v' }] },
    { gist: 'set_goal', writers: ['user'], rules: [{ rule: 'goal' }] },
    { gist: 'notice', writers: ['goal'], rules: [] },
    // a gist whose `when` reads the draft, which is asked before anything else of its payload
    { gist: 'asking', writers: ['user'], rules: [], when: { has: { $draft: 'v' } } },
  ],
});
const opened = async (): Promise<ThreadState> => (await post(emptyState(SCHEMA), draft('create'), SCHEMA, NOW)).state;

describe('the depth', () => {
  /** `times` lists around a value. */
  const deep = (times: number, value: Json = 'x'): Json => { for (let i = 0; i < times; i++) value = [value]; return value; };
  const not = (times: number): Json => { let when: Json = { line: { gist: 'fill' } }; for (let i = 0; i < times; i++) when = { not: when }; return when; };

  it.each([MAX_DEPTH, 3000, 6000])('of a payload has a limit: %i lists inside it are refused, not thrown', async (times) => {
    const { lines } = await opened();
    for (const next of [draft('fill', { key: 'k', value: deep(times) }), draft('asking', { v: deep(times) }), draft('set_goal', { name: 'g', when: not(times), then: 'notice' })]) {
      expect(admit(lines, next, SCHEMA)).toMatchObject({ code: 'invalid-payload' });
    }
  });

  it('at the limit is taken, read and verified', async () => {
    const next = draft('fill', { key: 'k', value: deep(MAX_DEPTH - 1) });
    const out = await post(await opened(), next, SCHEMA, NOW);
    expect(out.refusal).toBeUndefined();
    expect(out.reading.settled).toBe(true);
    expect((await verifyThread(out.state.lines, { schema: SCHEMA, handles: out.state.handles })).findings).toEqual([]);
    expect(admit(out.state.lines, draft('fill', { key: 'k', value: deep(MAX_DEPTH) }), SCHEMA)?.detail).toContain(`nested more than ${MAX_DEPTH} deep`);
  });

  it('of a schema and of a policy has the same one, which a circular one meets too', () => {
    const { kit: _kit, ...json } = SCHEMA;
    const said = expect.stringContaining(`nested more than ${MAX_DEPTH} deep`);
    const circular: Record<string, unknown> = { ...json };
    circular.guards = { a: circular };
    expect(readSchema({ ...json, guards: { a: not(5000) } }, BASE_KIT).problems).toEqual([said]);
    expect(readSchema(circular, BASE_KIT).problems).toEqual([said]);
    expect(readPolicy([{ leave: {}, while: { values: { a: deep(5000) } } }], SCHEMA).problems).toEqual([said]);
  });
});

describe('what comes from outside', () => {
  const deep = JSON.parse(`${'['.repeat(20_000)}${']'.repeat(20_000)}`) as Json;

  it('may name its gist with anything: it is refused, not thrown', async () => {
    const { lines } = await opened();
    for (const gist of [undefined, 1, { toString: 1, valueOf: 1 }, deep]) expect(admit(lines, { ...draft('fill'), gist: gist as string }, SCHEMA)?.code).toBe('unknown-gist');
  });

  it('may be a review of any depth, and a line of any depth', async () => {
    const state = await opened();
    expect((await post(state, draft('fill', { key: 'k', value: 1 }), SCHEMA, NOW, { reviewed: deep as never })).refusal?.code).toBe('stale-review');
    const { findings } = await verifyThread([{ ...state.lines[0], payload: { a: deep } }]);
    expect(findings).toEqual([{ at: 'envelope', index: 0, why: expect.stringContaining('deep') }]);
  });

  it('a value read in place of a reference may go as deep again, and its review and its record still hold', async () => {
    const nested = (times: number, value: Json): Json => { for (let i = 0; i < times; i++) value = [value]; return value; };
    const { state } = await post(await opened(), draft('fill', { key: 'k', value: nested(MAX_DEPTH - 1, 'x') }), SCHEMA, NOW);
    const next = draft('copy', { v: nested(MAX_DEPTH - 2, { $value: 'k' }) });
    const { review } = await dryRun(state, next, SCHEMA, NOW);
    const out = await post(state, next, SCHEMA, NOW, { reviewed: review });
    expect(out.refusal).toBeUndefined();
    expect((await verifyThread(out.state.lines, { schema: SCHEMA, handles: out.state.handles })).findings).toEqual([]);
  });

  it('a schema holds only what a line could hold', () => {
    const { kit: _kit, ...json } = SCHEMA;
    const gists = [...json.gists, { gist: 'odd', writers: ['user'], rules: [{ rule: 'value', key: 'z', value: '\ud800' }] }];
    expect(readSchema({ ...json, gists }, BASE_KIT).problems).toEqual([expect.stringContaining('not well-formed Unicode')]);
  });
});

describe('guards that name guards', () => {
  const { kit: _kit, ...json } = SCHEMA;
  const read = (count: number, body: (below: string) => unknown) =>
    readSchema({ ...json, guards: Object.fromEntries(Array.from({ length: count }, (_, i) => [`g${count - i}`, i === count - 1 ? { has: { $value: 'k' } } : body(`g${count - i - 1}`)])) }, BASE_KIT).problems;

  it('nest: a long chain is refused, and does not throw or take long', () => {
    expect(read(40, (guard) => ({ not: { guard } }))).toEqual([]);
    expect(read(5000, (guard) => ({ guard }))).toContainEqual(expect.stringContaining('guard "g5000": with the guards it names'));
  });

  it('multiply: one named twice at each step is refused before it doubles past a limit', () => {
    const twice = (guard: string) => ({ all: [{ guard }, { guard }] });
    expect(read(6, twice)).toEqual([]);
    expect(read(30, twice)).toContainEqual(expect.stringContaining('guard "g30": with the guards it names'));
  });

  it('a circle is still named as one', () => {
    expect(readSchema({ ...json, guards: { a: { guard: 'b' }, b: { not: { guard: 'a' } } } }, BASE_KIT).problems.join(' ')).toMatch(/itself|cycle/);
  });
});

it('a key named `__proto__` is a key like any other', async () => {
  // from text, as a request brings it: a literal would set the prototype
  const named = (json: string) => JSON.parse(json) as Payload;
  let out = await post(await opened(), draft('fill', named('{"key":"__proto__","value":{"a":1}}')), SCHEMA, NOW);
  expect(out.reading.settled).toBe(true);
  expect(JSON.stringify(valuesOf(out.state.handles))).toBe('{"__proto__":{"a":1}}');
  // read through a reference, and in a payload that holds such a key itself
  out = await post(out.state, draft('copy', named('{"v":{"__proto__":{"$value":"__proto__"}}}')), SCHEMA, NOW);
  expect(out.reading.settled).toBe(true);
  expect(JSON.stringify(valuesOf(out.state.handles).copy)).toBe('{"__proto__":{"a":1}}');
});
