// The fingerprint of a schema (#8): what it is taken of, and what it does and does not tell apart. The values of the
// cases are frozen in `cases/fingerprints.json` and checked, from JSON and from KDL, in consequitur-kdl's tests and
// by `scripts/consumer.mjs`. The one here was first computed in Python, from the recipe alone.

import { describe, expect, it } from 'vitest';
import { fingerprint, readSchema, verify, withContracts, type EventLine } from '../src/index.ts';
import { BASE_KIT } from 'consequitur-base-kit';
import { strict } from './helpers.ts';

const OPEN = {
  gist: 'open',
  writers: ['user'],
  rules: [
    { rule: 'value', key: 'città', from: 'città', required: true },
    { rule: 'value', key: 'soglia', value: 1.5 },
  ],
};
const SMALL = {
  name: 'small',
  version: 1,
  opening: 'open',
  authority: 'system::host',
  records: { value: 'value_set', join: 'joined', leave: 'left' },
  gists: [OPEN, ...['value_set', 'joined', 'left'].map((gist) => ({ gist, writers: ['system'], rules: [] }))],
};
const of = (json: unknown) => fingerprint(strict(json));

/** The same value with every object's keys in the opposite order. */
const turned = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(turned) : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, turned(v)])) : value;

describe('fingerprint', () => {
  it('is the frozen one, for a schema with an accent and a fraction', async () => {
    const { name: _name, version: _version, ...unnamed } = SMALL;
    expect(await of(unnamed)).toBe('schema-v1:690534b1e75fb81bf7d5311e457c68733334d41691eda90fcbb6f66518bcae2c');
  });

  it('is the same for the same conf: its keys in another order, its empty parts written or left out', async () => {
    expect(await of(turned(SMALL))).toBe(await of(SMALL));
    expect(await of({ ...SMALL, sets: [], judged: [], guards: {}, laws: [] })).toBe(await of(SMALL));
  });

  it.each<[string, object]>([
    ['a binding', { gists: [{ ...OPEN, rules: [OPEN.rules[0], { ...OPEN.rules[1], value: 2 }] }, ...SMALL.gists.slice(1)] }],
    ['the order of two bindings', { gists: [{ ...OPEN, rules: [...OPEN.rules].reverse() }, ...SMALL.gists.slice(1)] }],
    ['the order of two gists', { gists: [...SMALL.gists].reverse() }],
    ['the version alone', { version: 2 }],
  ])('tells apart %s', async (_name, change) => {
    expect(await of({ ...SMALL, ...change })).not.toBe(await of(SMALL));
  });

  it('tells apart a flag left out and one that is false: what a key of a binding means is the kind\'s to say', async () => {
    const flagged = (flag: object) => of({ ...SMALL, gists: [{ ...OPEN, rules: [{ rule: 'value', key: 'a', from: 'a', ...flag }] }, ...SMALL.gists.slice(1)] });
    expect(await flagged({ required: false })).not.toBe(await flagged({}));
  });

  it('says nothing of the code: the contracts are not in it, as the kit is not', async () => {
    const schema = strict(SMALL);
    const strictTitle = { '~standard': { version: 1 as const, vendor: 'test', validate: (value: unknown) => ({ value }) } };
    expect(await fingerprint(withContracts(schema, { open: strictTitle }))).toBe(await fingerprint(schema));
  });

  it('is not given for a schema that did not read: every one of those would have the same', async () => {
    await expect(fingerprint(readSchema({ ...SMALL, opening: 'nobody' }, BASE_KIT).schema)).rejects.toThrow('did not read');
  });

  it('is never taken for a line id', async () => {
    const line = { id: await of(SMALL), previous: null, gist: 'open', writer: 'user::a', timestamp: '2026-10-01T09:00:00.000Z', payload: {} } as EventLine;
    expect(await verify(line)).toBe(false);
  });
});
