// The 0.3.2 baseline of #6: every scenario of every case, as 0.3.2 played it (`test/baseline/`, written by
// `scripts/baseline.mjs` from the v0.3.2 tag). Stored lines must still verify and read the same: the changelog
// promises it in every release, so a difference there is a fault in the engine, not a reason to write the
// fixtures again. Playing the scenarios again must make the same lines: a difference there changes what a post
// writes, so it moves the second number, and the changelog says so.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain script, without types
import { baselineOf } from '../../../scripts/baseline.mjs';
import * as core from '../src/index.ts';
import * as baseKit from 'consequitur-base-kit';
import * as scenarios from 'consequitur-scenarios';
import { strict } from './helpers.ts';

const c = { ...core, ...baseKit, ...scenarios };

const fixtures = join(import.meta.dirname, 'baseline');
const cases = join(import.meta.dirname, '..', '..', '..', 'cases');
/** The folder of a case as 0.3.2 had it: frozen beside the fixtures once the case itself has moved on. */
const caseOf = (name: string) => (existsSync(join(fixtures, 'cases', name)) ? join(fixtures, 'cases', name) : join(cases, name));
const json = (value: unknown) => JSON.parse(JSON.stringify(value));

for (const file of readdirSync(fixtures).filter((f) => f.endsWith('.json')).sort()) {
  const name = file.replace(/\.json$/, '');
  const fixture = JSON.parse(readFileSync(join(fixtures, file), 'utf8'));
  const schema = strict(JSON.parse(readFileSync(join(caseOf(name), 'schema.json'), 'utf8')));

  describe(`the 0.3.2 baseline of ${name}`, () => {
    for (const [id, stored] of Object.entries<any>(fixture.scenarios)) {
      it(`${id}: the stored lines verify and read as they did`, async () => {
        for (const line of stored.lines) expect(await c.verify(line), line.id).toBe(true);
        expect(json(c.consequitur(stored.lines, stored.handles, schema))).toEqual(stored.reading);
      });
    }

    it('plays every scenario to the same lines, handles and reading', async () => {
      const played = json(await baselineOf(c, caseOf(name)));
      for (const id of Object.keys(fixture.scenarios)) expect(played.scenarios[id], id).toEqual(fixture.scenarios[id]);
      expect(Object.keys(played.scenarios)).toEqual(Object.keys(fixture.scenarios));
    });
  });
}
