// A course that grants a certificate after enough minutes of supervised practice (`cases/course-credit/`): a domain
// with a rule of its own, `sum`, from the example kit. The totals, the goal and the certificate are followed step by
// step. Then the rule is changed so that equal sessions count once, and the old thread is read and played again.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COURSE_KIT, sumRule } from '../examples/course-kit.ts';
import { readApart, rehearseApart, type Kept } from '../examples/old-thread.ts';
import { consequitur, emptyState, post, readSchema, verifyThread, type Denunciation, type GistSchema, type Json, type Kit, type Schema, type ValueAcc } from '../src/index.ts';
import { checkKit, playScenario, readScenarios } from 'consequitur-scenarios';
import { strict, valuesOf } from './helpers.ts';

const NOW = '2026-10-20T10:00:00.000Z';
const NONCE = '0123456789abcdef0123456789abcdef';
const file = (name: string) => readFileSync(join(import.meta.dirname, '..', '..', '..', 'cases', 'course-credit', name), 'utf8');

const JSON_FORM = JSON.parse(file('schema.json')) as { gists: GistSchema[] };
const SCHEMA = strict(JSON_FORM, COURSE_KIT);
const stepsOf = (id: string) => readScenarios(file('scenarios.json')).find((s) => s.id === id)!.steps;

const CERTIFICATE: Denunciation = { sort: 'line', gist: 'issued', kin: 'user' };

/** Plays a scenario. A row for each step: its label, the total, whether the goal is met, how many times `reached` is written and whether a certificate is expected. */
async function play(id: string, schema: Schema = SCHEMA) {
  let state = emptyState(schema);
  const requests: Kept['requests'] = [];
  const rows: Array<[label: string, total: Json | undefined, met: boolean | undefined, reached: number, expected: boolean]> = [];
  const played = await playScenario(
    stepsOf(id),
    {
      lines: () => state.lines,
      async send(draft, confirmed, opening) {
        const out = await post(state, draft, schema, NOW, { confirmed, nonce: opening?.nonce });
        requests.push({ now: NOW, draft, answer: out.refusal ? { refusal: out.refusal } : { added: out.added.map((l) => l.id) } });
        state = out.state;
        return out.refusal;
      },
    },
    {
      nonce: NONCE,
      after({ step }) {
        const reading = consequitur(state.lines, state.handles, schema);
        const expected = reading.denunciations.length > 0;
        // nothing else is ever owed, and what is owed is a person's to write
        expect(reading.denunciations, step.label).toEqual(expected ? [CERTIFICATE] : []);
        expect(reading.settled, step.label).toBe(true);
        rows.push([step.label!, valuesOf(state.handles).minutes, reading.goals[0]?.met, state.lines.filter((l) => l.gist === 'reached').length, expected]);
      },
    },
  );
  return { rows, state, requests, failed: played.failed, refused: played.refused.map((r) => [r.step.label, r.refusal.code]) };
}

describe('the course', () => {
  it('counts both sessions of 30, takes one back, and expects the certificate only while the total stands', async () => {
    const { rows, refused, failed } = await play('granted');
    expect(failed).toBeUndefined();
    expect(rows).toEqual([
      ['enrol', undefined, undefined, 0, false],
      // a total nobody has stated does not reach the threshold
      ['goal', undefined, false, 0, false],
      ['session-1', 30, false, 0, false],
      ['session-2', 60, true, 1, true],
      ['correct-1', 30, false, 1, false],
      ['issue-early', 30, false, 1, false],
      ['session-3', 60, true, 1, true],
      ['issue-by-learner', 60, true, 1, true],
      ['issue', 60, true, 1, false],
      ['issue-again', 60, true, 1, false],
    ]);
    expect(refused).toEqual([
      ['issue-early', 'not-now'],
      ['issue-by-learner', 'not-now'],
      ['issue-again', 'not-now'],
    ]);
  });

  it('takes a positive whole number of minutes, written outright, and only from the office', async () => {
    const { rows, refused, failed } = await play('refused');
    expect(failed).toBeUndefined();
    expect(refused).toEqual([
      ['goal-by-learner', 'not-now'],
      ['session-by-learner', 'not-now'],
      ['zero', 'invalid-payload'],
      ['negative', 'invalid-payload'],
      ['fraction', 'invalid-payload'],
      ['text', 'invalid-payload'],
      ['reference', 'invalid-payload'],
      ['missing', 'invalid-payload'],
      ['correct-by-learner', 'not-now'],
      ['correct-a-correction', 'not-revocable'],
    ]);
    // the one session taken is the whole total, until it is corrected
    expect(rows.at(-3)).toEqual(['correct-by-learner', 30, false, 0, false]);
    expect(rows.at(-1)).toEqual(['correct-a-correction', undefined, false, 0, false]);
  });

  it('leaves an issued certificate standing after a correction, and nothing is owed', async () => {
    const { rows, state, failed } = await play('corrected-after-issue');
    expect(failed).toBeUndefined();
    expect(rows).toEqual([
      ['enrol', undefined, undefined, 0, false],
      ['goal', undefined, false, 0, false],
      ['session-1', 45, false, 0, false],
      // past the threshold, not on it
      ['session-2', 90, true, 1, true],
      ['issue', 90, true, 1, false],
      ['correct-1', 45, false, 1, false],
    ]);
    const issued = state.lines.find((l) => l.gist === 'issued')!;
    expect(consequitur(state.lines, state.handles, SCHEMA).inForce).toContain(issued.id);
  });

  it('expects no certificate until somebody sets the goal, which is then met at once', async () => {
    const { rows, refused, failed } = await play('goal-set-late');
    expect(failed).toBeUndefined();
    expect(rows).toEqual([
      ['enrol', undefined, undefined, 0, false],
      ['session-1', 30, undefined, 0, false],
      ['session-2', 60, undefined, 0, false],
      ['issue-early', 60, undefined, 0, false],
      ['goal', 60, true, 1, true],
    ]);
    expect(refused).toEqual([['issue-early', 'not-now']]);
  });

  it.each([[{}], [{ minutes: '30' }], [{ minutes: -5 }]])('reads a stored session the rule would not admit as stating nothing: %j', async (payload) => {
    // an old line, written under a kit that asked less of a session
    const lax = strict(JSON_FORM, { ...COURSE_KIT, rules: COURSE_KIT.rules.map((r) => (r === sumRule ? { ...sumRule, admit: () => undefined, expect: () => {} } : r)) });
    let { state } = await play('goal-set-late', lax);
    const out = await post(state, { writer: 'user::lbianchi', gist: 'session', payload }, lax, NOW);
    expect(out.refusal).toBeUndefined();
    expect(valuesOf(consequitur(out.state.lines, out.state.handles, SCHEMA).expected).minutes).toBe(60);
  });

  it('is not read when a sum does not say what it adds', () => {
    const gists = JSON_FORM.gists.map((g) => (g.gist === 'session' ? { ...g, rules: [{ rule: 'sum', key: 'minutes' }] } : g));
    expect(readSchema({ ...JSON_FORM, gists }, COURSE_KIT).problems).toEqual(['binding 0 of gist "session": a sum binding has exactly a key and a from.']);
  });
});

