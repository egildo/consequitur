// Once a line is stamped, editing the state derived from it must leave its bytes unchanged (#6, §1).
// In 0.3.2 the value rule passed the payload's object through, so the handle and the line shared it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { consequitur, emptyState, post, schemaJson, verify, type Json, type LineDraft } from '../src/index.ts';
import { playScenario, readScenarios } from 'consequitur-scenarios';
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

it("changing the caller's draft while a post is pending changes neither the line nor who is judged", async () => {
  // in 0.4.0 the laws read the writer from the caller's draft after the line was stamped, so a writer of a kin
  // the schema does not judge, put there in between, skipped them (#7)
  const dir = join(import.meta.dirname, '..', '..', '..', 'cases', 'sibar-activity');
  const schema = strict(JSON.parse(readFileSync(join(dir, 'schema.json'), 'utf8')));
  const steps = readScenarios(readFileSync(join(dir, 'scenarios.json'), 'utf8')).find((s) => s.id === 'opinion')!.steps;
  const NOW = '2026-10-03T10:00:00.000Z';
  let state = emptyState(schema);
  let revoke: LineDraft | undefined;
  await playScenario(steps.slice(0, steps.findIndex((s) => s.confirmed) + 1), {
    lines: () => state.lines,
    async send(draft, confirmed) {
      // the revocation that needs confirmation is kept, not posted
      if (confirmed) return void (revoke = draft);
      const out = await post(state, draft, schema, NOW);
      state = out.state;
      return out.refusal;
    },
  });
  const pending = post(state, revoke!, schema, NOW);
  revoke!.writer = 'system::sibardoc';
  expect((await pending).refusal?.code).toBe('unconfirmed');

  revoke!.writer = 'user::mrossi';
  const confirmed = post(state, revoke!, schema, NOW, { confirmed: true });
  revoke!.writer = 'system::sibardoc';
  revoke!.payload.target = 'edited';
  const line = (await confirmed).added[0];
  expect(line.writer).toBe('user::mrossi');
  expect(line.payload.target).not.toBe('edited');
  expect(await verify(line)).toBe(true);
});
