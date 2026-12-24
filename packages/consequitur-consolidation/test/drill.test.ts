// The drill of a consolidation: the replay walked into the new thread one step at a time, stopped at a schema
// conflict or at a step it cannot play, and answered by a choice. The cases are read from their own files, and
// the sources are played as test/consolidate.test.ts plays them.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolidate, type Consolidation, type Source, startDrill, stepDrill, type Choice, type Drill, type Stop } from '../src/index.ts';
import { consequitur, emptyState, inOrder, post, readPolicy, verify, type LineDraft, type Policy, type Refusal, type Schema, type Seal, type ThreadState } from 'consequitur';
import { playScenario, readScenarios, type Io, type Step } from 'consequitur-scenarios';
import { strict } from '../../consequitur/test/helpers.ts';

const NOW = '2026-10-13T10:00:00.000Z';
const NONCE = '00'.repeat(16);
// a second source gets its own nonce, so it is not the first one again
const NONCE_SECOND = '11'.repeat(16);
// the drill's own nonce: the new thread's first line declares it
const NONCE_DRILL = 'aa'.repeat(16);
const casePath = (...parts: string[]) => join(import.meta.dirname, '..', '..', '..', 'cases', ...parts);

const WAREHOUSE = strict(JSON.parse(readFileSync(casePath('warehouse-arrival', 'schema.json'), 'utf8')));
const SIBAR = strict(JSON.parse(readFileSync(casePath('sibar-activity', 'schema.json'), 'utf8')));
const EDITORIAL = strict(JSON.parse(readFileSync(casePath('editorial-review', 'schema.json'), 'utf8')));

/** The steps of one scenario of a case. */
function scenario(domain: string, id: string): Step[] {
  const found = readScenarios(readFileSync(casePath(domain, 'scenarios.json'), 'utf8')).find((s) => s.id === id);
  if (found === undefined) throw new Error(`No scenario ${id} in ${domain}.`);
  return found.steps;
}

/** SIBAR's policy, read against its schema; a problem fails the test. */
function sibarPolicy(): Policy {
  const { policy, problems } = readPolicy(JSON.parse(readFileSync(casePath('sibar-activity', 'policy.json'), 'utf8')), SIBAR);
  expect(problems).toEqual([]);
  return policy;
}

/** A thread of a schema, posted to as a scenario's host would: its first line is declared with the nonce given. */
function host(schema: Schema, policy: Policy = []) {
  let state: ThreadState = emptyState(schema);
  const io: Io = {
    lines: () => state.lines,
    async send(draft: LineDraft, confirmed: boolean, opening?: { nonce?: string; from?: Seal[] }): Promise<Refusal | undefined> {
      const out = await post(state, draft, schema, NOW, { confirmed, policy, nonce: opening?.nonce, from: opening?.from });
      if (out.refusal) return out.refusal;
      state = out.state;
      return undefined;
    },
  };
  return { io, state: () => state };
}

/** A thread played to the end of its scenario, with the nonce given. */
async function finished(steps: Step[], schema: Schema, policy: Policy = [], nonce = NONCE): Promise<ThreadState> {
  const h = host(schema, policy);
  const played = await playScenario(steps, h.io, { nonce });
  expect(played.failed).toBeUndefined();
  return h.state();
}

const sourceOf = (thread: ThreadState, schema: Schema): Source => ({ lines: thread.lines, schema });

/** The warehouse's two sources, «Tuesday» and «Saved», and the consolidation of them. */
async function warehouse(): Promise<{ tuesday: ThreadState; saved: ThreadState; c: Consolidation }> {
  const tuesday = await finished(scenario('warehouse-arrival', 'tuesday'), WAREHOUSE);
  const saved = await finished(scenario('warehouse-arrival', 'saved'), WAREHOUSE, [], NONCE_SECOND);
  return { tuesday, saved, c: consolidate(sourceOf(tuesday, WAREHOUSE), sourceOf(saved, WAREHOUSE)) };
}

/** SIBAR's «first» and the editorial «published»: two schemas, eleven schema conflicts, the last three laws only one has. */
async function crossDomain(): Promise<Consolidation> {
  const first = await finished(scenario('sibar-activity', 'first'), SIBAR, sibarPolicy());
  const published = await finished(scenario('editorial-review', 'published'), EDITORIAL, [], NONCE_SECOND);
  return consolidate(sourceOf(first, SIBAR), sourceOf(published, EDITORIAL));
}

/** The new thread of a drill that has a schema. */
function threadOf(drill: Drill): ThreadState {
  if (drill.state === undefined) throw new Error('The drill has no thread yet.');
  return drill.state;
}

/** The schema of a drill that has one. */
function schemaOf(drill: Drill): Schema {
  if (drill.schema === undefined) throw new Error('The drill has no schema yet.');
  return drill.schema;
}

/** The stop a drill waits at. */
function stopOf(drill: Drill): Stop {
  if (drill.stop === undefined) throw new Error('The drill is not waiting at a stop.');
  return drill.stop;
}

/** The drill's fields as text, for a test that the drill is unchanged. */
const snapshot = (drill: Drill): string => JSON.stringify({ ...drill, labels: [...drill.labels] });

