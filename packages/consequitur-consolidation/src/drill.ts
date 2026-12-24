// The drill of a consolidation: its replay walked one step at a time into the new thread, and stopped where
// it cannot go on, to wait for a choice, as git's rebase stops for one. A drill is a plain value that is never
// changed: `stepDrill` gives the next one. Nothing here reads a clock or draws randomness; `now` is an argument.

import type { Consolidation } from './consolidate.ts';
import { deriveSchema, type Answer, type SchemaConflict } from './derive.ts';
import { withContracts, consequitur, emptyState, post, type Contract, type Json, type LineId, type Policy, type Refusal, type Schema, type ThreadState } from 'consequitur';
import { playScenario, type Io, type Labels, type Step } from 'consequitur-scenarios';

type Played = Awaited<ReturnType<typeof playScenario>>;
type SchemaStop = Extract<Stop, { at: 'schema' }>;
type StepStop = Extract<Stop, { at: 'step' }>;

/** Where a drill waits for a choice. */
export type Stop =
  /** A schema conflict, by its index among the conflicts. `problems` says why a by-hand part did not read. */
  | { at: 'schema'; index: number; conflict: SchemaConflict; problems: string[] }
  /**
   * A step that was refused, with the refusal; or one whose placeholder found no line, with `why` and no refusal; or
   * one of the second source that would leave goals unread, another taking their place by its name, with their lines.
   */
  | { at: 'step'; index: number; step: Step; why: string; refusal?: Refusal; replaces?: LineId[] };

/** What a host chooses where a drill stops. */
export type Choice =
  | { do: 'first' }
  | { do: 'second' }
  /** Answers a law only one source has: the law goes into the new thread. */
  | { do: 'keep' }
  /** Answers a law only one source has: the law is left out of the new thread. */
  | { do: 'drop' }
  | { do: 'by-hand'; part: Json }
  | { do: 'again' }
  /** A whole replacement for the step; it keeps the old step's label when it has none. */
  | { do: 'edit'; step: Step }
  /** Where a goal would take another's place: it does, for every goal `replaces` names. */
  | { do: 'replace' }
  | { do: 'skip' }
  | { do: 'abort' };

export interface Drill {
  readonly status: 'going' | 'done' | 'aborted';
  readonly stop?: Stop;
  /** The new thread so far; present once the schema is known. A host may post to it to answer a cause and hand the drill back as { ...drill, state }. */
  readonly state?: ThreadState;
  /** The derived schema, once every conflict is answered. */
  readonly schema?: Schema;
  /** The steps as they stand, an edited one in place. */
  readonly steps: readonly Step[];
  /** Index of the next step to play. */
  readonly next: number;
  readonly skipped: readonly number[];
  readonly edited: readonly number[];
  /** The goals the second source has set, which its own later ones replace as they did there. */
  readonly goals: readonly LineId[];
  readonly consolidation: Consolidation;
  readonly answers: ReadonlyArray<Answer | undefined>;
  readonly labels: ReadonlyMap<string, LineId>;
  readonly name?: string;
  readonly nonce?: string;
  readonly policy?: Policy;
  /** The payload contracts the new thread applies, by gist: kept here, since the schema may be known only after the conflicts are answered. */
  readonly contracts?: Record<string, Contract>;
}

/**
 * Starts the drill of a consolidation. When the sources are read by different schemas, the derived schema is
 * named here, and the name must read: a missing or bad one throws, before any step. The drill stops at the
 * first schema conflict; with none, the new thread is begun.
 *
 * `contracts` are the new thread's, in place of any the sources had, and `{}` means none. When a source has
 * contracts and the option is absent, it throws: which source goes first must not decide what is admitted.
 */
export function startDrill(c: Consolidation, options: { name?: string; nonce?: string; policy?: Policy; contracts?: Record<string, Contract> } = {}): Drill {
  const had = [...new Set(c.schemas.flatMap((s) => Object.keys(s.contracts ?? {})))].sort();
  if (options.contracts === undefined && had.length > 0) {
    throw new Error(`The sources have contracts for ${had.join(', ')}: say which the new thread applies.`);
  }
  const base: Drill = {
    status: 'going',
    steps: c.steps,
    next: 0,
    skipped: [],
    edited: [],
    goals: [],
    consolidation: c,
    answers: c.derived.conflicts.map(() => undefined),
    labels: new Map<string, LineId>(),
    ...(options.name === undefined ? {} : { name: options.name }),
    ...(options.nonce === undefined ? {} : { nonce: options.nonce }),
    ...(options.policy === undefined ? {} : { policy: options.policy }),
    ...(options.contracts === undefined ? {} : { contracts: options.contracts }),
  };
  const known = c.derived.same ? c.derived.schema : undefined;
  if (known !== undefined) return withSchema(base, known);
  // a probe with every conflict answered as it fits: it finds a missing or bad name before any step
  const probe = deriveSchema(c.schemas[0], c.schemas[1], { answers: c.derived.conflicts.map(fitting), name: options.name });
  if (probe.schema === undefined) throw new Error(probe.problems.join(' '));
  if (options.contracts !== undefined) {
    // the probe has one record a role: with those of both sources, a contract for either is found now, not when a person picks it
    const records = Object.fromEntries(c.schemas.flatMap((s) => Object.values(s.records)).map((gist) => [gist, gist]));
    withContracts({ ...probe.schema, records }, options.contracts);
  }
  if (c.derived.conflicts.length === 0) return withSchema(base, probe.schema);
  return { ...base, stop: { at: 'schema', index: 0, conflict: c.derived.conflicts[0], problems: [] } };
}

