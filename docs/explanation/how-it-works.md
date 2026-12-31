# How it works

A thread orders the evidence. A schema and its kit say how to read it. An authority decides which proposed additions become part of the record. These are separate operations, even when one application performs all three.

## One approval through the system

A second reviewer approves the current draft. The goal fires, changes the expected status and causes the authority to record the change. The three lines have three ids, but the decision has one point at which it becomes visible.

```text
KDL ── fromKdl ──► JSON ── readSchema with a kit ──► schema
                                                       │
stored lines + handles ───────────────────────────► reading ──► offers and screen
                                                       │
writer + draft + time + policy ───────────────────► dryRun ──► review
                                                       │
authority loads current inputs and posts with the review
                         │
              refusal or proposed batch
                         │
authority publishes the whole batch and its result together
                         │
             approve → ready → value_set
```

The [quickstart](../../README.md#quick-start) shows the three lines. The [reviewed decision](../how-to/commit-a-reviewed-decision.md) shows what happens when another writer goes first or the reply never arrives. Three questions about the same approval need different evidence.

| Question | What answers it | What can still differ |
|---|---|---|
| Did the writer see these consequences? | A [review](../reference/posting.md#the-reviewed-post) kept for this writer and draft, compared at submission | The clock can cross a deadline. An unchanged head alone cannot authorize the post. |
| Did the authority commit them? | The complete batch made visible on its original basis, with the answer kept under the request identity | A prefix can be a valid chain. A new request for the same draft can be a separate decision. |
| Can another reader reproduce them? | A [checkpoint](../reference/thread.md#verifythread), the conf and its [fingerprint](../reference/schema.md#fingerprint), the retained code and the inputs to the post | A changed law can give the same reading of every stored line and refuse the very next draft. |

A **reading** starts with lines already written. A **rehearsal** starts with submissions, including refused ones, and generates the consequences again. A **consolidation** makes a different thread with its own opening and choices. The host must retain the original batch boundaries if a reader will need them. See [changing a kit](../how-to/change-a-kit.md) and [consolidation](../reference/consolidation.md).

## The packages

| Package | Holds | You add it when |
|---|---|---|
| `packages/consequitur` | the core: a thread, conditions, a schema, the reading, the authority's part, offers and verification, the handles `value` and `set`, the types a kind is written against and `combineKits` | always |
| `packages/consequitur-base-kit` | `BASE_KIT`: the rules and laws most schemas start from ([reference](../reference/schema.md#the-kit)) | you write a schema with the usual rules |
| `packages/consequitur-scenarios` | a story played on a thread, one saved from a thread, and `checkKit` ([reference](../reference/scenarios.md)) | you keep templates, or test a schema or a kit |
| `packages/consequitur-consolidation` | two threads made one: the derived schema, the replay and the drill ([reference](../reference/consolidation.md)) | you make one thread out of two |
| `packages/consequitur-kdl` | a schema written in KDL, read into the schema object and written back ([reference](../reference/kdl.md)) | you write schemas by hand |
| `packages/consequitur-render` | a reading made into DOM ([reference](../reference/render.md)) | you show a thread on a screen |
| `packages/consequitur-sqlite` | threads kept in one SQLite file, with their reviews, the answers to requests and a second copy ([reference](../reference/sqlite.md)) | your host runs on Node and has no store of its own |
| `playground/` | the sample application, with a domain picker: the SIBAR activity bench and the editorial review, and a panel to try a consolidation, built on the packages and the cases; private, never published | |
| `cases/<domain>/` | a domain's schema, in JSON and in KDL, its scenarios and, for SIBAR, its policy; not a package | |

The first package is the **core** and the others are its **modules**. You install the core and the modules you need. The arrows of their dependencies go one way:

```text
consequitur ◄── consequitur-base-kit
            ◄── consequitur-scenarios ◄── consequitur-consolidation
            ◄── consequitur-kdl
            ◄── consequitur-render
            ◄── consequitur-sqlite
```

The core imports no module, and `consequitur-consolidation` is the only module that imports another. Modules use the public exports only, so a package of your own can do what they do. A part is in the core when every reader of every thread must agree on it, whatever its kit, or when the core itself reads it ([the core holds what every reader must agree on](decisions/the-core-holds-what-every-reader-must-agree-on.md)).

The core reads no clock, network, file or process, and neither do the base kit, scenarios and consolidation. `consequitur-sqlite` is the one that keeps something: it is a host's part ready made, and the engine never calls it.

The core has one runtime dependency, `kdlet-guards`: kdlet's condition language. It evaluates a
condition node by node, with Kleene's three values where the host says a reference is not yet known, and
gives the trace; consequitur registers its two words on it and resolves the references. In the core only
`condition.ts` imports it. A test reads the imports of every package and fails on one the arrows above and
the dependencies each package names do not allow. A condition language shared with kdlet is worth more than a copy
kept dependency-free ([chosen dependencies](decisions/chosen-dependencies.md)).

Tests and the playground share the cases they play. Compatibility tests also need evidence that stays
fixed while the program changes. The [old histories](../../packages/consequitur/test/baseline/) and the
[closed poll](../../packages/consequitur/examples/old-thread.json) serve that purpose.

## Publishing

The packages are built to a git-ignored `dist` by `tsc` alone, which emits per-file ESM and declarations with `rewriteRelativeImportExtensions`; a small script rewrites the `./x.ts` specifiers that remain in the declarations. Development reads the sources instead: each `package.json` keeps `exports` at `./src/index.ts`, so the playground and the tests resolve the workspace without a build. `publishConfig` points `exports`, `main` and `types` at `dist`, and `files` is `["dist"]`, so a tarball holds the built files, the README, the licence and the manifest. Their versions move together. The core has the base kit, scenarios and consolidation among its development dependencies, for the tests of the engine that use them. That is a cycle pnpm warns of. Nobody who installs the packages meets it, since development dependencies are not installed with them.

To release, start from `main` with every check passing, the packed consumer on Node 20 and 24 included. Give every package the new version, date the changelog and commit. Tag the commit `vX.Y.Z` and push `main` and the tag together. The tag reaches the GitHub mirror, whose workflow publishes. One tag can start two runs, and one of them must pass; if both fail before the publish step, run one again. Never move a tag that is on the forge: a fault goes out as the next patch. The release is done when npm shows the version for every package and an empty folder installs them and runs the quickstart.

The publish workflow cannot publish a new name. Publish a new package's first version by hand before pushing the tag that releases it; the workflow then skips that version. Give the package a trusted publisher on npm on the day of its second release, before pushing that tag. npm wants a new publisher used within two days, so one added earlier may lapse.

Publish that first version from the root, with pnpm:

```sh
pnpm --filter <name> publish --access public
```

`npm publish` in a package's folder does not rewrite `workspace:^` or apply `publishConfig`, so it would use up the version with a package nobody can install. A `prepublishOnly` script in each package stops it. Until the tag publishes the core, a new module asks for a core that npm does not have yet, and cannot be installed.

The modules take `consequitur` as a peer dependency, so a host and its modules share one copy of the core. A kind is an object, and a second copy would bring a second `value` handle.

## The cases and their scenarios

```
cases/
  sibar-activity/          schema.json, schema.kdl, scenarios.json, policy.json
  editorial-review/        schema.json, schema.kdl, scenarios.json
  warehouse-arrival/       schema.json, schema.kdl, scenarios.json
  release/                 schema.json, schema.kdl, scenarios.json
  release-2/               version 2 of release: schema.json, schema.kdl, and the scenarios it adds
  course-credit/           schema.json, schema.kdl, scenarios.json, read with a kit of its own
  kits.ts                  which kit each case is read with, for the tests and the packed consumer
  fingerprints.json        the fingerprint of each case, for a reader written elsewhere
```

[What each case is about](../../cases/README.md), and what it showed. A [scenario](../reference/scenarios.md) is a domain's story as data: steps posted to an empty thread. The player
is in `consequitur-scenarios` and knows no gist. It posts each step through whatever its host's `send`
is: the tests post with `post`, the playground with its own `send`, so both play the same files. A
step points at an earlier line by a placeholder, since an id is a hash nobody can write down.

The reverse walk is in the same module: `prune` says which lines of a thread a scenario need not say, `stepsOf`
turns the lines a person keeps into steps, and `holed` makes the values an application names into holes. The
mechanical part of saving a template is in `consequitur-scenarios`; the choices stay with the application.

## Consolidation

Two threads are made one by replay, never by merge ([threads are consolidated, never
merged](decisions/threads-are-consolidated-never-merged.md); [reference](../reference/consolidation.md)).
It is in `consequitur-consolidation`. `consolidate` is pure: it prepares the steps, the derived schema and the two seals, and posts nothing.
The drill then plays the steps into a new thread, one per call, through `playScenario` and `post`, and stops
where a schema conflict, a refused step or a goal that would take another's place needs a choice. It is a value, never changed, so a host can keep it,
show it and take it up again. The new thread's first line names its sources, so it says where it came from.

## The files of `consequitur`

```
types.ts       shared types, including the interfaces for kits
util.ts        small guards, `compare` (never localeCompare), `has`, `isRecord`, `keysAre`, `kinOf`, `idOf`
line.ts        the envelope, the hash and the chain: canonical, stamp, verify, inOrder, inForce, revokeOf, lockedBy
check.ts       a check and a payload's references: the one place a reference is replaced
condition.ts   consequitur's form of a condition, read through kdlet-guards
schema.ts      readSchema, schemaJson, fingerprint, readGists, readLaws, readPolicy, withContracts
reading.ts     the reading: the two passes over the lines in force, the goals, the holes
settle.ts      admission, reconciliation, the dry run, review, post and diff
verify.ts      verifyThread: consistency, checkpoint, declaration and projection
offers.ts      offers
kit.ts         combineKits
handles/       value, set
```

## The files of the base kit, scenarios and consolidation

```
consequitur-base-kit
  kit.ts           BASE_KIT
  rules/           value, collect-writer, join, leave; names.ts reads and checks the names for the last two
  laws/            keeps-set, keeps-goals, matches-target, settles
consequitur-scenarios
  scenario.ts      the one resolver of scenarios, and saving one from a thread or replaying one
  conformance.ts   checkKit: plays a scenario twice and checks the kinds against their obligations
consequitur-consolidation
  derive.ts        the schema of a consolidation, from its sources' two, with its conflicts
  consolidate.ts   two sources made the steps, the seals and the derived schema of one new thread
  drill.ts         the replay walked one step at a time
```

The reference has a page for each area: [the thread](../reference/thread.md), [the schema and the kit](../reference/schema.md),
[conditions](../reference/conditions.md), [the reading](../reference/reading.md), [posting](../reference/posting.md),
[offers](../reference/offers.md), [scenarios](../reference/scenarios.md) and [consolidation](../reference/consolidation.md).

Reading is synchronous. Stamping and verification wait for the platform to compute hashes, as does
`fingerprint`. Posting, scenario playback and the checks that exercise them are asynchronous too.
`stamp` draws a nonce for an opening when the caller supplies none. The chain walk and declaration
check live in `line.ts`. Ordering lines does not verify their hashes. Use
[`verifyThread`](../reference/thread.md#verifythread) to check stored evidence.

## The files of `consequitur-render`

```
facts.ts       lineFacts: each line's facts (pure)
keyed.ts       keyed: nodes kept by line id
previewer.ts   previewer: the dry run while composing
band.ts        band: the pointer line over a layer
```

It takes `consequitur` as a peer dependency and has no other. It owns no markup and no style: the application builds every node and
paints the band's classes. The screen is a deduction from the thread, its reading and the draft; nothing is
read back from the DOM. The facts are pure. The previewer uses timers and callbacks.
Only the keyed nodes and the band need a DOM.

## The files of `consequitur-kdl`

```
schema.ts      fromKdl, toKdl
```

It takes `consequitur` (the condition's two forms) as a peer dependency. Its runtime dependencies are `kdlet-guards` (its `kdl` entry reads
and writes a condition's nodes, the way kdlet's files write a guard) and `@bgotink/kdl` (kdlet-guards' optional
peer: it parses and formats KDL, keeping each node's position). The text is checked for its shape; `readSchema`
then reads the object as it reads `schema.json`. JSON stays the model, since a goal is a line and payloads are
JSON; KDL is the form a person writes.

## The playground

```
domain.ts      the Domain types, `defineDomain` (a case read with `BASE_KIT`, plus its UI schema), `domain()` and `useDomain`
domains/       sibar.ts, editorial.ts: each domain's UI schema (labels, cards, compose, awaited, words, the guards' words, people, commands), its policy, its examples
ui-schema.ts   the functions that read the domain in use: the Italian sentences of a line, a check, a condition and each of its nodes, a goal, a record, a law
deduce.ts      the writer's offers, each line's actions, what a goal being composed may await (lineFacts feeds it)
ledger.ts      the cards, in `keyed`; cards.ts draws one, a goal's condition as a tree; dock.ts the goals; draft.ts the composer; panel.ts the inspector
pointing.ts    the band over the ledger's column: hover, and a drag from a slot
state.ts, main.ts   one PageState, one `update`, and `send`, which is the only place a line is posted
consolidation.ts, consolidation-view.ts   the «Consolida» tab: a Bench of two played sources and a drill, and its drawing; its state is its own, not the page's
```

It is plain TypeScript and DOM, with `markdown-it` for the texts, Vite for its dev server (port 5588)
and its build. It runs one domain at a time, chosen in the header; the rest of `src/` reads it through
`domain()` and names no gist (a test holds it), and switching resets the thread. What a domain adds
beyond data is two optional parts: `commands`, buttons for what the page does itself, playing the system
around the thread (SIBAR signs and makes documents), and `documents`, what it knows beyond the thread.
The screen is a deduction: `main.ts` holds one `PageState`; `update` makes the next and
draws it, `previewer` runs the dry run of the open draft, and nothing is read back from the DOM but the
composer's own inputs. It imports the packages through their public entry and reads the case's file;
the inspector's «Schemi» and «Leggi» write it in KDL, with `toKdl`, or in JSON, as the person chooses. The
packages know nothing of it.

## The boundary: mechanics and kinds

**Mechanics** are the thread's own and the engine reads them: the envelope and its hash, the
declaration on the first line, reading order, **revoke** and **goal** (bindings the engine reads itself), the opening rule, `when`, `expect`, the
three steps of the reading, the loop of reconciliation, and where laws sit in a post.
A schema names a mechanic and gives it its words; it cannot replace it.

**Kinds** are everything a domain's words can mean beyond that, and each is registered by name in a
[kit](../reference/schema.md#the-kit):

- a **handle kind** owns one sort of handle (empty form, accumulator, expectation, comparison,
  answer, diff, and the roles of its records);
- a **rule kind** reads its binding, says why a payload cannot carry it, and states expectations
  into the accumulators of handle kinds;
- a **law kind** reads its binding and judges what a dry run would leave behind.

A rule states expectations and never compares: the comparison is made once, by each handle kind, so a
new rule cannot get it wrong. A consumer builds its own kit by adding to the lists, and a schema that needs
fewer kinds is read against a smaller one. The schema keeps the kit it was read against, because the reading,
admission and the laws ask it.

The engine never names a gist except through the schema, and never names a domain word: the
opening gist, the authority, the record gists, the sets, the judged kins and the named guards are in
the schema's head. Two handle names have a meaning beyond the kit.
Conditions read `value` and `set`, payload resolution uses `value`, and a policy can test held values.
So the two are in the core, and a new rule that
states into `value` needs only the core. A rule that writes to a new handle can give that handle its own representation. To make a result
available to a guard, a rule can instead state it under a key of `value`.

The core ships those two handle kinds and no rule or law. The usual ones are `BASE_KIT`, in
`consequitur-base-kit`. A module that adds kinds exports a kit, whole or partial, and a host joins the kits it
needs with `combineKits`. There is no register, no hook and no discovery: a kit stays a plain value, which is what lets an old thread be read with the kit it was written under.

### Where a new feature belongs

Most new proceedings need only conf. Ask which of these the feature decides, from the first row down, and stop at the first that fits:

| It belongs in | When it decides | For example |
|---|---|---|
| The domain's schema | Which facts and constraints govern this case | Which gists count toward a ceiling, and who may post them |
| The authority | Which outside facts to state, and which code to keep | The days that do not count in this proceeding |
| A kit, yours or a module's | How a consequence is derived, held or judged | Tallying a quantity, and stopping it at a ceiling |
| `kdlet-guards` | How any condition is written and composed, threads or not | A comparison that other programs would use too |
| The engine | Which lines count, and in what order consequences follow | Revoking a revocation puts its target back in force |

A kind starts in your application's kit. It becomes a **module**, a package that exports the kit, when a second application wants it, or when it brings a dependency that others should not install. It joins the base kit only when most schemas would use it. A helper that plays, saves or draws threads is a module too, since no reader of a thread has to agree on it.

The last row asks the most: every reader of every thread must agree on it. A kind that could change which lines are in force would change the evidence every other kind is given, so a kit cannot do that. If a feature needs the engine to know the name of a proceeding, it is in the wrong row.

## References in payloads

A `{ "$value": key }` may stand wherever a JSON value stands in a payload, so a line can be written before
everything it names is known, and completed later by another line ([holes are unstated
values](decisions/holes-are-unstated-values.md)). The reading resolves it before any rule, `when` or `line`
node reads the payload, in two passes over the lines in force: the lines that hold no reference state the values,
and every line is then read with its references replaced ([reference](../reference/reading.md#expectations)). A
value stated through a reference serves no other reference, so there are neither chains nor circles, and one
pass of resolution is enough. A line as stored keeps its reference and the hash covers it.

A reference nobody states is a hole. It is listed and not denounced: nothing reconciles a hole, a person
answers it, and the thread stays settled.

## A post, end to end

`post` is `dryRun` and then a decision ([reference](../reference/posting.md)).

1. **Admit** the draft: who may write the gist, whether its `when` holds for this writer, payload and
   instant, whether the payload fits each rule kind's reading of it, and the mechanics of revoke and goal.
   The payload is judged as it will be stored. An attached
   [contract](../reference/schema.md#payload-contracts) checks the written payload, including a goal's
   proposed outcome when the goal is set.
2. **Append** it, stamped at the instant the host gives; on an empty thread, with the declaration. Refuse it
   if the opening rule would break, since no reconciliation could answer that.
3. **Settle**: read; the handle kinds compare what the thread expects with the handles; the authority
   answers what its policy does not leave and no kin answers; each handle kind answers its own, and each record is written as
   the authority; repeat, one goal's outcome a round in thread order, until nothing is left
   ([goals fire in thread order](decisions/goals-fire-in-thread-order.md)).
4. **Judge** the proposed transition against each law if the schema lists the writer's kin in `judged`.
   It can leave out a kin that reports facts that already happened.
5. **Decide.** A refusal or a `refuse` verdict wins. With a review, compare the consequences and
   refuse a changed decision as `stale-review`. Without one, a `confirm` verdict needs explicit confirmation.

`diff` then tells a host, kind by kind, what to apply to its own copy of the handles. The engine reads no
clock. With fixed inputs, including the instant and opening nonce, and deterministic kinds, a successful
post adds the lines the dry run showed. Nothing has been saved yet.

## Who answers a denunciation

A denunciation is a difference between what the thread expects and what is, and each has one answerer
([a denunciation names who answers it](decisions/a-denunciation-names-who-answers-it.md)):

- **the engine**, for the authority: a difference in a handle, answered by a record, and a line a goal owes,
  written by the goal. A post answers them all, subject to policy;
- **a kin**: a line the thread expects, by a gist's `expect`, while its condition holds. The denunciation
  names the kin, and the engine never writes the line;
- **nobody**: the opening rule. No line can mend a thread with no opening, or two.

A hole is answered by a person too, but it is listed apart and not denounced
([holes are unstated values](decisions/holes-are-unstated-values.md)).

The opening rule must hold for a reading to be settled. Work owed to a kin can remain.
[`settle`](../reference/posting.md#settle) also counts what the policy leaves as settled.
A handle kind that does not make its handle equal leaves a successful post unsettled. Check the reading separately.

## Around the engine

The **engine** reads, admits, settles and judges. It holds no state between calls. The **client**
previews what a draft would do. The **authority** authenticates the writer, supplies the time and
decides whether to publish the proposal. It can serialize submissions for a case or check the head and
other governing inputs atomically as it publishes. Readers must see the previous complete revision or
its complete successor. A host that promises safe retries keeps the request and its answer with that
success. See [how to be the authority](../how-to/be-the-authority.md).

A **kin that answers** can be a person, a worker or another system. The engine tells it which gist
is expected while a condition holds. The host chooses how to find threads to revisit. A queue can
prompt a worker to read again. It cannot tell the worker whether a publication already happened.

The [release case](../../cases/release/schema.kdl) shows why. While R1.0 is approved and unrecorded,
the reading asks for `published` from `system`. If the worker stops after publishing, it must ask
the registry before trying again. If R2.0 is approved meanwhile, the very same gist and kin refer
to a different job. A sweep of current expectations alone can miss R1.0. The
[worker example](../how-to/be-the-authority.md#the-worker-stopped-at-each-point) also checks past
approvals against recorded publications and reports unresolved cases to a person.