/**
 * Calls stepDrill until the drill is over or a stop appears. At a stop, `answer`, when given, is the choice and the
 * walk goes on; without one the walk ends at the stop. A walk that does not end fails the test.
 */
async function run(drill: Drill, answer?: Choice): Promise<Drill> {
  let d = drill;
  for (let calls = 0; calls < 500; calls++) {
    if (d.status !== 'going') return d;
    if (d.stop !== undefined && answer === undefined) return d;
    d = await stepDrill(d, NOW, d.stop === undefined ? undefined : answer);
  }
  throw new Error('The drill did not end.');
}

/** The eleven answers that resolve the conflicts of SIBAR and the editorial case: first, second, a part by hand, and keep for the three laws. */
function schemaAnswers(c: Consolidation): Choice[] {
  return [
    { do: 'first' },
    { do: 'second' },
    { do: 'by-hand', part: c.derived.conflicts[2].second },
    { do: 'first' },
    { do: 'second' },
    { do: 'first' },
    { do: 'second' },
    { do: 'first' },
    { do: 'keep' },
    { do: 'keep' },
    { do: 'keep' },
  ];
}

describe('starting a drill', () => {
  it('startDrill throws when the schemas differ and no name is given', async () => {
    const c = await crossDomain();
    expect(() => startDrill(c)).toThrow('The derived schema needs a name: the sources are read by different schemas.');
  });

  it('startDrill throws when the name is not lower kebab case', async () => {
    const c = await crossDomain();
    expect(() => startDrill(c, { name: 'Both Cases' })).toThrow('name must be in lower kebab case');
  });

  it('startDrill with a valid name does not throw on the cross-domain pair, whose probe answers each conflict as it fits', async () => {
    const c = await crossDomain();
    expect(() => startDrill(c, { name: 'both-cases' })).not.toThrow();
  });

  it('startDrill needs no name when both sources are read by one schema, and begins with an empty thread of it', async () => {
    const { c } = await warehouse();
    const drill = startDrill(c, { nonce: NONCE_DRILL });
    expect(drill.status).toBe('going');
    expect(drill.schema).toBe(WAREHOUSE);
    expect(threadOf(drill).lines).toEqual([]);
    expect(drill.stop).toBeUndefined();
  });

  it('startDrill stops at schema conflict 0 with that conflict, and has no thread and no schema yet', async () => {
    const c = await crossDomain();
    const drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    expect(drill.status).toBe('going');
    expect(drill.stop).toEqual({ at: 'schema', index: 0, conflict: c.derived.conflicts[0], problems: [] });
    expect(drill.state).toBeUndefined();
    expect(drill.schema).toBeUndefined();
    expect(drill.answers).toEqual(c.derived.conflicts.map(() => undefined));
  });

  it('a drill has no key for a name, nonce or policy it was not given, and keeps the ones it was', async () => {
    const { c } = await warehouse();
    const bare = startDrill(c);
    expect(Object.keys(bare)).not.toContain('name');
    expect(Object.keys(bare)).not.toContain('nonce');
    expect(Object.keys(bare)).not.toContain('policy');
    const policy: Policy = [];
    const named = startDrill(c, { nonce: NONCE_DRILL, policy });
    expect(named.nonce).toBe(NONCE_DRILL);
    expect(named.policy).toBe(policy);
  });
});

