# What can still change after a decision?

Review of [v0.8.0](https://codeberg.org/egildo/consequitur/src/tag/v0.8.0) (`bcbc471`), 24 December 2026. It describes 0.8.0 and stays as written. The faults it shows are corrected since, for every schema: see [the road to 0.9](next.md).

[The three Codeberg plans](README.md#what-the-three-plans-established) gave a host a way to show what a post will do, commit it once and read it again. [The course](plan-facts-belong-together.md#3-a-course-that-grants-a-certificate) showed that a new domain can contribute a rule. [The split](plan-a-core-and-its-modules.md) made that boundary available to other packages. Keep it. The hardest remaining question is what a writer commits to when some of the values on a line can change later.

**Some values are promises to look again. Others are evidence of a particular decision.** A warehouse memo can wait for an assignee. The name of a key that a member is allowed to set, or the build someone approved, needs to be fixed when permission is granted. Today the same JSON reference can occupy all three places.

## What happens on the released code

Run `node scripts/review-0.8.mjs <checkout of v0.8.0>` with Node 24. [The script](../../scripts/review-0.8.mjs) uses the sources of that checkout, a fixed instant and nonce, and in-memory copies of the cases. Its assertions describe 0.8.0. They are evidence for comparing interpretations, so keep them separate from tests of the behaviour we want. The [pre-release findings](review-0.8-findings.md) identified the underlying faults. These runs look at their consequences across admission, reading and review.

At this revision typechecking, all 1,116 tests, the six package builds and the playground build passed. The [packed consumer](../../scripts/consumer.mjs) passed on Node 20.17 and 24.7. The [baseline](../../packages/consequitur/test/baseline.test.ts) protects four cases written by 0.3.2. It predates release 2 and course credit and does not exercise the histories below.

### A fill can change who controls a key

In [the warehouse](../../cases/warehouse-arrival/schema.json), the `closed` gist states `status`. Add only `where: { use: 'data' }` to the fill binding.

| Member's draft, after opening | Result |
|---|---|
| `fill { key: 'status', value: 'closed', use: 'data' }` | Refused as `invalid-payload`. A rule already owns the key. |
| `fill { key: 'status', value: 'closed', use: { $value: 'mode' } }` | Accepted. The binding does nothing yet. |
| `fill { key: 'mode', value: 'data', use: 'data' }` | Accepted. The review shows `status` changing to `closed`. No `closed` line exists. |

[Admission of a fill](../../packages/consequitur-base-kit/src/rules/value.ts) tests `where` on what was written. At reading time, the rule tests it on the resolved payload. Once the second fill makes the first apply, nobody asks whether the first could have stated that key. After a JSON round trip, `verifyThread` finds no fault with the lines and handles. The host can faithfully commit and recover a decision its schema author meant to forbid.

**On 0.8, use an unconditional fill or [require literal selector fields](../reference/schema.md#value).** Check existing histories too. Between the two accepted drafts the script attaches a contract requiring a string under `use`. The host now refuses a repeat of the first draft. The second still activates the first. An upgrade has to account for lines already in force.

### A revoked comment changes admission

Add a gist guarded by `is $draft.v [$value.v]` and a gist that revokes comments. Fill `v` with `{ n: 1 }`. Ask to post `{ v: { $value: 'v' } }` three times, without committing it.

1. Before a comment the draft is admitted. A literal copy of the object is refused.
2. Add a comment with an unused reference to `v`. The same draft is refused.
3. Revoke the comment. The draft stays refused. The handles are unchanged. A list behaves the same way. The number `1` passes throughout.

[The reader](../../packages/consequitur/src/reading.ts) chooses two passes when even a revoked non-goal line contains a reference. The base rule copies objects. With one pass, the draft and the condition can see the same object. With two, each sees its own copy. [The condition](../../packages/consequitur/src/condition.ts) compares identity. Filtering out revoked lines would still leave the first two results. The useful test is that copying a JSON value, or adding an unrelated reference, cannot change this comparison.

### Two goals fire with a hole in their own check

Use the warehouse unchanged. Write a memo assigning only `ana`. In separate threads set a goal to write a notice when a memo matches the following `assignTo`.

| Check | Why it fires |
|---|---|
| `['ana', { $value: 'second' }]` with no second person | [Resolution](../../packages/consequitur/src/check.ts) removes the missing item. [The check](../../packages/consequitur/src/condition.ts) counts only top-level keys, so the shorter list matches. Fill `second` with `bob` and the goal becomes false. Its notice remains. |
| `[{ $value: 'lead' }]` after filling `lead` with `ana` and putting a reference to `name` in the fill's note | The first pass skips the entire fill, so the goal lists a hole for `lead`. The condition reads the final expected value, finds `ana` and matches the full list. |

The first result needs a complete check. The second needs agreement on where to look. Correcting list handling alone leaves the second result untouched. In both cases the notice is already a historical fact. Rebuilding handles cannot tell us whether the old decision would have written it under a different reader.

## What a reference reads

Keep the [one-step rule](../explanation/decisions/holes-are-unstated-values.md) as the starting point. Share a traversal that preserves the paths of missing values. Let the caller say which values it supplies and what to do with a missing one. Proposed tests for a revised interpretation follow.

| Use | Source and test |
|---|---|
| A field deciding whether a fill may write | Require the literal selector on the submitted line whenever present. A later assignment cannot grant permission. |
| An ordinary memo or goal outcome payload | Substitute once from values stated independently of references. A memo can assign Ana now and another person later. Keep the missing path for the host. |
| A condition such as `is`, or a `line` check in a goal | Read the expected handles at that decision. Compare JSON by content. A missing operand at any depth makes a positive check false. Report a hole for the goal's check only if that source lacks the value. Preserve the existing meaning of `not` and the menu's unknown draft. |
| A revocation judged by [`matches-target`](../../packages/consequitur-base-kit/src/laws/matches-target.ts) | Compare both payloads as ordinary lines would be read **before** the post. Test a key whose latest value came through a reference. A tag that must stay fixed still needs a literal contract. |

One proposed fix was to drop only fields containing references in the first pass. Try that on a rule that defaults to the writer when `owner` is absent. Removing an unresolved `owner` would let the rule state the writer as a fact. An outside rule can inspect any field and the accumulator. The core cannot infer independence from `from` alone. Keep whole-line exclusion unless a rule can establish which inputs it needs. A plain fill on its own line already works.

## What an upgrade must preserve

The [pre-release review](review-0.8.md#the-promise-about-stored-threads) suggested making a one-time exception. **Keep the [published promise](../../CHANGELOG.md#what-a-version-number-says) by default.** We have evidence that an outcome can survive its condition and that verification can pass through an admission error. We have no inventory of everyone who has stored a thread.

Run the old and candidate packages in separate processes with their own locked dependencies. Apply [the kit upgrade exercise](../how-to/change-a-kit.md) at the engine boundary too.

| Comparison | Stop at the first difference |
|---|---|
| Read each committed revision with the handles and policy actually held there | Compare ids, verification claims with the same checkpoint, and the complete reading including holes, traces, outcomes and work owed. Equal fingerprints identify the conf. They say nothing about which code ran. |
| Rehearse submissions from the original inputs | Reproduce the original answers first. Then compare previews, refusals, ordered batches and handles. A newly refused draft can justify 0.9 even when old lines read identically. A stricter `conditionProblem` can also make [`readGoal`](../../packages/consequitur/src/reading.ts) silently skip an old goal. Test both. |
| Continue across deployment | Submit a pending review after changing code with the head unchanged. Bind it to the governing versions or require a fresh preview. Retry an already committed request separately. It must return its original answer without rerunning the decision. |

For a changed reading, try an explicit choice in **new**, versioned schemas with the old interpretation as the default for existing conf. The schema's version number is the domain's. The core cannot infer reading rules from it. Test JSON, KDL and fingerprints together, including refusal by an older reader. If maintaining both interpretations is impractical, bring the concrete differences back for a decision before shipping. Pinning the old implementation and opening a [successor](../how-to/change-a-kit.md) can help a host migrate. That alone would weaken the library's present guarantee.

## Which approval did the failure answer?

In [release 2](../../cases/release-2/schema.json), approve R1, record failure, rebuild R1 with different outputs and approve R1 again. With no further failure, build and approve R2. That succeeds. Without the first failure both the second approval of R1 and the switch to R2 are refused.

The R1 reapproval is in `review.actions`. Its `changes` and `owed` are empty. The R2 approval changes the approved tag and still adds nothing to `owed`. Throughout, the thread expects `published` from `system`. A late publication of R1 is now refused. [The review](../reference/posting.md#the-reviewed-post) correctly reports newly owed kinds of work. A worker needs the identity of the specific work too.

The same sequence ran in memory against [imprimatur at 9487dca](https://codeberg.org/egildo/imprimatur/src/commit/9487dcafd5e216fa05c98a668a48773dbf3d0822), schema 3 and its installed 0.7.0. The earlier 0.8 migration was a trial. The host shows the build and tracks failure since the latest approval, while the schema accepts any failure for the tag. This exercise used the schema directly. It made no publication and gives no evidence about live releases.

**Recommendation for the host.** Keep uniqueness of publication per tag. Bind approval to the actual build, and failure to the approval attempt. The last trial in the script adds an `attempt` value to the approval and checks it on failure and publication. After A fails and B is approved, a late answer for A is refused. R2 waits for B's failure. This took ordinary rules and guards.

The trial assumes fresh literal identifiers. The host still needs to enforce this, check the exact build, handle withdrawal restoring a previous approval, and distinguish an unknown result from a definite failure. Watch a real release before generalising. On a restore, check which approvals, reviews, answers and code versions can actually be recovered. At the inspected revision the second copy keeps lines, a seal, schema, fingerprint and the first position of each core version. An A → B → A sequence would lose the switch back. The SQLite request and review tables are also outside that copy. A restored chain and a restart with the original retry guarantees are two different tests.
