// The two editions of a schema, use by use: what a reference reads and what a missing value does (the table in
// `docs/reference/conditions.md`). Each history is played under both, on one schema that differs only in its head.
// What 0.8.0 itself did with the first is recorded, in `histories.test.ts`.

import { describe, expect, it } from 'vitest';
import { BASE_KIT } from 'consequitur-base-kit';
import { admit, combineKits, consequitur, emptyState, fingerprint, holesOf, post, referencesOf, readPolicy, readSchema, schemaJson, type Condition, type Json, type LineDraft, type Payload, type RuleKind, type Schema, type ThreadState, type ValueAcc } from '../src/index.ts';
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
  probe('same', sameV),
  probe('not_same', { not: sameV }),
  probe('has_v', { has: { $draft: 'v' } }),
  probe('whole_v', { is: { $draft: 'v' }, values: [{ $draft: 'v' }] }),
  probe('memo_ana', { line: { gist: 'memo', payload: { assignTo: ['ana'] } } }),
  probe('memo_ana_lead', { line: { gist: 'memo', payload: { assignTo: ['ana', ref('lead')] } } }),
];

const raw = (edition: number | undefined, laws: unknown[] = []) => ({
  name: 'editions', version: edition ?? 1, ...(edition === undefined ? {} : { edition }), ...HEAD, guards: {}, judged: ['user'], records, gists: [...RECORD_GISTS, ...GISTS], laws,
});
const schemaOf = (edition: 1 | 2, laws?: unknown[]): Schema => strict(raw(edition === 2 ? 2 : undefined, laws), KIT);

const draft = (gist: string, payload: Payload): LineDraft => ({ gist, writer: 'user::ana', payload });
const create = draft('create', { name: 'W', assignTo: ['zoe'] });
const fill = (key: string, value: Json) => draft('fill', { key, value });
const memo = (...assignTo: Json[]) => draft('memo', { assignTo });

async function played(schema: Schema, drafts: LineDraft[], from: ThreadState = emptyState(schema)): Promise<ThreadState> {
  let state = from;
  for (const next of drafts) {
    const out = await post(state, next, schema, NOW);
    expect(out.refusal, `${next.gist} ${JSON.stringify(next.payload)}`).toBeUndefined();
    state = out.state;
  }
  return state;
}

/** Plays the drafts and asks one thing of the thread, in the first edition and in the second. */
const both = async <T>(drafts: LineDraft[], ask: (state: ThreadState, schema: Schema) => T, laws?: unknown[]): Promise<[T, T]> => {
  const one = async (edition: 1 | 2) => {
    const schema = schemaOf(edition, laws);
    return ask(await played(schema, [create, ...drafts], undefined), schema);
  };
  return [await one(1), await one(2)];
};
const code = (next: LineDraft) => (state: ThreadState, schema: Schema) => admit(state.lines, next, schema)?.code;
const holes = (state: ThreadState, schema: Schema) => consequitur(state.lines, state.handles, schema).holes.map((h) => h.key);

describe('a payload', () => {
  it('reads in both editions what is stated outright, once, and leaves out what is missing', async () => {
    // `lead` is stated by a reference: a condition finds it, another payload does not
    const drafts = [fill('x', 'bea'), fill('late', 'ivo'), draft('tag', { tag: ref('x') }), memo('ana', ref('tag'), ref('x'))];
    expect(await both(drafts, (s) => membersOf(s.handles))).toEqual([['ana', 'bea', 'zoe'], ['ana', 'bea', 'zoe']]);
    expect(await both(drafts, holes)).toEqual([['tag'], ['tag']]);
  });

  it('may read an earlier value than the one the thread expects, in both editions', async () => {
    // `tag` is one outright and then two by reference: the payload reads the first, the handles hold the second
    const drafts = [draft('tag', { tag: 'one' }), fill('x', 'two'), draft('tag', { tag: ref('x') }), memo(ref('tag'))];
    for (const [members, tag] of await both(drafts, (s) => [membersOf(s.handles), valuesOf(s.handles).tag])) {
      expect(members).toEqual(['one', 'zoe']);
      expect(tag).toBe('two');
    }
  });
});