describe('answering schema conflicts', () => {
  it('first, second, by-hand and keep each record their answer and move the stop to the next conflict, 0 to 10', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    const stops: number[] = [];
    for (const answer of schemaAnswers(c)) {
      stops.push(stopOf(drill).index);
      drill = await stepDrill(drill, NOW, answer);
    }
    expect(stops).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(drill.answers).toEqual(['first', 'second', { by: c.derived.conflicts[2].second }, 'first', 'second', 'first', 'second', 'first', 'keep', 'keep', 'keep']);
  });

  it('keep and drop at a law only one source has are recorded and move the stop on, and the schema is derived after the last', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    for (let i = 0; i < 8; i++) drill = await stepDrill(drill, NOW, { do: 'first' });
    expect(stopOf(drill)).toMatchObject({ at: 'schema', index: 8, conflict: c.derived.conflicts[8] });
    drill = await stepDrill(drill, NOW, { do: 'keep' });
    expect(stopOf(drill)).toMatchObject({ at: 'schema', index: 9 });
    drill = await stepDrill(drill, NOW, { do: 'drop' });
    expect(stopOf(drill)).toMatchObject({ at: 'schema', index: 10 });
    drill = await stepDrill(drill, NOW, { do: 'keep' });
    expect(drill.stop).toBeUndefined();
    expect(drill.answers.slice(8)).toEqual(['keep', 'drop', 'keep']);
    expect(schemaOf(drill)).toMatchObject({ name: 'both-cases', version: 1 });
  });

  it('first, second and by-hand do not fit a law only one source has, and throw; abort there ends the drill', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    for (let i = 0; i < 8; i++) drill = await stepDrill(drill, NOW, { do: 'first' });
    await expect(stepDrill(drill, NOW, { do: 'first' })).rejects.toThrow('where it takes keep, drop or abort: the choice "first" does not fit');
    await expect(stepDrill(drill, NOW, { do: 'second' })).rejects.toThrow('does not fit');
    await expect(stepDrill(drill, NOW, { do: 'by-hand', part: 'x' })).rejects.toThrow('does not fit');
    expect(stopOf(drill)).toMatchObject({ at: 'schema', index: 8 });
    const aborted = await stepDrill(drill, NOW, { do: 'abort' });
    expect(aborted.status).toBe('aborted');
    expect(aborted.stop).toBeUndefined();
  });

  it('keep and drop do not fit a conflict that is not a law only one source has, and throw', async () => {
    const c = await crossDomain();
    const drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    await expect(stepDrill(drill, NOW, { do: 'keep' })).rejects.toThrow('where it takes first, second, by-hand or abort: the choice "keep" does not fit');
    await expect(stepDrill(drill, NOW, { do: 'drop' })).rejects.toThrow('the choice "drop" does not fit');
  });

  it('a by-hand part that does not read stops again at the same index, with problems, and the answer is not kept', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    for (const answer of schemaAnswers(c).slice(0, 7)) drill = await stepDrill(drill, NOW, answer);
    expect(stopOf(drill)).toMatchObject({ at: 'schema', index: 7 });

    const again = await stepDrill(drill, NOW, { do: 'by-hand', part: 'not-a-gist' });
    const stop = stopOf(again);
    expect(stop).toMatchObject({ at: 'schema', index: 7 });
    expect(stop.at === 'schema' && stop.problems.length).toBeGreaterThan(0);
    expect(again.answers[7]).toBeUndefined();
    expect(again.schema).toBeUndefined();
    expect(again.state).toBeUndefined();
  });

  it('a by-hand part that does not read is refused at its own conflict, not at the last one', async () => {
    const c = await crossDomain();
    const drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    const again = await stepDrill(drill, NOW, { do: 'by-hand', part: 'not-a-gist' });
    expect(stopOf(again)).toMatchObject({ at: 'schema', index: 0 });
    expect(again.answers[0]).toBeUndefined();
  });

  it('after the last answer the schema exists, named as given at version 1, and the state is an empty thread of it', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    for (const answer of schemaAnswers(c)) drill = await stepDrill(drill, NOW, answer);
    expect(drill.stop).toBeUndefined();
    expect(drill.status).toBe('going');
    expect(schemaOf(drill)).toMatchObject({ name: 'both-cases', version: 1 });
    expect(threadOf(drill)).toEqual(emptyState(schemaOf(drill)));
  });

  it('abort at a schema stop ends the drill, and a step on the ended drill throws', async () => {
    const c = await crossDomain();
    const aborted = await stepDrill(startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL }), NOW, { do: 'abort' });
    expect(aborted.status).toBe('aborted');
    expect(aborted.stop).toBeUndefined();
    await expect(stepDrill(aborted, NOW, { do: 'first' })).rejects.toThrow('The drill is over.');
    await expect(stepDrill(aborted, NOW)).rejects.toThrow('The drill is over.');
  });

  it('a choice that does not fit a schema stop throws, and a missing choice throws too', async () => {
    const c = await crossDomain();
    const drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL });
    await expect(stepDrill(drill, NOW, { do: 'skip' })).rejects.toThrow('does not fit');
    await expect(stepDrill(drill, NOW, { do: 'again' })).rejects.toThrow('does not fit');
    await expect(stepDrill(drill, NOW)).rejects.toThrow('no choice was given');
  });
});

