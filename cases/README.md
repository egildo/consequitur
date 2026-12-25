# The cases

Each folder is a domain: a schema in JSON and in [KDL](../docs/reference/kdl.md), and [scenarios](../docs/reference/scenarios.md) that play it. The tests, the playground and the [packed consumer](../scripts/consumer.mjs) share them. No case is a package.

## The SIBAR activity

An office activity: people are assigned by memo, documents are linked and signed, and goals close it. It is the case the engine was first written for, and the only one with a [policy](../docs/reference/posting.md#the-policy).

## The editorial review

An author submits an article and names an editor, then asks two reviewers to read it. Each reviewer approves the version on the table or asks for changes, and the author answers with a new version. The editor sets one final goal: when both reviewers have approved the version the thread holds, the goal publishes the article. The goal follows the version, so a new version needs no new goal, and no line can revoke the publication.

The case was chosen to be unlike the SIBAR activity, so that what the engine could not say would show. The people are Anna Conti (`aconti`, author), Bruno Galli (`bgalli`) and Carla Neri (`cneri`), reviewers, and Davide Russo (`drusso`, editor). `system::clock` is both the authority and the clock outside that says a deadline has passed.

- `published`: a request for changes and a second version, then both approvals and the publication by the goal.
- `late`: the editor writes a deadline and the clock says it passed. A version sent after the deadline is refused as `not-now`.
- `left-alone`: one reviewer leaves during the review. The last one may not: `keeps-set` refuses.
- `approval-revoked`: the review expects an approval of the version on the table. One answers it, its revocation raises it again and the other reviewer's answers it.
- `override`: the editor cannot write `publish`, which is the goal's, and publishes with `publish_override`, which asks for a reason.

Some choices in the schema are easy to undo by mistake:

- **The law on the reviewers waits for a `request_review` line.** A new version of a draft puts it in review before anyone has been asked to review it. Without that part of the law's `while`, the law would refuse every such revision.
- **`publish` and `publish_override` are two gists.** `publish` says that a goal's condition was met. Whether that condition waits for approvals is the editor's to write, and the goal's line shows it. `publish_override` keeps the editor's reason on its own line. In version 1 the editor wrote `publish` too. Version 1 stays with the [histories written under it](../packages/consequitur/test/baseline/cases/editorial-review/schema.json).
- **The deadline of `revision` binds only when it is an instant.** The condition is a `not` of `after`, which also holds when the deadline is a plain date. A schema of your own should use [the forms in the reference](../docs/reference/conditions.md#comparisons).
- **`approvals` says who approved, and not which version.** The goal on the current version does.

The case raised five things a schema could not say. Each now has a test in [editorial.test.ts](../packages/consequitur/test/editorial.test.ts), under «what now fits»:

| To say | Write |
|---|---|
| Both reviewers approved the version now on the table | A `line` check whose payload holds `{ "$value": "version" }` |
| The deadline passed and the approvals are missing | `all` of a `line` for `deadline_passed` and a `not` around the approvals, with `request_changes` as the outcome |
| The status is one of two | `is` with two values |
| Any two of three reviewers | `atLeast: 2` of three checks |
| Who approved, and not who the payload says | The rule `collect-writer` |

The first four needed the condition language, because a kit cannot replace a mechanic. The fifth needed only a kind. A need that a kind can meet is no change to the engine.

## The warehouse arrival

An arrival of merchandise is announced, unloaded, sorted and shelved. The case shows how a template is saved from a thread and played again, and how two guards compare what the lines state: `late` holds when the goods arrive more than two days after the announced date, and `short` when fewer pallets are counted than announced.

- `tuesday`: the arrival as it happened, with a goal set by mistake and revoked, a comment and a memo written by hand.
- `saved`: what a person saves from it. The memo written by hand becomes a goal that waits for sorting, and three values become holes, closed by three fills.
- `second-assignee`: a memo names one assignee and leaves a hole for a second. A goal waits for that value and fires when a member of the team states it.
- `late-and-short`: the goods come three days after the announced date and two pallets short, and both goals fire.

## The release

A tag is made, built, approved and published. The approval makes the publication expected from a worker outside, which answers with `published` or `publish_failed`. `release-2` is version 2 of the schema, with only the scenarios it adds: a tag is published once, and a tag approved is answered before another is. That wait has a cost: while the registry gives no answer, or holds a build nobody approved, no other tag can be approved until a failure is recorded. Version 2 also lets an approver retract any publication still out, where version 1 allowed only the current one.

**A failure answers a tag, not one approval of it.** Approve a tag, record a failure, rebuild the tag with other files and approve it again. The review of the second approval shows it in `actions`, while `changes` and `owed` are both empty, because the thread was already waiting for `published`. The old failure also counts as the answer to the new approval, so another tag can be approved at once. A host must therefore show the build, and not only the review. A schema can tell the attempts apart with ordinary rules: state an `attempt` value on the approval and check it on the failure and the publication. Whether the case should is [an open question](../docs/project/next.md).

## The course credit

Sessions of supervised practice add up to a certificate. The sum is a rule of its own, so this case is read with [a kit of its own](../packages/consequitur/examples/course-kit.ts). A session can be corrected, and a certificate already issued stands when the total later falls below the threshold.