describe('a goal\'s line', () => {
  const goal = (more: Payload) => draft('set_goal', { name: 'g', when: { line: { gist: 'tag' } }, then: 'notice', ...more });

  it('has its other keys read as any payload in the second edition, and handed over as written in the first', async () => {
    const owner = (s: ThreadState) => valuesOf(s.handles).owner;
    expect(await both([goal({ owner: ref('lead') })], owner)).toEqual([ref('lead'), 'nobody']);
    expect(await both([goal({ owner: ref('lead') }), fill('lead', 'ana')], owner)).toEqual([ref('lead'), 'ana']);
  });

  it('keeps its `when` and `with` as written, so the outcome carries the reference', async () => {
    const drafts = [goal({ with: { text: ref('lead') }, owner: ref('lead') }), fill('lead', 'ana'), draft('tag', { tag: 't' })];
    const outcome = (s: ThreadState) => [s.lines.find((l) => l.gist === 'notice')?.payload, valuesOf(s.handles).notice];
    const [first, second] = await both(drafts, outcome);
    expect(second).toEqual(first);
    expect(second[1]).toBe('ana');
  });

  it('feeds other references while only its `when` and `with` hold one; a reference in another key takes it out, in the second edition', async () => {
    const fed = (more: Payload) => both([goal({ with: { text: ref('later') }, ...more }), fill('lead', 'ana'), memo(ref('owner'))], (s) => membersOf(s.handles));
    expect(await fed({ owner: 'bea' })).toEqual([['bea', 'zoe'], ['bea', 'zoe']]);
    // a reference in a key no rule reads is enough to take the line out
    expect(await fed({ owner: 'bea', note: ref('later') })).toEqual([['bea', 'zoe'], ['zoe']]);
    // in the first edition the reference itself is the value, and it is no name
    expect(await fed({ owner: ref('lead') })).toEqual([['zoe'], ['zoe']]);
    expect(await both([goal({ owner: ref('lead') }), fill('lead', 'ana'), memo(ref('owner'))], holes)).toEqual([[], ['owner']]);
  });

  it('awaits in its `when` the values its condition reads, and elsewhere the ones a payload reads', async () => {
    const lead = draft('fill', { key: 'lead', value: 'bea', note: ref('name') });
    const when = { line: { gist: 'memo', payload: { assignTo: [ref('lead')] } } };
    // the fill holds a reference in a note, so it states `lead` in the second pass only
    expect(await both([lead, goal({ when })], holes)).toEqual([['lead'], []]);
    expect(await both([lead, goal({ when, with: { text: ref('lead') } })], holes)).toEqual([['lead'], ['lead']]);
    expect(await both([goal({ when })], holes)).toEqual([['lead'], ['lead']]);
  });
});

it('a line a kin owes is no longer owed on a check that lacks a value, in the second edition', async () => {
  const owed = async (edition: 1 | 2) => {
    const json = raw(edition === 2 ? 2 : undefined);
    const due = { gist: 'published', writers: ['system'], rules: [], expect: { kin: 'system', while: { line: { gist: 'memo', payload: { assignTo: ['ana', ref('lead')] } } } } };
    const schema = strict({ ...json, gists: [...json.gists, due] }, KIT);
    const state = await played(schema, [create, memo('ana')]);
    return consequitur(state.lines, state.handles, schema).denunciations.length;
  };
  expect([await owed(1), await owed(2)]).toEqual([1, 0]);
});

it('a draft key equals itself in the second edition when it is there and whole', async () => {
  const [, asked] = await both([], (state, schema) => [['a'], ['a', ref('nobody')], ref('nobody')].map((v) => admit(state.lines, draft('whole_v', { v: v as Json }), schema)?.code));
  expect(asked).toEqual([undefined, 'not-now', 'not-now']);
});

describe('a check', () => {
  it('is false in the second edition while a value is missing at any depth; the first drops it and matches the shorter list', async () => {
    expect(await both([memo('ana')], code(draft('memo_ana_lead', {})))).toEqual([undefined, 'not-now']);
    expect(await both([memo('ana', 'bea'), fill('lead', 'bea')], code(draft('memo_ana_lead', {})))).toEqual([undefined, undefined]);
    const deep: Condition = { line: { gist: 'memo', payload: { at: { a: [{ b: ref('lead') }] } } } };
    const goal = draft('set_goal', { name: 'g', when: deep as unknown as Json, then: 'notice' });
    const fired = (s: ThreadState) => s.lines.some((l) => l.gist === 'notice');
    expect(await both([goal, draft('memo', { at: { a: [{}] } })], fired)).toEqual([true, false]);
  });

  it('meets a stored line as the thread reads it, which is already without what is missing, in both editions', async () => {
    expect(await both([memo('ana', ref('lead'))], code(draft('memo_ana', {})))).toEqual([undefined, undefined]);
    expect(await both([memo('ana', ref('lead')), fill('lead', 'bea')], code(draft('memo_ana', {})))).toEqual(['not-now', 'not-now']);
  });
});

