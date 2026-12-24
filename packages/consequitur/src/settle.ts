// Posting to a thread: a draft is admitted against what its gist's rules read,
// appended, and the thread is brought into agreement with its handles by
// reconciliation. The authority is the one that stamps every line, and the lines
// that record a reconciliation are its own, so they skip admission; admission
// refuses them, and a goal's lines, from anyone else.

import { referencesOf, resolvePayload } from './check.ts';
import { checksProblem, conditionProblem } from './condition.ts';
import { asStored, canonical, inOrder, lockedBy, revokeOf, stamp } from './line.ts';
import { consequitur, expectations, holds } from './reading.ts';
import { hasHandle } from './schema.ts';
import type {
  Change,
  Condition,
  Denunciation,
  DryRun,
  EventLine,
  GistSchema,
  HandleDenunciation,
  Handles,
  Kit,
  LineDraft,
  Payload,
  Policy,
  PostResult,
  Json,
  Reading,
  Refusal,
  Review,
  Schema,
  Seal,
  ThreadState,
  Verdict,
  Writer,
} from './types.ts';
import { has, isObject, isRecord, kinOf, MAX_DEPTH, MAX_STORED_DEPTH, tooDeep } from './util.ts';

const refuse = (code: Refusal['code'], detail: string): Refusal => ({ code, detail });

/** A thread that holds nothing yet, with each handle kind's empty handle. */
export function emptyState(schema: Schema): ThreadState {
  return { lines: [], handles: Object.fromEntries(schema.kit.handles.map((h) => [h.kind, h.empty(schema)] as const)) };
}

/**
 * Why a payload does not satisfy what a gist's rules read, as an English
 * sentence, or undefined. Every other key is free. A draft and a goal's outcome
 * are held to the same checks, in the order of the bindings. A reference in the
 * payload is read as `values` say, the values the thread's lines state: one that
 * resolves is checked as its value, one that does not counts as present and is
 * not checked, so a hole satisfies `required`.
 */
export function payloadProblem(schema: Schema, gist: GistSchema, payload: Payload, values: Payload = {}): string | undefined {
  const read = referencesOf(payload).length > 0 ? resolvePayload(payload, values, true) : payload;
  // only the first revoke binding of a gist is read
  const revoking = gist.rules.find((r) => r.rule === 'revoke');

  for (const binding of gist.rules) {
    if (binding.rule === 'goal') continue;
    if (binding.rule === 'revoke') {
      if (binding !== revoking) continue;
      if (typeof payload[binding.from as string] !== 'string') return `The key "${binding.from}" must hold a line id in a "${gist.gist}" line.`;
      continue;
    }
    const why = schema.kit.rules.find((r) => r.rule === binding.rule)?.admit(binding, read, payload, schema);
    if (why !== undefined) return `${why} in a "${gist.gist}" line.`;
  }
  return undefined;
}

/**
 * Why a payload breaks the contract the host attached to its gist, or undefined: the issues, each with its path.
 * A contract that answers with a promise is the caller's mistake, since admission is synchronous: a `TypeError` is thrown.
 */
function contractProblem(schema: Schema, gist: string, payload: Payload): string | undefined {
  // own keys only: a gist may be named `constructor`
  if (!schema.contracts || !Object.hasOwn(schema.contracts, gist)) return undefined;
  const contract = schema.contracts[gist];
  const result = contract['~standard'].validate(payload);
  if (typeof (result as { then?: unknown }).then === 'function') throw new TypeError(`The contract for "${gist}" answered with a promise; a contract must answer at once.`);
  const { issues } = result as Awaited<typeof result>;
  if (!issues) return undefined;
  const at = (path: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined) =>
    path && path.length > 0 ? `${path.map((p) => String(typeof p === 'object' ? p.key : p)).join('.')}: ` : '';
  return issues.map((issue) => `${at(issue.path)}${issue.message}`).join('; ');
}