describe('walking the steps', () => {
  it('a plain walk plays exactly one step per call, so after k calls next is k and the thread has grown', async () => {
    const { c } = await warehouse();
    let drill = startDrill(c, { nonce: NONCE_DRILL });
    let lines = 0;
    for (let k = 1; k <= 5; k++) {
      drill = await stepDrill(drill, NOW);
      expect(drill.next).toBe(k);
      expect(threadOf(drill).lines.length).toBeGreaterThan(lines);
      lines = threadOf(drill).lines.length;
    }
  });

  it('the walk reaches the second source\'s opening, and stops there at a step stop refused as unreconcilable', async () => {
    const { c } = await warehouse();
    let drill = startDrill(c, { nonce: NONCE_DRILL });
    for (let k = 0; k < 13; k++) drill = await stepDrill(drill, NOW);
    const before = threadOf(drill).lines.length;
    drill = await run(drill);
    const stop = stopOf(drill);
    expect(stop).toMatchObject({ at: 'step', index: 13, step: c.steps[13] });
    expect(stop.at === 'step' && stop.refusal?.code).toBe('unreconcilable');
    expect(threadOf(drill).lines.length).toBe(before);
    expect(drill.next).toBe(13);
    expect(drill.status).toBe('going');
  });

  it('skip at that stop moves on: skipped is [13], and the walk ends done with the new thread settled', async () => {
    const { c } = await warehouse();
    const stopped = await run(startDrill(c, { nonce: NONCE_DRILL }));
    const skipped = await stepDrill(stopped, NOW, { do: 'skip' });
    expect(skipped.skipped).toEqual([13]);
    const done = await run(skipped);
    expect(done.status).toBe('done');
    expect(done.stop).toBeUndefined();
    const { lines, handles } = threadOf(done);
    expect(consequitur(lines, handles, schemaOf(done)).settled).toBe(true);
  });

  it('edit replaces the refused opening, plays it at once, and the walk ends done', async () => {
    const { c } = await warehouse();
    const stopped = await run(startDrill(c, { nonce: NONCE_DRILL }));
    const memo: Step = { writer: 'user::mrossi', gist: 'memo', payload: { text: 'Also Saved', assignTo: ['lbianchi'] } };
    const edited = await stepDrill(stopped, NOW, { do: 'edit', step: memo });
    expect(edited.edited).toEqual([13]);
    expect(edited.next).toBe(14);
    expect(edited.stop).toBeUndefined();
    expect(edited.steps[13]).toEqual(memo);
    expect(edited.steps[13].label).toBe(c.steps[13].label);
    const done = await run(edited);
    expect(done.status).toBe('done');
    expect(done.edited).toEqual([13]);
  });

  it('an edit keeps the old step\'s label when the new step has none', async () => {
    const { c } = await warehouse();
    const labelled = { ...c, steps: c.steps.map((step, i) => (i === 13 ? { ...step, label: '2:open' } : step)) };
    const stopped = await run(startDrill(labelled, { nonce: NONCE_DRILL }));
    const memo: Step = { writer: 'user::mrossi', gist: 'memo', payload: { text: 'Also Saved', assignTo: ['lbianchi'] } };
    const edited = await stepDrill(stopped, NOW, { do: 'edit', step: memo });
    expect(edited.steps[13].label).toBe('2:open');
  });

  it('again at a refused step stops at the same step with the same refusal until the cause is answered, then plays it', async () => {
    const { c } = await warehouse();
    // a comment by someone not on the team is refused; the host answers the cause by putting them on the team
    const newcomer: Step = { writer: 'user::newcomer', gist: 'comment', payload: { text: 'hello' } };
    const trial = { ...c, steps: [c.steps[0], newcomer] };
    const stopped = await run(startDrill(trial, { nonce: NONCE_DRILL }));
    const first = stopOf(stopped);
    expect(first).toMatchObject({ at: 'step', index: 1 });
    expect(first.at === 'step' && first.refusal?.code).toBe('not-now');

    const retried = await stepDrill(stopped, NOW, { do: 'again' });
    expect(stopOf(retried)).toEqual(first);

    const put = await post(threadOf(stopped), { writer: 'user::mrossi', gist: 'memo', payload: { text: 'welcome', assignTo: ['newcomer'] } }, WAREHOUSE, NOW, { policy: [] });
    expect(put.refusal).toBeUndefined();
    const answered: Drill = { ...stopped, state: put.state };
    const played = await stepDrill(answered, NOW, { do: 'again' });
    expect(played.stop).toBeUndefined();
    expect(played.next).toBe(2);
    expect(played.status).toBe('done');
  });

  it('a later step that points at a label a skipped step would have given stops with a why and no refusal', async () => {
    const { c } = await warehouse();
    const newcomer: Step = { label: 'L', writer: 'user::newcomer', gist: 'comment', payload: { text: 'x' } };
    const pointing: Step = { writer: 'user::mrossi', gist: 'comment', payload: { about: { $line: 'L' } } };
    const trial = { ...c, steps: [c.steps[0], newcomer, pointing] };
    const stopped = await run(startDrill(trial, { nonce: NONCE_DRILL }));
    expect(stopOf(stopped)).toMatchObject({ at: 'step', index: 1 });
    const why = await run(await stepDrill(stopped, NOW, { do: 'skip' }));
    const stop = stopOf(why);
    expect(stop).toMatchObject({ at: 'step', index: 2 });
    expect(stop.at === 'step' && stop.why).toContain('"L"');
    expect(stop).not.toHaveProperty('refusal');
  });

  it('abort at a step stop ends the drill, and the thread is the one so far', async () => {
    const { c } = await warehouse();
    const stopped = await run(startDrill(c, { nonce: NONCE_DRILL }));
    const aborted = await stepDrill(stopped, NOW, { do: 'abort' });
    expect(aborted.status).toBe('aborted');
    expect(aborted.stop).toBeUndefined();
    expect(threadOf(aborted).lines).toEqual(threadOf(stopped).lines);
    await expect(stepDrill(aborted, NOW, { do: 'skip' })).rejects.toThrow('The drill is over.');
  });

  it('a choice that does not fit a step stop throws, and a missing choice throws too', async () => {
    const { c } = await warehouse();
    const stopped = await run(startDrill(c, { nonce: NONCE_DRILL }));
    await expect(stepDrill(stopped, NOW, { do: 'first' })).rejects.toThrow('does not fit');
    await expect(stepDrill(stopped, NOW, { do: 'by-hand', part: 'x' })).rejects.toThrow('does not fit');
    await expect(stepDrill(stopped, NOW)).rejects.toThrow('no choice was given');
  });

  it('a choice given where the drill is not stopped throws', async () => {
    const { c } = await warehouse();
    await expect(stepDrill(startDrill(c, { nonce: NONCE_DRILL }), NOW, { do: 'skip' })).rejects.toThrow('not waiting at a stop');
  });
});

