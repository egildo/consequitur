# Posting

**Package:** `consequitur`. The base laws and rules it mentions are in `consequitur-base-kit`.

This page covers how a line joins a [thread](glossary.md): admission, the [dry run](glossary.md) and the post, [reconciliation](glossary.md) and its rounds, the [laws](glossary.md) and their [verdicts](glossary.md), the [policy](glossary.md), the diff of two handles, and the [refusals](glossary.md) and their codes. Its functions are `emptyState`, `admit`, `payloadProblem`, `dryRun`, `post`, `settle`, `reconcile`, `answer`, `readPolicy` and `diff`.

`now` is always an argument: the engine reads no clock. It is the instant the lines are stamped at, and the instant a gist's `when` reads as `$now`. One that does not parse as a date is the caller's mistake and not a refusal: the function throws the platform's `RangeError` when it comes to stamp a line or read a `when`, and the state given is unchanged.

## Types

```ts
/** A thread, in order of arrival, and its handles. */
interface ThreadState {
  lines: EventLine[];
  handles: Handles;
}

/** What a writer hands over: the gist, the writer and the payload. */
type LineDraft = Pick<EventLine, 'gist' | 'writer' | 'payload'>;

interface Refusal {
  code: 'unknown-gist' | 'writer-not-allowed' | 'not-now' | 'invalid-payload' | 'unknown-line'
      | 'not-revocable' | 'unreconcilable' | 'law' | 'unconfirmed' | 'stale-review';
  /** For developers, in English: which gist, key or id. */
  detail: string;
  /** Present on `law` and `unconfirmed`: every law the dry run found broken. */
  verdicts?: Verdict[];
  /** Present on `stale-review`: the review as it stands now, to show the writer instead. */
  review?: Review;
}

/** What a writer is shown before a post, and confirms by handing it back. See the reviewed post. */
interface Review {
  v: 1;
  head: LineId | null;
  schema: { name?: string; version?: number };
  actions: Json[];
  changes: Json[];
  verdicts: Json[];
  owed: Json[];
}

/** What a post would do, kept and not applied. */
interface DryRun {
  /** The state the post would leave; the state given is unchanged. */
  state: ThreadState;
  reading: Reading;
  refusal?: Refusal;
  /** The lines the post would append: the draft's first, then what reconciliation writes. */
  added: EventLine[];
  /** The denunciations each round of reconciliation answered, round by round. */
  rounds: Denunciation[][];
  verdicts: Verdict[];
  /** What to show the writer and keep for the post; absent on a refusal. */
  review?: Review;
}

interface PostResult {
  state: ThreadState;
  reading: Reading;
  refusal?: Refusal;
  added: EventLine[];
  rounds: Denunciation[][];
}
```

### What a `LineDraft` accepts

`writer` is typed as `KIN::ID`, a template literal type, and `payload` as a `Payload`: a mutable object of JSON. So a draft kept in a variable without a type, `{ gist: 'vote', writer: 'user::ana', payload: {} }`, has `writer: string`, and TypeScript refuses it. Two ways make it fit:

- annotate it: `const draft: LineDraft = { … }`;
- write it `as const`, so that `writer` is the literal `'user::ana'`. A draft built so is accepted when its payload holds no list, since `as const` makes a list readonly and a readonly list is not `Json`. A payload with a list needs the annotation.

```ts
const vote = { gist: 'vote', writer: 'user::ana', payload: {} } as const; // accepted
const memo = { gist: 'memo', writer: 'user::ana', payload: { assignTo: ['ana'] } } as const; // refused: the list is readonly
const memoDraft: LineDraft = { gist: 'memo', writer: 'user::ana', payload: { assignTo: ['ana'] } }; // accepted
```

