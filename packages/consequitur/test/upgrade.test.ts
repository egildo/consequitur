// An upgrade from 0.8.0 on its own histories (`histories/`). That the reading and the answers hold is in
// `histories.test.ts`; here is what a host does about the lines it already has, and about what was in flight.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kitOf } from '../../../cases/kits.ts';
import { refusedToday } from '../examples/refused-today.ts';
import { admit, dryRun, emptyState, post, type EventLine, type Handles, type LineDraft, type LineId, type Review, type Schema } from '../src/index.ts';
import { strict } from './helpers.ts';

interface Step { attach?: string; draft: LineDraft; review?: Review; added: LineId[]; handles: Handles }
interface History { on: string; schema: unknown; steps: Step[]; lines: EventLine[] }

const NOW = '2026-12-24T10:00:00.000Z';
const dir = join(import.meta.dirname, 'histories');
const history = (id: string): History => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as History;
const schemaOf = (h: History): Schema => strict(h.schema, kitOf(h.on));
/** The thread as it stood when a step was sent. */
const before = (h: History, at: number) => ({
  lines: h.lines.slice(0, h.steps.slice(0, at).flatMap((s) => s.added ?? []).length),
  handles: h.steps.slice(0, at).filter((s) => s.attach === undefined).at(-1)?.handles ?? emptyState(schemaOf(h)).handles,
});

describe('the lines admission would refuse today', () => {
  it('are found on the threads of 0.8.0, and no other line is named', () => {
    const found = Object.fromEntries(
      readdirSync(dir).map((file) => file.replace(/\.json$/, '')).flatMap((id) => {
        const h = history(id);
        const lines = refusedToday(h.lines, schemaOf(h)).map(({ line }) => h.steps.findIndex((s) => s.added?.[0] === line));
        return lines.length === 0 ? [] : [[id, lines]];
      }),
    );
    expect(found).toEqual({ 'fill-reserved-key': [2], 'goal-checks-nobody-meets': [1, 2] });
  });

  it('go on acting: the fill of 0.8.0 still sets the reserved key when its selector is stated, and the review shows it', async () => {
    const h = history('fill-reserved-key');
    const schema = schemaOf(h);
    const at = h.steps.findIndex((s) => s.draft?.payload.key === 'mode');
    const state = before(h, at);
    const { review } = await dryRun(state, h.steps[at].draft, schema, NOW);
    expect(review!.changes).toContainEqual(expect.objectContaining({ key: 'status', after: 'closed' }));
  });

  it('are found in a goal too, by the outcome it will write', async () => {
    const h = history('fill-reserved-key');
    const raw = structuredClone(h.schema) as { gists: Array<{ gist: string; writers: string[] }> };
    raw.gists.find((g) => g.gist === 'fill')!.writers.push('goal');
    const schema = strict(raw, kitOf(h.on));
    const goal = (use: LineDraft['payload'][string]): LineDraft => ({
      gist: 'set_goal', writer: 'user::ana', payload: { name: 'g', when: { line: { gist: 'comment' } }, then: 'fill', with: { key: 'status', value: 'closed', use } },
    });
    const opened = (await post(emptyState(schema), h.steps[0].draft, schema, NOW)).state;
    expect(admit(opened.lines, goal({ $value: 'mode' }), schema, NOW)).toMatchObject({ code: 'invalid-payload', detail: expect.stringContaining('"use"') });
    // selected by another word, the fill never applies
    expect(admit(opened.lines, goal('other'), schema, NOW)).toBeUndefined();
  });
});

describe('a fill whose `where` has two fields', () => {
  const h = history('fill-reserved-key');
  const raw = structuredClone(h.schema) as { gists: Array<{ gist: string; rules: Array<Record<string, unknown>> }> };
  raw.gists.find((g) => g.gist === 'fill')!.rules[0].where = { kind: 'data', use: 'x' };
  const schema = strict(raw, kitOf(h.on));
  const refusal = async (payload: LineDraft['payload']) => {
    const { state } = await post(emptyState(schema), h.steps[0].draft, schema, NOW);
    return admit(state.lines, { gist: 'fill', writer: 'user::ana', payload }, schema, NOW)?.detail;
  };

  it('is refused for a reference in one of them, known or not and at any depth, unless the other already keeps it from applying', async () => {
    expect(await refusal({ key: 'k', value: 1, kind: 'data', use: { $value: 'name' } })).toContain('The key "use" selects whether the fill applies');
    expect(await refusal({ key: 'k', value: 1, kind: 'data', use: ['a', { b: { $value: 'nobody' } }] })).toContain('The key "use" selects');
    expect(await refusal({ key: 'k', value: 1, kind: { $value: 'm' }, use: { $value: 'm' } })).toContain('The key "kind" selects');
    expect(await refusal({ key: 'k', value: 1, kind: 'note', use: { $value: 'm' } })).toBeUndefined();
    expect(await refusal({ key: 'k', value: 1, use: { $value: 'm' } })).toBeUndefined();
    expect(await refusal({ key: 'k', value: 1, kind: 'data', use: 'x', note: { $value: 'm' } })).toBeUndefined();
  });
});

describe('a review made by 0.8.0', () => {
  it('of a draft refused today is refused, by the rule and not as stale, and nothing is appended', async () => {
    const h = history('fill-reserved-key');
    const state = before(h, 2);
    const out = await post(state, h.steps[2].draft, schemaOf(h), NOW, { reviewed: h.steps[2].review! });
    expect(out.refusal).toMatchObject({ code: 'invalid-payload' });
    expect(out.refusal).not.toHaveProperty('review');
    expect(out.state).toBe(state);
  });

  it('is stale once the head has moved', async () => {
    // a line that changes nothing the draft does stands between the two, so only the head differs
    const h = history('fill-where-literal');
    const out = await post(before(h, 3), h.steps[2].draft, schemaOf(h), NOW, { reviewed: h.steps[2].review! });
    expect(out.refusal).toMatchObject({ code: 'stale-review' });
  });
});