describe('a drill is a value', () => {
  it('stepping an earlier drill again gives an equal result, and the earlier drill is unchanged', async () => {
    const { c } = await warehouse();
    const drill = await run(startDrill(c, { nonce: NONCE_DRILL }));
    const before = snapshot(drill);
    const once = await stepDrill(drill, NOW, { do: 'skip' });
    const twice = await stepDrill(drill, NOW, { do: 'skip' });
    expect(twice).toEqual(once);
    expect(snapshot(drill)).toBe(before);
  });

  it('a step does not change the labels of the drill it is played from', async () => {
    const { c } = await warehouse();
    let drill = startDrill(c, { nonce: NONCE_DRILL });
    drill = await stepDrill(drill, NOW);
    drill = await stepDrill(drill, NOW);
    const before = [...drill.labels];
    const after = await stepDrill(drill, NOW);
    expect(after.labels.get('1:3')).toBeDefined();
    expect(after.labels).not.toBe(drill.labels);
    expect([...drill.labels]).toEqual(before);
  });
});

describe('the warehouse walked to the end', () => {
  it('the walk to the refused opening, skipped, and run to the end gives a settled thread that verifies and reads in order', async () => {
    const { c } = await warehouse();
    const done = await run(await stepDrill(await run(startDrill(c, { nonce: NONCE_DRILL })), NOW, { do: 'skip' }));
    expect(done.status).toBe('done');
    const { lines, handles } = threadOf(done);
    expect(lines.every(verify)).toBe(true);
    expect(() => inOrder(lines, schemaOf(done))).not.toThrow();
    expect(consequitur(lines, handles, schemaOf(done)).settled).toBe(true);
  });

  it('the first line declares the thread: the drill\'s nonce, the schema, and the sources the consolidation names', async () => {
    const { c } = await warehouse();
    const done = await run(await stepDrill(await run(startDrill(c, { nonce: NONCE_DRILL })), NOW, { do: 'skip' }));
    const first = inOrder(threadOf(done).lines, WAREHOUSE)[0];
    expect(first.thread).toEqual({ nonce: NONCE_DRILL, schema: 'warehouse-arrival', version: 1, from: c.from });
  });

  it('the seals name the sources: the new first line is neither source\'s first, and the second source\'s seal is its head', async () => {
    const { tuesday, saved, c } = await warehouse();
    const done = await run(await stepDrill(await run(startDrill(c, { nonce: NONCE_DRILL })), NOW, { do: 'skip' }));
    const newFirst = inOrder(threadOf(done).lines, WAREHOUSE)[0];
    expect(c.from[0].first).toBe(inOrder(tuesday.lines, WAREHOUSE)[0].id);
    expect(c.from[1].last).toBe(inOrder(saved.lines, WAREHOUSE).at(-1)?.id);
    expect(newFirst.id).not.toBe(c.from[0].first);
    expect(newFirst.id).not.toBe(c.from[1].first);
  });

  it('a line appended to the first source after the consolidation moves its head', async () => {
    const { tuesday, saved, c } = await warehouse();
    const out = await post(tuesday, { gist: 'comment', writer: 'user::lbianchi', payload: { text: 'two pallets damaged, again' } }, WAREHOUSE, NOW, { policy: [] });
    expect(out.refusal).toBeUndefined();
    const after = consolidate(sourceOf(out.state, WAREHOUSE), sourceOf(saved, WAREHOUSE));
    expect(after.from[0].last).not.toBe(c.from[0].last);
    expect(after.from[0].last).toBe(inOrder(out.state.lines, WAREHOUSE).at(-1)?.id);
  });

  it('the same walk twice, with the same nonce and NOW, gives the same line ids', async () => {
    const { c } = await warehouse();
    const walk = async () => threadOf(await run(await stepDrill(await run(startDrill(c, { nonce: NONCE_DRILL })), NOW, { do: 'skip' }))).lines.map((line) => line.id);
    const first = await walk();
    expect(first.length).toBeGreaterThan(0);
    expect(await walk()).toEqual(first);
  });
});

describe('the cross-domain drill', () => {
  it('keeping all three laws, with the old conflicts answered first, every step stops and is skipped, and the thread stays empty', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL, policy: sibarPolicy() });
    for (let i = 0; i < 8; i++) drill = await stepDrill(drill, NOW, { do: 'first' });
    for (let i = 0; i < 3; i++) drill = await stepDrill(drill, NOW, { do: 'keep' });
    const stops: Array<{ index: number; code?: string }> = [];
    for (let calls = 0; drill.status === 'going' && calls < 500; calls++) {
      const stop = drill.stop;
      if (stop?.at === 'step') {
        stops.push({ index: stop.index, code: stop.refusal?.code });
        drill = await stepDrill(drill, NOW, { do: 'skip' });
      } else {
        drill = await stepDrill(drill, NOW);
      }
    }
    expect(drill.status).toBe('done');
    expect(schemaOf(drill)).toMatchObject({ name: 'both-cases', version: 1 });
    // every step stopped: the first is refused by the keeps-set law (the editors would be empty), and the rest are
    // refused or point at a line of a skipped step
    expect(stops.map((s) => s.index)).toEqual(c.steps.map((_, i) => i));
    expect(stops[0]).toEqual({ index: 0, code: 'law' });
    expect(drill.skipped).toEqual(c.steps.map((_, i) => i));
    expect(threadOf(drill).lines).toEqual([]);
    expect(() => consequitur(threadOf(drill).lines, threadOf(drill).handles, schemaOf(drill))).not.toThrow();
  });

  it('keeping the SIBAR assignees law and dropping both editorial laws admits SIBAR\'s first step, which opens the new thread', async () => {
    const c = await crossDomain();
    let drill = startDrill(c, { name: 'both-cases', nonce: NONCE_DRILL, policy: sibarPolicy() });
    for (let i = 0; i < 8; i++) drill = await stepDrill(drill, NOW, { do: 'first' });
    drill = await stepDrill(drill, NOW, { do: 'keep' });
    drill = await stepDrill(drill, NOW, { do: 'drop' });
    drill = await stepDrill(drill, NOW, { do: 'drop' });
    expect(drill.stop).toBeUndefined();
    drill = await stepDrill(drill, NOW);
    expect(drill.stop).toBeUndefined();
    expect(drill.next).toBe(1);
    expect(threadOf(drill).lines.length).toBeGreaterThan(0);
    const first = inOrder(threadOf(drill).lines, schemaOf(drill))[0];
    expect(first.thread).toEqual({ nonce: NONCE_DRILL, schema: 'both-cases', version: 1, from: c.from });
  });
});

