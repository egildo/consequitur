// Writes what 0.8.0 did with the histories its reading of references touches: for every draft submitted, the preview,
// the answer, the handles and the reading at that head. `test/histories.test.ts` holds later code to it.
// The engine recorded is another checkout, with its own locked dependencies, so no code of this one takes part:
//
//   mkdir old && git archive v0.8.0 | tar -x -C old && (cd old && pnpm install --frozen-lockfile)
//   node scripts/histories.mjs old packages/consequitur/test/histories
//
// What is written is evidence of that release. A difference is a fault in the engine, or a refusal the test names;
// it is never a reason to write the files again.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const NOW = '2026-12-24T10:00:00.000Z';
export const NONCE = '0.8-histories';

const ref = (key) => ({ $value: key });
const say = (gist, writer, payload) => ({ draft: { gist, writer, payload } });
const ana = (gist, payload) => say(gist, 'user::ana', payload);
const open = ana('open', { name: 'W', team: ['ana'] });

/** Contracts are code: a history names the one it attaches. */
export const CONTRACTS = {
  'use-is-text': {
    fill: {
      '~standard': {
        version: 1,
        vendor: 'histories',
        validate: (value) => (typeof value.use === 'string' ? { value } : { issues: [{ message: 'use must be a string' }] }),
      },
    },
  },
};

/**
 * The histories written by hand: `on` is the case whose schema and kit they start from, `vary` what they change in it. A
 * payload may name an earlier line as `{ $added: [step, line] }`, since an id is a hash nobody can write.
 */
