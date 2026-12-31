# The schema and the kit

**Package:** `consequitur`, unless a name is said to come from another: `BASE_KIT` and the base rules and laws are in `consequitur-base-kit`, `checkKit` is in `consequitur-scenarios`.

This page covers the [schema](glossary.md) a domain is written in and how it is read: `readSchema`, `schemaJson` and `fingerprint`; the [head](glossary.md), the [gist schemas](glossary.md), the [rule](glossary.md) and [law](glossary.md) bindings; and the [kit](glossary.md), `combineKits`, `BASE_KIT`, and the interfaces a [handle kind](glossary.md), a [rule kind](glossary.md) and a law kind implement.

## Types

```ts
/** What a schema says before any of its gists or laws. */
interface SchemaHead {
  name?: string;
  version?: number;
  opening: string;
  authority: Writer;
  sets: string[];
  records: Record<string, string>;
  judged: string[];
  guards: Record<string, Condition>;
}

/** A domain, as data, with the kit it was read against. */
interface Schema extends SchemaHead {
  gists: GistSchema[];
  laws: LawBinding[];
  kit: Kit;
  /** The payload contracts the host attached, by gist. See payload contracts. */
  contracts?: Record<string, Contract>;
}

interface GistSchema {
  gist: string;
  /** The kins that may write it. */
  writers: string[];
  rules: RuleBinding[];
  /** When it may be written; a gist with none may be written at any point of a thread. */
  when?: Condition;
  /** Who the thread expects a line of this gist from, and while what holds. */
  expect?: Expect;
}

/** A line the thread expects from a kin while its condition holds. */
interface Expect {
  kin: string;
  while: Condition;
}

/** A rule as a gist schema binds it: the kind's name and the payload keys it reads. */
interface RuleBinding {
  rule: string;
  [key: string]: Json | undefined;
}

/** A law as the schema binds it: its kind's name, its strength, and the keys the kind reads. */
interface LawBinding {
  law: string;
  /** `confirm` lets a line through when the writer says so. */
  strength: 'refuse' | 'confirm';
  [key: string]: Json | undefined;
}
```

`Condition` is on the [conditions](conditions.md) page.

## `readSchema`

```ts
function readSchema(json: unknown, kit: Kit): { schema: Schema; problems: string[] };
```

Reads a schema from JSON against a kit. It never throws. It names every problem it finds, each as an English sentence, and a schema with any problem is read as the empty schema: no gists, no laws, an empty head, and the kit given. A gist or a law left out would change what the rest does, so none is left out alone.

The problems come in three groups, and a head with a problem is reported alone:

