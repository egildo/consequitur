# consequitur-consolidation

**Package:** `consequitur-consolidation`. It depends on `consequitur`, which has `post` and `withContracts`, and on [`consequitur-scenarios`](scenarios.md), which has `Step`, `stepsOf`, `replayed` and `playScenario`.

This page covers the [consolidation](glossary.md) of two threads into one by replay: the preparing function `consolidate`, the [derived schema](glossary.md) and its [schema conflicts](glossary.md) (`deriveSchema`), the [seals](glossary.md) a new thread's [declaration](thread.md#the-declaration) names, and the [drill](glossary.md) that walks the replay one step at a time (`startDrill`, `stepDrill`). The host supplies the time of each step and owns storage. Supply a nonce to reproduce the opening, or the first post draws one.

A consolidation is never a merge. Each [source](glossary.md) is replayed into the new thread, the first's steps and then the second's, through [`post`](posting.md#post) as any line is. The sources are not changed.

## `consolidate`

```ts
/** A thread to be consolidated, with the schema it is read by. */
interface Source {
  lines: EventLine[];
  schema: Schema;
}

interface Consolidation {
  /** The schema derived from the sources', with no answers yet and no name. */
  derived: DerivedSchema;
  /** The two schemas, as handed: the drill derives again with the answers it is given. */
  schemas: [Schema, Schema];
  /** The first source's steps, then the second's. Labels are prefixed '1:' and '2:'. */
  steps: Step[];
  /** How many steps each source gave. */
  taken: [number, number];
  /** What the new thread's first line names: each source's first line id and its last line id, its head. */
  from: [Seal, Seal];
}

function consolidate(first: Source, second: Source): Consolidation;
```

Prepares the consolidation of two threads, and posts nothing. Which source goes first is the order of the arguments.

- `steps` are, for each source, [`stepsOf`](scenarios.md#stepsof) of its [`replayed`](scenarios.md#replayed) lines, prefixed `1:` and `2:`: every line the engine would not write again, revokes and what they revoke included, with every id made a placeholder.
- `from` holds a seal for each source: `first`, the id of its first line, says which thread it was; `last`, the id of its last line in reading order, its head, says where it was closed. `last` is the head whether or not the replay takes that line, a goal's outcome at the tail included. A line written to a source later has another id, and is visibly after the seal.
- `derived` is `deriveSchema(first.schema, second.schema)`.

It throws an `Error` whose sentence begins «The first source» or «The second source» when that source has no lines, is not one chain, or is declared for another schema.

## `deriveSchema`

```ts
interface SchemaConflict {
  part: 'opening' | 'authority' | 'record' | 'guard' | 'gist' | 'law' | 'one-sided-law';
  /** The record's role, the guard's or the gist's name, the law's identity; empty for opening and authority. */
  name: string;
  /** The first source's part, null when the first source has none. */
  first: Json;
  /** The second source's part, null when the second source has none. */
  second: Json;
}

type Answer = 'first' | 'second' | 'keep' | 'drop' | { by: Json };

interface DerivedSchema {
  /** Both sources are read by one schema: the derived schema is that schema itself. */
  same: boolean;
  /** Every conflict, in a fixed order that does not depend on the answers; an index is a stable key. */
  conflicts: SchemaConflict[];
  /** Present once every conflict is answered, every answer fits, a name is given when the schemas differ, and the result reads. */
  schema?: Schema;
  /** Why there is no schema although every conflict is answered. Empty while conflicts are only unanswered. */
  problems: string[];
}

function deriveSchema(
  first: Schema,
  second: Schema,
  options?: { answers?: Array<Answer | undefined>; name?: string },
): DerivedSchema;
```

The schema of a consolidated thread, from its sources' two: what both share is kept once, what only one has is added. Give it only the answers above: any other may throw or be read as `first`.

`same` compares the canonical forms of [`schemaJson`](schema.md#schemajson), including name and version. Kits and attached payload contracts are outside that comparison.

| Conf | Schema used by the drill | Contracts applied on replay |
|---|---|---|
| Equal | The first schema's conf and kit | Those given to [`startDrill`](#startdrill), or none |
| Different | A new schema named by `options.name`, at version 1, read with the first kit | Those given to [`startDrill`](#startdrill), or none |

`deriveSchema` chooses no contracts. For equal conf it gives the first schema as it is, with any contracts attached to it. For different conf the new schema has none.

The kit is always the first source's. Two threads that use different modules need one kit that holds both: give the first source a schema with `combineKits(first.schema.kit, second.schema.kit)`. Two sources with different kits are not detected, since a kit is code and carries no version to compare: swapping them can change what is admitted, even when `same` is true.

The parts are compared by their canonical form, where key order does not count and list order does:

| Part | Derived | A conflict when |
|---|---|---|
| `opening`, `authority` | the one both state | the two differ |
| `sets`, `judged` | the first's, then the second's it lacks. One more judged kin means that its lines answer to the laws | never |
| `records` | by role; a role only one names is added | both name a role, with another gist |
| `guards` | by name; a guard only one has is added | both have a guard, with another condition |
| gists | by gist name; a gist only one has is added | both have a gist, with another gist schema |
| laws | by the law's identity, its binding without its strength; a law both have is kept | both have a law, at another strength |
| a law only one source has | asked, as `one-sided-law` | always |

A law only one source has is asked, since a law forbids: the new thread applies one set of laws, chosen by a person. Gists, guards, records and sets only allow more, and are added unasked.

`conflicts` comes in this order: `opening`, `authority`, then the records, guards and gists in the second schema's order, then the first's laws in its order and the second's that the first lacks in its order. An answer at each index answers that conflict:

- `'first'`, `'second'` or `{ by: part }`, a part written by hand, answer every conflict but a one-sided law;
- `'keep'` (the law goes into the new schema) or `'drop'` (it does not) answer a one-sided law, and nothing else.

While some conflict is unanswered there is no schema and no problem. Once all are answered, an answer that does not fit its conflict is a problem; without a name, when the schemas differ, there is a problem; otherwise the result is read with [`readSchema`](schema.md#readschema), and its problems, if any, are the derivation's. Whether the parts fit together is the reader's to say: an answer `'second'` for a record role leaves the first's record gist in the schema as a gist nobody writes.

## The drill

```ts
/** Where a drill waits for a choice. */
type Stop =
  /** A schema conflict, by its index among the conflicts. `problems` says why a by-hand part did not read. */
  | { at: 'schema'; index: number; conflict: SchemaConflict; problems: string[] }
  /** A step that was refused, with the refusal; or one whose placeholder found no line, with `why` and no refusal; or one of the second source that would leave goals unread, another taking their place by its name, with their lines. */
  | { at: 'step'; index: number; step: Step; why: string; refusal?: Refusal; replaces?: LineId[] };

/** What a host chooses where a drill stops. */
type Choice =
  | { do: 'first' }
  | { do: 'second' }
  | { do: 'keep' }
  | { do: 'drop' }
  | { do: 'by-hand'; part: Json }
  | { do: 'again' }
  | { do: 'edit'; step: Step }
  | { do: 'replace' }
  | { do: 'skip' }
  | { do: 'abort' };

interface Drill {
  readonly status: 'going' | 'done' | 'aborted';
  readonly stop?: Stop;
  /** The new thread so far; present once the schema is known. */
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
  /** The payload contracts the new thread applies, by gist. */
  readonly contracts?: Record<string, Contract>;
}
```

`stepDrill` returns the next drill and leaves the previous one intact. The labels are a map, the schemas contain executable kinds and a contract is code. Serializing the drill as JSON loses all three. It plays the steps of a consolidation into the new thread, one step a call, and stops where it cannot go on, to wait for a choice.

### `startDrill`

```ts
function startDrill(
  c: Consolidation,
  options?: { name?: string; nonce?: string; policy?: Policy; contracts?: Record<string, Contract> },
): Drill;
```

Starts the drill. `name` names the derived schema when the sources' schemas differ; `nonce` and `policy` are handed to every post. When the schemas are one, or differ with no conflict, the schema is known and the new thread is begun, empty; a consolidation with no steps is `done` at once. Otherwise the drill stops at the first schema conflict.

When the schemas differ, it throws an `Error` before any step when the derived schema, with every conflict answered as it fits (`'first'`, or `'keep'` for a one-sided law), does not read: a missing name, a name that is not lower kebab case, or parts that do not fit.

`contracts` says which [payload contracts](schema.md#payload-contracts) the new thread applies, as a record from gist to contract. It is the whole answer: its contracts take the place of any the sources had, and `{}` means none.

- **Without it**, `startDrill` throws an `Error` before any step when either source has contracts, and names their gists: «The sources have contracts for approve, submit: say which the new thread applies.»
- **A gist that takes no contract** is refused before any step, with the `TypeError` of [`withContracts`](schema.md#payload-contracts): one the derived schema lacks, or one that either source uses as a record.
- **A part written by hand** can still take a contracted gist away or make it a record. That is known only once every conflict is answered, so the call to `stepDrill` that gives the last answer throws the same `TypeError`. The drill it was given is unchanged: answer again from it, or from an earlier one if the part was given before the last answer.
- **A contract the start is too early to judge** goes to the drill instead. If only a part written by hand brings the gist, or the answers make an ordinary gist of one that a source uses as a record, start with the other contracts, or `{}`, and hand `{ ...drill, contracts }` to `stepDrill` with the last answer.

### `stepDrill`

```ts
function stepDrill(drill: Drill, now: string, choice?: Choice): Promise<Drill>;
```

The drill's next state. Without a stop, it plays the next step, with no choice. At a stop, it takes one choice:

| Stop | Choices |
|---|---|
| a schema conflict | `first`, `second`, `by-hand` with the part, or `abort` |
| a law only one source has | `keep`, `drop`, or `abort` |
| a step | `again`, `edit` with a whole replacement step, `skip`, or `abort` |
| a goal that would take another's place | those of a step, or `replace` |

- **A schema answer** is recorded, and the drill stops at the next unanswered conflict. Once every conflict is answered the schema is derived and the new thread begun. An answer that cannot read is not kept: the drill stops again at the same conflict, with the reader's `problems`. An answer can read when the schema reads with the conflicts still open all answered `first`, or all `second`, so a choice that reads only together with a later one, such as an authority and the writers of its records, is kept until that one is given. These probes keep one-sided laws. An answer that requires a mix of later first and second choices, or dropping a later law, can be rejected early. Once none is open, the answers are tried together and the last one is refused when they do not read together.
- **`again`** plays the step again against the thread as it stands. A host answers the cause by posting a line to `drill.state` itself, and handing the drill back as `{ ...drill, state }`.
- **`edit`** replaces the step and plays it; the new step keeps the old label when it has none. Its index joins `edited`.
- **`skip`** leaves the step out and moves on; its index joins `skipped`. A later step that points at it stops at a placeholder that finds no line.
- **`replace`** plays the step, and lets go every goal `stop.replaces` names.
- **`abort`** ends the drill, `aborted`.

A step is played with [`playScenario`](scenarios.md#playscenario) and `post`, at `now`, as its own writer, with the labels so far, the drill's nonce and policy, and the consolidation's seals: the first line posted declares the thread with them. A step refused, one whose placeholder finds no line, and one whose `$find` matches more than one line, stops the drill at the step with the state and the labels as they were: the drill plays with `unique`, so a target it cannot tell apart is a choice, never a guess. The drill is `done` once the last step is played or skipped.

**A goal of the second source stops when it would take the place of another of its name.** Of two goals of one name [only the later is read](reading.md#goals), and two threads opened from one template name their goals alike. The step is not posted, `stop.replaces` has the lines of the goals that would go unread, usually one, and there is no refusal. Give the goal another name with `edit`, leave it out with `skip`, or let it win with `replace`. The drill does not ask about a goal that has fired, nor about one the second source replaces itself.

**The usual step stop is the second source's opening line.** The new thread already holds the first source's opening line in force, so posting the second's would leave two. The post is refused as `unreconcilable`, and the drill stops at that step with the refusal. A drill reaches it whenever both sources begin with the opening gist, and gets past it by a choice:

- `skip` leaves the opening out. A later step of the second source that points at it by a label stops in its turn, at a placeholder that finds no line;
- `edit` replaces it with a step of another gist that states what the opening stated, such as a line that adds a reviewer, and plays it at once;
- `again` is no way past: it plays the same step against the same thread, and is refused the same way.

It throws an `Error` when the drill is `done` or `aborted`, when a choice is given where the drill does not stop, and when the choice does not fit the stop. It throws a `TypeError` when [the contracts](#startdrill) do not fit the schema the answers give.

```ts
import { consolidate, startDrill, stepDrill, type Choice, type Stop } from 'consequitur-consolidation';

const choose = (stop: Stop): Choice =>
  stop.at === 'step' ? { do: 'skip' } : stop.conflict.part === 'one-sided-law' ? { do: 'keep' } : { do: 'first' };

let drill = startDrill(consolidate(first, second), { name: 'arrivals', nonce });
while (drill.status === 'going') drill = await stepDrill(drill, now, drill.stop && choose(drill.stop));
```

This host keeps every law, takes the first source's part of every other conflict and skips every refused step. It also leaves out each goal of the second source whose name is taken: an `edit` that renames it keeps both. A host that has a person asks them.