const PROBES = {
  // two ordinary fills set a key only the gist `closed` may state
  'fill-reserved-key': {
    on: 'warehouse-arrival',
    vary: (raw) => { raw.gists.find((g) => g.gist === 'fill').rules[0].where = { use: 'data' }; },
    steps: [
      open,
      ana('fill', { key: 'status', value: 'closed', use: 'data' }),
      ana('fill', { key: 'status', value: 'closed', use: ref('mode') }),
      { attach: 'use-is-text' },
      ana('fill', { key: 'status', value: 'closed', use: ref('mode') }),
      ana('fill', { key: 'mode', value: 'data', use: 'data' }),
      ana('comment', { text: 'after' }),
    ],
  },
  // the fills that must stay as they were: a match, no match, a reference in a note nobody reads
  'fill-where-literal': {
    on: 'warehouse-arrival',
    vary: (raw) => { raw.gists.find((g) => g.gist === 'fill').rules[0].where = { use: 'data' }; },
    steps: [
      open,
      ana('fill', { key: 'lane', value: 4, use: 'data' }),
      ana('fill', { key: 'lane', value: 5, use: 'other' }),
      ana('fill', { key: 'lane', value: 6 }),
      ana('fill', { key: 'dock', value: 'B', use: 'data', note: { about: ref('lane') } }),
    ],
  },
  ...Object.fromEntries(
    [['number', 1], ['object', { n: 1 }], ['list', ['ana']]].map(([name, value]) => [
      `is-${name}`,
      {
        on: 'warehouse-arrival',
        vary: (raw) => raw.gists.push(
          { gist: 'check', writers: ['user'], rules: [], when: { is: { $draft: 'v' }, values: [ref('v')] } },
          { gist: 'undo', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['comment'] }] },
        ),
        steps: [
          open,
          ana('fill', { key: 'v', value }),
          ana('check', { v: value }),
          ana('check', { v: ref('v') }),
          ana('comment', { unused: ref('v') }),
          ana('check', { v: ref('v') }),
          ana('undo', { target: { $added: [4, 0] } }),
          ana('check', { v: ref('v') }),
        ],
      },
    ]),
  ),
  'goal-hole-dropped': {
    on: 'warehouse-arrival',
    steps: [
      open,
      ana('memo', { assignTo: ['ana'] }),
      ana('set_goal', { name: 'match', when: { line: { gist: 'memo', payload: { assignTo: ['ana', ref('second')] } } }, then: 'notice' }),
      ana('fill', { key: 'second', value: 'bob' }),
    ],
  },
  'goal-hole-found-elsewhere': {
    on: 'warehouse-arrival',
    steps: [
      open,
      ana('memo', { assignTo: ['ana'] }),
      ana('fill', { key: 'lead', value: 'ana', note: ref('name') }),
      ana('set_goal', { name: 'match', when: { line: { gist: 'memo', payload: { assignTo: [ref('lead')] } } }, then: 'notice' }),
    ],
  },
  // goals admission now refuses, and the reader must go on reading: a misspelt gist, and `$writer` in a check
  'goal-checks-nobody-meets': {
    on: 'warehouse-arrival',
    steps: [
      open,
      ana('set_goal', { name: 'misspelt', when: { line: { gist: 'memmo' } }, then: 'notice' }),
      ana('set_goal', { name: 'operand', when: { not: { line: { gist: 'memo', payload: { by: { $writer: 'id' } } } } }, then: 'notice' }),
      ana('memo', { assignTo: ['ana'] }),
    ],
  },
  // a gist that is a goal and states a value too: the rule is handed the reference itself
  'goal-with-another-rule': {
    on: 'warehouse-arrival',
    vary: (raw) => { raw.gists.find((g) => g.gist === 'set_goal').rules.push({ rule: 'value', key: 'owner', from: 'owner' }); },
    steps: [
      open,
      ana('fill', { key: 'who', value: 'ana' }),
      ana('set_goal', { name: 'late', when: { line: { gist: 'memo' } }, then: 'notice', owner: ref('who') }),
      ana('memo', { assignTo: [ref('who'), ref('nobody')] }),
    ],
  },
  // `keeps-set` sees the lines as written: a mode stated outright keeps the team, the same mode by reference does not
  'keeps-set-by-reference': {
    on: 'warehouse-arrival',
    vary: (raw) => {
      raw.gists.push({ gist: 'mode', writers: ['user'], rules: [] }, { gist: 'quit', writers: ['user'], rules: [{ rule: 'leave', set: 'team' }] });
      raw.laws = [{ law: 'keeps-set', strength: 'refuse', set: 'team', while: { line: { gist: 'mode', payload: { is: 'open' } } } }];
    },
    steps: [open, ana('fill', { key: 'm', value: 'open' }), ana('mode', { is: ref('m') }), ana('quit', {}), ana('mode', { is: 'open' })],
  },
  // a retraction that names its tag by `approved`: stated outright it is R1, and expected it is R2
  'retraction-by-reference': {
    on: 'release-2',
    vary: (raw) => { for (const g of raw.gists) delete g.when; },
    steps: [
      say('opened', 'user::egildo', { package: 'p', approvers: ['egildo'] }),
      say('approved', 'user::egildo', { tag: 'R1' }),
      say('published', 'system::tabularium', { tag: 'R1' }),
      say('tagged', 'system::git', { tag: 'R2' }),
      say('approved', 'user::egildo', { tag: ref('tag') }),
      say('published', 'system::tabularium', { tag: 'R2' }),
      say('retracted', 'user::egildo', { tag: ref('approved'), target: { $added: [2, 0] } }),
      say('retracted', 'user::egildo', { tag: ref('approved'), target: { $added: [5, 0] } }),
    ],
  },
};

/** The cases with every scenario they have, each draft as the player sent it. */
const CASES = ['release-2', 'course-credit', 'sibar-activity'];

/** The engine of a checkout, and the kit of each case. */
export async function engineAt(root) {
  const load = (path) => import(pathToFileURL(resolve(root, path)).href);
  const parts = await Promise.all(['consequitur', 'consequitur-base-kit', 'consequitur-scenarios'].map((name) => load(`packages/${name}/src/index.ts`)));
  return { ...Object.assign({}, ...parts), kitOf: (await load('cases/kits.ts')).kitOf };
}

const plain = (value) => JSON.parse(JSON.stringify(value));

