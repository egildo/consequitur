// What a reference reads, use by use, and what a missing value does: the table in `docs/reference/conditions.md`.

import { describe, expect, it } from 'vitest';
import { BASE_KIT } from 'consequitur-base-kit';
import { admit, combineKits, consequitur, emptyState, holesOf, post, readPolicy, readSchema, type Condition, type Json, type LineDraft, type Payload, type RuleKind, type Schema, type ThreadState, type ValueAcc } from '../src/index.ts';
import { HEAD, RECORD_GISTS, membersOf, strict, valuesOf } from './helpers.ts';

const NOW = '2026-12-24T10:00:00.000Z';

/** A rule from outside the base kit: it states a default when the payload has no owner, so it notices a key left out. */
const ownerRule: RuleKind = {
  rule: 'owner',
  handles: ['value'],
  read: (binding) => ({ ...binding, rule: 'owner' }),
  admit: () => undefined,
  expect(_binding, line, acc) {
    (acc('value') as ValueAcc).set('owner', { value: line.payload.owner ?? 'nobody', line: line.id, collected: false });
  },
};
const KIT = combineKits(BASE_KIT, { handles: [], rules: [ownerRule] });

const { warning: _warning, ...records } = HEAD.records;
const ref = (key: string) => ({ $value: key });
const probe = (gist: string, when: Condition) => ({ gist, writers: ['user'], rules: [], when });
const sameV: Condition = { is: { $draft: 'v' }, values: [ref('v')] };

const GISTS = [
  { gist: 'create', writers: ['user'], rules: [{ rule: 'value', key: 'name', from: 'name' }, { rule: 'join', set: 'assignees', from: 'assignTo' }] },
  { gist: 'memo', writers: ['user'], rules: [{ rule: 'join', set: 'assignees', from: 'assignTo' }] },
  { gist: 'leave', writers: ['user'], rules: [{ rule: 'leave', set: 'assignees' }] },
  { gist: 'fill', writers: ['user'], rules: [{ rule: 'value', keyFrom: 'key', from: 'value' }] },
  { gist: 'tag', writers: ['user'], rules: [{ rule: 'value', key: 'tag', from: 'tag' }] },
  { gist: 'approve', writers: ['user'], rules: [{ rule: 'value', key: 'version', from: 'version' }] },
  { gist: 'withdraw', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['approve', 'memo', 'tag'] }] },
  { gist: 'set_goal', writers: ['user'], rules: [{ rule: 'goal' }, { rule: 'owner' }] },
  { gist: 'notice', writers: ['goal'], rules: [{ rule: 'value', key: 'notice', from: 'text' }] },
  { gist: 'pick', writers: ['user'], rules: [{ rule: 'value', keyFrom: 'key', from: 'value', where: { kind: 'data', use: 'x' } }] },
  probe('same', sameV),
  probe('not_same', { not: sameV }),
  probe('has_v', { has: { $draft: 'v' } }),
  probe('whole_v', { is: { $draft: 'v' }, values: [{ $draft: 'v' }] }),
  probe('memo_ana', { line: { gist: 'memo', payload: { assignTo: ['ana'] } } }),
  probe('memo_ana_lead', { line: { gist: 'memo', payload: { assignTo: ['ana', ref('lead')] } } }),
];

const raw = (laws: unknown[] = [], guards: Record<string, unknown> = {}) => ({ ...HEAD, guards, judged: ['user'], records, gists: [...RECORD_GISTS, ...GISTS], laws });
const SCHEMA = strict(raw(), KIT);

const draft = (gist: string, payload: Payload): LineDraft => ({ gist, writer: 'user::ana', payload });
const create = draft('create', { name: 'W', assignTo: ['zoe'] });
const fill = (key: string, value: Json) => draft('fill', { key, value });
const memo = (...assignTo: Json[]) => draft('memo', { assignTo });