/**
 * Why a draft cannot join the thread, or undefined. It looks only at what the
 * gist's rules read: every other key of the payload is free. The payload is judged
 * as it will be stored, after a JSON round trip, so a key that holds `undefined`
 * is absent and a payload JSON cannot write is refused. The refusals come in
 * a fixed order, so two readers give the same answer. The drafts `settle` writes
 * never come through here, so a goal writes its line whatever that gist's `when`
 * says; and a draft that would be one of them, a line by a goal or of a record
 * gist, is refused. `now` is the instant the line would be stamped at, which a
 * `when` reads as `$now`; without it, a `when` that reads `$now` refuses the line.
 * One that does not parse as a date is the caller's mistake, not a refusal: a
 * `when` is then not read, and the platform's `RangeError` is thrown, as `stamp` does.
 */
export function admit(lines: EventLine[], draft: LineDraft, schema: Schema, now?: string): Refusal | undefined {
  const { gists } = schema;
  // the thread as it stands, read once; a thread that is not one chain declared for this schema is refused whole
  const expected = expectations(lines, schema);
  // a draft comes from outside, so its type is a promise and not a fact
  if (!isObject(draft) || typeof draft.writer !== 'string' || !draft.writer.isWellFormed()) return refuse('writer-not-allowed', 'A draft must be an object whose writer is a well-formed string.');
  if (typeof draft.gist !== 'string') return refuse('unknown-gist', 'A draft must name its gist with a string.');
  const gist = gists.find((g) => g.gist === draft.gist);
  if (!gist) return refuse('unknown-gist', `The gist "${draft.gist}" has no schema.`);

  const kin = kinOf(draft.writer);
  if (kin === 'goal') return refuse('writer-not-allowed', `The writer "${draft.writer}" is a goal, whose lines the engine writes.`);
  if (Object.values(schema.records).includes(gist.gist)) {
    return refuse('writer-not-allowed', `The gist "${draft.gist}" is a record, which the engine writes.`);
  }
  if (kin === undefined || !gist.writers.includes(kin)) {
    return refuse('writer-not-allowed', `The writer "${draft.writer}" is not of a kin that may write "${draft.gist}".`);
  }

  // a plain object, judged as `stamp` will store it: what a JSON round trip gives back,
  // which must be an object too; a payload JSON cannot write is refused, not thrown
  const plain = isObject(draft.payload) && [Object.prototype, null].includes(Object.getPrototypeOf(draft.payload));
  let stored: unknown;
  try {
    stored = asStored(draft.payload);
  } catch {
    stored = undefined;
  }

  // before the `when`, which reads the draft at every depth
  if (tooDeep(draft.payload) || tooDeep(stored)) return refuse('invalid-payload', `The payload is nested more than ${MAX_DEPTH} deep in a "${draft.gist}" line.`);

  // the `when` reads the draft as it will be stored; one that is not an object has nothing to read
  if (gist.when !== undefined && !holds(expected, draft.writer, gist.when, schema, (isRecord(stored) ? stored : {}) as Payload, now)) {
    return refuse('not-now', `The gist "${draft.gist}" may not be written by "${draft.writer}" on the thread as it stands.`);
  }

  const invalid = (detail: string) => refuse('invalid-payload', `${detail} in a "${draft.gist}" line.`);
  if (!plain || !isRecord(stored)) return invalid('The payload must be an object');
  const payload = stored as Payload;

  // the values a reference reads are the thread's as it stands, before the draft
  const values = expected.values;
  const problem = payloadProblem(schema, gist, payload, values);
  if (problem !== undefined) return refuse('invalid-payload', problem);
  const broken = contractProblem(schema, gist.gist, payload);
  if (broken !== undefined) return invalid(`The payload breaks its contract (${broken})`);

  if (gist.rules.some((r) => r.rule === 'goal')) {
    const { name, when, then } = payload;
    if (typeof name !== 'string') return invalid('The key "name" must hold a string');
    const unfit = conditionProblem(when, schema, false) ?? checksProblem(when as unknown as Condition, gists.map((g) => g.gist));
    if (unfit !== undefined) return invalid(`The key "when" must hold a condition a goal may hold (${unfit.slice(0, -1)})`);
    // as in a schema: a goal that reads a value no handle holds would wait for ever
    if (!hasHandle(schema.kit, 'value') && referencesOf(when as Json).length > 0) return invalid('The key "when" reads a value, and the kit has no handle kind value');
    if (has(payload, 'with') && !isObject(payload.with)) return invalid('The key "with" must hold an object');
    if (has(payload, 'final') && typeof payload.final !== 'boolean') return invalid('The key "final" must hold a boolean');
    const outcome = typeof then === 'string' ? gists.find((g) => g.gist === then) : undefined;
    if (!outcome) return invalid('The key "then" must name a gist that has a schema');
    if (!outcome.writers.includes('goal')) return invalid(`The gist "${outcome.gist}" named by "then" does not list the kin goal among its writers`);
    if (outcome.gist === schema.opening) return invalid(`The gist "${outcome.gist}" named by "then" is the opening, and a thread has one`);
    // the records are the engine's own lines
    if (Object.values(schema.records).includes(outcome.gist)) return invalid(`The gist "${outcome.gist}" named by "then" is written by the engine only`);
    if (outcome.rules.some((r) => r.rule === 'revoke' || r.rule === 'goal')) {
      return invalid(`The gist "${outcome.gist}" named by "then" revokes or sets a goal, which a goal's line cannot`);
    }
    // the outcome's `when` is not asked: the authority's own lines skip admission
    const wrong = payloadProblem(schema, outcome, (payload.with ?? {}) as Payload, values);
    if (wrong !== undefined) return invalid(`The key "with" does not fit the gist "${outcome.gist}" named by "then" (${wrong.slice(0, -1)})`);
    const unkept = contractProblem(schema, outcome.gist, (payload.with ?? {}) as Payload);
    if (unkept !== undefined) return invalid(`The key "with" breaks the contract of the gist "${outcome.gist}" named by "then" (${unkept})`);
  }

  const revoking = revokeOf(gist);
  if (revoking) {
    const target = payload[revoking.from] as string;
    const line = lines.find((l) => l.id === target);
    if (!line) return refuse('unknown-line', `No line of the thread has the id "${target}".`);
    if (!revoking.gists.includes(line.gist)) {
      return refuse('not-revocable', `A "${draft.gist}" line cannot revoke a "${line.gist}" line.`);
    }
    const final = lockedBy(line, lines);
    if (final !== undefined) return refuse('not-revocable', `The "${line.gist}" line "${target}" was written by a final goal.`);
    // a revoke of a line already out of force would change nothing, and the offers leave it out
    if (!expected.standing.inForce.some((l) => l.id === target)) return refuse('not-revocable', `The "${line.gist}" line "${target}" is already out of force.`);
  }
  return undefined;
}

