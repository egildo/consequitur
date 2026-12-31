# Changelog

All notable changes to consequitur are written here, in the form of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The packages, `consequitur`, `consequitur-base-kit`, `consequitur-scenarios`, `consequitur-consolidation`, `consequitur-kdl`, `consequitur-render` and `consequitur-sqlite`, share one version.

## What a version number says

From the release after 0.6.0, and until 1.0, the number says what an upgrade asks of you:

- **The third number moves** for fixes and additions. You change nothing. npm brings these releases to a range such as `^0.6.0`.
- **The second number moves** when something that used to work may need a change. «Upgrading from» says what. A new member of a type you may switch over, such as `Refusal['code']`, counts as one of these.

A new kind in the base kit is an addition, though a kit that already has its own kind of that name beside the base ones is refused until one of the two goes.

**A stored thread is not tied to the number.** Read with the same schema and the same kit, it keeps its ids and its reading in every release. `test/baseline` checks this on histories written by 0.3.2. A release may stop reading a schema, as 0.6.0 did with a few, and then the second number moves. Ids, [fingerprints](docs/reference/schema.md#fingerprint) and schemas each carry a version of their own.

The promise is broken once, by 0.9.0, while [nobody but the author has threads](docs/explanation/decisions/references-are-read-one-way.md). The histories of 0.3.2 still read as they did.

## [Unreleased]

## [0.9.1] — 2026-12-31

One person can record what another answered. Nothing else changes, and an upgrade asks nothing of you.

### Added

- **`leave` takes an optional `from`**, the key `join` reads its names from, and with it an optional `required`. The names under that payload key leave the set, and the writer stays unless named, so one person can record [what another answered](https://codeberg.org/egildo/consequitur/issues/9). A schema without it reads as before and keeps its fingerprint. See [`join` and `leave`](docs/reference/schema.md#join-and-leave).

## [0.9.0] — 2026-12-25

References are read one way, admission refuses what nobody could have meant, a post settles to its end, and a store for Node comes as a module. Ids and fingerprints do not change. The reading of a few threads does: see [Upgrading from 0.8.0](#upgrading-from-080).

### Added

- [`consequitur-sqlite`](packages/consequitur-sqlite/README.md): threads kept in one SQLite file. A batch is written whole or not at all, only on the thread that was reviewed, an accepted request sent again gets the same answer, and a second copy finds out a file that was rolled back. It needs Node 22.13.
- `holesOf`, from `consequitur`: the references a value holds to keys nobody states, each with its path.
- Every check runs on a pushed branch and a proposed change, with no right to publish.

### Changed

- **References are read as [one table](docs/reference/conditions.md#what-a-reference-reads) says.** A check that lacks a value is false at any depth. `is` compares lists and objects by content. The keys of a goal's line other than `when` and `with` are read as any payload. A hole in a goal's `when` is a value its check did not find. `matches-target` reads what a payload reads, and `keeps-set` meets lines as the rules read them.
- **A goal that has fired is lost no more.** What it rested on may be withdrawn: `keeps-goals` asks nothing and the goal writes no warning.
- **`keeps-set` reads what the thread expects**, and not the handles held. A policy that leaves the set alone no longer switches the law off, nor makes it refuse a line that fills the set.
- **A drill stops at a goal of the second source that would take the place of another of its name**, unless that one has fired. The stop holds `replaces`, and `{ do: 'replace' }` is a new choice.
- The editorial case is at version 2: only the goal writes `publish`, and the editor writes `publish_override`, with a reason.
- **A fill may not hold a reference in a field its `where` names.** A later line could state the value and make the fill set a reserved key.
- **A check may not name a gist the schema lacks**, nor hold `$writer`, `$draft`, `$now`, `$set` or a malformed `$value`, in a schema or in a submitted goal.
- **A goal may not write the opening or a record.**
- **`readSchema` refuses an opening nobody can write**: a record, a revoke or a gist only goals write.
- **A draft's payload, a schema and a policy may be nested 100 deep**, and no deeper. A guard counts the guards it names, and may hold 1,000 parts with them. More could make a post throw or take for ever.
- **`toKdl` refuses an empty object in a binding**, which read back as an empty list.
- `checkKit` reports a handle kind whose answer leaves the difference where it was.

### Fixed

- A post could stop before the thread was settled, when goals waited for records or a policy held a difference back. The rounds had a bound that was too small. They now have none, and [end for another reason](docs/explanation/decisions/goals-fire-in-thread-order.md).
- `admit`, `post`, `verifyThread`, `readSchema` and `fromKdl` could throw on a hostile value: a gist that is not a string, a review, a line or a text nested very deep, a chain of guards, a schema with a string that is not well-formed Unicode.
- A key named `__proto__` never reached the handle, and the thread never settled. In KDL it was lost, and a guard named `constructor` was said to be written twice.
- The host example wrote on a thread rolled back to before its checkpoint, and so moved the one thing that showed it.
- The release worker example recorded a failure when a registry had taken the package, gave no answer and did not show it yet.

### Upgrading from 0.8.0

1. **Read your schemas.** `readSchema` names every check and opening it now refuses.
2. **Read your threads again.** One that relied on what changed gets another reading, and its next post may fire a goal or change a handle. A line already stored is not refused, whatever admission says today.
3. **Expect other refusals.** The drafts under «Changed» that admission now refuses get `invalid-payload`. A `when` or a law that reads references may answer differently, so `not-now` and `law` can appear where a draft used to pass, and the reverse.
4. **A law of your own that evaluates a condition** takes its lines and its handles from `expectations(after.lines, schema)`. See [how to add a kind](docs/how-to/add-a-kind.md).
5. **A handle kind of your own** must make equal the part it answers. One that needed several rounds is now left unsettled after the first.
6. **A host that walks a drill** answers one more stop: a step with `replaces` and no refusal.

## [0.8.0] — 2026-12-24

The engine is a core that stands alone, and what is built on it is a package you add when you need it. A host must change its imports and install the modules it uses: see [Upgrading from 0.7.0](#upgrading-from-070). Threads, ids, fingerprints and readings do not change.

### Added

- [`consequitur-base-kit`](packages/consequitur-base-kit/README.md): `BASE_KIT`, the rules and laws most schemas start from.
- [`consequitur-scenarios`](packages/consequitur-scenarios/README.md): scenarios and `checkKit`.
- [`consequitur-consolidation`](packages/consequitur-consolidation/README.md): the derived schema, the replay and the drill.
- `combineKits`, from `consequitur`, puts kits together. A module exports a kit, whole or partial, and a host joins the ones it needs.
- `consequitur` exports `has`, `isRecord` and `revokeOf`, so a module of your own can be written with public exports only.
- The guide to adding a kind shows [how to publish it as a module](docs/how-to/add-a-kind.md).

### Changed

- `consequitur` no longer exports the base kit, the scenarios or consolidation. Each name keeps its spelling and moves to one package.
- The handles `value` and `set` stay in `consequitur`.
- The modules take `consequitur` as a peer dependency, so a host and its modules share one copy of the core. `consequitur-kdl` and `consequitur-render` had it as an ordinary one.
- When a kit has two kinds of one name, the problem also says that a package may be installed twice.

### Removed

- From `consequitur`: `guardsProblems`, `holds`, `payloadProblem`, `readGists`, `readLaws` and `resolveCheck`. From `consequitur-render`: `changes`, `keyOf`, `keyOfCheck` and the type `ReadingChange`. Nothing we know of used them.

### Fixed

- A drill saved as JSON and restored asks the conflicts still open. It took each `null` for an answer and derived the schema with choices nobody had made.
- `stepsOf` makes placeholders of the ids inside a `$find` too. An old thread's id stayed there, and the step found no line in the new thread.
- The [advice for «at least» and «on or before»](docs/reference/conditions.md#comparisons). The forms given before also hold when a value is missing, so a guard written with them lets such a draft through. **Check your schemas for a `not` around a comparison.**
- The quickstart let any user set a goal, and so mark the draft ready without the approvals.

### Upgrading from 0.7.0

Install the modules you use and import each name from its package.

| Import from | Names |
|---|---|
| `consequitur-base-kit` | `BASE_KIT`, `valueRule`, `collectWriterRule`, `joinRule`, `leaveRule`, `keepsSet`, `keepsGoals`, `matchesTarget`, `settles` |
| `consequitur-scenarios` | `playScenario`, `readScenarios`, `resolve`, `draftOf`, `prune`, `stepsOf`, `holed`, `replayed`, `checkKit`, and the types `Io`, `Labels`, `Played`, `Pruned`, `Scenario`, `Step` |
| `consequitur-consolidation` | `deriveSchema`, `consolidate`, `startDrill`, `stepDrill`, and the types `Answer`, `DerivedSchema`, `SchemaConflict`, `Consolidation`, `Source`, `Choice`, `Drill`, `Stop` |

**If you used a name that is gone.** `readSchema` reads the gists, laws and guards of a schema and names their problems, `whenHolds` answers what `holds` did, and `admit` says why a payload does not fit. `resolvePayload` replaces the references of a check's payload as `resolveCheck` did, but leaves out a key it cannot resolve where `resolveCheck` gave nothing. For `changes`, compare the two readings, as [the preview guide](docs/how-to/preview-a-draft.md) shows. For `keyOf` and `keyOfCheck`, make a key of your own: `canonical` of the parts that name the denunciation, or the goal's line id and the node's path.

**If you record which version read a thread, record the base kit's too.** The rules and laws were in `consequitur`, whose version named them. They now have a package of their own: see [what to keep](docs/how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read).

Threads, ids, fingerprints and readings do not change, and every stored thread and schema still reads. Check a guard that puts `not` around a comparison: see «Fixed» above.

## [0.7.0] — 2026-12-23

A consolidation says which payload contracts the new thread applies, and a fifth case has a rule of its own. A host that consolidates threads with contracts must now say which it wants: see [Upgrading from 0.6.1](#upgrading-from-061). Threads, ids, schemas and readings are those of 0.6.1.

### Added

- A fifth case, in `cases/course-credit/`: a course that grants a certificate after enough minutes of supervised practice. Its rule, `sum`, is not in the base kit. It lives in an example kit, `packages/consequitur/examples/course-kit.ts`, written with public exports only. An issued certificate stands after a later correction.
- The guide to changing a kit shows [a change that reaches a goal](docs/how-to/change-a-kit.md#when-the-change-reaches-a-goal): the old lines still hold the outcome, and the old requests played again never write it.

### Changed

- [`startDrill`](docs/reference/consolidation.md#startdrill) takes `contracts`, the payload contracts the new thread applies, in place of any the sources had. It throws before any step when a source has contracts and the option is absent. It used to apply the first source's when the schemas were equal and none when they differed, so the order of the sources could change what was admitted.

### Fixed

- A gist named like a member of every JavaScript object, such as `constructor`, made `post` throw as soon as the schema had any payload contract, or an empty record of them.

### Upgrading from 0.6.1

- **If you consolidate threads whose schemas have payload contracts, pass `contracts` to `startDrill`**, or `{}` for none. Remove any code that attaches them to `drill.schema` by hand. A consolidation without contracts needs no change.

## [0.6.1] — 2026-12-23

A retraction agrees with what it takes back. The base kit gains one law, and the release case a second version. Threads, ids and readings are those of 0.6.0, and nothing you have needs a change unless your kit has a law of the same name.

### Added

- [`matches-target`](docs/reference/schema.md#law-bindings), a law kind of the base kit, exported as `matchesTarget`: a line that revokes another and states a payload key must state what its target states. Without it, a retraction of R2.0 that points at the publication of R1.0 is admitted and withdraws R1.0.
- Version 2 of the release case, in `cases/release-2/`. It binds the law, and takes and expects the publication of a tag once, even after a retraction. Any publication still out can be retracted, not only the current one, and the next approval waits until the last one is published, retracted or recorded as failed. Version 1 stays as it was, and so do the threads opened under it: version 2 does not read them. [How to write a schema](docs/how-to/write-a-schema.md#variations) shows the contract a host attaches so that every tag is stated outright.

### Upgrading from 0.6.0

- **A kit that adds a law kind of its own named `matches-target` beside the base ones is ambiguous**, and `readSchema` refuses it. Rename yours, or leave the base one out.

## [0.6.0] — 2026-12-20

What an extension may change, and what a later reader must know to reproduce what it did. The engine gains one function, `fingerprint`, and no dependency. Threads and ids are those of 0.5.0 (`test/baseline`), and so are schemas read with the base kit. A few kits and schemas that used to read no longer do: see [Upgrading from 0.5.0](#upgrading-from-050).

### Added

- `fingerprint(schema)`: a [name for the conf of a schema](docs/reference/schema.md#fingerprint), `schema-v1:` and a SHA-256, the same from KDL and from JSON. It shows a binding changed under the same name and version. It does not cover the kit. The values of the four cases are frozen in `cases/fingerprints.json` (#8).
- A guide, [How to change a kit that old threads were written under](docs/how-to/change-a-kit.md), with a runnable example: a poll read and posted again under its own kit, a changed rule and a changed law, the first place each one parts, and a new thread that takes the old one's place. The counter, tally and cap kinds the tests used are now an example kit, written with nothing but the public exports (#8).
- The authority's guide says [what to keep so that an old thread can be read](docs/how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read), the payload contracts among it, and what cannot be known from the lines alone. [How it works](docs/explanation/how-it-works.md#where-a-new-feature-belongs) says where a new feature belongs (#8).

### Changed

- `readSchema` refuses an [ambiguous kit](docs/reference/schema.md#the-kit). It used to ask the first of two kinds with one name and say nothing of the second (#8).
- A schema that needs a handle kind its kit lacks no longer reads. It used to, and the value was taken as never stated. Policies and goals follow the same rule (#8).

### Upgrading from 0.5.0

Nothing to do with `BASE_KIT`, or with a kit that adds kinds with names of their own. What may need a change:

- **Two handle, rule or law kinds of one name in a kit are a problem.** To replace a base kind, leave it out of its list instead of putting yours beside it: `rules: [...BASE_KIT.rules.filter((r) => r.rule !== 'value'), myValueRule]`. Until now the first of the two was the one asked: keep that one if old threads were written under it.
- **A rule kind named `revoke` or `goal` is a problem**, and so is a handle kind with the role `warning`: these are the engine's. Rename yours, in the kit and in the schema.
- **`sets` needs the handle kind `set`, and a `$value` in a guard, a `when`, an `expect` or a law needs the handle kind `value`.** Add the kind to the kit, or take out what needs it. `readPolicy` says the same of a `while`, and a goal whose `when` has a `$value` is refused as `invalid-payload`.
- **Keep the new fingerprint beside the threads you already have**, with a name for the code that reads them, while you still know which it is. [What to keep](docs/how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read) says what else.

## [0.5.0] — 2026-12-19

What must hold between one decision and the next, as checks a host can run on itself. The engine gains no function and no dependency; three faults are fixed. Threads, ids and schemas written for 0.4.0 read and replay as before (`test/baseline`).

### Added

- [How to commit a reviewed decision](docs/how-to/commit-a-reviewed-decision.md) shows a host that answers a request sent again with what the first one did: after a restart, with the thread gone on, and for two copies at once. It also stops the host after each write of a batch, and shows that a reader finds the decision whole or not at all when the head moves last. The engine is unchanged (#7).
- [Check your own host](docs/how-to/commit-a-reviewed-decision.md#check-your-own-host): twelve checks of what an authority promises, run through its own entry points and whatever its storage. A second example host, which takes one request at a time, keeps them all as the first does. They are examples to copy, not exports of the package (#7).
- [The worker, stopped at each point](docs/how-to/be-the-authority.md#the-worker-stopped-at-each-point): a runnable worker for the release case, which tells a publication still owed from one done and not recorded, and from one nobody can tell about (#7).
- [When the handles fall behind the lines](docs/how-to/be-the-authority.md#when-the-handles-fall-behind-the-lines): how to rebuild them without writing, what cannot be rebuilt, and what the next post does if nobody looks. [What you may claim](docs/how-to/be-the-authority.md#what-you-may-claim) lists what an authority must keep and what it may promise (#7).

### Fixed

- `dryRun` and `post` judge the writer on the stamped line. They read it again from the caller's draft after an await, so a host that changed the draft's writer while the post was pending could skip the laws, with the original writer on the line (#7).
- `checkKit` accepts a post refused as `unconfirmed` when the preview found the verdict; it used to report the kind as reading something besides its arguments (#7).
- `verifyThread` reports an empty slot in a sparse array as an envelope finding; it used to throw (#7).

## [0.4.0] — 2026-12-16

The decision a writer previews is the one that commits, and a stored thread says what it proves. Threads, ids and schemas written for 0.3.2 read and replay as before: every scenario of every case gives the same lines, the same reading and the same owed work (`test/baseline`).

### Added

- [The reviewed post](docs/reference/posting.md#the-reviewed-post): `dryRun` returns a `review`, the decision as the writer sees it (the head, the batch's lines, the changes, the verdicts, the work newly owed), alike for two dry runs of one decision. `post(…, { reviewed })` commits only if a dry run now gives the same review; otherwise it refuses as `stale-review`, with the review as it stands, and appends nothing. A refusal of now still wins. `confirmed: true` works as before.
- [`verifyThread`](docs/reference/thread.md#verifythread): four claims about stored lines, each with its evidence: consistent (envelopes, hashes, one chain), the revision a checkpoint kept apart names or extends, the schema the first line declares, and handles that agree with the reading. It never throws. `ChainBreak`, `Finding` and `Verification` are exported.
- [Payload contracts](docs/reference/schema.md#payload-contracts): `withContracts(schema, { gist: validator })` attaches Standard Schema validators (Zod, Valibot, ArkType, or one by hand). `admit` asks them of a draft and of a goal's `with`, so previews, posts and goal outcomes agree.
- [How to commit a reviewed decision](docs/how-to/commit-a-reviewed-decision.md): a runnable host that stops at each boundary, and what is lost without the conditional write or the checkpoint.
- [What the thread proves, and what you do](docs/how-to/be-the-authority.md#what-the-thread-proves-and-what-you-do), in the authority guide.
- [What a kind owes the engine](docs/reference/schema.md#what-a-kind-owes-the-engine), and [`checkKit`](docs/reference/schema.md#checkkit), which plays steps through a schema and says where a kind of its kit shares an object with a line, changes what it is handed, or reads something besides its arguments.
- `pnpm consumer` installs the packed packages into an empty folder and runs the quickstart; the publish workflow runs it on Node 20 and 24. [A cost report](docs/project/cost.md) times preview, post and verification at 100, 1,000 and 10,000 lines against 0.3.2.

### Fixed

- A thread that holds an id twice is refused by `inOrder`, with a sentence naming the id; it used to walk until the array overflowed (#3).
- A goal's reading keeps its own copy of its trace and its `with`, and the outcome it owes its own payload; editing them used to change the goal's line, and sometimes the schema's guards.
- A value handle keeps its own copy of an object or list; editing it used to rewrite the stamped line and break its hash.
- A replayed revoke of a goal's line lands on the line of the same goal, not on an equal outcome of another goal (#1).
- The schema drill keeps an answer that reads only with a later one, instead of refusing it (#2).
- `fromKdl` reports a child node in the body of a line check's payload; it used to drop it, so the check matched more lines than written (#4).
- A condition read from JSON comes back from KDL with the same canonical form.

### Upgrading from 0.3.2

Nothing to do for a host that does not use the new options. What may need a change:

- **`Refusal['code']` has a new member, `stale-review`.** A `switch` without a default, or a `Record<Refusal['code'], …>`, needs the case. `post` returns it only when given `reviewed`. `Refusal` has an optional `review`, and the result of `dryRun` an optional `review`.
- **A reference to an empty field is a problem of the schema**, for example `{ "$value": "" }`. 0.3.2 read it from JSON, but its KDL could not be read back. Name the field.
- **A KDL line check with a child node in its payload's body is a problem**, at the child. Write the payload's keys as properties.
- **`Schema` has an optional `contracts`.** They are code: `schemaJson` and `toKdl` leave them out, so attach them again after reading a schema.
- **Steps made by `stepsOf`**, as a consolidation makes them, may hold a `$goal` inside a `$find`, which 0.3.2 cannot play. `draftOf`, `resolve` and `playScenario` take an optional `unique`.
- **`inOrder` throws a sentence on a repeated id.** It used to run until the array overflowed; catch it where you load lines you do not control, or use `verifyThread`, which reports it as a finding.

## [0.3.2] — 2026-10-26

### Changed

- The three packages are now published by a workflow that runs when a release tag reaches the GitHub mirror, with npm trusted publishing. Their code is unchanged.

## [0.3.1] — 2026-10-20

### Added

- [The release](cases/release/) is a case: one thread per package across its releases, a tag made, built, approved and published, a failed publication retried, and a retraction that puts the release before it back out. Its publication is an [expected line](docs/reference/schema.md#expected-lines) of the kin `system`, from the approval until it is posted, and not again once retracted; its scenarios play two releases, the failure, the retraction and five refusals.

## [0.3.0] — 2026-10-20

### Added

- [Expected lines](docs/reference/schema.md#expected-lines): a gist schema may hold an `expect`, the kin the thread expects a line of the gist from and the condition under `while` for as long as it does, for example a publication while the approved tag is not the published one. The reading denounces each as `{ sort: 'line', gist, kin }`, after every other denunciation, and lists it in `owed`. The engine never writes it: `answer` leaves it, the thread stays settled, and the law `settles` does not refuse the line that made it expected. [`dryRun`](docs/reference/posting.md#dryrun) shows it before a line is sent. `consequitur-kdl` reads and writes `expect kin=<kin> { <condition> }`, and `consequitur-render`'s [`keyOf`](docs/reference/render.md) keys it by the gist and the kin, so `changes` says when it is raised and answered. See [how to answer the lines the thread expects of you](docs/how-to/be-the-authority.md#answer-the-lines-the-thread-expects-of-you).

### Changed

- The `Denunciation` type has a new member of the `line` sort, `{ sort: 'line', gist, kin }`. TypeScript code that reads `writer`, `line` or `payload` on a `line` denunciation must narrow first, with `'kin' in d` or `'writer' in d`.

## [0.2.1] — 2026-10-19

### Changed

- The documents are reorganised into a [tutorial](docs/tutorial/your-first-thread.md), [how-to guides](docs/how-to/README.md), [reference](docs/reference/README.md) and [explanation](docs/explanation/README.md).

### Fixed

- `fromKdl` reports a property written twice on one node (`value key=k key=j`, `where a=1 a=2`, `records join=a join=b`) as a problem, at the second; it used to keep the last without a word.

## [0.2.0] — 2026-10-13

### Added

- Comparisons in [conditions](docs/reference/conditions.md#comparisons): `before` and `after` compare dates and instants, with `days` to move the right date by whole calendar days; `less` and `more` compare numbers. All four are strict, and what does not compare is false. `consequitur-kdl` reads and writes them.
- The [`$now` reference](docs/reference/conditions.md#references), `{ "$now": "instant" }` in JSON and `(now)instant` in KDL: a gist's `when` can read the instant a line is admitted at, for example to refuse a revision after a deadline. It stands only in a gist's `when`; a goal, a law's `while` or a guard they use that reads it is a problem of the schema.
- [`admit`](docs/reference/posting.md#admit), [`whenHolds` and `holds`](docs/reference/offers.md#whenholds) take an optional `now`. [`dryRun` and `post`](docs/reference/posting.md#dryrun) pass the instant they are given.

### Changed

- `admit` called without an instant refuses a line whose gist has a `when` that reads `$now`, as `not-now`. [`offers`](docs/reference/offers.md#offers) has no instant: it offers such a gist unless the rest of its `when` is false.
- `consequitur` and `consequitur-kdl` depend on `kdlet-guards` ^0.3.0.
- The `Condition`, `Operand` and `Reference` types have new members. TypeScript code that switches over them without a default needs the new cases.
- A schema written for 0.1.0 reads and behaves as before.

## [0.1.0] — 2026-10-13

The first release.

### Added

- `consequitur`, the engine:
  - [threads](docs/reference/thread.md): lines chained by hash, `stamp`, `verify` and `inOrder`, and a first line that declares its thread;
  - [schemas](docs/reference/schema.md) as data, read by `readSchema` against a kit of handle, rule and law kinds (`BASE_KIT`), which a host extends with kinds of its own;
  - [conditions](docs/reference/conditions.md) for a gist's `when`, goals and laws, with named guards and references to the thread's values;
  - [the reading](docs/reference/reading.md): lines in force and revoked, expectations, goals that write their outcome, holes, and denunciations;
  - [posting](docs/reference/posting.md): `admit`, `dryRun`, `post`, `settle`, laws with their verdicts, a policy for what the authority leaves unanswered, and `diff`;
  - [`offers`](docs/reference/offers.md), the menu of what a writer may post;
  - [scenarios](docs/reference/scenarios.md): stories played as data, and saved from a thread;
  - [consolidation](docs/reference/consolidation.md): two threads made one by replay, with a derived schema and a drill that stops where a person must choose.
- `consequitur-kdl`: [`fromKdl` and `toKdl`](docs/reference/kdl.md) read and write a schema as KDL, with problems at their line and column.
- `consequitur-render`: [`lineFacts`, `changes`, `keyed`, `previewer` and `band`](docs/reference/render.md) turn a reading into DOM, with no markup and no style of their own.
- ESM packages for Node 20 and later, with their types.

[Unreleased]: https://codeberg.org/egildo/consequitur/compare/v0.9.1...main
[0.9.1]: https://codeberg.org/egildo/consequitur/releases/tag/v0.9.1
[0.9.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.9.0
[0.8.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.8.0
[0.7.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.7.0
[0.6.1]: https://codeberg.org/egildo/consequitur/releases/tag/v0.6.1
[0.6.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.6.0
[0.5.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.5.0
[0.4.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.4.0
[0.3.2]: https://codeberg.org/egildo/consequitur/releases/tag/v0.3.2
[0.3.1]: https://codeberg.org/egildo/consequitur/releases/tag/v0.3.1
[0.3.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.3.0
[0.2.1]: https://codeberg.org/egildo/consequitur/releases/tag/v0.2.1
[0.2.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.2.0
[0.1.0]: https://codeberg.org/egildo/consequitur/releases/tag/v0.1.0
