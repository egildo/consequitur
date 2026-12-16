// Once a line is stamped, editing the state derived from it must leave its bytes unchanged (#6, §1).
// In 0.3.2 the value rule passed the payload's object through, so the handle and the line shared it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { consequitur, emptyState, playScenario, post, readScenarios, schemaJson, verify, type Json } from '../src/index.ts';
import { strict, valuesOf } from './helpers.ts';

const SCHEMA = strict(JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'cases', 'editorial-review', 'schema.json'), 'utf8')));

it('editing a handle leaves the stamped line unchanged', async () => {
  const payload = { title: { text: 'T' }, version: 'v1', authors: ['aconti'], editor: 'drusso' };
  const out = await post(emptyState(SCHEMA), { gist: 'submit', writer: 'user::aconti', payload }, SCHEMA, '2026-10-03T10:00:00.000Z');
  expect(out.refusal).toBeUndefined();
  const before = JSON.stringify(out.state.lines);

  (valuesOf(out.state.handles).title as Record<string, Json>).text = 'edited';

  expect(JSON.stringify(out.state.lines)).toBe(before);
  for (const line of out.state.lines) expect(await verify(line)).toBe(true);
});

it("editing a goal's reading leaves the goal's line and the schema unchanged", async () => {
  // in 0.3.2 the trace carried parts of the goal's `when`, and of the schema's guards, as they were
  const steps = readScenarios(readFileSync(join(import.meta.dirname, '..', '..', '..', 'cases', 'editorial-review', 'scenarios.json'), 'utf8')).find((s) => s.id === 'published')!.steps;
  let state = emptyState(SCHEMA);
  await playScenario(steps.slice(0, 3), {
    lines: () => state.lines,
    async send(draft) {
      const out = await post(state, draft, SCHEMA, '2026-10-03T10:00:00.000Z');
      state = out.state;
      return out.refusal;
    },
  });
  const schema = JSON.stringify(schemaJson(SCHEMA));
  const reading = consequitur(state.lines, state.handles, SCHEMA);
  const edit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null) return;
    for (const inner of Object.values(value)) edit(inner);
    if (Array.isArray(value)) value.push('edited');
    else (value as Record<string, Json>).edited = true;
  };
  edit(reading.goals);

  for (const line of state.lines) expect(await verify(line)).toBe(true);
  expect(JSON.stringify(schemaJson(SCHEMA))).toBe(schema);
});