// #1: two sources whose goals each wrote the same outcome, an empty `ready`; the second revokes its own. The
// revoke's target was a $find of gist and payload, and it found the first source's outcome.
describe('a revoke of a goal outcome replays onto the outcome of the same goal', () => {
  const REVIEW = strict({
    name: 'review',
    version: 1,
    opening: 'submit',
    authority: 'system::review',
    records: { value: 'value_set', join: 'joined', leave: 'left' },
    gists: [
      { gist: 'submit', writers: ['user'], rules: [] },
      { gist: 'set_goal', writers: ['user'], rules: [{ rule: 'goal' }] },
      { gist: 'approve', writers: ['user'], rules: [] },
      { gist: 'ready', writers: ['goal'], rules: [] },
      { gist: 'unready', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['ready'] }] },
      { gist: 'value_set', writers: ['system'], rules: [] },
      { gist: 'joined', writers: ['system'], rules: [] },
      { gist: 'left', writers: ['system'], rules: [] },
    ],
  });
  const goal = { name: 'approved', when: { line: { gist: 'approve' } }, then: 'ready' };
  const opened: Step[] = [
    { writer: 'user::ed', gist: 'submit', payload: {} },
    { label: 'goal', writer: 'user::ed', gist: 'set_goal', payload: goal },
    { writer: 'user::ana', gist: 'approve', payload: {} },
  ];
  const outcomeOf = (lines: ThreadState['lines'], goalLine: string) => lines.find((l) => l.gist === 'ready' && l.writer === `goal::${goalLine}`)!;

  it('the second source revokes its outcome, and in the new thread the second goal\'s outcome is the one out of force', async () => {
    const first = await finished(opened, REVIEW);
    const second = await finished([...opened, { writer: 'user::ed', gist: 'unready', payload: { target: { $find: { gist: 'ready' } } } }], REVIEW, [], NONCE_SECOND);
    const c = consolidate(sourceOf(first, REVIEW), sourceOf(second, REVIEW));
    // the second opening is refused, as it always is, and skipped
    const done = await run(startDrill(c, { nonce: NONCE_DRILL }), { do: 'skip' });
    expect(done.status).toBe('done');

    const lines = threadOf(done).lines;
    const goals = inOrder(lines).filter((l) => l.gist === 'set_goal');
    expect(goals).toHaveLength(2);
    const reading = consequitur(lines, threadOf(done).handles, REVIEW);
    expect(reading.inForce).toContain(outcomeOf(lines, goals[0].id).id);
    expect(reading.revoked).toContain(outcomeOf(lines, goals[1].id).id);
  });
});