async function played(drafts: LineDraft[], schema: Schema = SCHEMA, from: ThreadState = emptyState(schema)): Promise<ThreadState> {
  let state = from;
  for (const next of drafts) {
    const out = await post(state, next, schema, NOW);
    expect(out.refusal, `${next.gist} ${JSON.stringify(next.payload)}`).toBeUndefined();
    state = out.state;
  }
  return state;
}

/** Plays the drafts after the opening and asks one thing of the thread. */
const asked = async <T>(drafts: LineDraft[], ask: (state: ThreadState, schema: Schema) => T): Promise<T> => ask(await played([create, ...drafts]), SCHEMA);
const code = (next: LineDraft) => (state: ThreadState, schema: Schema) => admit(state.lines, next, schema)?.code;
const holes = (state: ThreadState, schema: Schema) => consequitur(state.lines, state.handles, schema).holes.map((h) => h.key);
const members = (state: ThreadState) => membersOf(state.handles);

describe('a payload', () => {
  it('reads what is stated outright, once, and leaves out what is missing', async () => {
    // `tag` is stated by a reference: a condition finds it, another payload does not
    const drafts = [fill('x', 'bea'), fill('late', 'ivo'), draft('tag', { tag: ref('x') }), memo('ana', ref('tag'), ref('x'))];
    expect(await asked(drafts, members)).toEqual(['ana', 'bea', 'zoe']);
    expect(await asked(drafts, holes)).toEqual(['tag']);
  });

  it('may read an earlier value than the one the thread expects', async () => {
    // `tag` is one outright and then two by reference: the payload reads the first, the handles hold the second
    const state = await played([create, draft('tag', { tag: 'one' }), fill('x', 'two'), draft('tag', { tag: ref('x') }), memo(ref('tag'))]);
    expect(members(state)).toEqual(['one', 'zoe']);
    expect(valuesOf(state.handles).tag).toBe('two');
  });

  it('goes back to the value before, or to the hole, when the line it read is revoked', async () => {
    const state = await played([create, draft('tag', { tag: 'bea' }), memo(ref('tag'))]);
    expect(members(state)).toEqual(['bea', 'zoe']);
    const after = await played([draft('withdraw', { target: state.lines.find((l) => l.gist === 'tag')!.id })], SCHEMA, state);
    expect(members(after)).toEqual(['zoe']);
    expect(holes(after, SCHEMA)).toEqual(['tag']);
  });
});

describe('a goal\'s line', () => {
  const goal = (more: Payload) => draft('set_goal', { name: 'g', when: { line: { gist: 'tag' } }, then: 'notice', ...more });

  it('has its other keys read as any payload', async () => {
    const owner = (s: ThreadState) => valuesOf(s.handles).owner;
    expect(await asked([goal({ owner: ref('lead') })], owner)).toBe('nobody');
    expect(await asked([goal({ owner: ref('lead') }), fill('lead', 'ana')], owner)).toBe('ana');
  });

  it('keeps its `when` and `with` as written, so the outcome carries the reference', async () => {
    const state = await played([create, goal({ with: { text: ref('lead') }, owner: ref('lead') }), fill('lead', 'ana'), draft('tag', { tag: 't' })]);
    expect(state.lines.find((l) => l.gist === 'notice')?.payload).toEqual({ text: ref('lead') });
    expect(valuesOf(state.handles).notice).toBe('ana');
  });

  it('feeds other references while only its `when` and `with` hold one; a reference in another key takes it out', async () => {
    const fed = (more: Payload) => asked([goal({ with: { text: ref('later') }, ...more }), fill('lead', 'ana'), memo(ref('owner'))], members);
    expect(await fed({ owner: 'bea' })).toEqual(['bea', 'zoe']);
    // a reference in a key no rule reads is enough to take the line out
    expect(await fed({ owner: 'bea', note: ref('later') })).toEqual(['zoe']);
    expect(await asked([goal({ owner: ref('lead') }), fill('lead', 'ana'), memo(ref('owner'))], holes)).toEqual(['owner']);
  });

  it('awaits in its `when` the values its condition reads, and elsewhere the ones a payload reads', async () => {
    const lead = draft('fill', { key: 'lead', value: 'bea', note: ref('name') });
    const when = { line: { gist: 'memo', payload: { assignTo: [ref('lead')] } } };
    // the fill holds a reference in a note, so it states `lead` in the second pass only
    expect(await asked([lead, goal({ when })], holes)).toEqual([]);
    expect(await asked([lead, goal({ when, with: { text: ref('lead') } })], holes)).toEqual(['lead']);
    expect(await asked([goal({ when })], holes)).toEqual(['lead']);
  });
});