/**
 * Changes the handles so that each denunciation stops holding, and drafts the
 * line that records it, written by the schema's authority. Each handle kind
 * answers its own denunciations and names the role of the record; the schema says
 * which gist the role is. A denunciation of the thread itself has no answer. Both
 * lists follow the order of the denunciations.
 */
export function reconcile(reading: Reading, handles: Handles, schema: Schema): { handles: Handles; drafts: LineDraft[] } {
  const next: Handles = { ...handles };
  const drafts: LineDraft[] = [];

  for (const d of reading.denunciations) {
    // a line a kin is expected to write is that kin's, never the engine's
    if ('kin' in d) continue;
    if (d.sort === 'line') {
      drafts.push({ gist: d.gist, writer: d.writer, payload: d.payload });
    } else if (d.sort === 'handle') {
      const kind = schema.kit.handles.find((k) => k.kind === d.kind);
      if (!kind) continue;
      const reply = kind.answer(d, has(next, d.kind) ? next[d.kind] : kind.empty(schema));
      const gist = schema.records[reply.role];
      // a role with no record could change a handle and say nothing: the thread is the only truth
      if (gist === undefined) continue;
      next[d.kind] = reply.handle;
      drafts.push({ gist, writer: schema.authority, payload: reply.payload });
    }
  }
  return { handles: next, drafts };
}

