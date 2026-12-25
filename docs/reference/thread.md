# The thread

**Package:** `consequitur`.

This page covers the [line](glossary.md), its envelope and its [id](glossary.md), the [declaration](glossary.md) on a [thread](glossary.md)'s first line, and the reading order: `canonical`, `stamp`, `verify`, `inOrder`, `verifyThread` and the helpers for [writers](glossary.md) and strings.

## Types

```ts
/** The recipe's name and the hash: `sha256:` and 64 hex characters. */
type LineId = string;

/** `KIN::ID`, for example `user::mrossi` or `goal::<line id>`. */
type Writer = `${string}::${string}`;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

type Payload = { [key: string]: Json };

/** A source a consolidation names in its first line's declaration. */
type Seal = { first: LineId; last: LineId };

interface EventLine {
  id: LineId;
  /** The thread's last line in reading order when this one was written; null on the first. */
  previous: LineId | null;
  gist: string;
  writer: Writer;
  /** The authority's time, as `Date.prototype.toISOString` writes it. */
  timestamp: string;
  payload: Payload;
  /** The declaration, on a thread's first line only. */
  thread?: { nonce: string; schema?: string; version?: number; from?: Seal[] };
}

/** What a writer hands over. The host states `writer` from the identity it authenticated. */
type LineDraft = Pick<EventLine, 'gist' | 'writer' | 'payload'>;
```

A thread is an array of `EventLine`. The array's own order is never read: the order is the chain of `previous` ids. The payload is free JSON; the [schema](schema.md) says which of its keys the rules read.

## The declaration

A thread's first line carries `thread`, its declaration, and no other line does:

- `nonce`: a value used once, the one handed to `stamp` or 16 random bytes in lowercase hex. It makes two threads that open with the same draft at the same instant two threads.
- `schema` and `version`: the name and version of the schema the thread is read by, when that schema has them.
- `from`: the [seals](glossary.md) of a [consolidation](consolidation.md)'s two sources, when the thread is one, or of the thread [this one takes the place of](../how-to/change-a-kit.md). Each seal is the id of a source's first line and of its last line in reading order.

