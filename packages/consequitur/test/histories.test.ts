// What 0.8.0 did, held against the code of today (`test/histories/`, written by `scripts/histories.mjs` from the v0.8.0
// tag). A schema without `edition` reads its stored lines as it did, at every head and not only the last, since a later
// revocation can hide an earlier difference. Each draft is then posted again from the head it was posted at, with the
// review 0.8.0 gave: that is a review pending across the upgrade. The answers are the same but for the refusals below,
// which are what 0.9 asks of a host, and which the changelog names.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain script, without types
import { player } from '../../../scripts/histories.mjs';
import { kitOf } from '../../../cases/kits.ts';
import * as core from '../src/index.ts';
import type { EventLine, Handles, LineDraft, LineId, Reading, Refusal, Review } from '../src/index.ts';

type Step = { attach: string } | { draft: LineDraft; review?: Review; refusal?: Refusal; added: LineId[]; handles: Handles; reading: Reading };
interface History { on: string; schema: unknown; policy?: unknown; steps: Step[]; lines: EventLine[] }

/** The drafts 0.8.0 took and the code of today refuses, by history and step. */
const NEWLY_REFUSED: Record<string, string> = {
  // a reference in the field a fill's `where` names
  'fill-reserved-key#2': 'invalid-payload',
  // a goal whose check names a gist the schema lacks, and one whose check holds `$writer`
  'goal-checks-nobody-meets#1': 'invalid-payload',
  'goal-checks-nobody-meets#2': 'invalid-payload',
};

/** Refused by 0.8.0 and today with the same code, for another reason: the draft breaks two rules, and a contract is asked last. */
const REWORDED: Record<string, string> = {
  'fill-reserved-key#4': 'The key "use" selects whether the fill applies',
};

const engine = { ...core, kitOf };
const dir = join(import.meta.dirname, 'histories');
const json = (value: unknown) => JSON.parse(JSON.stringify(value));
const met = new Set<string>();

describe('what 0.8.0 did', () => {
  for (const file of readdirSync(dir).sort()) {
    const id = file.replace(/\.json$/, '');
    const history = JSON.parse(readFileSync(join(dir, file), 'utf8')) as History;

    it(`${id}: reads the same at every head, and gives the same answers`, async () => {
      const p = player(engine, history);
      const before = { lines: [] as EventLine[], handles: core.emptyState(p.schema).handles };
      for (const [at, step] of history.steps.entries()) {
        const name = `${id}#${at}`;
        if ('attach' in step) {
          p.attach(step.attach);
          continue;
        }
        p.resume({ ...before });
        const now = await p.send(step.draft, step.review);
        if (NEWLY_REFUSED[name] !== undefined) {
          expect(step.refusal, name).toBeUndefined();
          expect(now.refusal, name).toMatchObject({ code: NEWLY_REFUSED[name] });
          expect(now.added, name).toEqual([]);
          met.add(name);
        } else {
          const { draft: _draft, ...then } = step;
          if (REWORDED[name] !== undefined) {
            expect(now.refusal.detail, name).toContain(REWORDED[name]);
            now.refusal.detail = then.refusal!.detail;
            met.add(name);
          }
          expect(now, name).toEqual(then);
        }
        before.lines = history.lines.slice(0, before.lines.length + step.added.length);
        before.handles = step.handles;
        const reading = json(core.consequitur(before.lines, before.handles, p.schema));
        // a policy counts a reading as settled; it changes nothing else
        expect(history.policy ? { ...reading, settled: step.reading.settled } : reading, name).toEqual(step.reading);
        const checkpoint = { first: before.lines[0].id, last: before.lines.at(-1)!.id };
        const { claims } = await core.verifyThread(before.lines, { schema: p.schema, handles: before.handles, policy: p.policy, checkpoint });
        expect(claims, name).toEqual({ consistent: true, revision: 'matches', declaration: 'agrees', projection: 'agrees' });
      }
      expect(before.lines).toHaveLength(history.lines.length);
    }, 60_000);
  }

  it('every refusal listed was met', () => {
    expect([...met].sort()).toEqual(Object.keys({ ...NEWLY_REFUSED, ...REWORDED }).sort());
  });
});