describe('`is`', () => {
  it('compares lists and objects by content in the second edition, whatever the order of the keys', async () => {
    expect(await both([fill('v', ['ana'])], code(draft('same', { v: ['ana'] })))).toEqual(['not-now', undefined]);
    expect(await both([fill('v', { a: 1, b: 2 })], code(draft('same', { v: { b: 2, a: 1 } })))).toEqual(['not-now', undefined]);
    expect(await both([fill('v', ['ana', 'bea'])], code(draft('same', { v: ['bea', 'ana'] })))).toEqual(['not-now', 'not-now']);
    expect(await both([fill('v', 1)], code(draft('same', { v: 1 })))).toEqual([undefined, undefined]);
    expect(await both([fill('v', 1)], code(draft('same', { v: '1' })))).toEqual(['not-now', 'not-now']);
  });

  it('equals nothing on a draft that lacks a value, and `has` still sees what is there', async () => {
    const lacking = { v: ['ana', ref('lead')] };
    const drafts = [fill('v', ['ana'])];
    expect(await both(drafts, code(draft('same', lacking)))).toEqual(['not-now', 'not-now']);
    expect(await both(drafts, code(draft('not_same', lacking)))).toEqual([undefined, undefined]);
    expect(await both(drafts, code(draft('has_v', lacking)))).toEqual([undefined, undefined]);
    expect(await both(drafts, code(draft('has_v', { v: ref('lead') })))).toEqual(['not-now', 'not-now']);
    expect(await both([...drafts, fill('lead', 'bea'), fill('v', ['ana', 'bea'])], code(draft('same', lacking)))).toEqual(['not-now', undefined]);
  });
});

describe('the laws', () => {
  const matches = [{ law: 'matches-target', strength: 'refuse', from: 'version' }];
  const last = (gist: string, s: ThreadState) => s.lines.filter((l) => l.gist === gist).at(-1)!.id;
  /** The code of a withdrawal of the last approval, posted with what it says of the version. */
  const withdrawn = async (drafts: LineDraft[], version: Json) => {
    const out: Array<string | undefined> = [];
    for (const edition of [1, 2] as const) {
      const schema = schemaOf(edition, matches);
      const state = await played(schema, [create, ...drafts]);
      out.push((await post(state, draft('withdraw', { target: last('approve', state), version }), schema, NOW)).refusal?.code);
    }
    return out;
  };
  const approve = (version: Json) => draft('approve', { version });

  it('matches-target compares what both lines said just before the post, though the target then falls', async () => {
    expect(await withdrawn([approve('v1'), approve('v2')], ref('version'))).toEqual([undefined, undefined]);
    expect(await withdrawn([approve('v1'), approve('v2')], 'v1')).toEqual(['law', 'law']);
  });

  it('matches-target reads in the second edition the values a payload reads', async () => {
    // the last approval says v2 by reference: expected is v2, stated outright is v1
    expect(await withdrawn([approve('v1'), fill('x', 'v2'), approve(ref('x'))], ref('version'))).toEqual([undefined, 'law']);
  });

  it('matches-target agrees with nothing, in the second edition, while a value is missing at any depth', async () => {
    expect(await withdrawn([approve([1])], [1, ref('lead')])).toEqual([undefined, 'law']);
    expect(await withdrawn([approve([1, ref('lead')])], [1])).toEqual([undefined, 'law']);
    expect(await withdrawn([approve([1, ref('lead')])], [1, ref('lead')])).toEqual([undefined, 'law']);
  });

  it('keeps-set meets a line that states its value by reference in the second edition only', async () => {
    const law = [{ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: { line: { gist: 'tag', payload: { tag: 'open' } } } }];
    const leave: LineDraft = { gist: 'leave', writer: 'user::zoe', payload: {} };
    const answer = async (tag: Json) => {
      const out: Array<string | undefined> = [];
      for (const edition of [1, 2] as const) {
        const schema = schemaOf(edition, law);
        const state = await played(schema, [create, fill('x', 'open'), draft('tag', { tag })]);
        out.push((await post(state, leave, schema, NOW)).refusal?.code);
      }
      return out;
    };
    expect(await answer('open')).toEqual(['law', 'law']);
    expect(await answer(ref('x'))).toEqual([undefined, 'law']);
  });

  it('keeps-set compares two equal lists by content in the second edition only', async () => {
    const law = [{ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: { is: ref('a'), values: [ref('b')] } }];
    const leave: LineDraft = { gist: 'leave', writer: 'user::zoe', payload: {} };
    const answer = async (edition: 1 | 2) => {
      const schema = schemaOf(edition, law);
      return (await post(await played(schema, [create, fill('a', ['x']), fill('b', ['x'])]), leave, schema, NOW)).refusal?.code;
    };
    expect([await answer(1), await answer(2)]).toEqual([undefined, 'law']);
  });
});

