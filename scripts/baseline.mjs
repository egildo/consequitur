// Writes the baseline fixtures of #6: every scenario of every case, played with a fixed clock and
// nonce, and what the engine made of it. Run it once against a release's source, and check the
// output in; `test/baseline.test.ts` holds later code to it.
//
//   node scripts/baseline.mjs <consequitur src/index.ts> <cases dir> <out dir>

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const NOW = '2026-10-03T10:00:00.000Z';
export const NONCE = '0123456789abcdef0123456789abcdef';

/** The names of an engine's source, with those of the packages beside it that left the core in 0.8, when it has them. */
export async function engineOf(src) {
  const beside = ['base-kit', 'scenarios'].map((name) => resolve(src, `../../../consequitur-${name}/src/index.ts`)).filter((file) => existsSync(file));
  return Object.assign({}, ...(await Promise.all([resolve(src), ...beside].map((file) => import(pathToFileURL(file).href)))));
}

/** Plays every scenario of one case and returns the fixture: per scenario, each step's outcome, the lines, the handles and the reading. */
export async function baselineOf(c, dir) {
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  const { schema, problems } = c.readSchema(JSON.parse(read('schema.json')), c.BASE_KIT);
  if (problems.length > 0) throw new Error(`${dir}: ${problems.join(' ')}`);
  let policy = [];
  if (readdirSync(dir).includes('policy.json')) {
    const out = c.readPolicy(JSON.parse(read('policy.json')), schema);
    if (out.problems.length > 0) throw new Error(`${dir}/policy.json: ${out.problems.join(' ')}`);
    policy = out.policy;
  }
  const scenarios = {};
  for (const { id, steps } of c.readScenarios(read('scenarios.json'))) {
    let state = c.emptyState(schema);
    const outcomes = [];
    const io = {
      lines: () => state.lines,
      async send(draft, confirmed, opening) {
        const out = await c.post(state, draft, schema, NOW, { confirmed, policy, nonce: opening?.nonce });
        if (out.refusal) {
          outcomes.push({ refusal: out.refusal });
          return out.refusal;
        }
        state = out.state;
        outcomes.push({ added: out.added.map((l) => l.id) });
        return undefined;
      },
    };
    const played = await c.playScenario(steps, io, { nonce: NONCE });
    scenarios[id] = {
      ...(played.failed ? { failed: played.failed.index } : {}),
      outcomes,
      lines: state.lines,
      handles: state.handles,
      reading: c.consequitur(state.lines, state.handles, schema),
    };
  }
  return { now: NOW, nonce: NONCE, scenarios };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [src, cases, out] = process.argv.slice(2).map((p) => resolve(p));
  const c = await engineOf(src);
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(cases).sort()) {
    writeFileSync(join(out, `${name}.json`), `${JSON.stringify(await baselineOf(c, join(cases, name)), null, 2)}\n`);
    console.log(name);
  }
}