The declaration is inside the hash. A thread declared for one schema is refused whole by any other: see [`inOrder`](#inorder).

## `canonical`

```ts
function canonical(value: Json): string;
```

The value as `JSON.stringify` writes it, with the keys of every object sorted at every depth, by UTF-16 code unit. Lists keep their order. Two equal values give one string, whatever their key order. It is RFC 8785's form for the values a line holds, and the form every hash and every comparison of JSON values in the package is taken of.

```ts
canonical({ b: 1, a: [2, { d: null, c: 'x' }] }); // '{"a":[2,{"c":"x","d":null}],"b":1}'
```

## `stamp`

```ts
function stamp(
  draft: LineDraft,
  lines: EventLine[],
  now: string,
  opening?: { schema?: SchemaHead; nonce?: string; from?: Seal[] },
): Promise<EventLine>;
```

The authority's envelope for a draft: the line as it is stored. It does not judge the draft; admission is [`post`](posting.md#post)'s.

- `previous` is the id of the last line of `inOrder(lines)`, or `null` on an empty thread.
- `timestamp` is `new Date(now).toISOString()`. It is the instant given, as given: it may repeat, or go back. The chain is the order, not the clock.
- `payload` is the draft's payload after a JSON round trip: a key that holds `undefined` or a function is left out, and a date is its string.
- On an empty thread, `thread` is the declaration: the `nonce` given, or 16 random bytes drawn; the schema's `name` and `version` when `opening.schema` has both; `from` when it is given and not empty, each seal copied as `{ first, last }`. An empty `from` is left out.
- `id` is `sha256:` followed by the SHA-256, in hex, of `canonical([previous, gist, writer, timestamp, payload])`, with `thread` as a sixth field on the first line.

`stamp` is the one place the package draws randomness, and only for a nonce it is not handed.

The hash is Web Crypto's, `crypto.subtle`. Node has it, and a browser gives it only to a page served over HTTPS or from localhost.

It throws:

- a `RangeError` when `now` is not a date;
- a `TypeError` when the payload holds a number that is not finite, or a string or key that is not well-formed Unicode;
- what `JSON.stringify` throws, on a `BigInt` or an object that holds itself;
- what `inOrder` throws, when `lines` is not one chain.

It changes none of its arguments.

```ts
const first = await stamp(
  { gist: 'create', writer: 'user::mrossi', payload: { name: 'Review' } },
  [],
  '2026-10-19T09:00:00Z',
  { schema, nonce: '00112233445566778899aabbccddeeff' },
);
// first.previous === null; first.thread === { nonce: '0011…eeff', schema: 'sibar-activity', version: 1 }
```

## `verify`

```ts
function verify(line: EventLine): Promise<boolean>;
```

Whether the stored id is its recipe's hash of the stored fields. The id names its recipe before the first colon; `sha256` is the one recipe known. An id with another name, or with none, does not verify, as one that does not match. A line verifies after a JSON round trip, since `stamp` stored its payload as JSON holds it.

## `inOrder`

```ts
function inOrder(lines: EventLine[], schema?: SchemaHead): EventLine[];
```

The lines in reading order: the first line is the one with no `previous`, and each next line is the one that names the last. An empty thread gives an empty list.

It throws an `Error` when the thread is not one chain, and the sentence names the place:

| The thread | The sentence |
|---|---|
| holds one id twice | «The thread holds the id X twice: a line stored twice, or two lines that claim one id.» |
| has no line with no `previous` | «The thread has no first line: every line names a previous one.» |
| has two such lines | «The thread has two first lines: more than one line has no previous.» |
| has two lines that name one line | «The thread forks after line X: two lines name it as their previous.» |
| has a line whose `previous` is no line of the thread | «The thread has a gap after line X: …» |
| has a line the walk never reaches | «The thread is cut after line X: …» |

X is the repeated id in the first row, and the last line read before the break in the others. With every id once, the walk cannot come back to a line it has read, so it always ends.

Given a schema, it also throws when the first line's declaration does not name that schema: its `schema` and `version` must equal the schema's `name` and `version`. Absent counts as a value, so a first line that declares no schema is read only by a schema with no name, and a first line with no `thread` declares nothing. The sentence names both, for example «The thread is declared for the schema "sibar-activity" version 1, and is read by the schema "other-case" version 1.»

Every function that reads a thread against a schema calls `inOrder` with the schema, so a thread declared for another schema is refused there too: [`expectations`](reading.md#expectations), and so [`consequitur`](reading.md#consequitur), [`offers`](offers.md#offers), [`whenHolds`](offers.md#whenholds), [`settle`](posting.md#settle), [`dryRun`](posting.md#dryrun) and [`post`](posting.md#post); [`admit`](posting.md#admit); [`prune`](scenarios.md#prune) and [`replayed`](scenarios.md#replayed); [`consolidate`](consolidation.md#consolidate); and [`lineFacts`](render.md#linefacts).

## `verifyThread`

```ts
function verifyThread(lines: unknown[], options?: { checkpoint?: Seal; schema?: Schema; handles?: Handles; policy?: Policy }): Promise<Verification>;

interface Verification {
  claims: {
    consistent: boolean;
    revision: 'matches' | 'extends' | 'differs' | 'unknown';
    declaration: 'agrees' | 'differs' | 'not-checked';
    projection: 'agrees' | 'differs' | 'not-checked';
  };
  findings: Finding[];
  owed: Denunciation[];
}

type Finding =
  | { at: 'envelope'; index: number; why: string }
  | { at: 'chain'; broken: ChainBreak }
  | { at: 'hash'; line: LineId }
  | { at: 'declaration'; declared: { schema?: unknown; version?: unknown }; schema: { name?: string; version?: number } }
  | { at: 'checkpoint'; why: 'first-differs' | 'last-not-found' | 'history-missing' }
  | { at: 'projection'; denunciation: Denunciation };

type ChainBreak =
  | { kind: 'duplicate-id'; line: LineId }
  | { kind: 'no-first' } | { kind: 'two-firsts' }
  | { kind: 'fork' | 'gap' | 'cut'; after: LineId };
```

What a host can claim of the lines it stored, and the evidence against each claim it cannot make. The input is an array of unknown entries from storage. Envelope errors are findings. If you request a projection, the supplied kit also runs. Exceptions from custom kinds propagate. The other options are what the host trusts apart from the lines.

| Evidence | Claim |
|---|---|
| Every entry is a line, every id its hash, and the lines are one chain | `consistent`: the lines are internally consistent. Nothing more. |
| A `checkpoint` kept apart from the lines, whose first and last are the chain's | `revision: 'matches'`: the lines are that revision. |
| A `checkpoint` whose last is on the chain before its end | `revision: 'extends'`: the lines extend it; the newer tail is not proven. |
| A nonempty chain and a supplied `schema` with matching name and version, or both unnamed | `declaration: 'agrees'`. This checks neither the fingerprint nor the kit. |
| A `schema` the first line declares, and `handles` the reading under it expects | `projection: 'agrees'`, but for what the `policy` leaves. |

**Revision and declaration are independent once consistency holds.** A checkpoint mismatch can coexist with an agreeing declaration and projection. A projection requires an agreeing declaration and supplied handles. Without a projection, `owed` is empty even when work may be outstanding.

While the lines are not consistent, no other claim is made: `revision` is `unknown`, the others `not-checked`. Without a checkpoint, `revision` is `unknown`: a thread whose tail was cut off reads as a whole shorter thread, and only a checkpoint tells them apart. With one, `revision` is `differs` when its first line is not the thread's (`first-differs`: another thread, since a first line's id carries its nonce), when its last is not on the chain (`last-not-found`: cut, or forked), and when there are no lines at all (`history-missing`). An empty array without a checkpoint is consistent with a new thread. Only the host knows whether it expected one. A checkpoint stored beside the only copy of the lines shares their failure modes: keep it apart.

An envelope finding names the entry by its index in `lines`: an entry that is not an object, a field of the wrong type, a writer that is not `kin::id`, a timestamp that is not an ISO instant, a declaration on a line that is not the first, an entry nested too deep and a key past the envelope's, which the hash does not cover. A chain finding is what [`inOrder`](#inorder) throws, as data.

The projection uses [`consequitur`](reading.md#consequitur). A broken opening rule and each handle discrepancy the authority would [answer](posting.md#reconcile-and-answer) are findings. `owed` lists the lines the engine would answer under the policy and those a kin owes. Neither makes the projection differ. Verification does not replay admission, run payload contracts, judge past posts or locate batch boundaries.

## Writers and strings

```ts
function kinOf(writer: unknown): string | undefined;
function idOf(writer: unknown): string | undefined;
function compare(a: string, b: string): number;
function isJson(value: unknown): value is Json;
```

- `kinOf` gives the part of a writer before the first `::`, its [kin](glossary.md); `idOf` the part after it. A writer with no `::`, or a value that is not a string, has neither.
- `compare` orders two strings with `<`, never `localeCompare`, so two readers agree whatever their locale. Every sort in the package uses it.
- `isJson` says whether a value is `null`, a string, a boolean, a finite number, or a list or object of such values at every depth.

```ts
kinOf('goal::sha256:9f…'); // 'goal'
idOf('user::mrossi');      // 'mrossi'
```