describe('what the edition leaves alone', () => {
  it('a revocation gives back the value before, or the hole', async () => {
    for (const edition of [1, 2] as const) {
      const schema = schemaOf(edition);
      const state = await played(schema, [create, draft('tag', { tag: 'bea' }), memo(ref('tag'))]);
      expect(membersOf(state.handles)).toEqual(['bea', 'zoe']);
      const after = await played(schema, [draft('withdraw', { target: state.lines.find((l) => l.gist === 'tag')!.id })], state);
      expect(membersOf(after.handles)).toEqual(['zoe']);
      expect(holes(after, schema)).toEqual(['tag']);
    }
  });

  it('a policy names plain values, met on the handles held', async () => {
    const left: Array<unknown> = [];
    for (const edition of [1, 2] as const) {
      const schema = schemaOf(edition);
      const { policy, problems } = readPolicy([{ leave: { sort: 'handle', kind: 'value', key: 'tag' }, while: { values: { v: ['ana'] } } }], schema);
      expect(problems).toEqual([]);
      const state = await played(schema, [create, fill('v', ['ana']), fill('x', 't')]);
      const out = await post(state, draft('tag', { tag: ref('x') }), schema, NOW, { policy });
      left.push([out.reading.settled, valuesOf(out.state.handles).tag, valuesOf(out.reading.expected).tag]);
    }
    expect(left).toEqual([[true, undefined, 't'], [true, undefined, 't']]);
  });
});

describe('the key `edition`', () => {
  const problemsOf = (json: unknown) => readSchema(json, KIT).problems;

  it('is 2 or left out, and goes with a name and a version', () => {
    expect(problemsOf(raw(2))).toEqual([]);
    for (const wrong of [1, 3, '2', null, true]) expect(problemsOf({ ...raw(2), edition: wrong })).toContain('edition must be 2, or left out for the first edition.');
    const { name: _name, version: _version, ...unnamed } = raw(2);
    expect(problemsOf(unnamed)).toEqual(['edition goes with name and version: a thread declares those two, and nothing else on it says which edition reads it.']);
  });

  it('survives the JSON of a schema and moves its fingerprint; left out, it is not written', async () => {
    const [first, second] = [schemaOf(1), schemaOf(2)];
    expect(schemaJson(first)).not.toHaveProperty('edition');
    expect(schemaJson(second)).toMatchObject({ edition: 2 });
    expect(strict(schemaJson(second), KIT)).toEqual(second);
    const { edition: _edition, ...without } = raw(2);
    expect(await fingerprint(second)).not.toBe(await fingerprint(strict(without, KIT)));
  });

  it('comes with a new version: a thread of the first is refused by the schema of the second', async () => {
    const state = await played(schemaOf(1), [create]);
    expect(() => consequitur(state.lines, state.handles, schemaOf(2))).toThrow(/version/);
  });

  it('has the checks of a schema asked the two questions a goal is asked; without it a schema is read as in 0.8', () => {
    const odd = (check: Json) => (json: ReturnType<typeof raw>) => ({ ...json, gists: [...json.gists, probe('odd', { line: check } as unknown as Condition)] });
    const cases: Array<[Json, string]> = [
      [{ gist: 'mermo' }, 'gist "odd": when: line names the gist "mermo", which has no schema.'],
      [{ gist: 'memo', payload: { by: { $writer: 'id' } } }, 'gist "odd": when: line: the payload key "by" holds $writer: a check takes plain values and $value.'],
      [{ gist: 'memo', payload: { at: [{ on: { $now: 'x' } }] } }, 'gist "odd": when: line: the payload key "at" holds $now: a check takes plain values and $value.'],
    ];
    for (const [check, sentence] of cases) {
      expect(problemsOf(odd(check)(raw(2)))).toEqual([sentence]);
      expect(problemsOf(odd(check)(raw(undefined)))).toEqual([]);
    }
    const line = { line: { gist: 'mermo' } };
    expect(problemsOf({ ...raw(2), guards: { odd: line } })).toEqual([expect.stringContaining('guard "odd": line names the gist "mermo"')]);
    expect(problemsOf(raw(2, [{ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: line }]))).toEqual([expect.stringContaining('law "keeps-set": while: line names the gist "mermo"')]);
    expect(problemsOf(raw(undefined, [{ law: 'keeps-set', strength: 'refuse', set: 'assignees', while: line }]))).toEqual([]);
  });
});