// Of two goals of one name the later is read, and a template gives every thread the same names: the second source's
// goal silenced the first's, and nothing said so.
describe('two sources with a goal of one name', () => {
  const REVIEW = strict({
    name: 'review',
    version: 1,
    opening: 'submit',
    authority: 'system::review',
    records: { value: 'value_set', join: 'joined', leave: 'left' },
    gists: [
      { gist: 'submit', writers: ['user'], rules: [] },
      { gist: 'set_goal', writers: ['user'], rules: [{ rule: 'goal' }] },
      { gist: 'drop_goal', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['set_goal'] }] },
      // sets a goal in the place of the one it names
      { gist: 'replan', writers: ['user'], rules: [{ rule: 'goal' }, { rule: 'revoke', from: 'of', gists: ['set_goal', 'replan'] }] },
      { gist: 'approve', writers: ['user'], rules: [] },
      { gist: 'ready', writers: ['goal'], rules: [] },
      { gist: 'value_set', writers: ['system'], rules: [] },
      { gist: 'joined', writers: ['system'], rules: [] },
      { gist: 'left', writers: ['system'], rules: [] },
    ],
  });
  const submit: Step = { writer: 'user::ed', gist: 'submit', payload: {} };
  const goal = (name: string, by = 'ana'): Step => ({ writer: 'user::ed', gist: 'set_goal', payload: { name, then: 'ready', when: { line: { gist: 'approve', writer: `user::${by}` } } } });
  const approve = (by: string): Step => ({ writer: `user::${by}`, gist: 'approve', payload: {} });
  const drillOf = async (first: Step[], second: Step[]) => {
    const c = consolidate(sourceOf(await finished(first, REVIEW), REVIEW), sourceOf(await finished(second, REVIEW, [], NONCE_SECOND), REVIEW));
    return startDrill(c, { nonce: NONCE_DRILL });
  };
  /** Skips the second opening, and walks to the next stop or the end. */
  const walk = async (from: Drill): Promise<Drill> => {
    let drill = from;
    while (drill.status === 'going') {
      if (drill.stop?.at === 'step' && drill.stop.step.gist !== 'submit') return drill;
      drill = await stepDrill(drill, NOW, drill.stop ? { do: 'skip' } : undefined);
    }
    return drill;
  };
  const goalsOf = (drill: Drill) => consequitur(threadOf(drill).lines, threadOf(drill).handles, REVIEW).goals.map((g) => [g.name, JSON.stringify(g.trace.condition)]);

  it('stops where the second would silence the first, says which, and leaves the thread as it was', async () => {
    const stopped = await walk(await drillOf([submit, goal('done')], [submit, goal('done', 'zoe')]));
    const line = threadOf(stopped).lines.find((l) => l.gist === 'set_goal')!;
    expect(stopped.stop).toEqual({ at: 'step', index: 3, step: goal('done', 'zoe'), why: 'Another goal of the same name would take the place of one that has not fired yet: "done".', replaces: [line.id] });
    expect(threadOf(stopped).lines).toHaveLength(2);
    // nothing has changed, so the same step stops again
    expect((await stepDrill(stopped, NOW, { do: 'again' })).stop).toEqual(stopped.stop);
  });

  it('goes on with another name, with the step left out, or with the first goal replaced', async () => {
    const stopped = await walk(await drillOf([submit, goal('done')], [submit, goal('done', 'zoe')]));
    const [ana, zoe] = ['ana', 'zoe'].map((by) => JSON.stringify((goal('', by).payload as { when: unknown }).when));
    expect(goalsOf(await stepDrill(stopped, NOW, { do: 'edit', step: goal('done-2', 'zoe') }))).toEqual([['done', ana], ['done-2', zoe]]);
    expect(goalsOf(await stepDrill(stopped, NOW, { do: 'skip' }))).toEqual([['done', ana]]);
    const replaced = await stepDrill(stopped, NOW, { do: 'replace' });
    expect(replaced.status).toBe('done');
    expect(goalsOf(replaced)).toEqual([['done', zoe]]);
  });

  it('asks again when the other name is taken too', async () => {
    const stopped = await walk(await drillOf([submit, goal('done'), goal('other')], [submit, goal('done', 'zoe')]));
    expect((await stepDrill(stopped, NOW, { do: 'edit', step: goal('other', 'zoe') })).stop).toMatchObject({ at: 'step', why: expect.stringContaining('"other"') });
  });

  it('does not ask about a goal a source replaced itself, nor one that has fired', async () => {
    expect((await walk(await drillOf([submit, goal('done'), goal('done', 'zoe')], [submit]))).status).toBe('done');
    expect((await walk(await drillOf([submit], [submit, goal('done'), goal('done', 'zoe')]))).status).toBe('done');
    // with another step between the two
    expect((await walk(await drillOf([submit], [submit, goal('done'), approve('leo'), goal('done', 'zoe')]))).status).toBe('done');
    expect((await walk(await drillOf([submit, goal('done'), approve('ana')], [submit, goal('done', 'zoe')]))).status).toBe('done');
  });

  it('asks once: a goal the second put in place is its own to replace', async () => {
    const stopped = await walk(await drillOf([submit, goal('done')], [submit, goal('done', 'zoe'), goal('done', 'leo')]));
    expect((await walk(await stepDrill(stopped, NOW, { do: 'replace' }))).status).toBe('done');
    // the first of the two left out, the other one asks
    expect((await walk(await stepDrill(stopped, NOW, { do: 'skip' }))).stop).toMatchObject({ index: 4, replaces: [expect.any(String)] });
  });

  it('asks once for a step that would leave two unread, and `replace` lets both go', async () => {
    const replan = (name: string, of: string): Step => ({ ...goal(name, 'zoe'), gist: 'replan', payload: { ...goal(name, 'zoe').payload, of: { $line: of } } });
    // the last step takes the name "b", and gives "a" back to the second's first goal, whose replan it undoes
    const second = [submit, { label: 'one', ...goal('a', 'zoe') }, { label: 'two', ...replan('c', 'one') }, replan('b', 'two')];
    let drill = await walk(await drillOf([submit, goal('a'), goal('b')], second));
    expect(drill.stop).toMatchObject({ index: 4, replaces: [expect.any(String)] });
    drill = await walk(await stepDrill(drill, NOW, { do: 'replace' }));
    expect(drill.stop).toMatchObject({ index: 6, why: expect.stringContaining('"a", "b"'), replaces: [expect.any(String), expect.any(String)] });
    expect((await stepDrill(drill, NOW, { do: 'replace' })).status).toBe('done');
  });

  it('asks about the first step of the second source too, and not about a goal the step revokes', async () => {
    let drill = await drillOf([submit, goal('done')], [submit, approve('leo')]);
    while (drill.stop === undefined) drill = await stepDrill(drill, NOW);
    expect(drill.stop).toMatchObject({ index: 2, refusal: { code: 'unreconcilable' } });
    const line = threadOf(drill).lines.find((l) => l.gist === 'set_goal')!.id;
    expect((await stepDrill(drill, NOW, { do: 'edit', step: goal('done', 'zoe') })).stop).toMatchObject({ index: 2, replaces: [line] });
    expect((await stepDrill(drill, NOW, { do: 'edit', step: { writer: 'user::ed', gist: 'drop_goal', payload: { target: line } } })).stop).toBeUndefined();
  });

  it('lets go only the goal it named, though the host has posted another since', async () => {
    const stopped = await walk(await drillOf([submit, goal('done')], [submit, goal('done', 'zoe')]));
    const { state } = await post(threadOf(stopped), goal('done', 'leo') as LineDraft, REVIEW, NOW);
    const again = await stepDrill({ ...stopped, state }, NOW, { do: 'replace' });
    expect(again.stop).toMatchObject({ replaces: [state.lines.at(-1)!.id] });
  });

  it('leaves the labels as they were, so a step that points at a goal left out finds no line', async () => {
    const second: Step[] = [submit, { label: 'mine', ...goal('done', 'zoe') }, { writer: 'user::ed', gist: 'drop_goal', payload: { target: { $line: 'mine' } } }];
    const stopped = await walk(await drillOf([submit, goal('done')], second));
    const { stop } = await walk(await stepDrill(stopped, NOW, { do: 'skip' }));
    expect(stop).toMatchObject({ index: 4 });
    expect(stop).not.toHaveProperty('refusal');
  });

  it('takes `replace` nowhere else, and says what each stop takes', async () => {
    let drill = await drillOf([submit], [submit]);
    while (drill.stop === undefined) drill = await stepDrill(drill, NOW);
    await expect(stepDrill(drill, NOW, { do: 'replace' })).rejects.toThrow('takes again, edit, skip or abort: the choice "replace" does not fit');
    const stopped = await walk(await drillOf([submit, goal('done')], [submit, goal('done', 'zoe')]));
    await expect(stepDrill(stopped, NOW, { do: 'first' })).rejects.toThrow('takes again, edit, replace, skip or abort');
  });
});