/** Whether a policy entry leaves a denunciation unanswered, reading the handles as they stand. */
function left(policy: Policy, d: Denunciation, handles: Handles): boolean {
  if (d.sort === 'thread') return false;
  const values = isRecord(handles.value) ? handles.value : {};
  return policy.some(({ leave, while: condition }) => {
    const part = (stated: string | undefined, is: string | undefined) => stated === undefined || stated === is;
    if (!part(leave.sort, d.sort)) return false;
    if (!part(leave.kind, d.sort === 'handle' ? d.kind : undefined)) return false;
    if (!part(leave.key, d.sort === 'handle' ? d.key : undefined)) return false;
    if (!part(leave.member, d.sort === 'handle' ? d.member : undefined)) return false;
    if (!part(leave.gist, d.sort === 'line' ? d.gist : undefined)) return false;
    return Object.entries(condition?.values ?? {}).every(([key, value]) => has(values, key) && canonical(values[key]) === canonical(value));
  });
}

/**
 * The denunciations the authority answers: all but those of the thread, which
 * nothing can reconcile, those that name a kin, which that kin answers by writing
 * the line itself, and those the policy leaves.
 */
export function answer(reading: Reading, handles: Handles, policy: Policy = []): Denunciation[] {
  return reading.denunciations.filter((d) => d.sort !== 'thread' && !('kin' in d) && !left(policy, d, handles));
}

/** A reading whose only denunciations are the ones the policy leaves and the ones a kin answers counts as settled. */
function counted(reading: Reading, handles: Handles, policy: Policy): Reading {
  return { ...reading, settled: reading.denunciations.every((d) => 'kin' in d || left(policy, d, handles)) };
}

/**
 * What one round answers: every denunciation the authority answers but the
 * outcomes of goals, and the outcome of one goal, the one whose line comes first
 * in reading order. The others wait for the next round, so a goal whose check
 * reads what another goal wrote finds it, and two goals never fire because the
 * other has not.
 */
function nextRound(reading: Reading, handles: Handles, policy: Policy, lines: EventLine[], schema: Schema): Denunciation[] {
  const answered = answer(reading, handles, policy);
  const position = new Map(inOrder(lines).map((l, i) => [l.id, i] as const));
  const outcomes = answered.filter((d): d is Extract<Denunciation, { writer: Writer }> => d.sort === 'line' && 'writer' in d && d.gist !== schema.records.warning);
  const [first] = [...outcomes].sort((a, b) => position.get(a.line)! - position.get(b.line)!);
  const waiting = new Set<Denunciation>(outcomes.filter((d) => d !== first));
  return answered.filter((d) => !waiting.has(d));
}

/** The part of a handle a denunciation is about: its kind, its key and its member. */
const partOf = (d: HandleDenunciation): string => canonical([d.kind, d.key, d.member ?? null]);

/** The parts of the handles that differ from what the thread expects, those a policy leaves included. */
const partsOf = (reading: Reading): Set<string> => new Set(reading.denunciations.flatMap((d) => (d.sort === 'handle' ? [partOf(d)] : [])));

/**
 * Reads, and while the reading holds a denunciation the authority answers, reconciles
 * and reads again: a post runs to its end. Each draft is stamped against the thread with the
 * drafts before it already appended, so the `previous` ids stay a chain. `rounds` holds,
 * for each reconciliation that ran, the denunciations it answered.
 *
 * It always ends. A goal writes its outcome once and cannot set a goal, and each of its warnings
 * once. Between two outcomes what the thread expects does not change, so each part of the
 * handles that differs is answered once. A part that comes back, or that did not differ when
 * the stretch began, is a fault of its handle kind, whose answer does not make the handle equal: it
 * is not answered again, and the result has `settled: false`. The next `post` or `settle` tries it again.
 */
export async function settle(
  state: ThreadState,
  schema: Schema,
  now: string,
  policy: Policy = [],
): Promise<{ state: ThreadState; reading: Reading; rounds: Denunciation[][] }> {
  let { lines, handles } = state;
  let reading = consequitur(lines, handles, schema);
  const rounds: Denunciation[][] = [];
  let open = partsOf(reading);
  for (;;) {
    const answered = nextRound(reading, handles, policy, lines, schema).filter((d) => d.sort !== 'handle' || open.has(partOf(d)));
    if (answered.length === 0) break;
    rounds.push(answered);
    const out = reconcile({ ...reading, denunciations: answered }, handles, schema);
    handles = out.handles;
    const next = [...lines];
    for (const draft of out.drafts) next.push(await stamp(draft, next, now, { schema }));
    lines = next;
    reading = consequitur(lines, handles, schema);
    // an outcome may change what the thread expects, and a new stretch begins
    if (answered.some((d) => d.sort === 'line' && d.gist !== schema.records.warning)) open = partsOf(reading);
    else for (const d of answered) if (d.sort === 'handle') open.delete(partOf(d));
  }
  return { state: { lines, handles }, reading: counted(reading, handles, policy), rounds };
}

