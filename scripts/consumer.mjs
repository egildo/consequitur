// The packages as a consumer gets them: each packed, installed from its tarball into an empty folder, and the
// README's quickstart run there, on each Node given (paths to node binaries), or on this one. Each Node also takes the
// fingerprint of every case, from its JSON and from its KDL, and must find the one in `cases/fingerprints.json`, plays the
// course's scenarios with the example kit, and consolidates two of its threads, against the installed packages. A second
// folder gets the core's tarball and nothing else, and runs a kit written by hand there. The store runs only on a Node that
// has `node:sqlite`, 22.13 or later.
//   node scripts/consumer.mjs [node ...]

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ts from 'typescript';

const root = join(import.meta.dirname, '..');
const tmp = mkdtempSync(join(tmpdir(), 'consequitur-consumer-'));
const dir = join(tmp, 'all');
const alone = join(tmp, 'core');
// not the synchronous form, so that what does not wait on each other runs together
const run = async (cmd, args, cwd) => (await promisify(execFile)(cmd, args, { cwd, encoding: 'utf8' })).stdout;

const names = ['consequitur', 'consequitur-base-kit', 'consequitur-scenarios', 'consequitur-consolidation', 'consequitur-kdl', 'consequitur-render', 'consequitur-sqlite'];
await Promise.all(names.map((name) => run('pnpm', ['pack', '--pack-destination', tmp], join(root, 'packages', name))));
const tarballs = readdirSync(tmp).filter((f) => f.endsWith('.tgz')).map((f) => join(tmp, f));
const install = async (folder, packed) => {
  mkdirSync(folder);
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }));
  await run('npm', ['install', '--no-audit', '--no-fund', ...packed], folder);
};
await Promise.all([install(dir, tarballs), install(alone, tarballs.filter((f) => /consequitur-\d[^/]*$/.test(f)))]);
const others = names.slice(1).filter((name) => existsSync(join(alone, 'node_modules', name)));
if (others.length > 0) throw new Error('the core alone brought ' + others.join(', '));
// `.pnpmfile.cjs` sorts these, so that one source packs into one archive
for (const name of names) {
  const packed = JSON.parse(readFileSync(join(dir, 'node_modules', name, 'package.json'), 'utf8'));
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    const keys = Object.keys(packed[field] ?? {});
    if (String(keys) !== String([...keys].sort())) throw new Error(`${name} is packed with its ${field} out of order, so it would not pack the same twice: ${keys.join(', ')}`);
  }
}

