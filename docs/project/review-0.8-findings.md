# The findings of the 0.8 review

Every finding of [the review of 0.8](review-0.8.md), by area. That page says how they were found, which to fix first and what they mean together.

Places are given at commit `faa09d5`. A file named without a folder is in `packages/consequitur/src/`. The weights are:

- **Serious**: ordinary use gives a wrong result, and nothing shows it.
- **Moderate**: the result is wrong or a person is misled, but it takes an unusual schema or host, or it shows.
- **Minor**: small, rare or cosmetic.

Two sceptics tried to disprove each finding. Their corrections are already in the text, and a fix they showed to be wrong is not repeated here. **Fixed** marks what has been corrected since, before 0.8.0 was published. «Tried» means a reviewer applied the fix to a copy and ran the tests of the packages it touches.

## Conditions and schemas

**The advice for «at least» and «on or before» lets a draft through when a value is missing or of the wrong kind.** Serious. **Fixed on the page. The case is frozen and has a note.** [Conditions](../reference/conditions.md#comparisons) says «on or before» is `not` of `after` and «at least» is `not` of `less`. A comparison that cannot be made is false, so its `not` holds. A cap written `not more ($draft amount) 1000` refuses 5000 and admits `"5000"` and no amount at all. The page's own deadline example admits everything when the deadline is unset or is a plain date. The editorial case has the same gap: with a deadline of `2026-10-02`, a revision passes on 19 October. Fix: say on the page that a `not` around a comparison also holds when the operands do not compare. Write «at least» as `any` of `more` and `is`, and a deadline as `before`. An optional deadline is `any` of `not has deadline` and `before now deadline`. (`docs/reference/conditions.md:77`, `cases/editorial-review/schema.kdl:109`)

**A `$writer`, `$draft`, `$now` or `$set` inside a `line` check is accepted and read as a literal object.** Serious. «Nobody votes twice», written as `not` of a `line` whose payload is `{ member: { $writer: 'id' } }`, reads with no problem and never refuses anybody. The KDL reader refuses the same check, so the two forms disagree. Fix: refuse it in `readSchema` and when a goal is admitted, and name the reference in the sentence. Do not refuse it in `validCheck` alone, since that also reads stored goals. Refuse the reference shape only, one key holding a string, so that a literal such as `{ "$set": { … } }` stays legal. (`check.ts:50`, `condition.ts:106`)

**An unresolved reference inside a list or an object of a check is dropped, and the check can match.** Moderate. A goal that waits for a memo to `['ana', { $value: 'second' }]` fires on a memo to `['ana']` while nobody has stated `second`. Its one outcome is then written for good. The reference page says such a node is false. Fix, tried: in `resolveCheck`, give no check when any reference of the payload is missing from the values. Correct section 8 of [the conditions spec](specs/conditions.md) too. It changes how a stored goal reads. (`condition.ts:249`)

**`is` never finds two equal lists or objects equal.** Moderate. It compares identity, while checks, `where` and the handles compare the canonical form. `is $draft.v [$value.v]` refuses the same object written out and admits it written as a reference. Fix, tried: in `hostOf`, hand back one object for all values with the same canonical form. Say on the page as well that a `$value` list does not stand for its members, as a `$set` does: `not is $writer.id [$value.voters]` lets the same person vote again. (`condition.ts:158`, `condition.ts:280`)

**A misspelt gist in a `line` condition is accepted.** Moderate. Under `not` the protection is gone. In a goal, a check for `aprove` waits for ever and looks like any goal that waits. Fix: a pass in `fitProblems` over the guards, each `when`, each `expect` and the laws, and the same question when a goal is admitted. Leave the reading of stored goals alone. A schema that dropped a gist and still guards on its old lines would be refused and must keep that gist. (`condition.ts:19`, `schema.ts:93`)

**Nothing bounds how deep a payload or a condition may nest.** Moderate. A few kilobytes of nested `not` make `post` reject with a `RangeError` instead of refusing. Functions documented never to throw do throw: `readSchema`, `readPolicy`, `fromKdl`, `verifyThread` and the reading itself. Just below the limit a line is stored for good, and whether it can be read depends on the reader's stack. In Chromium `structuredClone` of a value about 1,700 levels deep gives `null` with no error, so a sound thread reads wrongly there. Fix: one documented limit on what enters, in admission and the readers, and a small recursive copy in place of `structuredClone`. Do not put the limit in the envelope check, which would refuse lines already stored. (`settle.ts:85`, `condition.ts:67`, `reading.ts:177`, `packages/consequitur-base-kit/src/rules/value.ts:10`)

**A long fraction of a second makes a comparison take seconds.** Moderate. The regular expression that trims zeros in `kdlet-guards` is quadratic. In a goal's `when` the cost returns at every reading until the goal is revoked. Fix, tried: delete the trim, which `difference` makes redundant, and release a patch of `kdlet-guards` 0.3. Do not cap the digits.

**Guards that each name the one before twice cost 2ⁿ to read.** Minor. A schema of 1 KB is enough, though only its author can write it. Fix: compute the expanded size in `guardsProblems` and refuse above a bound. (`condition.ts:314`)

**`readSchema` accepts an opening that nobody can write.** Minor. The opening may be a record gist, may list only the kin `goal` or may be a revoke. Fix, tried: three checks in `fitProblems`. (`schema.ts:224`)

**`readSchema` hands people the engine's own gists.** Minor. A revoke may list the opening, and then the menu offers what `post` always refuses. A goal may write a record gist, so a thread can hold a record of a change that never happened. Fix, tried: refuse any gist of `records` as a goal's `then`, and leave opening lines out of the menu's targets. (`schema.ts:103`, `settle.ts:164`, `offers.ts:43`)

**A number that is not finite passes in a check's payload, and `fingerprint` then throws.** Minor. `1e999` in JSON or `#inf` in KDL is enough. Fix, tried: ask `isJson` in `validCheck`. (`check.ts:50`)

**`readPolicy` accepts entries that contradict themselves.** Minor. A `gist` beside a `kind`, or `sort: line` beside a `key`, can never match. Fix: refuse those combinations. Leave the empty `leave` alone, since a test holds it as valid. (`schema.ts:328`)

## References, holes and goals

**One reference anywhere in a line hides everything else that line states from other references.** Serious. The first pass skips a whole line when any key of its payload holds a reference, even a key no rule reads. In the warehouse case, `fill { key: 'unloader', value: 'lb', note: { about: { $value: 'ddt' } } }` puts `unloader` in the handle, yet the memo that waits for `unloader` stays open and the thread says it is settled. Without the note, `lb` joins the team. Fix, tried: leave out only the keys that hold a reference. The rule is written in [the decision on holes](../explanation/decisions/holes-are-unstated-values.md), the glossary and the reading reference, so they change with it. It changes how such threads read. (`reading.ts:115`, `reading.ts:144`)

**The other rules of a goal's line get the reference itself.** Moderate. A gist may bind `goal` together with `value` or `join`. Admission resolves the reference and finds it good, then the reading hands the rule `{ "$value": "who" }`, so `join` adds nobody and `value` stores the object. No shipped schema does this. Fix, tried: resolve every key but `when` and `with`. (`reading.ts:115`, `reading.ts:131`)

**A reference to a key last stated by a reference reads the value before it.** Minor. `owner` is Alice, then a handover states Bob by reference. The handle says Bob, and a later line that names `{ $value: 'owner' }` gets Alice. The documents predict this for whoever reads them together, and no page gives the example. Fix: one sentence and the example in [the reading](../reference/reading.md). Making it a hole has a cost, since nobody could then fill it. (`reading.ts:144`)

**A fill of the wrong kind closes a hole and gives no sign.** Moderate. A memo waits for a person, somebody fills the key with a number, and the memo assigns nobody while the hole disappears from the list. The same memo posted after the fill is refused. Fix: list, in the reading and the review, the lines in force whose resolved payload no longer fits their gist. Refusing the fill is too strong as a first step, since an old line would then block a new one. (`settle.ts:136`)

**Whether a goal is lost is judged by what old lines mean now.** Moderate. When the key a line refers to is restated, the thread forgets that it once held the old value, so the loss is silent. A revoked line can also gain a value it never had, and a goal is then declared lost by mistake. A goal wrongly marked lost still fires. Fix: resolve a revoked line with the values of when it stood, or state the limit. The simpler fix was tried and breaks a case that works. (`reading.ts:71`, `reading.ts:171`)

**The bound on settling is too small.** Moderate. The bound is the goals not yet fired, plus two. Two goals that wait for records, each on the one before, need more, and the law `settles` then refuses a line that would settle. Two policy entries where one releases the other do the same with no goal at all. I reproduced both. [The decision](../explanation/decisions/goals-fire-in-thread-order.md) says only a faulty handle kind can reach the bound, and that is not so. Fix: twice the unfired goals, plus the policy entries, plus two. The two causes can combine, so work the number out for both together. Two tests hold the present formula. (`settle.ts:277`)

**A goal that waits for a line about another goal is declared lost at once.** Minor. The warning is permanent and false, and the goal still fires. [The reading](../reference/reading.md) says a line's id is held while the line is in force, and two tests hold the opposite for the id of a goal. One of the two has to change. (`reading.ts:71`)

**`keeps-goals` looks only at the first lost check of a goal.** Minor. At strength `refuse`, a goal lost in two places can be repaired in one order only. Fix, tried: give no verdict when the check at the new path was already lost before. (`packages/consequitur-base-kit/src/laws/keeps-goals.ts:13`)

**A goal may be admitted whose outcome is the opening gist.** Minor. When it fires, the thread has two openings and refuses nearly every line. The schema must list `goal` among the opening's writers, which has no good use. Fix: refuse it in `admit`. (`settle.ts:150`)

## Rules, laws and handles

**A value stated under the key `__proto__` never reaches the handle.** Moderate. A fill lets a writer choose the key. The thread then never settles, and each later line by anybody adds two false records. I reproduced it on the warehouse case without its laws; with them the fill is refused, for a misleading reason. Fix, tried: write the key as an own property in the value handle and in `resolvePayload`. (`handles/value.ts:53`, `check.ts:36`)

**`matches-target` reads a reference differently from the engine.** Moderate. On `release-2`, a retraction of R2.0 that states `{ $value: 'approved' }` passes the law as R2.0 while every rule reads R1.0, and R2.0 can then be published again. Fix, tried: use `expectations(before.lines, schema).values`. It does not make `release-2` safe without its payload contract, since a reference to `published` still gets through. (`packages/consequitur-base-kit/src/laws/matches-target.ts:16`)

**A fill can set a reserved key by writing its `where` key as a reference.** Moderate. Admission matches `where` against the payload as written and the reading against the payload resolved. Fix, tried: refuse a reference under a key that `where` names. (`packages/consequitur-base-kit/src/rules/value.ts`)

**A reference to a list inside a `join` list removes the other names.** Moderate. `['bob', { $value: 'lead' }]` states nobody once `lead` holds two names, so Bob leaves. The review shows it. Fix, tried: flatten one level, then still ask for strings, in admission too. It changes how such threads read. (`packages/consequitur-base-kit/src/rules/join.ts`)

**A contract that edits its input changes what admission judges.** Minor. The line is stored as written, but the checks after the contract read the edited copy. Fix, tried: hand the contract a `structuredClone`. (`settle.ts:140`)

**The empty string counts as a member.** Minor. A blank field can satisfy `keeps-set`. Fix, if wanted: refuse it in `admit` only. (`packages/consequitur-base-kit/src/rules/join.ts:7`)

**`verify` accepts a stored `null` changed to `1e400`.** Minor. It takes write access to the store, and `verifyThread` catches it. Fix, tried: ask `isJson` first. (`line.ts:99`)

**`verifyThread` calls a line consistent when its payload is not an object.** Minor. Fix, tried: ask for an object in `envelopeProblem`. For a set, say in [the thread reference](../reference/thread.md) that only the string members are compared. (`verify.ts:57`)

## The settled rules that a reader may not expect

Here the code does what a document or a test says. The sceptics judged most of these to be by design. Each still needs a sentence, a decision or both.

**A goal's outcome is not asked the `when` of its gist.** **Fixed.** [Posting](../reference/posting.md) says so in one place. A schema's author who writes `publish goal user { when … }` will think the `when` guards the publication, and anyone who may set a goal can pass it. Say it beside `writers` and `when` in the schema reference and in step 5 of the guide to writing a schema.

**A goal goes on acting after its author has left.** In the SIBAR case a person can set a final goal that undoes their own removal. Say in the reading reference that a goal stays in force until it is revoked.

**`final` locks the line and not the values it refers to.** Whoever can restate the key changes what the locked line says. One sentence in the glossary.

**A goal that has already fired can still be «lost».** It gets a warning, and `keeps-goals` asks about a withdrawal that can no longer matter. Leaving fired goals out is one condition in the code, and it changes the reading of old threads. (`reading.ts`, the loop over goals)

**A goal posted under another goal's name replaces it, and nothing says so.** The review lists the new line and not what it displaces. One sentence, since in a schema with no way to revoke a goal this is the only way to retire one.

**`keeps-set` judges the state and not the change.** When a fact from outside empties the set, every judged line is refused until one refills it. Say that the gist that refills must stay open to the judged kins.

**`keeps-set` reads the handles held, so a policy can switch it off.** A host that leaves a key alone must supply its own value for it. Either say so or let the law read what the lines expect, which was tried and passes the tests. (`packages/consequitur-base-kit/src/laws/keeps-set.ts:18`)

**A policy's `while` reads the handles held.** When they lag, or when the status passes through a value inside one post, the authority writes a change the policy had left. One sentence in the authority guide.

**What a goal writes after a line from outside is not judged.** The reason given, that the fact has already happened, does not cover the goal's outcome. Say that a goal must repeat in its `when` what the law protects.

**A post that pauses at the bound was judged only on what it had written so far.** It can happen only without `settles` at strength `refuse`. Say that a schema with a `refuse` law should also bind `settles`.

**A filled line acts at its own place.** Somebody who left before the hole was filled is not assigned by the fill. One sentence beside `join` and `leave`.

**A `now` without a time zone means a different instant on each machine.** The stored line is always in UTC. Say in `stamp` and in posting that `now` carries `Z` or an offset. Refusing the others would be a break.

## Scenarios and consolidation

**Two threads opened from one template lose the first one's goals when they are consolidated.** Serious. **The warning is written. `consolidate` does not yet return the shared names.** The goals have the same names and the later one is read, so the first source's goals stay as lines and never fire. The fills of the second source also change what the first source's references mean, and with that who is assigned. I consolidated two «saved» warehouse threads: eight goal lines in force, four goals read, the thread settled. The only stop was the second opening. Fix: a warning in [the guide](../how-to/consolidate-two-threads.md) now, then have `consolidate` return the goal names and value keys the two sources share. (`packages/consequitur-consolidation/src/consolidate.ts:57`)

**A drill saved and restored answers the remaining conflicts by itself.** Serious. **Fixed.** Unanswered conflicts are `undefined`, JSON writes `null`, and `null` counts as answered. The schema is then derived with choices nobody made. The guide lists three things a JSON round trip loses and not this one. I reproduced it with `release` and `release-2`. Fix, tried: treat `null` as unanswered in `answered`. (`packages/consequitur-consolidation/src/drill.ts:218`)

**`stepsOf` leaves the old thread's ids inside a `$find`.** Moderate. **Fixed. A goal that was not kept is not yet reported.** A step that points at a goal's outcome or a record which names a line cannot find it in the new thread. The drill stops, and skipping the step loses a retraction. Fix, tried: `payload: replace(line.payload)`. For a goal that waits on a goal that was not kept, report it. (`packages/consequitur-scenarios/src/scenario.ts:224`)

**A template made with `holed` can throw when it is opened.** Minor. The `$find` keeps the value that became a hole. Fix, tried: swap only in a `$find` whose writer is a `$goal`. (`packages/consequitur-scenarios/src/scenario.ts:254`)

**A stored payload with a one-key `$` object cannot be replayed.** Minor. One shaped like a placeholder is resolved in silence. Fix: `stepsOf` reports the line, or the step format gets an escape. (`packages/consequitur-scenarios/src/scenario.ts:52`)

**The derived schema can take the name and version of one of its sources.** By design, and recorded in the spec. The reference and the guide do not repeat the warning. Add it.

**`judged` is widened without a question.** By design. The reason given, that additions only allow more, does not hold for `judged`, since one more judged kin forbids more. Correct the sentence. (`packages/consequitur-consolidation/src/derive.ts:130`)

**Two threads that use different modules need a joined kit.** By design. The way round is one line, `{ ...first, kit: combineKits(first.kit, second.kit) }`, and the reference should show it.

**`startDrill` refuses two schemas that the answer «second» would reconcile.** Minor. Documented, but `answered` tries both. Fix, tried: let the first probe try both too. (`packages/consequitur-consolidation/src/drill.ts:109`)

**`deriveSchema` throws on a `null` answer and takes an unknown word for «first».** Minor. Fix, tried: accept only «first», «second» or an object with `by`. (`packages/consequitur-consolidation/src/derive.ts:70`)

**A conflict's `first` part is the source schema itself.** Minor. Editing it edits the source. Fix, tried: copy it as `second` is copied. (`packages/consequitur-consolidation/src/derive.ts:87`)

**`checkKit` misses some changes a kind makes to what it is handed.** Minor. It misses the readings and the payload given to `admit` always, and the handles sometimes. Fix: wrap each kind's functions and compare the canonical form of the arguments before and after. (`packages/consequitur-scenarios/src/conformance.ts:41`)

**`checkKit` passes a handle kind that never comes to agree with the thread.** Minor. Each post then adds useless records. Fix, tried: after an accepted post, report any handle difference that remains. Add the obligation to the page. (`packages/consequitur-scenarios/src/conformance.ts`)

**`checkKit` blames a kind for a mistake in the steps, and can edit the caller's schema.** Minor. Fix, tried: check `now` first, name step errors apart and play on a copy of the schema. (`packages/consequitur-scenarios/src/conformance.ts:80`)

## KDL

**Two syntax mistakes give one problem that says neither what nor where.** Moderate. The author reads «Encountered multiple errors» at 1:1. The parser has every position. Fix, tried: one problem for each error of `error.flat()`. (`packages/consequitur-kdl/src/schema.ts:308`)

**`toKdl` writes some text that does not read back.** Minor. A key or set with a dot in its name is refused on reading, and an empty object in a binding comes back as an empty list. Fix: throw the documented `RangeError` for both, though not for a dotted `$value` inside a `line` payload, which works. (`packages/consequitur-kdl/src/schema.ts:207`)

**A property named `rule` replaces the rule a node is named for.** Minor. `leave rule=join` reads as a join. A property named `law` is dropped. Fix, tried: report it, and keep the node's name. (`packages/consequitur-kdl/src/schema.ts:240`)

**A guard named `constructor` is «written twice».** Minor. The reader finds names that objects inherit. A payload key `__proto__` is lost. Fix, tried: `Object.hasOwn`, and define the keys. (`packages/consequitur-kdl/src/schema.ts:344`)

**`at-least` ignores what follows its first argument.** Minor. `at-least 2 3 { … }` reads as 2. Fix, tried: ask for one number in `standIn`. (`packages/consequitur-kdl/src/schema.ts:165`)

**A `line` in the wrong place is reported at 1:1.** Minor. Fix, tried: reuse the parsed node. (`packages/consequitur-kdl/src/schema.ts:146`)

## Screens: render and the playground

**`keyed` can leave a node nobody removes.** Moderate. It takes an update that starts another update with newer items, as a blur on removal does. Fix, tried in Chromium: count the updates, stop the outer one and delete from the cache before removing the node. (`packages/consequitur-render/src/keyed.ts:30`)

**In Chromium, picking a person puts the caret at the start of the text.** Moderate. «Ciao @», pick Laura and go on typing: the new text goes before the old. Every time, in the playground only. Fix, tried in three browsers: answer, then close the dialog. (`playground/src/pickers.ts:18`)

**A second finger ends a drag and picks the line under it.** Minor. Fix, tried: ignore another `pointerId`. (`packages/consequitur-render/src/band.ts:143`)

**A drag still picks a line when its start has left the page.** Minor. Fix, tried: give `null` in `up`. (`packages/consequitur-render/src/band.ts:153`)

**`changes` says a hole was filled when the line that needed it was revoked.** Minor. The rule is documented and the word is wrong for this case. (`packages/consequitur-render/src/changes.ts:85`)

**`changes` says when a check becomes an orphan and never when it stops.** Minor. (`packages/consequitur-render/src/changes.ts:68`)

**`keyed` moves nodes that did not change, and a focused one loses the focus.** Minor. Only when an earlier item moves later. The reference says such a node is not touched, so correct the sentence. (`packages/consequitur-render/src/keyed.ts:50`)

**The playground loses the focus and tells a screen reader little.** Minor. After a redraw no element has the focus. The preview has no live region, and several lists of choices have no name. The goal composer's `focus()` is empty. (`playground/src/draft.ts:530`, `playground/src/consolidation-view.ts:138`)

**The consolidation panel keeps the old source after the domain is changed.** Minor. (`playground/src/consolidation-view.ts:138`)

**A note's Markdown can load an image from any address.** Minor. The playground has one person and no server, so it matters to whoever copies the file. Fix: `md.disable('image')`. (`playground/src/markdown.ts:11`)

**On a plain http page nothing works and the error does not say why.** Minor. The hash needs HTTPS or localhost. Fix: a named error in `digestOf`, and correct «Never throws» on `verifyThread`. (`line.ts:39`, `verify.ts:73`)

## Writing a module

**A second copy of the core makes every schema unreadable.** Moderate. **Fixed.** A module that depends on `^0.8.0` beside a host on 0.9 brings its own core. Its `value` handle is then another object, and `readSchema` says the kit has the kind «more than once», which does not say why. Fix: make `consequitur` a peer dependency of the modules, tell authors to do the same with a range such as `>=0.8.0 <1`, and say in the message that two copies may be installed. (`kit.ts:5`, `docs/how-to/add-a-kind.md` step 8)

**A review never matches when a handle uses the new line's id as an object key.** Moderate. Every reviewed post is refused as stale. No shipped kind does this. Fix, tried: map keys as well as values, and document that an id may not stand inside a longer string. (`settle.ts:338`)

**Two handle kinds may answer with one role.** Minor. Their records then look alike. Tell authors to name a role after its kind. (`schema.ts`, `kitProblems`)

**A law has no typed place to say what it found.** Minor. The review leaves `detail` out by design. Opening `Verdict` to extra fields means writing out what `judge` returns, or `detail` stops being required. (`types.ts`)

**The guide asks for a sentence where the engine wants a fragment.** Minor. A sentence with its full stop comes out broken in the refusal. (`docs/how-to/add-a-kind.md` step 1)

## Writing a host

**One ordinary post after a rollback replaces the only evidence of it.** Moderate. The guide and `examples/host.ts` write the checkpoint after every commit without looking at the one they hold. I ran it: after the rollback `verifyThread` finds it, and after one more comment it finds nothing, although an approval is gone. A late write can also move the checkpoint back. Fix: read the held checkpoint, load the stored thread, verify that thread against it and only then replace it, with a compare-and-set. Verifying the result just computed gives false alarms. (`docs/how-to/be-the-authority.md:80`, `packages/consequitur/examples/host.ts:74`)

**The worker records a failure for work that succeeded.** Moderate. A registry may show a package minutes after accepting it. The worker asks, sees nothing and writes `publish_failed`. Fix: record a failure only on a definite refusal, or on absence after a delay the host chooses. An error with no answer is unknown. (`packages/consequitur/examples/release-worker.ts`, `docs/how-to/be-the-authority.md:216`)

**Two workers can do the work twice.** Moderate. The conditional write protects the thread and not the world. Fix: say in step 3 that the work must be safe to repeat, keyed by its name. (`docs/how-to/be-the-authority.md:199`)

**A database column that is NULL counts as a value held.** Minor. Each post then writes extra records until the thread states the value. Say in step 2 that a value the case does not have is a missing key. (`docs/how-to/be-the-authority.md:24`)

**The guide sends the worker to the wrong place for what was approved.** Minor. `reading.expected` has the name, and the lines have the build. (`docs/how-to/be-the-authority.md:214`)

**A transaction kept open across `await post`.** Not a finding. One sceptic refuted it and the other called it a possible note: the guides already judge first and write after.

## The cases

The cases are frozen evidence, so a correction means a new version of the case or a note beside it.

**In the editorial case authors can make themselves reviewers.** Moderate. `request_review` asks only that the writer is in the team. I ran it on the published article: the author is refused `approve` and `revision`, posts a `request_review` that names them, and the next `approve` is accepted. The article is back in review, and the final goal will not publish it again.

**An approval by reference counts for versions the reviewer never saw.** Moderate. It needs a contract that refuses the reference and a `when` that compares the version with the current one. Neither is enough alone. Point to the case from [the guide](../how-to/write-a-schema.md), which describes this only for releases.

**The SIBAR case lets a person's goals act after they quit.** Minor. See the goals above.

## Documents

**The tutorial cannot be followed as printed.** Moderate. Its code calls `expect`, which it neither installs nor imports, and uses `NOW`, which it defines only in prose. Fix: define `NOW` with the names, and show `console.log` with its output as the quickstart does.

**The upgrade notes leave out the version a host records.** Moderate. **Fixed.** A host that keeps the version of `consequitur` beside each line has named the rules as well until now. From 0.8.0 it must keep the version of the base kit too. One bullet.

**Nothing in the packages points to the upgrade notes.** Minor. A link to the changelog in the core's README.

**The consolidation README's only example throws for two schemas that differ.** Minor. Say that it is for two threads of one schema.

**`admit` passes drafts that `post` refuses for the opening rule.** Minor. Documented under `dryRun`. One clause in [offers](../reference/offers.md) and one under `admit`.

## Tests

A reviewer changed one line of source at a time, 381 times, and ran the tests: 276 changes were caught and 105 were not. The hash, the conditions, the schema reader and the consolidation came out well. In every gap below the code is right today and nothing guards it.

**No test posts a reviewed draft with another payload, writer or `from`, or against a `refuse` law.** Moderate. The payload, the writer or the check itself can be removed from the review and all 1,130 tests stay green. (`packages/consequitur/test/review.test.ts`)

**Most of `verifyThread` is unguarded.** Minor. The test of its policy passes without the policy. (`packages/consequitur/test/verify.test.ts`)

**The test that forbids a clock no longer reads the modules.** Minor. **Fixed.** The split moved the files out of its reach. Add the base kit, the scenarios and the consolidation. (`packages/consequitur/test/package.test.ts:71`)

**Six documented behaviours of the base kit have no test.** Minor. Among them, a `keeps-set` whose `while` names a guard, and `matches-target` judging an old revoke again.

**A goal's warnings are tested with one goal and one path.** Minor.

**One test cannot fail for the reason in its name.** Minor. «Gives verdicts in the order of the laws» breaks only one law. (`packages/consequitur/test/thread.test.ts:1988`)

**Some checks can be removed unnoticed.** Minor. Three in `checkKit`, nine refusals of the KDL reader and two in the drill, its policy and its refusal of an ambiguous `$find`.

## Packages and publishing

**Published by hand with `npm publish`, a new package cannot be installed.** Moderate. **Fixed.** npm does not rewrite `workspace:^` or apply `publishConfig.exports`. The script then sees the version on npm and reports success, and 0.8.0 of that name is used up. The command is `pnpm --filter <name> publish --access public`. Write it in the plan and in [how it works](../explanation/how-it-works.md#publishing). A `prepublishOnly` that stops anything but pnpm was tried and works by hand. The workflow's own path was not run with it. (`scripts/publish.sh:11`)

**The publish run can put the core out alone.** Minor. **The order in the plan is fixed.** It stops at the first failure and can be run again. The plan says the new names come «before or with the tag» and how it works says «before». «Before» is right. An `npm view` of each name proves that it exists and not that the workflow may publish it.

**`require('consequitur')` fails where Node could load it.** Minor. Name the condition `default` instead of `import`, in all six packages.

## Cost

**A collected list writes itself whole into the thread at each addition.** Minor at the size of the cases. With 2,000 distinct values the stored thread is 23 MB. `collect` also compares every pair. Fix, tried: keep a set of canonical forms with the list. Say beside `collect` and `collect-writer` that the thread grows with the square. A smaller record is a new form that conditions may already read, so it should wait.

**A post reads the thread four times where two would do.** Minor. Fix, tried: hand the readings on inside one call.

**Goals that wait scan the whole thread.** Minor. It shows at hundreds of goals. One filter does nothing and can go now. (`reading.ts:193`)

**Settling many records walks the chain once for each.** Minor. Fix, tried: pass on the id of the line just made. (`settle.ts:286`)
