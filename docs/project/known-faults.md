# Known faults

What the reviews of 0.8 found and nobody has fixed. Each was checked against the code on 25 December 2026, and most were run. Each line says what to do about it. A fault leaves this page with the commit that fixes it.

## Moderate

- **A date with a very long fraction makes one comparison take minutes.** Drop the trailing zeros with a loop, or cap the fraction, in kdlet-guards. Release a patch and raise the dependency. In `kdlet-guards`.
- **A fill of the wrong kind closes a hole and nothing says so.** List the lines whose resolved payload no longer passes its rules, in the reading and in the review. [reading.ts](../../packages/consequitur/src/reading.ts)
- **A lost goal is judged by what the old lines mean now.** Resolve those lines with the values of their time, or state the limit in reference/reading.md, Goals. [reading.ts](../../packages/consequitur/src/reading.ts)
- **A reference to a list inside a `join` list loses the other names.** Test a name beside a reference that is filled later with a list. Flattening one level in `expect` would change the reading of a stored line. Keep that decision separate from [adding `from` to `leave`](next.md). [join.ts](../../packages/consequitur-base-kit/src/rules/join.ts)
- **A reviewed post never matches when a handle uses a new line's id as an object key.** Pass the keys through `relative` too, and say in posting.md that an id may not stand inside a longer string. [settle.ts](../../packages/consequitur/src/settle.ts)
- **KDL syntax errors are all reported at line 1, column 1, and only one of them.** Give one problem for each error of the parser, with its own position. [schema.ts](../../packages/consequitur-kdl/src/schema.ts)
- **`keyed` can put back an old node when an update starts another.** Count the updates, and let the outer call stop when a newer one has run. [keyed.ts](../../packages/consequitur-render/src/keyed.ts)
- **Playground: the caret goes to the start after a person is picked in Chromium.** Restore the selection after the dialog's `close` event. [pickers.ts](../../playground/src/pickers.ts)
- **Editorial case: an author can make themselves a reviewer and approve.** Refuse a reviewer who is an author, or say in the case that it is allowed. [schema.kdl](../../cases/editorial-review/schema.kdl)
- **In the editorial case an approval can count for a version nobody has seen.** It can name a later version, and the goal then publishes that version the moment it is posted. It can also state `{ "$value": "version" }`, which follows every new version. Two changes are needed, and neither is enough alone. Make the `when` of `approve` an `all` of `guard reviewing` and `is (draft)version (value)version`, and add a refused step to a scenario. Then say in the case that a host attaches a [payload contract](../reference/schema.md#payload-contracts) that asks for a string under `version`. The fingerprint in cases/fingerprints.json changes with it. [schema.kdl](../../cases/editorial-review/schema.kdl)

## Minor

- **The deadline of `revision` in the editorial case binds only when it is an instant; a plain date is never enforced.** Write it as `any { not { has (value)deadline } before (now)instant (value)deadline }`. A plain date then refuses every revision, before the day as well as after, so say in the case that `date` is an instant. [schema.kdl](../../cases/editorial-review/schema.kdl)
- **The menu offers a revoke of the opening that `post` refuses.** Name a problem in `readSchema` for a revoke that lists the opening gist. [schema.ts](../../packages/consequitur/src/schema.ts)
- **`readPolicy` accepts entries that can never match.** Refuse parts that do not belong to the same sort of denunciation. [schema.ts](../../packages/consequitur/src/schema.ts)
- **A goal that waits for another goal's line is declared lost at once.** Refuse such a check when the goal is posted, or say in reading.md that a goal's line is not a candidate. [reading.ts](../../packages/consequitur/src/reading.ts)
- **`keeps-goals` compares only the first lost node.** Compare the sets of lost paths and report only the new ones. [keeps-goals.ts](../../packages/consequitur-base-kit/src/laws/keeps-goals.ts)
- **A payload contract is given the payload itself.** Hand the contract a `structuredClone`. [settle.ts](../../packages/consequitur/src/settle.ts)
- **An empty string counts as a member.** Refusing it in `isName` would reject drafts accepted today. Decide this for both rules together, separately from [the proposed addition](next.md). [join.ts](../../packages/consequitur-base-kit/src/rules/join.ts)
- **`verify` accepts a payload whose null was changed to a number too large for JSON.** Answer false when the payload is not JSON. [line.ts](../../packages/consequitur/src/line.ts)
- **`verifyThread` calls a payload that is not an object consistent.** Ask that the payload is an object in `envelopeProblem`. [verify.ts](../../packages/consequitur/src/verify.ts)
- **A goal posted under another goal's name replaces it, and neither the reading nor the review says so.** Add the replaced goal to the review. [reading.ts](../../packages/consequitur/src/reading.ts)
- **A saved template can wait for ever on a goal that was left out.** The step keeps the old thread's `goal::` id, which no line of a new thread has. Have `stepsOf` report a kept line that names a goal that was not kept. A `$find` cannot stand there: it gives a line id, not a goal's writer. [scenario.ts](../../packages/consequitur-scenarios/src/scenario.ts)
- **`holed` leaves the held value inside `$find`.** Swap inside `$find`, or document that such a step cannot be holed. [scenario.ts](../../packages/consequitur-scenarios/src/scenario.ts)
- **A stored payload that looks like a placeholder cannot be replayed as it is.** Escape such objects in `stepsOf`, or refuse them there by name. [scenario.ts](../../packages/consequitur-scenarios/src/scenario.ts)
- **`deriveSchema` throws on a null answer and takes an unknown word as `first`.** Accept only the four words and `{ by }`; give a problem for the rest. [derive.ts](../../packages/consequitur-consolidation/src/derive.ts)
- **A conflict hands out the source schema's own object.** Clone both sides. [derive.ts](../../packages/consequitur-consolidation/src/derive.ts)
- **`checkKit` does not see a kind that changes the reading or the payload it was given.** Freeze or compare the reading and the payload as well. [conformance.ts](../../packages/consequitur-scenarios/src/conformance.ts)
- **`checkKit` blames a kind for the caller's mistakes.** Check `now` and resolve the steps outside the `try`. [conformance.ts](../../packages/consequitur-scenarios/src/conformance.ts)
- **`toKdl` writes a reference to a name with a dot, which does not read back.** Throw the RangeError used for what KDL cannot say. Quoting does not help, since the reader refuses a dotted field either way. [schema.ts](../../packages/consequitur-kdl/src/schema.ts)
- **KDL: a property named `rule` or `law` changes the kind or is dropped.** Name a problem for either property. [schema.ts](../../packages/consequitur-kdl/src/schema.ts)
- **KDL: extra arguments of `at-least` are ignored, and a misplaced `line` is reported at 1:1.** Refuse a second argument, and carry the original node's position to the stand-in. [schema.ts](../../packages/consequitur-kdl/src/schema.ts)
- **`band`: a second finger ends the drag.** Keep the first pointer's id and ignore the others; answer null when the start is not connected. [band.ts](../../packages/consequitur-render/src/band.ts)
- **Playground: no live region for the preview, and one form cannot take the focus.** Focus the first control, and put the preview in a polite live region. [draft.ts](../../playground/src/draft.ts)
- **Playground: the consolidation panel keeps the old source after the domain changes.** Clear the picked source of that side and draw again. [consolidation-view.ts](../../playground/src/consolidation-view.ts)
- **Playground: Markdown images load from any address.** Add `md.disable('image')`. [markdown.ts](../../playground/src/markdown.ts)
- **On plain http the failure has no name.** Throw an error that names the secure context. [line.ts](../../packages/consequitur/src/line.ts)
- **Two handle kinds that answer with one role are not reported.** Name the problem in `kitProblems`, or at least give the advice in add-a-kind.md. [schema.ts](../../packages/consequitur/src/schema.ts)
- **A law has no typed place for what it wants to say beyond goal, path and set.** Wait for a law that needs it, then add one JSON field. [settle.ts](../../packages/consequitur/src/settle.ts)
- **`require('consequitur')` fails.** Use `default` in place of `import` in every package. [package.json](../../packages/consequitur/package.json)
- **Work the engine does more than once.** A post reads the thread four times, and settling walks the chain once for each record. Leave it until a real thread is slow. [settle.ts](../../packages/consequitur/src/settle.ts)
- **Two tests do not test what their names say.** Use a fixture where the policy leaves something, and a line that breaks two laws. [verify.test.ts](../../packages/consequitur/test/verify.test.ts)
- **No test posts with a review against a `refuse` law.** Add one test: reviewed post, `refuse` law newly broken, code `law`. [review.test.ts](../../packages/consequitur/test/review.test.ts)
- **`consequitur` does not export its version.** Export it as a constant, with a test that it equals package.json. [index.ts](../../packages/consequitur/src/index.ts)
- **No frozen history protects the reading as it is now.** The four in `test/baseline` were written by 0.3.2. After the next tag write a second set, with `release-2`, the course and references in payloads and checks. [baseline.mjs](../../scripts/baseline.mjs)
- **Two documented behaviours have no test.** A policy that depends on a held value hides a difference after a rebuild, and a review made a second earlier is stale under a rule that keeps the stamping time. [be-the-authority.md](../how-to/be-the-authority.md)

## Never tried

Firefox, Safari and iOS, screen readers, Postgres, memory use, threads past 10,000 lines, chains of three or more posts by several writers and mixed package versions under npm. The release host exercises SQLite on Node. Browser, accessibility and other database checks need their own trials.