/**
 * The drill's next state, after one choice where it stops, or after one step where it does not. It never changes
 * `drill`. Throws when the choice does not fit the stop, or when the drill is over.
 */
export async function stepDrill(drill: Drill, now: string, choice?: Choice): Promise<Drill> {
  if (drill.status !== 'going') throw new Error('The drill is over.');
  const { stop } = drill;
  if (stop?.at === 'schema') return answerSchema(drill, stop, choice);
  if (stop?.at === 'step') return answerStep(drill, stop, now, choice);
  if (choice !== undefined) throw new Error(`The drill is not waiting at a stop, so the choice "${choice.do}" does not fit.`);
  return play(drill, drill.next, drill.steps[drill.next], now);
}

/**
 * The drill with its schema known: the new thread is empty, and a drill with no steps is over. The contracts the
 * drill was given replace the schema's own, which are the first source's when both are read by one.
 */
function withSchema(drill: Drill, derived: Schema): Drill {
  const schema = drill.contracts === undefined ? derived : withContracts({ ...derived, contracts: undefined }, drill.contracts);
  const state = emptyState(schema);
  return drill.steps.length === 0 ? { ...drill, schema, state, status: 'done' } : { ...drill, schema, state };
}

/** The drill without its stop. */
function unstopped(drill: Drill): Drill {
  const { stop: _stop, ...rest } = drill;
  return rest;
}

/** The error for a choice that does not fit the stop the drill waits at. */
function misfit(where: string, choice: Choice | undefined, takes: string): Error {
  return new Error(`The drill waits at ${where}, where it takes ${takes}: ${choice === undefined ? 'no choice was given' : `the choice "${choice.do}" does not fit`}.`);
}

/** The answer that fits a conflict, for the conflicts a probe fills: `keep` for a law only one source has, and `first` for the rest. */
const fitting = (conflict: SchemaConflict): Answer => (conflict.part === 'one-sided-law' ? 'keep' : 'first');

/** As `fitting`, with `second` for the rest: the other side a probe tries. */
const fittingSecond = (conflict: SchemaConflict): Answer => (conflict.part === 'one-sided-law' ? 'keep' : 'second');

/**
 * A schema conflict's choice: the part is recorded, and the drill stops at the next conflict, or the schema is
 * derived. A law only one source has takes keep or drop; every other conflict takes first, second or a part by hand.
 */
function answerSchema(drill: Drill, stop: SchemaStop, choice: Choice | undefined): Drill {
  if (choice?.do === 'abort') return { ...unstopped(drill), status: 'aborted' };
  if (stop.conflict.part === 'one-sided-law') {
    if (choice?.do === 'keep') return answered(drill, stop, 'keep');
    if (choice?.do === 'drop') return answered(drill, stop, 'drop');
    throw misfit(`schema conflict ${stop.index}`, choice, 'keep, drop or abort');
  }
  if (choice?.do === 'first') return answered(drill, stop, 'first');
  if (choice?.do === 'second') return answered(drill, stop, 'second');
  if (choice?.do === 'by-hand') return answered(drill, stop, { by: choice.part });
  throw misfit(`schema conflict ${stop.index}`, choice, 'first, second, by-hand or abort');
}

/**
 * Records the answer to the conflict the drill waits at, and derives the schema once every conflict is answered.
 * An answer that cannot read is refused at once, so the conflict answered badly is the one asked again, with why.
 * It can read when the schema reads with the conflicts still open all answered first, or all second: an answer that
 * reads only with a later one, such as an authority and the writers of its records (#2), is kept until that one is
 * given. With none open, the answers are tried as they are, and the last one is refused when they do not read.
 */
