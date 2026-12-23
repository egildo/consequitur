// The contracts of a consolidation: the host says which ones the new thread applies, whatever the sources had. The
// sources are the warehouse's «Tuesday» and «Saved», and the contract refuses every payload, so the steps refused as
// `invalid-payload` show where it applies.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolidate, startDrill, stepDrill, type Choice, type Drill, type Source } from '../src/index.ts';
import { emptyState, post, withContracts, type Contract, type Schema } from 'consequitur';
import { playScenario, readScenarios, type Step } from 'consequitur-scenarios';
import { strict } from '../../consequitur/test/helpers.ts';

const NOW = '2026-10-13T10:00:00.000Z';
const caseFile = (file: string) => readFileSync(join(import.meta.dirname, '..', '..', '..', 'cases', 'warehouse-arrival', file), 'utf8');
const SCENARIOS = readScenarios(caseFile('scenarios.json'));

/** The warehouse's schema, changed by `edit` when one is given. */
function warehouse(edit: (json: any) => void = () => {}): Schema {
  const json = JSON.parse(caseFile('schema.json'));
  edit(json);
  return strict(json);
}

const SAME = warehouse();
// other conf with no conflict, since a version is never one
const NEXT = warehouse((json) => (json.version = 2));
// other conf with one conflict: the gist `comment`
const OPEN_COMMENT = warehouse((json) => delete json.gists.find((g: any) => g.gist === 'comment').when);
// other conf with one conflict: the gist that records a value, which SAME does not have
const NOTED = warehouse((json) => {
  json.records.value = 'noted';
  json.gists.find((g: any) => g.gist === 'metadata_set').gist = 'noted';
});

const REFUSE: Contract = { '~standard': { version: 1, vendor: 'test', validate: () => ({ issues: [{ message: 'never' }] }) } };

/** A scenario played to its end under a schema, as a source; its contracts are attached after, so they refuse nothing in it. */
async function source(id: string, schema: Schema, contracts?: Record<string, Contract>): Promise<Source> {
  let state = emptyState(schema);
  const steps = SCENARIOS.find((s) => s.id === id)!.steps;
  const io = {
    lines: () => state.lines,
    async send(...[draft, confirmed, opening]: Parameters<Parameters<typeof playScenario>[1]['send']>) {
      const out = await post(state, draft, schema, NOW, { confirmed, ...opening });
      if (out.refusal) return out.refusal;
      state = out.state;
      return undefined;
    },
  };
  const played = await playScenario(steps, io, { nonce: (id === 'tuesday' ? '00' : '11').repeat(16) });
  expect(played.failed).toBeUndefined();
  return { lines: state.lines, schema: contracts === undefined ? schema : withContracts(schema, contracts) };
}