const quickstart = /```js\n([\s\S]*?)```/.exec(readFileSync(join(root, 'README.md'), 'utf8'))[1];
writeFileSync(join(dir, 'quickstart.mjs'), quickstart);
writeFileSync(join(dir, 'imports.mjs'), "import 'consequitur'; import 'consequitur-base-kit'; import 'consequitur-scenarios'; import 'consequitur-consolidation'; import 'consequitur-kdl'; import 'consequitur-render';\n");
// The kits of the cases are TypeScript, which Node 20 cannot run: their types are stripped here. The example kit already
// imports the packages by name; `kits.ts` is in no package and imports by path, so its paths are replaced.
const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: true };
const strip = (path) => ts.transpileModule(readFileSync(join(root, path), 'utf8'), { compilerOptions }).outputText;
writeFileSync(join(dir, 'course-kit.mjs'), strip('packages/consequitur/examples/course-kit.ts'));
writeFileSync(
  join(dir, 'kits.mjs'),
  strip('cases/kits.ts').replace('../packages/consequitur/examples/course-kit.ts', './course-kit.mjs').replace('../packages/consequitur/src/index.ts', 'consequitur').replace('../packages/consequitur-base-kit/src/index.ts', 'consequitur-base-kit'),
);
writeFileSync(join(alone, 'own-kit.mjs'), strip('packages/consequitur/test/own-kit.ts').replace('../src/index.ts', 'consequitur'));
writeFileSync(
  join(alone, 'core.mjs'),
  `import { deepStrictEqual } from 'node:assert';
import { ownKit } from './own-kit.mjs';
deepStrictEqual(await ownKit(), { problems: [], refusal: null, gists: ['opened', 'metadata_set'], handles: { set: {}, value: { title: 'Minutes' } }, settled: true });
`,
);
writeFileSync(
  join(dir, 'cases.mjs'),
  `import { readFileSync } from 'node:fs';
import { emptyState, fingerprint, post, readSchema } from 'consequitur';
import { consolidate, startDrill, stepDrill } from 'consequitur-consolidation';
import { checkKit, readScenarios } from 'consequitur-scenarios';
import { fromKdl } from 'consequitur-kdl';
import { kitOf } from './kits.mjs';
const file = (name) => readFileSync(${JSON.stringify(join(root, 'cases'))} + '/' + name, 'utf8');
for (const [name, frozen] of Object.entries(JSON.parse(file('fingerprints.json')))) {
  for (const json of [JSON.parse(file(name + '/schema.json')), fromKdl(file(name + '/schema.kdl')).json]) {
    const found = await fingerprint(readSchema(json, kitOf(name)).schema);
    if (found !== frozen) throw new Error(name + ': ' + found + ' is not ' + frozen);
  }
}
// the check plays each step, and says so when one is not taken or refused as the scenario writes it
const { schema } = readSchema(JSON.parse(file('course-credit/schema.json')), kitOf('course-credit'));
for (const { id, steps } of readScenarios(file('course-credit/scenarios.json'))) {
  const problems = await checkKit(schema, steps, '2026-10-20T10:00:00.000Z');
  if (problems.length > 0) throw new Error('course-credit, ' + id + ': ' + problems.join(' '));
}
// two courses made one: the contract the drill is given refuses both sessions, and a thread opens once
const NOW = '2026-10-20T10:00:00.000Z';
const course = async () => {
  let state = emptyState(schema);
  for (const [gist, payload] of [['enrolled', { threshold: 60, office: ['mrossi'] }], ['session', { minutes: 30 }]]) {
    const out = await post(state, { writer: 'user::mrossi', gist, payload }, schema, NOW);
    if (out.refusal) throw new Error('the drill, ' + gist + ': ' + out.refusal.detail);
    state = out.state;
  }
  return { lines: state.lines, schema };
};
const never = { '~standard': { version: 1, vendor: 'consumer', validate: () => ({ issues: [{ message: 'never' }] }) } };
let drill = startDrill(consolidate(await course(), await course()), { contracts: { session: never } });
const refused = [];
while (drill.status === 'going') {
  if (drill.stop) refused.push(drill.stop.step.gist + ' ' + drill.stop.refusal.code);
  drill = await stepDrill(drill, NOW, drill.stop && { do: 'skip' });
}
if (drill.status !== 'done' || refused.join() !== 'session invalid-payload,enrolled unreconcilable,session invalid-payload') throw new Error('the drill: ' + drill.status + ', ' + refused.join());
`,
);

writeFileSync(
  join(dir, 'sqlite.mjs'),
  `import { deepStrictEqual } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';
import { openStore, threadsIn } from 'consequitur-sqlite';
const copies = mkdtempSync('copies-');
const { schema } = readSchema(JSON.parse(readFileSync(${JSON.stringify(join(root, 'cases/release-2/schema.json'))}, 'utf8')), BASE_KIT);
const open = () => openStore(copies + '/threads.db', 'one', { schema, code: 'consumer', copies });
let store = await open();
const draft = { gist: 'opened', writer: 'user::ana', payload: { approvers: ['ana'] } };
const { ref } = await store.preview(draft, '2026-12-23T10:00:00.000Z');
const told = await store.submit('request', ref, draft.writer, '2026-12-23T10:00:00.000Z');
await store.copy();
store.close();
store = await open();
deepStrictEqual([store.read().lines.at(-1).id, store.copied(), await store.verify(), threadsIn(copies + '/threads.db')], [told.head, 'matches', { ok: true }, ['one']]);
store.close();
`,
);

// what the quickstart's own comments say it prints
const expected = 'approve → ready → value_set\nin_review\nready\n';
let failed = false;
for (const node of process.argv.length > 2 ? process.argv.slice(2) : [process.execPath]) {
  const version = await run(node, ['--version'], dir);
  const [major, minor] = version.slice(1).split('.').map(Number);
  const sqlite = major > 22 || (major === 22 && minor >= 13);
  const [out] = await Promise.all([run(node, ['quickstart.mjs'], dir), ...(sqlite ? [run(node, ['sqlite.mjs'], dir)] : []), run(node, ['imports.mjs'], dir), run(node, ['cases.mjs'], dir), run(node, ['core.mjs'], alone)]);
  const ok = out === expected;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'FAILED'}  node ${version.trim()}${sqlite ? '' : ', without the store'}${ok ? '' : `\n${out}`}`);
}
process.exit(failed ? 1 : 0);