1. a schema nested more than 100 deep or that JSON cannot write, an [ambiguous kit](#the-kit), the head's own faults, and a key the schema may not have;
2. each gist schema and each law that does not read;
3. how the head fits the gists: an opening gist or a record gist with no schema, a record gist with rules, a record gist whose writers do not fit, an opening gist or a record gist with an `expect`, an opening gist nobody can write, and a [check nobody could have meant](conditions.md#where-a-line-node-looks).

The schema keeps the kit, since the reading, admission and the laws ask it.

```ts
import { readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

const { schema, problems } = readSchema(JSON.parse(text), BASE_KIT);
if (problems.length > 0) throw new Error(problems.join(' '));
```

### What the problems say

A problem is a sentence for a developer, and two of them say less than a reader might expect:

- **A misspelled key in a `value` binding is not named.** A binding that has no `key` or not exactly one of `from`, `value` and `collect` gets «a value binding has a key and exactly one of from, value and collect.» Any other wrong key (`requird` for `required`, an unknown key) gets «does not have exactly the keys and types of a value binding.» The sentence is prefixed with the binding's index and the gist, and the other kinds say the same of their own bindings.
- **A problem in the schema is reported again as a missing schema.** When a gist schema fails to read it is left out, so the check of the head against the gists also says that a record gist or the opening gist «has no schema», when the cause is the gist's own problem, which is listed too. Read the problem that names the gist first.

## The head

The keys a schema object may have are `name`, `version`, `opening`, `authority`, `sets`, `records`, `judged`, `guards`, `gists` and `laws`. Any other is a problem.

| Key | What it holds | Required |
|---|---|---|
| `name` | The schema's name, in lower kebab case (`sibar-activity`). | With `version`: both or neither. |
| `version` | A whole number from 1. | With `name`. |
| `opening` | The [opening gist](glossary.md): a gist name, which must have a gist schema somebody can write: not a record nor a `revoke`, with a writer other than `goal`. | Yes. |
| `authority` | The [authority](glossary.md): a writer, `KIN::ID`, both parts not empty. | Yes. |
| `sets` | The names of the sets of the set handle: distinct, not empty. | No; none when left out. |
| `records` | One gist for each role of each handle kind of the kit, and optionally for `warning`. | Yes. |
| `judged` | The kins whose lines the laws judge: names that are not empty. | No; none when left out. |
| `guards` | The named [guards](glossary.md): an object of [conditions](conditions.md#named-guards) by name. | No; none when left out. |
| `gists` | The gist schemas, a list. | Yes. |
| `laws` | The law bindings, a list. | No; none when left out. |

### Records

A [record](glossary.md) is a line the authority writes to say a reconciliation changed a handle. `records` maps each role to its gist. Every role of every handle kind of the kit must be named, even one the domain never uses: with `BASE_KIT`, a schema whose sets nobody leaves still names a `leave` gist and gives it a gist schema, or `readSchema` says `records lacks the role "leave".` A role no handle kind answers with is a problem, and so is a missing one. `warning` may be named, for the [warning](glossary.md) a goal writes; without it the thread expects no warnings and no goal is judged lost. Each record gist must have a gist schema with no rules, since a record states nothing; its writers must hold the authority's kin, or `goal` for `warning`.

With `BASE_KIT` the roles are `value`, `join` and `leave`:

```json
"records": { "value": "metadata_set", "join": "assigned", "leave": "unassigned", "warning": "goal_warning" }
```

## Gist schemas

```json
{ "gist": "quit", "writers": ["user"], "rules": [{ "rule": "leave", "set": "assignees" }], "when": { "guard": "assignee" } }
```

A gist schema has the keys `gist`, `writers` and `rules`, may have `when` and `expect`, and has no other.

- `gist`: lower snake case, starting with a letter, at most 32 characters. A gist with a schema earlier in the list is a problem.
- `writers`: a list of kins, not empty. The kin `goal` lets a [goal](glossary.md) write the gist, without asking its `when`; a draft of kin `goal` is never admitted from outside.
- `rules`: a list of bindings, at most one `revoke` and at most one `goal`. Each names a rule of the kit or a mechanic, and is read by its kind.
- `when`: a [condition](conditions.md), read with the writer, the draft and the instant the line is admitted at. See [offers](offers.md) and [`admit`](posting.md#admit). It is asked of drafts only. A goal's outcome is not asked it, so with `goal` among the `writers`, whoever may set a goal can pass it.
- `expect`: the kin the thread expects a line of this gist from, and the condition under `while` for as long as it does. See [expected lines](#expected-lines).

### Expected lines

```json
{ "gist": "published", "writers": ["system"], "rules": [ … ],
  "expect": { "kin": "system", "while": { "all": [
    { "has": { "$value": "approved" } },
    { "not": { "is": { "$value": "approved" }, "values": [{ "$value": "published" }] } }
  ] } } }
```

While its `while` holds, the thread expects a line of the gist from a writer of the kin, and the reading denounces it with the kin that answers it ([denunciations](reading.md#denunciations)). The engine never writes it: the kin does the work and posts the line, and the denunciation clears when the line makes the condition false. Write into the condition that the work is not yet done, here that the approved tag is not the published one, or the line is expected for ever.

`expect` has exactly the keys `kin` and `while`. Each of these is a problem:

- a `kin` the gist's `writers` do not list, or the kin `goal`;
- an `expect` on a record gist, or on the opening gist;
- a `while` that is not a condition, or that reads `$writer`, `$draft` or `$now`, through a guard either, as a goal's `when` may not.

The `while` is read as a goal's `when` is: against what the thread expects and the lines in force, each with its references replaced, with the schema's guards. Whether the gist's `when` admits the line while the line is expected is not checked: a scenario of the case pins it.

## Rule bindings

A binding names its rule and the payload keys it reads. Each kind reads its binding strictly: a key it does not know is a problem, since a mistyped word would silently change what a gist does. Two bindings are mechanics, read by the engine itself; the others are kinds of the kit.

| Binding | Kind | What the line expects |
|---|---|---|
| `{ rule: 'value', key, from, required?, where? }` | `value` | The value handle holds under `key` the payload's value under `from`. |
| `{ rule: 'value', key, value, where? }` | `value` | The value handle holds `value` under `key`. |
| `{ rule: 'value', key, collect, required?, where? }` | `value` | The payload's value under `collect` is in the list under `key`. |
| `{ rule: 'value', keyFrom, from, where? }` | `value` | The [fill](glossary.md): the payload's value under `from` is held under the key the payload holds under `keyFrom`. |
| `{ rule: 'collect-writer', key }` | `collect-writer` | The writer's id is in the list under `key`. |
| `{ rule: 'join', set, from, required? }` | `join` | The names under `from`, a name or a list of names, are in the set. |
| `{ rule: 'leave', set }` | `leave` | The writer's id is not expected in the set. |
| `{ rule: 'leave', set, from, required? }` | `leave` | The names under `from`, a name or a list of names, are not expected in the set. |
| `{ rule: 'revoke', from, gists }` | mechanic | The line whose id is under `from` is out of force. |
| `{ rule: 'goal' }` | mechanic | The line is a goal. |

### `value`

A key of the value handle takes the value of the latest line in force that states it. A line whose payload lacks the key a binding reads states nothing. The four forms are exclusive: a binding has a `key` and exactly one of `from`, `value` and `collect`, or `keyFrom` and `from` and no `key`.

- `required: true` refuses a draft whose payload lacks the key under `from` or `collect`. A [reference](conditions.md#references) to a value no line states counts as present.
- `collect` adds each value once, equal values compared by their canonical form. A key that held one value, from another binding, starts a new list.
- `where` is an object of at least one key: the binding applies only to a line whose payload holds every key it names, with an equal value. A binding whose `where` does not match is not asked for its `required` either.
- The fill has no `required`. Admission refuses it, as `invalid-payload`, when the payload holds something other than a string under `keyFrom`, when that string is a key some binding of the schema states (any binding with a `key`), or when the value under `from` holds a reference at any depth. The fill is judged as written: a reference in it is no key and no value. A fill whose `where` does not match is not asked.
- A field named by a fill's `where` may not hold a reference, at any depth, when the other fields match. A later line could state its value and make the fill apply with nobody asking about its key.

### `collect-writer`

Adds the id of the line's writer, the part after `::`, to the list under `key`, once. It reads the envelope, so nobody can write it in another's name. Its binding has only `key`, and it admits any payload.

A collected list, here and under `value`, is written whole into the thread at each addition, so the thread grows with the square of the list.

### `join` and `leave`

Both name a set the head declares. `join` expects each name under `from` in the set, and remembers the first line that asked. `leave` takes names out of what the thread expects of the set, until a later line asks for them again. Its binding has two forms:

- **Without `from`, the line's writer leaves**, whatever the payload holds. This form reads no payload key, so `required` on it is a problem, true or false.
- **With `from`, the names under that key leave.** The writer stays unless named, even when the line names nobody. A name given twice, or one that is not in the set, changes nothing more.

The key `from` is read alike in both rules. A draft must hold a string or a flat list of strings under it. A `$value` [reference](conditions.md#references) nobody has stated yet counts as a name, alone or in the list; one already stated is judged by its value. Anything else is refused as `invalid-payload`. A draft may lack the key, unless the binding says `required: true`. A stored payload that holds a number or a mixed list states nothing.

With `from`, a line can record what somebody else answered. The gist's `writers` and `when` say who may write it. The line shows who recorded the answer. It does not prove who gave it.

A line whose hole is filled acts at its own place in the thread. Somebody who left after that line and before the fill is not assigned by it, and somebody who joined in between is not taken out by it.

### `revoke`

A mechanic. `from` is the payload key that holds a line id; `gists` is a list, not empty, of the gists it may revoke, each with a gist schema. Only the first `revoke` binding of a gist is read. A revoke takes an earlier line of a listed gist out of force, unless a final goal wrote it; revoking a revoke gives its target back. What admission refuses is on the [posting](posting.md#admit) page; how the reading walks it is on the [reading](reading.md#in-force) page.

### `goal`

A mechanic, with no keys. A line of the gist is a goal: its payload carries `name`, `when`, `then`, and may carry `with` and `final`. What admission asks of it is on the [posting](posting.md#admit) page; how it is read, on the [reading](reading.md#goals) page.

## Law bindings

```json
{ "law": "keeps-set", "set": "assignees", "while": { "is": { "$value": "status" }, "values": ["open"] }, "strength": "refuse" }
```

A law binding names its kind and its `strength`, `refuse` or `confirm`, and the keys its kind reads. The same law with the same keys twice is a problem, whatever the strengths; the same law with other keys is not (one `keeps-set` for each set). How the laws are judged in a post is on the [posting](posting.md#laws-and-verdicts) page.

| Binding | Broken when |
|---|---|
| `{ law: 'keeps-set', set, strength, while? }` | Once the line has settled, the thread expects the set to be empty, and `while`, when there is one, holds. |
| `{ law: 'keeps-goals', strength }` | The line makes a goal in force that has not fired lost, through a node it was not lost through before. One verdict for each goal. |
| `{ law: 'matches-target', from, strength }` | The line revokes another and states the payload key `from`, and its [target](glossary.md) does not state the same. |
| `{ law: 'settles', strength }` | The thread, once the line and its reconciliations are read, is still not settled. A line a kin is expected to write leaves it settled. |

`keeps-set` names a set the head declares. Its `while` is a condition that may not read the writer, the draft or the instant; it is read with the schema's guards on what the thread expects once the line has settled, as every other condition is. The law does not look at the handles held, so a [policy](posting.md) that leaves a difference there does not switch it off. The lines are read as the rules read them. Its verdict carries `set`. `keeps-goals`' verdict carries `goal`, the goal's line, and `path`, the node that would make it lost. `keeps-set` judges the state and not the change: when a fact from outside empties the set, every judged line breaks the law until one fills the set, for as long as the `while` holds. Keep the gist that refills it open to a judged kin.

`matches-target` keeps a line that names its target twice, by id and by a word a person reads, from saying two things: a retraction of R2.0 cannot point at the publication of R1.0. Databases do this with a composite foreign key. The target is the one the gist's own `revoke` binding names. References in both payloads are replaced as in [any payload](conditions.md#what-a-reference-reads), by the values the thread had just before the line, while the target still stood. One that reads nothing agrees with nothing. A line that does not state the key is left alone, so a misspelt `from` judges nothing: post a wrong target once in a test. Its verdict carries only the `detail`, with both values.

## `schemaJson`

```ts
function schemaJson(schema: Schema): { [key: string]: Json };
```

Returns the conf as a JSON object. It includes `name` and `version` when present and always includes `sets`, `judged`, `guards` and `laws`, even when empty. Nested objects and arrays are shared with the schema. Copy them before editing.

`readSchema(schemaJson(schema), schema.kit)` restores the conf with the supplied kit. Reattach [payload contracts](#payload-contracts) separately. Neither kind of code travels in JSON.

## `fingerprint`

```ts
function fingerprint(schema: Schema): Promise<string>;
```

A name for the conf of a schema, to keep beside a thread: a binding changed under the same name and version gives another one.

```ts
await fingerprint(schema); // 'schema-v1:1c6180eb2ee41ec5…', then 48 more hex digits: the release case
```

**The recipe.** `schema-v1` is, in order: `schemaJson(schema)`, so with `sets`, `judged`, `guards` and `laws` written when they are empty; its [`canonical`](thread.md#canonical) form; as UTF-8; by SHA-256; in lower-case hex. A change to any of these, the parts `readSchema` fills in included, will be another recipe under another name, so a fingerprint you keep never changes its meaning. The fingerprints of the cases are in [`cases/fingerprints.json`](../../cases/fingerprints.json), for a reader written elsewhere to check itself against.

| It does not tell apart | It tells apart |
|---|---|
| The order of an object's keys, and spacing. | The order of a list: gists, bindings and laws are read in order. |
| The same conf in KDL and in JSON. | A name or a version, with all the rest the same. |
| An empty `sets`, `judged`, `guards` or `laws`, and none. | Two ways to write one binding: `required: false`, and no `required`. What a key of a binding means is its kind's to say, not the engine's. |

So two equal fingerprints are the same conf, and two different ones may still behave alike.

It says nothing of the code. The [kit](#the-kit) and the [contracts](#payload-contracts) are not in it, and two kits can read one thread two ways under one fingerprint: see [How to change a kit that old threads were written under](../how-to/change-a-kit.md).

A schema that did not read has no fingerprint, and `fingerprint` throws a `TypeError`: every such schema is the same empty one. It also throws where [`stamp`](thread.md#stamp) would, for a string that is not well-formed Unicode.

## Payload contracts

```ts
function withContracts(schema: Schema, contracts: Record<string, Contract>): Schema;

/** Standard Schema v1, as Zod, Valibot and ArkType give it. */
interface Contract {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => ContractResult | Promise<ContractResult>;
  };
}
```

A gist's rule bindings say what its payload means to the handles. A contract says what else its payload must be: a version that is `v` and a positive integer, a note that is a string. It is opt-in, by gist, and it is code: the host attaches it to the schema it read, with the validation library it already uses. The interface is [Standard Schema](https://standardschema.dev), whose types are copied here, so no library is a dependency. A schema without contracts is judged as before.

`withContracts` gives the schema with the contracts beside any it had, and changes nothing it is given. It throws a `TypeError` for a gist the schema lacks, for a record gist, which the engine writes, and for a value that is not a Standard Schema: a misspelt name cannot leave a gist unguarded.

[`admit`](posting.md#admit) asks the contract of the draft's gist once the gist's rule bindings admit the payload, and the contract of the gist a goal's `then` names of the goal's `with`. `dryRun` and `post` admit through `admit`, and the engine writes a goal's outcome with its `with` as it is, so a preview, a post and a goal's outcome are judged alike. A contract's issues, each with its path, refuse the line as `invalid-payload`.

- **References as written.** A contract is handed the payload as it will be stored: a `{ "$value": key }` reference is handed as itself, whether or not the thread states the key. What a stored line means can change with the values; whether it was fit must not, or a replay would refuse what was admitted. A field that may hold a reference says so in its contract.
- **It only judges.** What a contract hands back as the value is not read: the line is stored as it was written.
- **At once.** Admission is synchronous: a contract that answers with a promise throws a `TypeError`.
- Contracts are not in `schemaJson` or the KDL, and [`verifyThread`](thread.md#verifythread) does not ask them of stored lines.

Three things are easily taken for one another. On the editorial case, in `test/contracts.test.ts`:

| What | Whose | On the editorial case |
|---|---|---|
| A payload constraint | A contract: it sees the payload alone. | An approval of `v0` is refused as `invalid-payload`. |
| A workflow condition | The gist's `when`: it reads the thread. | Approving `v1` when `v2` is on the table is no contract's to see; a `when` comparing `$draft` `version` with `$value` `version` refuses it as `not-now`. |
| A domain decision | The schema's rules and guards. | Any reviewer may withdraw any approval, a reviewer's own or another's, because the `revoke` binding lists `approve` and the `when` asks only that the writer be reviewing. A check cannot name the draft's writer, so no condition today can narrow that to one's own. |

## The kit

```ts
/** consequitur */
interface Kit {
  handles: HandleKind[];
  rules: RuleKind[];
  laws: LawKind[];
}

function combineKits(...kits: Partial<Kit>[]): Kit;

/** consequitur-base-kit */
const BASE_KIT: Kit;
```

The kinds a schema may use. A kit is a plain value: a kind is registered by putting it in a list, and a smaller kit is a shorter list.

The core has two handle kinds, `value` and `set`, exported as `valueHandle` and `setHandle`, and no rule or law. `BASE_KIT`, from `consequitur-base-kit`, holds those two handle kinds; the rule kinds `value`, `collect-writer`, `join` and `leave`; and the law kinds `keeps-set`, `keeps-goals`, `matches-target` and `settles`. The rules and laws are exported by the same package, each alone: `valueRule`, `collectWriterRule`, `joinRule`, `leaveRule`, `keepsSet`, `keepsGoals`, `matchesTarget` and `settles`.

**Kits are put together with `combineKits`.** A [module](glossary.md) that adds kinds exports a kit, whole or partial, and a host joins the ones it needs:

```ts
import { combineKits, type Kit, type RuleKind } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

declare const sumRule: RuleKind; // yours
const kit: Kit = combineKits(BASE_KIT, { rules: [sumRule] });
```

It joins the three lists in the order given. The same kind object in two kits counts once, at its first place, since two modules may both bring `valueHandle`. Two different kinds under one name both stay, and `readSchema` refuses the kit. It takes no options and checks nothing itself.

The order of `handles` is the order of [denunciations](reading.md#denunciations), and so of the answers. `readSchema` refuses a binding that names a rule the kit lacks, a rule whose kind states into a handle kind the kit lacks, a law the kit lacks, and a record role no handle kind of the kit answers with.

**One name, one kind.** `readSchema` refuses every schema read against an ambiguous kit: one with two handle kinds, two rule kinds or two law kinds of one name; with a rule kind named `revoke` or `goal`, which are the engine's mechanics; or with a handle kind that answers with the role `warning`, which is the engine's. Two copies of `consequitur` or of the base kit in one installation give two kinds of one name, since a kind is an object and not only its name. A handle kind and a rule kind may share a name, as `value` does.

**Not readable is not the same as not stated.** The engine reads two handle kinds by name: a `$value` reference reads `value`, and a `$set` reference reads `set`. A kit may leave out either, and a schema that needs the one left out does not read: one that declares `sets` without the kind `set`, or that has a `$value` in a guard, a `when`, an `expect` or a law without the kind `value`. A policy with a `while`, and a goal whose `when` has a `$value`, are refused in the same way. With the kind in the kit, a value nobody stated is simply absent, as [conditions](conditions.md) say.

### Handle kinds

```ts
interface HandleKind {
  kind: string;
  /** The roles its answers are recorded as; the schema's `records` names a gist for each. */
  roles: string[];
  empty(schema: Schema): Json;
  /** A fresh accumulator for one reading. */
  start(schema: Schema): unknown;
  /** The thread's expectation, read out of the accumulator, as a handle of this kind. */
  expected(acc: unknown): Json;
  /** Every difference, in a fixed order. */
  compare(acc: unknown, found: Json): HandleDenunciation[];
  /** The handle with one difference answered, and the record line's role and payload. */
  answer(d: HandleDenunciation, found: Json): { handle: Json; role: string; payload: Payload };
  /** What changed between two handles of this kind, for a host to apply. */
  diff(before: Json, after: Json): Change[];
}
```

The rules write into the accumulator; the kind compares it with the handle, once for each reading, so a rule never compares. `HandleDenunciation` is on the [reading](reading.md#denunciations) page, `Change` on the [posting](posting.md#diff) page.

The core's two handle kinds:

| | [`value`](glossary.md) | [`set`](glossary.md) |
|---|---|---|
| Handle | `{ [key: string]: Json }` | `{ [set: string]: string[] }`, each list sorted with `compare` |
| Empty | `{}` | an empty list for each set the head declares |
| Roles | `value` | `join`, `leave` |
| Compared | by key, sorted | by set, then by member, sorted |
| Denounced | a key expected and held with another value (`expected`, `found`, `line`); expected and not held (`expected`, `line`); held and not expected (`found`) | a name expected and not held (`member`, `expected: true`, `line`); held and not expected (`member`, `expected: false`) |
| Record payload | `{ key, value }`, or `{ key }` when the key goes | `{ set, member, line? }` for `join`, `{ set, member }` for `leave` |
| `diff` gives | `{ kind: 'value', key, before?, after? }` | `{ kind: 'set', key, member, change: 'join' \| 'leave' }` |

Their accumulators are exported by `consequitur` as types for a kit author who reads them:

```ts
/** What the thread expects of one key. `collected` marks a list built by `collect`, which a later `collect` extends. */
interface Stated { value: Json; line: LineId; collected: boolean }
type ValueAcc = Map<string, Stated>;
/** Per set, each name with the line that asked first. */
type SetAcc = Map<string, Map<string, LineId>>;
```

### Rule kinds

```ts
interface RuleKind {
  rule: string;
  /** The handle kinds its expectations go into: a kit that lacks one cannot hold the rule. */
  handles: string[];
  /** The binding as typed, or a problem in English. Unknown keys are a problem. */
  read(binding: Record<string, unknown>, schema: SchemaHead): RuleBinding | string;
  /** Why a payload cannot carry this binding, in English and without the gist, or nothing. */
  admit(binding: RuleBinding, payload: Payload, written: Payload, schema: Schema): string | undefined;
  /** States what the line expects, into the accumulators of the handle kinds. */
  expect(binding: RuleBinding, line: EventLine, acc: (kind: string) => unknown): void;
}
```

- `read` validates the binding when the schema is read. A string reports a problem. On success the schema keeps the original binding. Returning a new object with extra defaults leaves the binding passed to `admit` and `expect` unchanged.
- `admit` is asked of a draft and of a goal's `with` alike. `payload` is the draft with each reference that resolves replaced by its value and each that does not left in place: a reference counts as present and is not checked. `written` is the payload as written. It returns a fragment with no full stop, which is completed with the gist and becomes an `invalid-payload` refusal.
- `expect` is asked of each line in force, with each reference in its payload replaced, one that resolves to nothing left out. `acc(kind)` gives the accumulator of a handle kind, or `undefined` when the kit lacks it.

### Law kinds

```ts
interface LawKind {
  law: string;
  /** The binding as typed, or a problem in English. Unknown keys are a problem. */
  read(binding: Record<string, unknown>, schema: SchemaHead): LawBinding | string;
  /** `before` is the thread as it was, `after` as the line would leave it, settled. */
  judge(
    binding: LawBinding,
    before: { reading: Reading; handles: Handles; lines: EventLine[] },
    after: { reading: Reading; handles: Handles; lines: EventLine[] },
    schema: Schema,
  ): Array<Omit<Verdict, 'strength' | 'law'>>;
}
```

- `read` receives the whole binding, `strength` among its keys: `readSchema` has checked that it is `refuse` or `confirm`, and asks `read` after. A kind lists `strength` as a required key (`keysAre(binding, ['set', 'strength'])`), since a key it does not list is a problem, and returns the binding with `strength` in it, as required by the return type. As with rules, the engine keeps the original binding and its strength for judgment.
- `judge` gives one entry for each breach, each with a `detail` in English; the engine adds the law's name and strength to make a [verdict](posting.md#laws-and-verdicts).

### What a kind owes the engine

The engine trusts its kinds with what it hands them. Every handle, rule and law kind keeps three obligations:

1. **It shares no object with a line.** An object or list taken from a payload is copied before it is kept: in an accumulator, a handle, or a record line's payload. A host edits its handles; a handle that shares an object with a stamped line would change the line, and its id would no longer be its hash.
2. **It changes nothing it is handed**: the binding, the payload, the line, the handles, the readings and the schema.
3. **It reads nothing but its arguments**: no clock, no randomness, no I/O and no state kept between calls. Two readers of one thread then agree, and a preview gives what the post does.

A handle kind has one more: its `answer` makes the part it answers equal, and leaves the others alone. A part that still differs is [not answered again](posting.md#settle), and the thread stays unsettled.

### `checkKit`

From `consequitur-scenarios`.

```ts
function checkKit(schema: Schema, steps: Step[], now: string, options?: { policy?: Policy }): Promise<string[]>;
```

Plays the [steps](scenarios.md) on a new thread under the schema, twice, and says in English where a kind of the schema's kit breaks an obligation. At each step it previews and posts the draft. It then compares what it handed in before and after, edits every handle, reading, change and preview it got back and checks every line against its hash, and compares the preview with the post. It also compares the two plays. A step that does not play as written is a problem too, since the check then covers less than the steps say. An empty list when none was seen. It never throws: a kind that throws is a problem.

```ts
import { checkKit } from 'consequitur-scenarios';

expect(await checkKit(schema, scenario.steps, '2026-10-19T09:00:00.000Z')).toEqual([]);
```

The check uses one fixed instant. A rule can be deterministic and still make a [later review](../how-to/add-a-kind.md) differ by deriving a value from a timestamp. The check sees only what the steps make the kinds do: give it steps that reach every binding, revocations and goals included. It cannot prove a kind pure, only find where one is not. A count kept in the module can pass: the first reading takes it in, and every later one gives the same wrong answer.

### `keysAre` and `optionalFlag`

```ts
function keysAre(binding: Record<string, unknown>, required: string[], optional?: string[]): boolean;
function optionalFlag(binding: Record<string, unknown>): boolean;
```

Helpers for a kind's `read`. `keysAre` says whether the keys of a binding, besides `rule` or `law`, are exactly `required` and any of `optional`. `optionalFlag` says whether `required` is absent or a boolean.

### `has` and `isRecord`

```ts
function has(object: unknown, key: string): boolean;
function isRecord(value: unknown): value is Record<string, unknown>;
```

More helpers for a kind, which reads bindings and payloads it cannot trust. `isRecord` says whether a value is an object that is neither `null` nor a list. It does not look inside, so it says nothing about what the keys hold. `has` says whether such an object has a property of its own under `key`: a key that holds `null` is there, and a key every object inherits, such as `toString`, is not.

A kind also has [`revokeOf`](reading.md#in-force), [`kinOf`, `idOf`, `compare` and `isJson`](thread.md#writers-and-strings) and [`canonical`](thread.md#canonical). All are from `consequitur`, so a kind written outside the library can do what the base kit's do.
