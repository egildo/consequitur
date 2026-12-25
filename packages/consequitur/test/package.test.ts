// Each package imports what it is allowed, and no two export one name.
// The engine runs where its host runs (#7): it needs one package, and reads no clock, network, file or process. What
// it uses of the platform is Web Crypto, TextEncoder and structuredClone, which Node and browsers share.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const packages = join(import.meta.dirname, '..', '..');

/** A package's source files, without their comments. */
const sourcesOf = (name: string): Array<[string, string]> =>
  readdirSync(join(packages, name, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => {
    const text = readFileSync(join(packages, name, 'src', f), 'utf8');
    return [f, text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')];
  });

// what each package may import, and so declares (docs/explanation/decisions/the-core-holds-what-every-reader-must-agree-on.md)
it.each([
  ['consequitur', ['kdlet-guards']],
  ['consequitur-base-kit', ['consequitur']],
  ['consequitur-scenarios', ['consequitur']],
  ['consequitur-consolidation', ['consequitur', 'consequitur-scenarios']],
  ['consequitur-kdl', ['@bgotink/kdl', 'consequitur', 'kdlet-guards']],
  ['consequitur-render', ['consequitur']],
  ['consequitur-sqlite', ['consequitur']],
])('%s imports its own files and what it declares, and no other package', (name, allowed) => {
  const { dependencies = {}, peerDependencies = {} } = JSON.parse(readFileSync(join(packages, name, 'package.json'), 'utf8'));
  expect([...Object.keys(dependencies), ...Object.keys(peerDependencies)].sort()).toEqual(allowed);
  // a module and its host share one core: a second copy would bring a second `value` handle
  expect(Object.keys(peerDependencies)).toEqual(name === 'consequitur' ? [] : ['consequitur']);
  const src = join(packages, name, 'src') + sep;
  // the compiler's own scan: every form of import, with or without a semicolon
  const imported = sourcesOf(name).flatMap(([f, text]) =>
    ts.preProcessFile(text, true, true).importedFiles.map(({ fileName: to }) => {
      // a relative path that leaves src would reach another package by the back door
      if (to.startsWith('.')) return resolve(src, dirname(f), to).startsWith(src) ? undefined : to;
      // the store alone reaches past the engine, for the file it keeps
      if (name === 'consequitur-sqlite' && to.startsWith('node:')) return undefined;
      return to.split('/').slice(0, to.startsWith('@') ? 2 : 1).join('/');
    }),
  );
  expect([...new Set(imported.filter((i) => i !== undefined))].sort()).toEqual(allowed);
});

/** The names each package exports, types among them. */
function exportedNames(names: string[]): Record<string, string[]> {
  const entries = names.map((name) => join(packages, name, 'src', 'index.ts'));
  const program = ts.createProgram(entries, { module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ES2024, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, types: [] });
  const checker = program.getTypeChecker();
  return Object.fromEntries(names.map((name, i) => {
    const module = checker.getSymbolAtLocation(program.getSourceFile(entries[i]!)!)!;
    return [name, checker.getExportsOfModule(module).map((s) => s.name).sort()];
  }));
}

// 0.8.0: the names that left the core, and the one package each went to
const MOVED = {
  'consequitur-base-kit': 'BASE_KIT valueRule collectWriterRule joinRule leaveRule keepsSet keepsGoals matchesTarget settles',
  'consequitur-scenarios': 'playScenario readScenarios resolve draftOf prune stepsOf holed replayed checkKit Io Labels Played Pruned Scenario Step',
  'consequitur-consolidation': 'deriveSchema consolidate startDrill stepDrill Answer DerivedSchema SchemaConflict Consolidation Source Choice Drill Stop',
};

it('no two packages export one name, and each moved name is in its new package and not in the core', () => {
  const exported = exportedNames(['consequitur', ...Object.keys(MOVED), 'consequitur-kdl', 'consequitur-render', 'consequitur-sqlite']);
  const all = Object.values(exported).flat();
  expect(all.filter((n, at) => all.indexOf(n) < at)).toEqual([]);
  for (const [name, moved] of Object.entries(MOVED)) expect(exported[name]).toEqual(moved.split(' ').sort());
  const gone = Object.values(MOVED).join(' ').split(' ');
  expect(exported.consequitur!.filter((n) => gone.includes(n))).toEqual([]);
});

it.each(['consequitur', 'consequitur-base-kit', 'consequitur-scenarios', 'consequitur-consolidation'])('%s reads no clock, network, file or process', (name) => {
  const ambient = /\bDate\.now|\bnew Date\(\)|\bMath\.random|\bperformance\.|\bprocess\.|\bfetch\(|\bsetTimeout|\bsetInterval|\blocalStorage|\bdocument\.|\bwindow\.|\bnavigator\.|\brequire\(|\bBuffer\b/;
  expect(sourcesOf(name).filter(([, text]) => ambient.test(text)).map(([f]) => f)).toEqual([]);
});