/** Plays one history on an engine. Every draft is previewed and then posted with that preview, as a host does. */
export function player(c, { on, schema: raw, policy: rawPolicy = [] }) {
  const read = c.readSchema(raw, c.kitOf(on));
  if (read.problems.length > 0) throw new Error(`${on}: ${read.problems.join(' ')}`);
  let schema = read.schema;
  const { policy, problems } = c.readPolicy(rawPolicy, schema);
  if (problems.length > 0) throw new Error(`${on}: ${problems.join(' ')}`);
  let state = c.emptyState(schema);
  return {
    get state() { return state; },
    get schema() { return schema; },
    policy,
    attach(name) { schema = c.withContracts(schema, CONTRACTS[name]); },
    /** Goes on from lines and handles written by another engine. */
    resume(from) { state = from; },
    async send(draft, reviewed) {
      const options = { nonce: NONCE, policy };
      const run = await c.dryRun(state, draft, schema, NOW, options);
      const out = await c.post(state, draft, schema, NOW, { ...options, reviewed: reviewed ?? run.review });
      state = out.state;
      return plain({
        ...(run.review ? { review: run.review } : {}),
        ...(run.verdicts.length > 0 ? { verdicts: run.verdicts } : {}),
        ...(out.refusal ? { refusal: out.refusal } : {}),
        added: out.added.map((l) => l.id),
        handles: out.state.handles,
        reading: out.reading,
      });
    },
  };
}

async function record(c, on, raw, steps, policy) {
  const p = player(c, { on, schema: raw, policy });
  const kept = [];
  const real = (value) => {
    if (Array.isArray(value)) return value.map(real);
    if (value === null || typeof value !== 'object') return value;
    if (value.$added) return kept[value.$added[0]].added[value.$added[1]];
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, real(v)]));
  };
  for (const step of steps) {
    if (step.attach) {
      p.attach(step.attach);
      kept.push({ attach: step.attach });
      continue;
    }
    const draft = real(step.draft);
    kept.push({ draft, ...(await p.send(draft)) });
  }
  return { on, schema: raw, ...(policy ? { policy } : {}), steps: kept, lines: plain(p.state.lines) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, out] = process.argv.slice(2).map((p) => resolve(p));
  const c = await engineAt(root);
  const file = (name, part) => readFileSync(join(root, 'cases', name, part), 'utf8');
  const json = (name, part) => JSON.parse(file(name, part));
  /** The drafts a scenario sends, played once to find the ids its placeholders stand for. */
  const draftsOf = async (name, raw, id, policy) => {
    const p = player(c, { on: name, schema: raw, policy });
    const steps = [];
    await c.playScenario(c.readScenarios(file(name, 'scenarios.json')).find((s) => s.id === id).steps, {
      lines: () => p.state.lines,
      async send(draft) {
        steps.push({ draft: plain(draft) });
        return (await p.send(draft)).refusal;
      },
    }, { nonce: NONCE });
    return steps;
  };
  const histories = {};
  for (const [id, { on, vary = () => {}, steps }] of Object.entries(PROBES)) {
    const raw = json(on, 'schema.json');
    vary(raw);
    histories[id] = await record(c, on, raw, steps);
  }
  for (const name of CASES) {
    const raw = json(name, 'schema.json');
    const policy = name === 'sibar-activity' ? json(name, 'policy.json') : undefined;
    for (const { id } of c.readScenarios(file(name, 'scenarios.json'))) histories[`${name}.${id}`] = await record(c, name, raw, await draftsOf(name, raw, id, policy), policy);
  }
  mkdirSync(out, { recursive: true });
  for (const [id, history] of Object.entries(histories)) {
    writeFileSync(join(out, `${id}.json`), `${JSON.stringify(history)}\n`);
    console.log(id, history.steps.map((s) => (s.attach ? 'contract' : `${s.draft.gist}${s.refusal ? `:${s.refusal.code}` : ''}`)).join(' '));
  }
}