// #2: an answer was checked with every open conflict answered first, so a choice that only reads together with a
// later one was refused before the later one could be given.
describe('schema answers that read only together', () => {
  const sideOf = (name: string, kin: string) =>
    strict({
      name,
      version: 1,
      opening: 'submit',
      authority: `${kin}::review`,
      records: { value: 'value_set', join: 'joined', leave: 'left' },
      gists: [
        { gist: 'submit', writers: ['user'], rules: [] },
        { gist: 'value_set', writers: [kin], rules: [] },
        { gist: 'joined', writers: [kin], rules: [] },
        { gist: 'left', writers: [kin], rules: [] },
      ],
    });
  const SYSTEM = sideOf('by-system', 'system');
  const SERVICE = sideOf('by-service', 'service');
  const submitted: Step[] = [{ writer: 'user::ed', gist: 'submit', payload: {} }];

  async function drillOf(): Promise<Drill> {
    const c = consolidate(sourceOf(await finished(submitted, SYSTEM), SYSTEM), sourceOf(await finished(submitted, SERVICE, [], NONCE_SECOND), SERVICE));
    expect(c.derived.conflicts.map((k) => k.part)).toEqual(['authority', 'gist', 'gist', 'gist']);
    return startDrill(c, { name: 'merged', nonce: NONCE_DRILL });
  }

  it('the second authority, then the second writers of the three records: each answer is kept, and the schema reads', async () => {
    let drill = await drillOf();
    for (const index of [0, 1, 2, 3]) {
      expect(stopOf(drill)).toEqual(expect.objectContaining({ at: 'schema', index, problems: [] }));
      drill = await stepDrill(drill, NOW, { do: 'second' });
    }
    expect(schemaOf(drill).authority).toBe('service::review');
  });

  it('a drill saved as JSON and restored asks the conflicts still open, though JSON writes them as null', async () => {
    let drill = await stepDrill(await drillOf(), NOW, { do: 'second' });
    for (const index of [1, 2, 3]) {
      // the schemas and the labels are the host's to restore; the answers are the drill's own
      const { answers } = JSON.parse(JSON.stringify(drill)) as Drill;
      expect(answers).toContain(null);
      drill = await stepDrill({ ...drill, answers }, NOW, { do: 'second' });
      if (index < 3) expect(stopOf(drill)).toMatchObject({ at: 'schema', index: index + 1 });
    }
    expect(schemaOf(drill).authority).toBe('service::review');
  });

  it('a combination that does not read is refused at its last answer, with the reader\'s problems, and can be answered again', async () => {
    let drill = await drillOf();
    for (const answer of ['second', 'second', 'second'] as const) drill = await stepDrill(drill, NOW, { do: answer });
    const refused = await stepDrill(drill, NOW, { do: 'first' });
    const stop = stopOf(refused);
    expect(stop).toMatchObject({ at: 'schema', index: 3 });
    expect(stop.at === 'schema' && stop.problems.length).toBeGreaterThan(0);
    expect(schemaOf(await stepDrill(refused, NOW, { do: 'second' })).authority).toBe('service::review');
  });
});