A draft that comes from outside, such as a request body, is a promise of the type and not a fact: [`admit`](#admit) refuses one that is not an object, or whose writer is not a well-formed string.

## `emptyState`

```ts
function emptyState(schema: Schema): ThreadState;
```

A thread with no lines, and each handle kind's empty handle: with `BASE_KIT`, `{ value: {}, set: { <each set>: [] } }`.

## `admit`

```ts
function admit(lines: EventLine[], draft: LineDraft, schema: Schema, now?: string): Refusal | undefined;
```

Why a draft cannot join the thread, or nothing. It reads the thread's [expectations](reading.md#expectations) once, so it throws what [`inOrder`](thread.md#inorder) throws on a thread that is not one chain declared for the schema. The payload is judged as it will be stored, after a JSON round trip. Every other key of the payload is free. The refusals come in a fixed order, the first that applies:

| Code | When |
|---|---|
| `writer-not-allowed` | The draft is not an object, or its writer is not a well-formed string. |
| `unknown-gist` | The gist has no gist schema. |
| `writer-not-allowed` | The writer is of kin `goal`, whose lines the engine writes. |
| `writer-not-allowed` | The gist is a record gist, which the engine writes. |
| `writer-not-allowed` | The writer has no kin, or its kin is not among the gist's writers. |
| `not-now` | The gist's `when` is not true, read with the writer, the payload as it will be stored, and `now`. Without `now`, a `when` that reads `$now` is unknown, and the draft is refused. |
| `invalid-payload` | The payload is not a plain object, or JSON cannot write it. |
| `invalid-payload` | A rule binding's `admit` refuses it, in the order of the bindings; for a revoke, the key `from` does not hold a string. |
| `invalid-payload` | The [contract](schema.md#payload-contracts) the host attached to the gist refuses it. |
| `invalid-payload` | A goal's payload does not fit: see below. |
| `unknown-line` | A revoke names an id no line of the thread has. |
| `not-revocable` | A revoke names a line of a gist its binding does not list, one a final goal wrote, or one already out of force. |

The `when` reads the draft with each of its references replaced by the values the thread states, and the instant as [`stamp`](thread.md#stamp) will write it. A reference in the payload that resolves is checked as its value; one that does not counts as present and is not checked, so a [hole](reading.md#holes) satisfies `required`.

A draft of a gist with a `goal` binding is refused as `invalid-payload` unless its payload holds:

- `name`, a string;
- `when`, a condition a goal may hold: one that reads no `$writer`, `$draft` or `$now`, through a guard either;
- `with`, when present, an object, and `final`, when present, a boolean;
- `then`, the name of a gist with a gist schema, which lists the kin `goal` among its writers, is not the `warning` record gist, and has no `revoke` or `goal` binding;
- a `with` the gist `then` names can carry, by its rule bindings and its [contract](schema.md#payload-contracts), when it has one. Its `when` is not asked: the engine writes the outcome.

The lines the engine writes, a goal's and the records, never come through `admit`.

## `payloadProblem`

```ts
function payloadProblem(schema: Schema, gist: GistSchema, payload: Payload, values?: Payload): string | undefined;
```

Why a payload does not fit what a gist's rule bindings read, as an English sentence that ends with the gist, or nothing. Each reference in the payload is read against `values`: one that resolves is checked as its value, one that does not counts as present. `admit` asks it of a draft and of a goal's `with`.

## `dryRun`

```ts
function dryRun(
  state: ThreadState,
  draft: LineDraft,
  schema: Schema,
  now: string,
  options?: { policy?: Policy; nonce?: string; from?: Seal[] },
): Promise<DryRun>;
```

What a post would do, kept and not applied. It changes nothing it is given.

1. **Admit** the draft with [`admit`](#admit), at `now`.
2. **Append** it, stamped at `now`. On an empty thread the line declares the thread: with `options.nonce` when one is given, so a dry run and a post, or two plays, give the same ids; and with `options.from`, the seals of a [consolidation](consolidation.md). A later line never has them.
3. Refuse it as `unreconcilable` when the thread would not hold exactly one line of the opening gist in force: no reconciliation could answer that.
4. **Settle** with [`settle`](#settle) and `options.policy`.
5. **Judge** the laws, when the draft's writer is of a kin the head's `judged` lists. See [laws and verdicts](#laws-and-verdicts).

A refusal returns the state given, its reading, the refusal, and nothing added. Otherwise `state` is the state settled, `added` the draft's line and then every line reconciliation wrote, and `verdicts` every law broken, whatever its strength: a dry run refuses nothing for a verdict. `review` is the decision as the writer is shown it: see [the reviewed post](#the-reviewed-post). The reading's denunciations that name a `kin` are the lines the thread would then expect: a screen can say, before the line is sent, that an approval makes a publication expected.

## `post`

```ts
function post(
  state: ThreadState,
  draft: LineDraft,
  schema: Schema,
  now: string,
  options?: { confirmed?: boolean; reviewed?: Review; policy?: Policy; nonce?: string; from?: Seal[] },
): Promise<PostResult>;
```

A dry run, and then the decision:

- a refusal of the dry run is the post's;
- a `refuse` verdict refuses the line as `law`, with every verdict found;
- given `options.reviewed`, a review that is not the one the dry run gives now refuses the line as `stale-review`, with the review as it stands; when it is, its verdicts are the ones confirmed;
- otherwise, without `options.reviewed`, a verdict refuses the line as `unconfirmed`, with every verdict, unless `options.confirmed` is true;
- otherwise the dry run's state, reading, `added` and `rounds` are the result.

A refusal returns the state given and its reading, and nothing added. `post` changes nothing it is given: the host keeps `result.state`.

```ts
const result = await post(state, draft, schema, new Date().toISOString(), { policy });
if (result.refusal) console.log(result.refusal.code, result.refusal.detail);
else state = result.state;
```

### What a post adds

One post can add several lines, in this order, which `added` holds:

1. **The draft's line**, stamped as it was handed.
2. **What each round of settling writes**, round after round, until nothing is left to answer or the bound is reached. In a round:
   1. the lines goals owe, in the order of the [denunciations](reading.md#denunciations), goal by goal, by name, each goal's outcome before its warnings. A round writes the outcome of one goal at most;
   2. then the [records](glossary.md), one for each difference between what the thread expects and the handles: the value handle's keys in sorted order, then the set handle's sets in sorted order, each with its members in sorted order.

When several goals are met, only the earliest eligible one in thread order writes its outcome, before that round's records. The others are evaluated again in the next round. What the outcome changes is recorded in the next round. In the tutorial's last vote, `added` is the vote, the goal's `close_vote`, the record for `voters` (round 1), and the record for `status` (round 2). `rounds` holds the denunciations each round answered, in this order.

### The reviewed post

`confirmed: true` carries no evidence of what the writer saw. To bind consent to the consequences, the host shows the writer the review from a dry run, keeps it and supplies it to `post` as `reviewed`. The post runs the draft again at its own `now` and proceeds only when the canonical reviews agree.

Besides its version, a review contains six fields.

- `head`: the thread's last line when the dry run was made, or null. Any line written since makes the review stale, even one that changes nothing else.
- `schema`: its name and version.
- `actions`: each line the batch writes, its gist, writer and payload, the draft's first. The first line of a thread keeps its declaration without its nonce.
- `changes`: what the handles would become, as [`diff`](#diff) says it.
- `verdicts`: the laws broken, without their `detail`.
- `owed`: the line denunciations once the batch is written that were not there before it: lines a kin is now expected to write, or a goal's beyond the bound.

The id of a line the batch writes is `{ "$batch": n }`, its place in the batch, and a writer `goal::` and such an id is `{ "$goal": n }`. Stamping times and the nonce are left out; ids of lines already in the thread, and every time a payload states, stay. A rule that [copies the timestamp into a handle](../how-to/add-a-kind.md) makes that time part of the decision. A later stamp can then change the review. A deadline crossing can also cause a refusal.

The review compares consequences. It omits the fingerprint, kit, contracts, policy and the full before and after readings. A change to one of these inputs makes the review stale only if it changes a compared field and the post would otherwise proceed. For example, an expected line from a kin is identified by gist and kin. A different job for the same kin and gist does not by itself create a new entry in `owed`.

The order holds: a refusal the dry run finds now, by `admit`, the opening rule or a `refuse` verdict, comes before `stale-review`. `confirmed` is not read when `reviewed` is given; a host that binds confirmations its own way keeps using it.

The engine keeps no review: it has no storage, keys or clock. The host does the rest, and the protocol holds only with it:

1. Authenticate the writer, and load the thread. On an empty thread, reserve the nonce the opening line will declare, and hand it to the dry run and the post.
2. Keep the review server-side, with the writer, the thread and the policy and kit revisions it was made under, and give the client an opaque reference to it, not the review to send back.
3. On submit, find the review by its reference for that writer and thread, and post with it at the authority's `now`. A `stale-review` carries the review to show instead.
4. Publish the entire batch and handles atomically on the head the post read. Check the revision of any governing inputs that can change independently in the same write.
5. Consume the reference on success. To answer a retry after a lost reply, [keep the request and its answer](../how-to/commit-a-reviewed-decision.md) with the commit. A missing reference alone leaves the outcome unknown.

## `settle`

```ts
function settle(
  state: ThreadState,
  schema: Schema,
  now: string,
  policy?: Policy,
): Promise<{ state: ThreadState; reading: Reading; rounds: Denunciation[][] }>;
```

Reads the thread, and while the reading holds a denunciation the authority answers, reconciles and reads again, within a bound. A post runs it to its end.

- **A round** answers every denunciation [`answer`](#reconcile-and-answer) returns, but the [outcomes](glossary.md) of goals, and the outcome of one goal: among the goals met and not yet written, the one whose line comes first in reading order. The others wait for the next round, so a goal whose `when` reads what another goal wrote finds it.
- **The bound** is the goals in the reading that have not written their outcome, plus two, counted once when `settle` starts. A goal cannot set a goal, so nothing a round writes raises it.
- **Each line** a round writes is stamped at `now` against the thread with the lines before it appended, so the chain holds.
- **Reaching the bound** is a pause, not an error: the reading is not settled, and the next `post` or `settle` goes on. The law `settles` refuses a line that leaves the thread so.

`rounds` holds, for each round that ran, the denunciations it answered. The reading returned counts as settled when its only denunciations are those `policy` leaves and those a kin answers.

## `reconcile` and `answer`

```ts
function reconcile(reading: Reading, handles: Handles, schema: Schema): { handles: Handles; drafts: LineDraft[] };
function answer(reading: Reading, handles: Handles, policy?: Policy): Denunciation[];
```

`reconcile` answers each denunciation of the reading, in its order. A handle denunciation is answered by its handle kind, which gives the new handle and the role of the [record](glossary.md); the record is drafted as the schema's `authority`, under the gist `records` names for that role. A role the head does not name changes nothing and writes nothing, since a handle must not change without a line. A line denunciation a goal owes is drafted as it is, by the goal's writer. A thread denunciation has no answer. `drafts` follows the order of the denunciations.

`answer` gives the denunciations the authority answers: all but those of the thread, which nothing can reconcile, those that name a `kin`, which that kin answers by writing the line itself ([expected lines](reading.md#expected-lines)), and those the policy leaves.

## Laws and verdicts

```ts
/** One law a dry run found broken. */
interface Verdict {
  law: string;
  strength: 'refuse' | 'confirm';
  /** For developers, in English. */
  detail: string;
  /** `keeps-goals`: the goal that would be lost, and the path of the node that would make it lost. */
  goal?: LineId;
  path?: string;
  /** `keeps-set`: the set that would be empty. */
  set?: string;
}
```

The laws judge what a line would cause, once it has settled, and only a line whose writer is of a kin the head's `judged` lists: a line from outside states a fact that has already happened, so it is never judged. Each law of the schema is judged in its order, by its kind, with the thread before the line (its reading, its handles, its lines) and the thread after it, settled. Each breach is one verdict, with the law's name and strength. The base laws are on the [schema](schema.md#law-bindings) page. The binding of a law reaches its kind's `read` with its `strength` among the keys, and `read` returns it so: see [law kinds](schema.md#law-kinds).

## The policy

```ts
type Policy = Array<{
  /** A denunciation is left when it equals every part stated. */
  leave: { sort?: 'handle' | 'line'; kind?: string; key?: string; member?: string; gist?: string };
  /** Read on the handles as they stand: each key of the value handle holds the value given. */
  while?: { values: Record<string, Json> };
}>;

function readPolicy(json: unknown, schema: Schema): { policy: Policy; problems: string[] };
```

Which denunciations the authority leaves unanswered. It is the authority's configuration, outside the thread: the thread says what is expected, the policy what the authority does not enforce. An entry leaves a denunciation when the denunciation equals every part of `leave` stated, `kind`, `key` and `member` read on a handle denunciation and `gist` on a line one; and, when there is a `while`, when each key of `while.values` is held by the value handle, as it stands at the start of each round, with an equal value. A thread denunciation is never left.

A reading whose only denunciations a policy leaves counts as settled, with the denunciations still listed, so the bound is not reached and `settles` does not refuse the line. A denunciation that names a `kin` needs no policy: the authority never answers it, and it leaves the reading settled.

`readPolicy` reads a policy from JSON against the schema it will be passed with. It never throws. Every key is checked at every level: an entry has `leave` and may have `while`; `leave` has only `sort` (`handle` or `line`), `kind` (a handle kind of the kit), `key` and `member` (strings) and `gist` (a gist of the schema); `while` has only `values`, an object of JSON with at least one key. A policy with any problem is read as the empty policy, and the problems say why.

```json
[{ "leave": { "kind": "set", "key": "assignees" }, "while": { "values": { "status": "closed" } } }]
```

## `diff`

```ts
interface Change {
  kind: string;
  key: string;
  [field: string]: Json | undefined;
}

function diff(before: Handles, after: Handles, kit: Kit): Change[];
```

What changed between two handles, kind by kind in the kit's order, each as its handle kind says it: what a host applies to its own copy of the record. A kind missing from a side is read as `null`, which the base kinds read as empty. The base kinds' changes are on the [schema](schema.md#handle-kinds) page.

```ts
diff(state.handles, result.state.handles, schema.kit);
// [{ kind: 'value', key: 'status', before: 'open', after: 'closed' }, { kind: 'set', key: 'assignees', member: 'mrossi', change: 'leave' }]
```

## Refusal codes

| Code | Given by | Meaning |
|---|---|---|
| `unknown-gist` | `admit` | The gist has no gist schema. |
| `writer-not-allowed` | `admit` | The writer may not write the gist: not a string, of kin `goal`, a record gist, or a kin the gist does not list. |
| `not-now` | `admit` | The gist's `when` is not true for this writer, payload and instant. |
| `invalid-payload` | `admit` | The payload does not fit the gist's rule bindings or its contract, or a goal's payload does not fit. |
| `unknown-line` | `admit` | A revoke names a line the thread does not have. |
| `not-revocable` | `admit` | A revoke names a line it may not take out of force. |
| `unreconcilable` | `dryRun`, `post` | The line would break the opening rule. |
| `law` | `post` | A `refuse` verdict: the line would leave the thread in a state a law does not allow. |
| `unconfirmed` | `post` | A `confirm` verdict the writer did not confirm. |
| `stale-review` | `post` | The review handed back as `reviewed` is not the one the dry run gives now. `review` holds the one it gives. |