// The changed rule: equal sessions count once. What it has counted belongs to one reading, so it is kept beside that
// reading's accumulator and goes with it.
const counted = new WeakMap<ValueAcc, Set<Json>>();
const CHANGED_KIT: Kit = {
  ...COURSE_KIT,
  rules: COURSE_KIT.rules.map((rule) =>
    rule !== sumRule
      ? rule
      : {
          ...sumRule,
          expect(binding, line, acc) {
            const total = acc('value') as ValueAcc;
            const seen = counted.get(total) ?? new Set();
            counted.set(total, seen);
            const minutes = line.payload[binding.from as string];
            if (!seen.has(minutes)) sumRule.expect(binding, line, acc);
            seen.add(minutes);
          },
        },
  ),
};
const CHANGED = strict(JSON_FORM, CHANGED_KIT);

// a count kept in the module passes this check: the preview's first reading takes it in, and all that follow agree. The two tests below fail.
it.each([['sum', SCHEMA], ['the changed sum', CHANGED]])('%s keeps what the engine relies on', async (_, schema) => {
  // up to the certificate, which the changed rule refuses
  const steps = stepsOf('granted');
  expect(await checkKit(schema, steps.slice(0, steps.findIndex((s) => s.label === 'issue')), NOW)).toEqual([]);
});

describe('the course, once equal sessions count once', () => {
  it('reads the old lines with the goal no longer met, and its outcome still there', async () => {
    const { state } = await play('granted');
    const reached = state.lines.find((l) => l.gist === 'reached')!;
    const reading = consequitur(state.lines, state.handles, CHANGED);
    expect(valuesOf(reading.expected).minutes).toBe(30);
    expect(reading.goals).toMatchObject([{ met: false, outcome: reached.id }]);
    expect(reading.inForce).toContain(reached.id);
    // the certificate stands too, and nobody is asked for another
    expect(reading.denunciations).toMatchObject([{ sort: 'handle', key: 'minutes', expected: 30, found: 60 }]);
    expect((await verifyThread(state.lines, { schema: CHANGED, handles: state.handles })).claims).toMatchObject({ consistent: true, declaration: 'agrees', projection: 'differs' });

    // the first line read otherwise is the second session
    const apart = readApart(state.lines, SCHEMA, CHANGED)!;
    expect(apart.line.id).toBe(state.lines.filter((l) => l.gist === 'session')[1].id);
    expect([apart.was, apart.is].map((r) => [valuesOf(r.expected).minutes, r.goals[0].met])).toEqual([[60, true], [30, false]]);
  });

  it('plays the old requests again without ever writing the outcome, and refuses the certificate', async () => {
    const { state, requests } = await play('granted');
    const kept = { requests, lines: state.lines };
    // under its own kit every answer comes back, down to the ids
    expect(await rehearseApart(kept, SCHEMA)).toBeUndefined();
    const apart = (await rehearseApart(kept, CHANGED))!;
    expect(apart.at).toBe(4);
    expect(apart.added.map((l) => l.gist)).toEqual(['session']);

    const again = await play('granted', CHANGED);
    expect(again.rows).toEqual([
      ['enrol', undefined, undefined, 0, false],
      ['goal', undefined, false, 0, false],
      ['session-1', 30, false, 0, false],
      ['session-2', 30, false, 0, false],
      ['correct-1', 30, false, 0, false],
      ['issue-early', 30, false, 0, false],
      ['session-3', 30, false, 0, false],
      ['issue-by-learner', 30, false, 0, false],
    ]);
    expect(again.failed).toMatchObject({ step: { label: 'issue' }, refusal: { code: 'not-now' } });
  });
});