/** The laws a dry run broke, in the order of the schema's laws; `before` reads the state given, `after` the settled one. */
function judge(schema: Schema, before: { reading: Reading; handles: Handles; lines: EventLine[] }, after: { reading: Reading; handles: Handles; lines: EventLine[] }): Verdict[] {
  const verdicts: Verdict[] = [];
  for (const binding of schema.laws) {
    const kind = schema.kit.laws.find((l) => l.law === binding.law);
    if (!kind) continue;
    for (const found of kind.judge(binding, before, after, schema)) verdicts.push({ law: binding.law, strength: binding.strength, ...found });
  }
  return verdicts;
}

/**
 * What a post would do: admits the draft, appends it and settles, and returns the
 * result without applying it. A refusal at any of those steps returns the state as
 * it was, read but not settled. A line that would leave the thread breaking the
 * opening rule is refused too: no reconciliation could ever answer that. When the
 * draft's writer is of a kin the schema judges, each law is judged on what the
 * line leaves behind, what goals write in answer to it included; a fact from
 * outside has already happened, so it is never judged. On an empty thread the draft's
 * line declares the thread, with `nonce` when one is given, so a dry run and a post, or
 * two plays, give the same ids; without one, `stamp` draws it. `from` is the sources a
 * consolidation names, written on that first line like the nonce; a later line never has it.
 */
export async function dryRun(state: ThreadState, draft: LineDraft, schema: Schema, now: string, options: { policy?: Policy; nonce?: string; from?: Seal[] } = {}): Promise<DryRun> {
  const policy = options.policy ?? [];
  const before = counted(consequitur(state.lines, state.handles, schema), state.handles, policy);
  const refused = (refusal: Refusal): DryRun => ({ state, reading: before, refusal, added: [], rounds: [], verdicts: [] });
  const refusal = admit(state.lines, draft, schema, now);
  if (refusal) return refused(refusal);

  // from here on the line speaks for the draft, which is the caller's and may change while this waits
  const line = await stamp(draft, state.lines, now, { schema, nonce: options.nonce, from: options.from });
  const lines = [...state.lines, line];
  const broken = consequitur(lines, state.handles, schema).denunciations.find((d) => d.sort === 'thread');
  if (broken?.sort === 'thread') {
    return refused(refuse('unreconcilable', `The thread would hold ${broken.found} "${schema.opening}" lines in force; it must hold exactly one.`));
  }
  const settled = await settle({ lines, handles: state.handles }, schema, now, policy);
  const kin = kinOf(line.writer);
  const verdicts = kin !== undefined && schema.judged.includes(kin) ? judge(schema, { reading: before, handles: state.handles, lines: state.lines }, { reading: settled.reading, handles: settled.state.handles, lines: settled.state.lines }) : [];
  const added = settled.state.lines.slice(state.lines.length);
  const review = reviewOf(state, before, { added, state: settled.state, reading: settled.reading, verdicts }, schema);
  return { state: settled.state, reading: settled.reading, added, rounds: settled.rounds, verdicts, review };
}

/**
 * The decision a dry run made, as `Review` says it: the same for two dry runs of one decision, whenever they
 * stamped, and different when anything the writer would be shown differs. `before` is the reading of `state`.
 */
