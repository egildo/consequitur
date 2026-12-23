import { expect, it } from 'vitest';
import { ownKit } from './own-kit.ts';

it('a kit written by hand on the core alone reads a schema and posts', async () => {
  expect(await ownKit()).toEqual({ problems: [], refusal: null, gists: ['opened', 'metadata_set'], handles: { set: {}, value: { title: 'Minutes' } }, settled: true });
});