function answered(drill: Drill, stop: SchemaStop, answer: Answer): Drill {
  // JSON writes an answer not given as null, so a drill saved and restored has null where this one has undefined
  const answers = Array.from(drill.answers, (a) => a ?? undefined);
  answers[stop.index] = answer;
  const { schemas, derived } = drill.consolidation;
  const derive = (fill: (conflict: SchemaConflict) => Answer) =>
    deriveSchema(schemas[0], schemas[1], { answers: answers.map((a, i) => a ?? fill(derived.conflicts[i])), name: drill.name });
  // ponytail: two completions of the open conflicts, not every mix of them; a by-hand answer that reads only with a mix is refused early
  let tried = derive(fitting);
  if (tried.schema === undefined && answers.includes(undefined)) {
    const other = derive(fittingSecond);
    if (other.schema !== undefined) tried = other;
  }
  if (tried.schema === undefined) {
    // a part that does not read is not kept
    answers[stop.index] = undefined;
    return { ...unstopped(drill), answers, stop: { at: 'schema', index: stop.index, conflict: stop.conflict, problems: tried.problems } };
  }
  const open = answers.findIndex((a) => a === undefined);
  if (open >= 0) {
    return { ...unstopped(drill), answers, stop: { at: 'schema', index: open, conflict: drill.consolidation.derived.conflicts[open], problems: [] } };
  }
  return withSchema({ ...unstopped(drill), answers }, tried.schema);
}

/** A step's choice: the step is played again, edited, skipped, let take another goal's place, or the drill is aborted. */
async function answerStep(drill: Drill, stop: StepStop, now: string, choice: Choice | undefined): Promise<Drill> {
  if (choice?.do === 'abort') return { ...unstopped(drill), status: 'aborted' };
  if (choice?.do === 'skip') {
    const next = stop.index + 1;
    return { ...unstopped(drill), skipped: [...drill.skipped, stop.index], next, status: next === drill.steps.length ? 'done' : 'going' };
  }
  if (choice?.do === 'again') return play(drill, stop.index, drill.steps[stop.index], now);
  if (choice?.do === 'replace' && stop.replaces !== undefined) return play(drill, stop.index, drill.steps[stop.index], now, stop.replaces);
  if (choice?.do === 'edit') {
    const old = drill.steps[stop.index];
    const step = choice.step.label === undefined && old.label !== undefined ? { ...choice.step, label: old.label } : choice.step;
    const steps = drill.steps.map((s, i) => (i === stop.index ? step : s));
    const edited = drill.edited.includes(stop.index) ? drill.edited : [...drill.edited, stop.index];
    return play({ ...unstopped(drill), steps, edited }, stop.index, step, now);
  }
  throw misfit(`step ${stop.index}`, choice, `again, edit, ${stop.replaces === undefined ? '' : 'replace, '}skip or abort`);
}

/**
 * Plays one step into the thread as it stands, with the labels so far. A refusal, a placeholder that finds no line, or
 * a goal that would take the place of one not the second source's own stops the drill at the step and leaves its state
 * and labels as they were; otherwise the step is done. `replacing` are the goals a person let go.
 */
async function play(drill: Drill, index: number, step: Step, now: string, replacing: readonly LineId[] = []): Promise<Drill> {
  const { consolidation, schema, state: start } = drill;
  if (schema === undefined || start === undefined) throw new Error('The drill has no schema yet, so no step can be played.');
  let state: ThreadState = start;
  const labels: Labels = new Map(drill.labels);
  const io: Io = {
    lines: () => state.lines,
    async send(draft, confirmed, opening) {
      const out = await post(state, draft, schema, now, { confirmed, policy: drill.policy, nonce: opening?.nonce, from: opening?.from });
      if (out.refusal) return out.refusal;
      state = out.state;
      return undefined;
    },
  };

  let played: Played;
  try {
    played = await playScenario([step], io, { labels, nonce: drill.nonce, from: consolidation.from, unique: true });
  } catch (error) {
    // a placeholder found no line, or a `$find` more than one: a step this one points at was skipped, or never posted, or the target is ambiguous
    return { ...drill, stop: { at: 'step', index, step, why: error instanceof Error ? error.message : String(error) } };
  }
  if (played.failed) {
    const { refusal } = played.failed;
    return { ...drill, stop: { at: 'step', index, step, why: played.failed.why, ...(refusal === undefined ? {} : { refusal }) } };
  }
  const next = index + 1;
  let { goals } = drill;
  if (index >= consolidation.taken[0]) {
    const before = consequitur(start.lines, start.handles, schema).goals;
    const after = consequitur(state.lines, state.handles, schema);
    const read = new Set(after.goals.map((g) => g.line));
    // of two goals of one name only the later is read, and a template gives every thread the same names
    const silenced = before.filter((g) => g.outcome === undefined && !read.has(g.line) && after.inForce.includes(g.line) && !goals.includes(g.line) && !replacing.includes(g.line));
    if (silenced.length > 0) {
      const why = `Another goal of the same name would take the place of one that has not fired yet: ${silenced.map((g) => `"${g.name}"`).join(', ')}.`;
      return { ...unstopped(drill), stop: { at: 'step', index, step, why, replaces: silenced.map((g) => g.line) } };
    }
    goals = [...goals, ...after.goals.map((g) => g.line).filter((line) => !start.lines.some((l) => l.id === line))];
  }
  return { ...unstopped(drill), state, labels, goals, next, status: next === drill.steps.length ? 'done' : 'going' };
}