it('a line a kin owes is not owed on a check that lacks a value', async () => {
  const due = (assignTo: Json[]) => ({ gist: 'published', writers: ['system'], rules: [], expect: { kin: 'system', while: { line: { gist: 'memo', payload: { assignTo } } } } });
  const owed = async (assignTo: Json[]) => {
    const schema = strict({ ...raw(), gists: [...raw().gists, due(assignTo)] }, KIT);
    const state = await played([create, memo('ana')], schema);
    return consequitur(state.lines, state.handles, schema).denunciations.length;
  };
  expect(await owed(['ana'])).toBe(1);
  expect(await owed(['ana', ref('lead')])).toBe(0);
});

describe('a check', () => {
  it('is false while a value is missing, at any depth', async () => {
    expect(await asked([memo('ana')], code(draft('memo_ana_lead', {})))).toBe('not-now');
    expect(await asked([memo('ana', 'bea'), fill('lead', 'bea')], code(draft('memo_ana_lead', {})))).toBeUndefined();
    const goal = (b: Json) => draft('set_goal', { name: 'g', when: { line: { gist: 'memo', payload: { at: { a: [{ b }] } } } }, then: 'notice' });
    const fired = (s: ThreadState) => s.lines.some((l) => l.gist === 'notice');
    expect(await asked([goal(ref('lead')), draft('memo', { at: { a: [{}] } })], fired)).toBe(false);
    expect(await asked([goal(ref('name')), draft('memo', { at: { a: [{ b: 'W' }] } })], fired)).toBe(true);
  });

  it('meets a stored line as the thread reads it, which is already without what is missing', async () => {
    expect(await asked([memo('ana', ref('lead'))], code(draft('memo_ana', {})))).toBeUndefined();
    expect(await asked([memo('ana', ref('lead')), fill('lead', 'bea')], code(draft('memo_ana', {})))).toBe('not-now');
  });
});

describe('`is`', () => {
  it('compares lists and objects by content, whatever the order of the keys', async () => {
    const same = (held: Json, v: Json) => asked([fill('v', held)], code(draft('same', { v })));
    expect(await same(['ana'], ['ana'])).toBeUndefined();
    expect(await same({ a: 1, b: 2 }, { b: 2, a: 1 })).toBeUndefined();
    expect(await same(['ana', 'bea'], ['bea', 'ana'])).toBe('not-now');
    expect(await same(1, 1)).toBeUndefined();
    expect(await same(1, '1')).toBe('not-now');
  });

  it('equals nothing on a draft that lacks a value, and `has` still sees what is there', async () => {
    const lacking = { v: ['ana', ref('lead')] };
    const drafts = [fill('v', ['ana'])];
    expect(await asked(drafts, code(draft('same', lacking)))).toBe('not-now');
    expect(await asked(drafts, code(draft('not_same', lacking)))).toBeUndefined();
    expect(await asked(drafts, code(draft('has_v', lacking)))).toBeUndefined();
    expect(await asked(drafts, code(draft('has_v', { v: ref('lead') })))).toBe('not-now');
    expect(await asked([...drafts, fill('lead', 'bea'), fill('v', ['ana', 'bea'])], code(draft('same', lacking)))).toBeUndefined();
  });

  it('holds of a draft key and itself when it is there and whole', async () => {
    const whole = (v: Json) => asked([], code(draft('whole_v', { v })));
    expect([await whole(['a']), await whole(['a', ref('nobody')]), await whole(ref('nobody'))]).toEqual([undefined, 'not-now', 'not-now']);
  });
});