describe('what may be written from now on, in either edition', () => {
  it('a goal names gists the schema has, and only the operand a check reads', async () => {
    const goal = (when: Json) => draft('set_goal', { name: 'g', when, then: 'notice' });
    const detail = (when: Json) => both([], (s, schema) => admit(s.lines, goal(when), schema)?.detail);
    for (const said of await detail({ not: { line: { gist: 'mermo' } } })) expect(said).toContain('line names the gist "mermo", which has no schema');
    for (const said of await detail({ any: [{ line: { payload: { by: [{ $set: 'assignees' }] } } }] })) expect(said).toContain('the payload key "by" holds $set');
    for (const said of await detail({ atLeast: 1, of: [{ line: { payload: { by: [{ $value: 'a', or: 'b' }] } } }] })) expect(said).toContain('holds a $value that is not a reference');
    // a plain object whose key only looks like one is a value like any other
    expect(await detail({ line: { payload: { by: { $writer: 1 } } } })).toEqual([undefined, undefined]);
  });

  it('the opening is a line somebody can write', () => {
    const opening = (gist: Record<string, unknown>, head: Record<string, unknown> = {}) =>
      readSchema({ ...raw(undefined), opening: 'start', gists: [...raw(undefined).gists, { gist: 'start', writers: ['user'], rules: [], ...gist }], ...head }, KIT).problems;
    expect(opening({})).toEqual([]);
    expect(opening({ writers: ['user', 'goal'] })).toEqual([]);
    expect(opening({ writers: ['goal'] })).toEqual([expect.stringContaining('is written by goals only')]);
    expect(opening({ rules: [{ rule: 'revoke', from: 'target', gists: ['memo'] }] })).toEqual([expect.stringContaining('an empty thread has no line to revoke')]);
    expect(opening({}, { opening: 'assigned' })).toEqual([expect.stringContaining('is a record, which only the engine writes')]);
  });

  it('a goal does not write the opening', async () => {
    const json = raw(undefined);
    const schema = strict({ ...json, gists: json.gists.map((g) => (g.gist === 'create' ? { ...g, writers: ['user', 'goal'] } : g)) }, KIT);
    const state = await played(schema, [create]);
    const goal = draft('set_goal', { name: 'g', when: { line: { gist: 'memo' } }, then: 'create' });
    expect(admit(state.lines, goal, schema)?.detail).toContain('is the opening, and a thread has one');
  });

  it('nor any record, though it lists the kin goal', async () => {
    const json = raw(undefined);
    const schema = strict({ ...json, gists: json.gists.map((g) => (g.gist === records.join ? { ...g, writers: ['system', 'goal'] } : g)) }, KIT);
    const state = await played(schema, [create]);
    expect(admit(state.lines, draft('set_goal', { name: 'g', when: { line: { gist: 'memo' } }, then: records.join }), schema)?.code).toBe('invalid-payload');
  });

  it('a goal is asked through the guards it names, which a schema of the first edition never was', async () => {
    const guards = { odd: { line: { gist: 'mermo' } }, by: { line: { payload: { by: { $writer: 'id' } } } }, nested: { any: [{ guard: 'by' }] }, fine: { line: { gist: 'memo' } } };
    const schema = strict({ ...raw(undefined), guards }, KIT);
    const state = await played(schema, [create]);
    const asked = (guard: string) => admit(state.lines, draft('set_goal', { name: 'g', when: { not: { guard } }, then: 'notice' }), schema)?.code;
    expect(Object.keys(guards).map(asked)).toEqual(['invalid-payload', 'invalid-payload', 'invalid-payload', undefined]);
  });
});

it('holesOf says where each missing reference stands', () => {
  const value = { a: ref('x'), b: ['ana', ref('y'), { c: ref('x') }], d: ref('held') };
  expect(holesOf(value, { held: 1 })).toEqual([{ key: 'x', path: ['a'] }, { key: 'y', path: ['b', 1] }, { key: 'x', path: ['b', 2, 'c'] }]);
});

it('holesOf goes about as deep as referencesOf, which 0.8.0 found the holes with, so a deep stored line still reads', () => {
  const nested = (depth: number) => {
    let value: Json = ref('x');
    for (let i = 0; i < depth; i++) value = [value];
    return value;
  };
  const walks = (depth: number, walk: (value: Json) => unknown) => {
    try {
      walk(nested(depth));
      return true;
    } catch {
      return false;
    }
  };
  let depth = 200;
  while (walks(depth + 100, referencesOf)) depth += 100;
  expect(walks(Math.floor(depth * 0.9), (value) => holesOf(value, {}))).toBe(true);
});