function reviewOf(state: ThreadState, before: Reading, after: { added: EventLine[]; state: ThreadState; reading: Reading; verdicts: Verdict[] }, schema: Schema): Review {
  const batch = new Map(after.added.map((line, i) => [line.id, i] as const));
  // ids of the batch by their place in it, and no undefined anywhere, so the canonical form is the comparison
  const relative = (value: unknown): Json => {
    if (typeof value === 'string') {
      if (batch.has(value)) return { $batch: batch.get(value)! };
      if (value.startsWith('goal::') && batch.has(value.slice('goal::'.length))) return { $goal: batch.get(value.slice('goal::'.length))! };
      return value;
    }
    if (Array.isArray(value)) return value.map(relative);
    if (value === null || typeof value !== 'object') return value as Json;
    return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => (item === undefined ? [] : [[key, relative(item)]])));
  };
  const owedBefore = new Set(before.denunciations.filter((d) => d.sort === 'line').map((d) => canonical(relative(d))));
  return {
    v: 1,
    head: inOrder(state.lines).at(-1)?.id ?? null,
    schema: relative({ name: schema.name, version: schema.version }) as Review['schema'],
    actions: after.added.map(({ gist, writer, payload, thread }) => {
      const declared = thread === undefined ? undefined : (({ nonce: _nonce, ...rest }) => rest)(thread);
      return relative({ gist, writer, payload, thread: declared });
    }),
    changes: diff(state.handles, after.state.handles, schema.kit).map(relative),
    verdicts: after.verdicts.map(({ detail: _detail, ...verdict }) => relative(verdict)),
    owed: after.reading.denunciations.filter((d) => d.sort === 'line').map(relative).filter((d) => !owedBefore.has(canonical(d))),
  };
}

/**
 * Posts a draft: a dry run, then the decision. A `refuse` verdict refuses the line
 * as `law`; a `confirm` verdict refuses it as `unconfirmed` unless `confirmed` is
 * true; both carry every verdict found. Given `reviewed`, the review a dry run gave
 * the writer, the line is posted only when the dry run made now gives the same one,
 * and its verdicts are the ones confirmed; otherwise it is refused as `stale-review`,
 * with the review as it stands now. A refusal the dry run finds now comes first.
 * Otherwise the dry run's state is the result. A refusal returns the state as it was,
 * read but not settled. `nonce` and `from` are the dry run's: `from` is written on an
 * empty thread's first line, as the nonce is.
 */
export async function post(
  state: ThreadState,
  draft: LineDraft,
  schema: Schema,
  now: string,
  options: { confirmed?: boolean; reviewed?: Review; policy?: Policy; nonce?: string; from?: Seal[] } = {},
): Promise<PostResult> {
  const run = await dryRun(state, draft, schema, now, options);
  // a refusal leaves the state as it was, so it reads that state, not the one the dry run settled
  const refused = (refusal: Refusal): PostResult => ({
    state,
    reading: counted(consequitur(state.lines, state.handles, schema), state.handles, options.policy ?? []),
    refusal,
    added: [],
    rounds: [],
  });
  if (run.refusal) return refused(run.refusal);

  const names = (strength: Verdict['strength']) => run.verdicts.filter((v) => v.strength === strength).map((v) => v.law).join(', ');
  if (run.verdicts.some((v) => v.strength === 'refuse')) {
    return refused({ code: 'law', detail: `The line would break: ${names('refuse')}.`, verdicts: run.verdicts });
  }
  if (options.reviewed !== undefined) {
    // the review came back from the writer, by way of the host: any value, compared as it is
    if (tooDeep(options.reviewed, MAX_STORED_DEPTH) || canonical(run.review as unknown as Json) !== canonical(options.reviewed as unknown as Json)) {
      return refused({ code: 'stale-review', detail: 'What the line would do is no longer what the writer reviewed: show the review again.', review: run.review });
    }
  } else if (run.verdicts.length > 0 && options.confirmed !== true) {
    return refused({ code: 'unconfirmed', detail: `The line has consequences the writer has not confirmed: ${names('confirm')}.`, verdicts: run.verdicts });
  }
  return { state: run.state, reading: run.reading, added: run.added, rounds: run.rounds };
}

/**
 * What changed between two handles, kind by kind in the kit's order, as each
 * kind says it: what a host applies to its own copy of the record.
 */
export function diff(before: Handles, after: Handles, kit: Kit): Change[] {
  return kit.handles.flatMap((kind) => kind.diff(has(before, kind.kind) ? before[kind.kind] : null, has(after, kind.kind) ? after[kind.kind] : null));
}
