// What a kit's kinds owe the engine (#6, §1), checked by `checkKit`: every case's scenarios with its kit keep
// it, and a kind planted to break each obligation is found.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kitOf } from '../../../cases/kits.ts';
import { checkKit, readScenarios, type Step } from '../src/index.ts';
import { combineKits, type HandleKind, type Json, type Kit, type LawKind, type RuleKind } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';
import { strict } from '../../consequitur/test/helpers.ts';

const cases = join(import.meta.dirname, '..', '..', '..', 'cases');
// a day after the editorial deadline, as the baseline plays the cases
const NOW = '2026-10-03T10:00:00.000Z';

const SCENARIOS = readdirSync(cases).filter((name) => !name.includes('.')).flatMap((name) => {
  const schema = strict(JSON.parse(readFileSync(join(cases, name, 'schema.json'), 'utf8')), kitOf(name));
  return readScenarios(readFileSync(join(cases, name, 'scenarios.json'), 'utf8')).map((s) => ({ name: `${name} ${s.id}`, schema, steps: s.steps }));
});

describe('the kit of each case', () => {
  it.each(SCENARIOS)('keeps what the engine relies on: $name', async ({ schema, steps }) => {
    expect(await checkKit(schema, steps, NOW)).toEqual([]);
  });
});

it('a confirmation the steps expect to be refused is no problem: the preview finds the verdict, the post asks for it', async () => {
  const { schema, steps } = SCENARIOS.find((s) => s.name === 'sibar-activity opinion')!;
  const at = steps.findIndex((s) => s.confirmed);
  const { confirmed: _, ...step } = steps[at];
  expect(await checkKit(schema, [...steps.slice(0, at), { ...step, refused: 'unconfirmed' }], NOW)).toEqual([]);
});

// --- kinds planted to break one obligation each, on the editorial case ------------------------------------------

const EDITORIAL = JSON.parse(readFileSync(join(cases, 'editorial-review', 'schema.json'), 'utf8')) as { gists: Array<{ gist: string; rules: Json[] }>; laws: Json[] };
const PUBLISHED: Step[] = readScenarios(readFileSync(join(cases, 'editorial-review', 'scenarios.json'), 'utf8')).find((s) => s.id === 'published')!.steps;

/** The editorial schema with one more rule on its opening gist, or one more law, read with the base kit and the planted kind. */
function planted(kind: { rule?: RuleKind; law?: LawKind }) {
  const kit: Kit = combineKits(BASE_KIT, { rules: kind.rule ? [kind.rule] : [], laws: kind.law ? [kind.law] : [] });
  const json = structuredClone(EDITORIAL);
  if (kind.rule) json.gists.find((g) => g.gist === 'submit')!.rules.push({ rule: kind.rule.rule });
  if (kind.law) json.laws.push({ law: kind.law.law, strength: 'refuse' });
  return strict(json, kit);
}

const bare = (name: string) => ({ read: () => ({ rule: name }) as never, admit: () => undefined });

describe('a kind that breaks an obligation', () => {
  it('shares an object with a line: it keeps the payload of the line it read as a value', async () => {
    const keep: RuleKind = {
      rule: 'keep',
      handles: ['value'],
      ...bare('keep'),
      expect(_binding, line, acc) {
        (acc('value') as Map<string, unknown>).set('opening', { value: line.payload, line: line.id, collected: false });
      },
    };
    const problems = await checkKit(planted({ rule: keep }), PUBLISHED, NOW);
    expect(problems[0]).toMatch(/^At "submit" by user::aconti, editing what the post or the preview returned changed the line "submit" .*: a kind shares an object with a line\.$/);
  });

  it('changes what it was handed: it writes into the handles it judges', async () => {
    const meddle: LawKind = {
      law: 'meddle',
      read: () => ({ law: 'meddle', strength: 'refuse' }),
      judge(_binding, before) {
        (before.handles.value as Record<string, Json>).meddled = true;
        return [];
      },
    };
    const problems = await checkKit(planted({ law: meddle }), PUBLISHED, NOW);
    expect(problems).toContain('At "submit" by user::aconti, the thread, its handles or the draft changed: a kind changed what it was handed.');
  });

  it('reads something besides its arguments: it keeps a count of its own between calls', async () => {
    let calls = 0;
    const fickle: LawKind = { law: 'fickle', read: () => ({ law: 'fickle', strength: 'refuse' }), judge: () => (++calls % 2 === 1 ? [{ detail: 'Odd.' }] : []) };
    const problems = await checkKit(planted({ law: fickle }), PUBLISHED, NOW);
    expect(problems).toContain('At "submit" by user::aconti, the preview and the post differ: a kind reads something besides its arguments.');
  });

  it('reads something besides its arguments: a law that asks for confirmation only every other time', async () => {
    let calls = 0;
    const fickle: LawKind = { law: 'fickle', read: () => ({ law: 'fickle', strength: 'confirm' }), judge: () => (++calls % 2 === 1 ? [{ detail: 'Odd.' }] : []) };
    const problems = await checkKit(planted({ law: fickle }), PUBLISHED, NOW);
    expect(problems).toContain('At "submit" by user::aconti, the preview and the post differ: a kind reads something besides its arguments.');
  });

  it('leaves a difference where it was: a handle kind whose answer does not make the handle equal', async () => {
    const stuck: HandleKind = {
      kind: 'stuck', roles: ['stuck'], empty: () => 0, start: () => null, expected: () => 1, diff: () => [],
      compare: () => [{ sort: 'handle', kind: 'stuck', key: 'k', expected: true }],
      answer: (_d, found) => ({ handle: found, role: 'stuck', payload: { key: 'k' } }),
    };
    const json = structuredClone(EDITORIAL) as typeof EDITORIAL & { records: Record<string, string> };
    json.records.stuck = 'stuck_set';
    json.gists.push({ gist: 'stuck_set', writers: ['system'], rules: [] } as never);
    json.laws = [];
    const problems = await checkKit(strict(json, combineKits(BASE_KIT, { handles: [stuck], rules: [] })), PUBLISHED.slice(0, 1), NOW);
    expect(problems).toEqual(['At "submit" by user::aconti, the thread did not settle: a handle kind\'s answer does not make the handle equal.']);
  });

  it('throws: the check says so, and does not throw itself', async () => {
    const broken: LawKind = {
      law: 'broken',
      read: () => ({ law: 'broken', strength: 'refuse' }),
      judge: () => {
        throw new Error('Nothing to judge with.');
      },
    };
    expect(await checkKit(planted({ law: broken }), PUBLISHED, NOW)).toEqual(['A kind threw: Nothing to judge with.']);
  });
});