describe('the laws', () => {
  const answer = async (law: unknown, drafts: LineDraft[], next: (state: ThreadState) => LineDraft) => {
    const schema = strict(raw([law]), KIT);
    const state = await played([create, ...drafts], schema);
    return (await post(state, next(state), schema, NOW)).refusal?.code;
  };
  const approve = (version: Json) => draft('approve', { version });
  /** The code of a withdrawal of the last approval, posted with what it says of the version. */
  const withdrawn = (drafts: LineDraft[], version: Json) =>
    answer({ law: 'matches-target', strength: 'refuse', from: 'version' }, drafts, (s) => draft('withdraw', { target: s.lines.filter((l) => l.gist === 'approve').at(-1)!.id, version }));

  it('matches-target compares what both lines said just before the post, though the target then falls', async () => {
    expect(await withdrawn([approve('v1'), approve('v2')], ref('version'))).toBeUndefined();
    expect(await withdrawn([approve('v1'), approve('v2')], 'v1')).toBe('law');
  });

  it('matches-target reads the values a payload reads', async () => {
    // the last approval says v2 by reference: expected is v2, stated outright is v1
    expect(await withdrawn([approve('v1'), fill('x', 'v2'), approve(ref('x'))], ref('version'))).toBe('law');
    expect(await withdrawn([approve('v1'), fill('x', 'v2'), approve(ref('x'))], ref('x'))).toBeUndefined();
  });

  it('matches-target agrees with nothing while a value is missing, at any depth', async () => {
    expect(await withdrawn([approve([1])], [1, ref('lead')])).toBe('law');
    expect(await withdrawn([approve([1, ref('lead')])], [1])).toBe('law');
    expect(await withdrawn([approve([1, ref('lead')])], [1, ref('lead')])).toBe('law');
  });

  const leaving = (condition: Condition, drafts: LineDraft[]) =>
    answer({ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: condition }, drafts, () => ({ gist: 'leave', writer: 'user::zoe', payload: {} }));

  it('keeps-set meets a line that states its value by reference', async () => {
    const open: Condition = { line: { gist: 'tag', payload: { tag: 'open' } } };
    expect(await leaving(open, [fill('x', 'open'), draft('tag', { tag: 'shut' })])).toBeUndefined();
    expect(await leaving(open, [fill('x', 'open'), draft('tag', { tag: ref('x') })])).toBe('law');
  });

  it('keeps-set compares two lists by content', async () => {
    const same: Condition = { is: ref('a'), values: [ref('b')] };
    expect(await leaving(same, [fill('a', ['x']), fill('b', ['y'])])).toBeUndefined();
    expect(await leaving(same, [fill('a', ['x']), fill('b', ['x'])])).toBe('law');
  });
});

it('a policy names plain values, met on the handles held', async () => {
  const { policy, problems } = readPolicy([{ leave: { sort: 'handle', kind: 'value', key: 'tag' }, while: { values: { v: ['ana'] } } }], SCHEMA);
  expect(problems).toEqual([]);
  const state = await played([create, fill('v', ['ana']), fill('x', 't')]);
  const out = await post(state, draft('tag', { tag: ref('x') }), SCHEMA, NOW, { policy });
  expect([out.reading.settled, valuesOf(out.state.handles).tag, valuesOf(out.reading.expected).tag]).toEqual([true, undefined, 't']);
});

