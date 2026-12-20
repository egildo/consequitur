// The packages as a consumer gets them: each packed, installed from its tarball into an empty folder, and the
// README's quickstart run there, on each Node given (paths to node binaries), or on this one. Each Node also takes the
// fingerprint of every case, from its JSON and from its KDL, and must find the one in `cases/fingerprints.json`.
//   node scripts/consumer.mjs [node ...]

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'consequitur-consumer-'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

for (const name of ['consequitur', 'consequitur-kdl', 'consequitur-render']) run('pnpm', ['pack', '--pack-destination', dir], join(root, 'packages', name));
writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }));
const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz')).map((f) => join(dir, f));
run('npm', ['install', '--no-audit', '--no-fund', ...tarballs], dir);

const quickstart = /```js\n([\s\S]*?)```/.exec(readFileSync(join(root, 'README.md'), 'utf8'))[1];
writeFileSync(join(dir, 'quickstart.mjs'), quickstart);
writeFileSync(join(dir, 'imports.mjs'), "import 'consequitur'; import 'consequitur-kdl'; import 'consequitur-render';\n");
writeFileSync(
  join(dir, 'fingerprints.mjs'),
  `import { readFileSync } from 'node:fs';
import { BASE_KIT, fingerprint, readSchema } from 'consequitur';
import { fromKdl } from 'consequitur-kdl';
const file = (name) => readFileSync(${JSON.stringify(join(root, 'cases'))} + '/' + name, 'utf8');
for (const [name, frozen] of Object.entries(JSON.parse(file('fingerprints.json')))) {
  for (const json of [JSON.parse(file(name + '/schema.json')), fromKdl(file(name + '/schema.kdl')).json]) {
    const found = await fingerprint(readSchema(json, BASE_KIT).schema);
    if (found !== frozen) throw new Error(name + ': ' + found + ' is not ' + frozen);
  }
}
`,
);

// what the quickstart's own comments say it prints
const expected = 'approve → ready → value_set\nin_review\nready\n';
let failed = false;
for (const node of process.argv.length > 2 ? process.argv.slice(2) : [process.execPath]) {
  const version = run(node, ['--version'], dir).trim();
  run(node, ['imports.mjs'], dir);
  run(node, ['fingerprints.mjs'], dir);
  const out = run(node, ['quickstart.mjs'], dir);
  const ok = out === expected;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'FAILED'}  node ${version}${ok ? '' : `\n${out}`}`);
}
process.exit(failed ? 1 : 0);
