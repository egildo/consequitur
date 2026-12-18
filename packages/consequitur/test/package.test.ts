// The engine runs where its host runs (#7): it needs one package, and reads no clock, network, file or process. What
// it uses of the platform is Web Crypto, TextEncoder and structuredClone, which Node and browsers share.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => {
  const text = readFileSync(join(root, 'src', f), 'utf8');
  return [f, text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')] as const;
});

it('imports its own files and the one package it declares', () => {
  const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  expect(Object.keys(dependencies)).toEqual(['kdlet-guards']);
  const imported = sources.flatMap(([, text]) => [...text.matchAll(/^(?:import|export|\}).*? from '([^']+)';|\bimport\(?\s*'([^']+)'/gm)].map((m) => (m[1] ?? m[2])!));
  expect([...new Set(imported.filter((i) => !i.startsWith('.')))]).toEqual(['kdlet-guards']);
});

it('reads no clock, network, file or process', () => {
  const ambient = /\bDate\.now|\bnew Date\(\)|\bMath\.random|\bperformance\.|\bprocess\.|\bfetch\(|\bsetTimeout|\bsetInterval|\blocalStorage|\bdocument\.|\bwindow\.|\bnavigator\.|\brequire\(|\bBuffer\b/;
  expect(sources.filter(([, text]) => ambient.test(text)).map(([f]) => f)).toEqual([]);
});