/** A step without the prefix of its source, so the same one is found in either order. */
const bare = (step: Step): string => JSON.stringify(step).replace(/"[12]:/g, '"');

/** Walks a drill to its end, skipping every refused step, and gives the steps refused as `invalid-payload`, sorted. */
async function refused(start: Drill, conflict: Choice = { do: 'first' }): Promise<string[]> {
  const out: string[] = [];
  let drill = start;
  while (drill.status === 'going') {
    const { stop } = drill;
    if (stop?.at === 'step' && stop.refusal?.code === 'invalid-payload') out.push(bare(stop.step));
    drill = await stepDrill(drill, NOW, stop && (stop.at === 'schema' ? conflict : { do: 'skip' }));
  }
  expect(drill.status).toBe('done');
  return out.sort();
}

/** What a contract on `memo` refuses in the two scenarios: the memos, and the goals that would write one. */
const memos = (s: Step): boolean => s.gist === 'memo' || (s.gist === 'set_goal' && (s.payload as any).then === 'memo');
const count = (which: (s: Step) => boolean): number => SCENARIOS.filter((s) => s.id === 'tuesday' || s.id === 'saved').flatMap((s) => s.steps).filter(which).length;

describe('the contracts a drill is given', () => {
  it.each([
    ['equal schemas', SAME, SAME],
    ['different schemas with no conflict', SAME, NEXT],
    ['different schemas with a conflict', SAME, OPEN_COMMENT],
  ])('apply alike in either order of the sources: %s', async (_, one, other) => {
    // only one source has contracts, and they are not the ones chosen
    const a = await source('tuesday', one, { comment: REFUSE });
    const b = await source('saved', other);
    const options = { name: 'arrivals', contracts: { memo: REFUSE } };
    const forth = await refused(startDrill(consolidate(a, b), options));
    const back = await refused(startDrill(consolidate(b, a), options));
    expect(forth).toEqual(back);
    expect(forth).toHaveLength(count(memos));
    expect(forth.every((s) => memos(JSON.parse(s)))).toBe(true);
  });

  it('take the place of those the sources had, so {} means none', async () => {
    const a = await source('tuesday', SAME, { memo: REFUSE });
    for (const other of [SAME, NEXT]) {
      const b = await source('saved', other, { memo: REFUSE });
      for (const c of [consolidate(a, b), consolidate(b, a)]) {
        expect(await refused(startDrill(c, { name: 'arrivals', contracts: {} }))).toEqual([]);
      }
    }
    // the source keeps its own
    expect(a.schema.contracts).toEqual({ memo: REFUSE });
  });
});

describe('a host that forgets the contracts', () => {
  it.each([
    ['equal schemas', SAME],
    ['different schemas', NEXT],
  ])('is stopped before any step, whichever source has them: %s', async (_, other) => {
    const a = await source('tuesday', SAME, { memo: REFUSE, comment: REFUSE });
    const b = await source('saved', other);
    const says = 'The sources have contracts for comment, memo: say which the new thread applies.';
    expect(() => startDrill(consolidate(a, b), { name: 'arrivals' })).toThrow(says);
    expect(() => startDrill(consolidate(b, a), { name: 'arrivals' })).toThrow(says);
  });

  it('is told each gist once, when both sources have contracts', async () => {
    const c = consolidate(await source('tuesday', SAME, { memo: REFUSE }), await source('saved', SAME, { memo: REFUSE, comment: REFUSE }));
    expect(() => startDrill(c)).toThrow('The sources have contracts for comment, memo: say which the new thread applies.');
  });

  it('is not stopped when no source has a contract, an empty record included', async () => {
    const c = consolidate(await source('tuesday', SAME, {}), await source('saved', SAME));
    const drill = startDrill(c);
    expect(Object.keys(drill)).not.toContain('contracts');
    expect(await refused(drill)).toEqual([]);
  });
});

describe('a contract the new thread cannot take', () => {
  it.each([
    ['equal schemas', SAME],
    ['different schemas with a conflict', OPEN_COMMENT],
  ])('is refused at the start when no source has its gist: %s', async (_, other) => {
    const c = consolidate(await source('tuesday', SAME), await source('saved', other));
    expect(() => startDrill(c, { name: 'arrivals', contracts: { memmo: REFUSE } })).toThrow('The gist "memmo" has no schema, so it takes no contract.');
  });

  it('is refused at the start when its gist is a record of either source, in either order', async () => {
    const a = await source('tuesday', SAME);
    const b = await source('saved', NOTED);
    for (const c of [consolidate(a, b), consolidate(b, a)]) {
      for (const gist of ['metadata_set', 'noted']) {
        expect(() => startDrill(c, { name: 'arrivals', contracts: { [gist]: REFUSE } })).toThrow(`The gist "${gist}" is a record, which the engine writes: it takes no contract.`);
      }
    }
  });

  it('is given to the drill, not to startDrill, when only a part written by hand brings its gist', async () => {
    const c = consolidate(await source('tuesday', SAME), await source('saved', OPEN_COMMENT));
    expect(() => startDrill(c, { name: 'arrivals', contracts: { remark: REFUSE } })).toThrow('The gist "remark" has no schema');
    const part = { gist: 'remark', writers: ['user'], rules: [] };
    const known = await stepDrill({ ...startDrill(c, { name: 'arrivals' }), contracts: { remark: REFUSE } }, NOW, { do: 'by-hand', part });
    expect(known.schema!.contracts).toEqual({ remark: REFUSE });
  });

  it('is refused by stepDrill when a part written by hand takes its gist away, and the drill before it still goes on', async () => {
    const c = consolidate(await source('tuesday', SAME), await source('saved', OPEN_COMMENT));
    const drill = startDrill(c, { name: 'arrivals', contracts: { comment: REFUSE } });
    const part = { gist: 'remark', writers: ['user'], rules: [] };
    await expect(stepDrill(drill, NOW, { do: 'by-hand', part })).rejects.toThrow('The gist "comment" has no schema, so it takes no contract.');
    expect(await refused(drill, { do: 'second' })).toHaveLength(count((s) => s.gist === 'comment'));
  });
});