describe('a check nobody could have meant', () => {
  const cases: Array<[Json, string]> = [
    [{ gist: 'mermo' }, 'line names the gist "mermo", which has no schema'],
    [{ gist: 'memo', payload: { by: { $writer: 'id' } } }, 'the payload key "by" holds $writer: a check takes plain values and $value'],
    [{ gist: 'memo', payload: { at: [{ on: { $now: 'x' } }] } }, 'the payload key "at" holds $now'],
    [{ payload: { by: [{ $set: 'assignees' }] } }, 'the payload key "by" holds $set'],
    [{ payload: { by: [{ $value: 'a', or: 'b' }] } }, 'holds a $value that is not a reference'],
  ];
  const problemsOf = (json: unknown) => readSchema(json, KIT).problems;

  it.each(cases)('%j is refused in a gist, a guard, a law and a goal', async (line, sentence) => {
    const said = expect.stringContaining(sentence);
    const when = { any: [{ not: { line } }] } as unknown as Condition;
    expect(problemsOf({ ...raw(), gists: [...raw().gists, probe('odd', when)] })).toEqual([said]);
    expect(problemsOf(raw([], { odd: when }))).toEqual([said]);
    expect(problemsOf(raw([{ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: when }]))).toEqual([said]);
    expect(await asked([], (s) => admit(s.lines, draft('set_goal', { name: 'g', when: when as unknown as Json, then: 'notice' }), SCHEMA)?.detail)).toEqual(said);
  });

  it('is not a plain object whose key only looks like an operand', async () => {
    const goal = draft('set_goal', { name: 'g', when: { line: { payload: { by: { $writer: 1 } } } }, then: 'notice' });
    expect(await asked([], code(goal))).toBeUndefined();
  });
});

describe('a fill whose `where` names two fields', () => {
  it('is refused for a reference in one of them, known or not and at any depth, unless the other already keeps it from applying', async () => {
    const refusal = (payload: Payload) => asked([], (s) => admit(s.lines, draft('pick', { key: 'k', value: 1, ...payload }), SCHEMA)?.detail);
    expect(await refusal({ kind: 'data', use: ref('name') })).toContain('The key "use" selects whether the fill applies');
    expect(await refusal({ kind: 'data', use: ['a', { b: ref('nobody') }] })).toContain('The key "use" selects');
    expect(await refusal({ kind: ref('m'), use: ref('m') })).toContain('The key "kind" selects');
    expect(await refusal({ kind: 'note', use: ref('m') })).toBeUndefined();
    expect(await refusal({ use: ref('m') })).toBeUndefined();
    expect(await refusal({ kind: 'data', use: 'x', note: ref('m') })).toBeUndefined();
  });
});

describe('the opening and the records', () => {
  const start = { gist: 'start', writers: ['user'], rules: [] };
  const opening = (gist: Record<string, unknown>, head: Record<string, unknown> = {}) =>
    readSchema({ ...raw(), opening: 'start', gists: [...raw().gists, { ...start, ...gist }], ...head }, KIT).problems;

  it('the opening is a line somebody can write', () => {
    expect(opening({})).toEqual([]);
    expect(opening({ writers: ['user', 'goal'] })).toEqual([]);
    expect(opening({ writers: ['goal'] })).toEqual([expect.stringContaining('is written by goals only')]);
    expect(opening({ rules: [{ rule: 'revoke', from: 'target', gists: ['memo'] }] })).toEqual([expect.stringContaining('an empty thread has no line to revoke')]);
    expect(opening({}, { opening: 'assigned' })).toEqual([expect.stringContaining('is a record, which only the engine writes')]);
  });

  it('a goal writes neither the opening nor a record, though they list the kin goal', async () => {
    const gists = raw().gists.map((g) => (g.gist === 'create' || g.gist === records.join ? { ...g, writers: [...g.writers, 'goal'] } : g));
    const schema = strict({ ...raw(), gists }, KIT);
    const state = await played([create], schema);
    const goal = (then: string) => admit(state.lines, draft('set_goal', { name: 'g', when: { line: { gist: 'memo' } }, then }), schema)?.detail;
    expect(goal('create')).toContain('is the opening, and a thread has one');
    expect(goal(records.join)).toContain('is written by the engine only');
  });
});

it('holesOf says where each missing reference stands', () => {
  const value = { a: ref('x'), b: ['ana', ref('y'), { c: ref('x') }], d: ref('held') };
  expect(holesOf(value, { held: 1 })).toEqual([{ key: 'x', path: ['a'] }, { key: 'y', path: ['b', 1] }, { key: 'x', path: ['b', 2, 'c'] }]);
});
