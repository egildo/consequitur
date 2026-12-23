// What the head of a thread does not cover (#7): the handles stored beside the lines, and the schema that reads them.
// Handles left behind are found by verifyThread, rebuilt from the lines with what the package exports, and, if nobody
// looks, answered by the next post with records the thread already has.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kitOf } from '../../../cases/kits.ts';
import { answer, consequitur, dryRun, emptyState, inOrder, post, reconcile, verifyThread, type EventLine, type Handles, type LineDraft, type Policy, type Schema, type ThreadState } from '../src/index.ts';
import { playScenario, readScenarios } from 'consequitur-scenarios';
import { strict } from './helpers.ts';

const cases = join(import.meta.dirname, '..', '..', '..', 'cases');
const json = (name: string) => JSON.parse(readFileSync(join(cases, name, 'schema.json'), 'utf8'));
const schemaOf = (name: string) => strict(json(name), kitOf(name));
const T0 = '2026-10-02T10:00:00.000Z';

/** The handles the lines account for, as the authority guide gives it: nothing is written, and what the policy leaves is left out. */
function rebuilt(lines: EventLine[], schema: Schema, policy: Policy = []): Handles {
  const { handles } = emptyState(schema);
  const reading = consequitur(lines, handles, schema);
  const denunciations = answer(reading, handles, policy).filter((d) => d.sort === 'handle');
  return reconcile({ ...reading, denunciations }, handles, schema).handles;
}

/** Plays a scenario, and hands over the state before and after each post. */
async function played(name: string, id: string, each: (before: ThreadState, after: ThreadState) => Promise<void> | void, until?: string): Promise<{ schema: Schema; state: ThreadState }> {
  const schema = schemaOf(name);
  const { steps } = readScenarios(readFileSync(join(cases, name, 'scenarios.json'), 'utf8')).find((s) => s.id === id)!;
  let state = emptyState(schema);
  await playScenario(until === undefined ? steps : steps.slice(0, steps.findIndex((s) => s.label === until) + 1), {
    lines: () => state.lines,
    async send(draft, confirmed) {
      const out = await post(state, draft, schema, T0, { confirmed });
      if (out.refusal) return out.refusal;
      await each(state, out.state);
      state = out.state;
      return undefined;
    },
  });
  return { schema, state };
}

const SCENARIOS = readdirSync(cases)
  .filter((name) => existsSync(join(cases, name, 'scenarios.json')))
  .flatMap((name) => readScenarios(readFileSync(join(cases, name, 'scenarios.json'), 'utf8')).map((s) => [name, s.id] as const));

describe('handles stored apart from the lines', () => {
  it.each(SCENARIOS)('%s, %s: after every post the lines rebuild them, and handles left behind are found', async (name, id) => {
    const schema = schemaOf(name);
    let posts = 0;
    await played(name, id, async (before, after) => {
      posts++;
      expect(rebuilt(after.lines, schema)).toEqual(after.handles);
      const behind = JSON.stringify(before.handles) !== JSON.stringify(after.handles);
      const { claims } = await verifyThread(after.lines, { schema, handles: before.handles });
      expect(claims.projection).toBe(behind ? 'differs' : 'agrees');
    });
    expect(posts).toBeGreaterThan(0);
  });

  it('left behind and not looked at, the next post writes their records again', async () => {
    let before!: ThreadState;
    const { schema, state } = await played('release', 'two-releases', (b) => void (before = b), 'tag-r1');
    const built: LineDraft = { gist: 'built', writer: 'system::mac', payload: { tag: 'R1.0', outputs: {} } };
    const gists = async (handles: Handles) => (await post({ lines: state.lines, handles }, built, schema, T0)).added.map((l) => `${l.gist} ${l.payload.key ?? ''}`.trim());
    expect(await gists(rebuilt(state.lines, schema))).toEqual(['built', 'value_set built']);
    // the tag's record is on the thread already
    expect(await gists(before.handles)).toEqual(['built', 'value_set built', 'value_set tag']);
  });

  it('what the policy leaves is not rebuilt: the lines do not say what it is', async () => {
    const { schema, state } = await played('editorial-review', 'published', () => {}, 'request');
    const policy: Policy = [{ leave: { kind: 'value', key: 'status' } }];
    const values = rebuilt(state.lines, schema, policy).value as Record<string, unknown>;
    expect(values).toEqual({ title: 'Le biblioteche civiche nel 2030', version: 'v1' });
    expect(rebuilt(state.lines, schema).value).toHaveProperty('status', 'in_review');
  });
});

describe('a review, when what governs the thread changes and the head does not', () => {
  const approve: LineDraft = { gist: 'approve', writer: 'user::cneri', payload: { version: 'v2' } };
  const opened = () => played('editorial-review', 'published', () => {}, 'bgalli-v2');

  it('is stale when a handle was changed beside the thread', async () => {
    const { schema, state } = await opened();
    const { review } = await dryRun(state, approve, schema, T0);
    const handles = { ...state.handles, value: { ...(state.handles.value as object), title: 'Un altro titolo' } };
    const out = await post({ lines: state.lines, handles }, approve, schema, T0, { reviewed: review });
    expect(out.refusal?.code).toBe('stale-review');
    expect(out.added).toEqual([]);
  });

  it('is stale when a rule of the schema writes something else', async () => {
    const { schema, state } = await opened();
    const { review } = await dryRun(state, approve, schema, T0);
    const changed = json('editorial-review');
    changed.gists.find((g: { gist: string }) => g.gist === 'publish').rules[0].value = 'released';
    const out = await post(state, approve, strict(changed), T0, { reviewed: review });
    expect(out.refusal?.code).toBe('stale-review');
    expect(inOrder(out.state.lines)).toEqual(inOrder(state.lines));
  });
});
