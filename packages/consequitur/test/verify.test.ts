// verifyThread (#6, §2): each claim of the issue's table, and the finding that stands against it. The threads are
// the 0.3.2 baseline's, so they are real ones, stored as a host would have stored them.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { consequitur, readPolicy, verifyThread, type EventLine, type Handles, type Json, type Seal } from '../src/index.ts';
import { strict } from './helpers.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const fixture = (name: string, id: string): { lines: EventLine[]; handles: Handles } =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'baseline', `${name}.json`), 'utf8')).scenarios[id];
const schemaOf = (name: string) => strict(JSON.parse(readFileSync(join(root, 'cases', name, 'schema.json'), 'utf8')));

// the case as the baseline's lines were written under it
const EDITORIAL = schemaOf('../packages/consequitur/test/baseline/cases/editorial-review');
const { lines, handles } = fixture('editorial-review', 'published');
const sealOf = (ls: EventLine[], last = ls.length - 1): Seal => ({ first: ls[0].id, last: ls[last].id });
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('verifyThread', () => {
  it('a whole thread, its checkpoint, its schema and its handles: every claim holds, and nothing is owed', async () => {
    const v = await verifyThread([...lines].reverse(), { checkpoint: sealOf(lines), schema: EDITORIAL, handles });
    expect(v).toEqual({ claims: { consistent: true, revision: 'matches', declaration: 'agrees', projection: 'agrees' }, findings: [], owed: [] });
  });

  it('without a checkpoint the revision is unknown: a truncated tail reads as a whole shorter thread', async () => {
    const short = lines.slice(0, -3);
    expect((await verifyThread(short)).claims).toEqual({ consistent: true, revision: 'unknown', declaration: 'not-checked', projection: 'not-checked' });
    // the checkpoint the host kept apart is what tells them apart
    const v = await verifyThread(short, { checkpoint: sealOf(lines) });
    expect(v.claims.revision).toBe('differs');
    expect(v.findings).toEqual([{ at: 'checkpoint', why: 'last-not-found' }]);
  });

  it('a checkpoint earlier on the chain: the lines extend it, and the newer tail is not proven', async () => {
    expect((await verifyThread(lines, { checkpoint: sealOf(lines, 5) })).claims.revision).toBe('extends');
  });

  it('a checkpoint of another thread: its first line is not this one', async () => {
    const other = fixture('release', 'two-releases').lines;
    const v = await verifyThread(lines, { checkpoint: sealOf(other) });
    expect(v.claims.revision).toBe('differs');
    expect(v.findings).toEqual([{ at: 'checkpoint', why: 'first-differs' }]);
  });

  it('no lines: a new thread without a checkpoint, a missing history with one', async () => {
    expect((await verifyThread([])).claims).toMatchObject({ consistent: true, revision: 'unknown' });
    const v = await verifyThread([], { checkpoint: sealOf(lines) });
    expect(v.claims.revision).toBe('differs');
    expect(v.findings).toEqual([{ at: 'checkpoint', why: 'history-missing' }]);
  });

  it('a payload changed in storage: the hash names the line, and no later claim is made', async () => {
    const changed = copy(lines);
    (changed[0].payload as Record<string, Json>).title = 'Altro titolo';
    const v = await verifyThread(changed, { checkpoint: sealOf(lines), schema: EDITORIAL, handles });
    expect(v.claims).toEqual({ consistent: false, revision: 'unknown', declaration: 'not-checked', projection: 'not-checked' });
    expect(v.findings).toEqual([{ at: 'hash', line: lines[0].id }]);
  });

  it('a broken chain is a finding that names the break, and never throws: an id twice, a gap', async () => {
    expect((await verifyThread([...lines, lines[2]])).findings).toEqual([{ at: 'chain', broken: { kind: 'duplicate-id', line: lines[2].id } }]);
    expect((await verifyThread([...lines.slice(0, 4), ...lines.slice(5)])).findings).toEqual([{ at: 'chain', broken: { kind: 'gap', after: lines[3].id } }]);
  });

  it('what storage gives that is not a line is a finding at its index, an unhashed key included', async () => {
    const v = await verifyThread([lines[0], null, 'x', { ...lines[1], note: 'added later' }, { ...lines[2], timestamp: 'yesterday' }]);
    expect(v.claims.consistent).toBe(false);
    expect(v.findings.map((f) => f.at === 'envelope' && [f.index, f.why])).toEqual([
      [1, 'it is not an object'],
      [2, 'it is not an object'],
      [3, 'it holds "note", which the hash does not cover'],
      [4, 'its timestamp is not an ISO instant'],
    ]);
  });

  it('an empty slot in the array is a finding at its index, not an exception', async () => {
    const sparse: unknown[] = [lines[0]];
    sparse[2] = lines[1];
    expect((await verifyThread(Array(1))).findings).toEqual([{ at: 'envelope', index: 0, why: 'it is not an object' }]);
    expect((await verifyThread(sparse)).findings).toEqual([{ at: 'envelope', index: 1, why: 'it is not an object' }]);
  });

  it('a thread read by a schema it does not declare: the declaration differs, and no reading is made', async () => {
    const v = await verifyThread(lines, { schema: schemaOf('release'), handles });
    expect(v.claims).toMatchObject({ consistent: true, declaration: 'differs', projection: 'not-checked' });
    expect(v.findings).toEqual([{ at: 'declaration', declared: { schema: 'editorial-review', version: 1 }, schema: { name: 'release', version: 1 } }]);
  });

  it('a handle edited apart from the thread: the projection differs, and the finding says which value', async () => {
    const edited = copy(handles);
    (edited.value as Record<string, Json>).status = 'draft';
    const v = await verifyThread(lines, { schema: EDITORIAL, handles: edited });
    expect(v.claims.projection).toBe('differs');
    expect(v.findings).toEqual([{ at: 'projection', denunciation: expect.objectContaining({ sort: 'handle', kind: 'value', key: 'status', found: 'draft' }) }]);
  });

  it('what the policy leaves is no fault: SIBAR agrees with its policy', async () => {
    const SIBAR = schemaOf('sibar-activity');
    const { policy } = readPolicy(JSON.parse(readFileSync(join(root, 'cases', 'sibar-activity', 'policy.json'), 'utf8')), SIBAR);
    const sibar = fixture('sibar-activity', 'opinion');
    expect((await verifyThread(sibar.lines, { schema: SIBAR, handles: sibar.handles, policy })).claims.projection).toBe('agrees');
  });

  it('a line still owed is work outstanding, not a fault: a goal met whose outcome is not written yet', async () => {
    const publish = lines.findIndex((l) => l.writer.startsWith('goal::'));
    const before = lines.slice(0, publish);
    // the handles as the reading expects them: a host that applied every change, and has not posted the outcome
    const v = await verifyThread(before, { schema: EDITORIAL, handles: copy(consequitur(before, {}, EDITORIAL).expected) });
    expect(v.claims.projection).toBe('agrees');
    expect(v.owed).toEqual([expect.objectContaining({ sort: 'line', gist: lines[publish].gist })]);
  });
});

