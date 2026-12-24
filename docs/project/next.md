# The road to 0.9

Proposal after [0.8.0](../../CHANGELOG.md#080--2026-12-24), 24 December 2026. No change to the compatibility promise has been agreed, and none was made: [the plan that carries this out](plan-what-a-reference-reads.md) keeps it. What the work «in parallel» found is in [how far a post runs](settling-and-limits.md). The host's part is still open.

**Start with a fill that sets a reserved key.** In a variation of the warehouse, a member can set `status` to `closed` in two ordinary fills. Admission refuses the same change made directly. The second review shows the change, the history verifies and the projection agrees. [The review](review-after-0.8.md) shows why, along with four more observations and a trial on the release case.

The aim for 0.9 is that a schema author can predict which values a decision depends on, whether they can still change and what happens if one is missing. Keep the six packages and the line format. Work on the core and base kit together, with one host exercising them.

## First session

From the repository root, with the [development dependencies installed](README.md#run-the-evidence) and Node 24, run the observations and the existing baselines.

```sh
node scripts/review-0.8.mjs <checkout of v0.8.0>
pnpm --filter consequitur exec vitest run test/baseline.test.ts test/review.test.ts test/release.test.ts
```

1. **Keep the evidence before changing the reader.** Take [the conditional fill](../../scripts/review-0.8.mjs) first. Save the schema, contract change, inputs, reviews, refusals and successful batches from the tagged 0.8.0 implementation, including the handles and reading at each committed head. Check the original can reproduce them. Leave the [0.3.2 histories](../../packages/consequitur/test/baseline.test.ts) and [fingerprints](../../cases/fingerprints.json) alone.
2. **Test a narrower admission rule.** In the [base kit](../../packages/consequitur-base-kit/src/rules/value.ts), try refusing a reference anywhere inside a field named by a fill's `where`, even when it resolves today. Exercise direct drafts and a goal's `with`, known and missing values, later fills and revocations. Keep literal matches, literal non-matches and unrelated notes working. Check the refusal adds nothing. Test the stored history separately. The reader must still show what the old fills did.
3. **Try the same history through an upgrade.** Stop at the first difference and classify it using [the three comparisons](review-after-0.8.md#what-an-upgrade-must-preserve). Try the script's two fills again, this time upgrading the base kit between them. Closing the admission gap for new lines cannot disarm a line already stored. Give the authority a way to find affected threads before allowing more posts.

The first session has succeeded when a test shows the old reading, the refused new draft and what happens if the host continues an old thread. Refusing a previously accepted draft is a breaking change under the [version policy](../../CHANGELOG.md#what-a-version-number-says).

## Then, in order

| Work | Evidence needed to move on |
|---|---|
| Agree on [how references are read](review-after-0.8.md#what-a-reference-reads) | A table with an example for each use. Include a rule from outside the base kit, a goal, a revocation and a policy. Decide how old schemas select their reading before changing it. |
| Bring authoring and admission into agreement | Give JSON, KDL and submitted goals matching tests for unsupported operands and absent gists. Check that the opening can be written. Keep the code that reads stored goals separate from new restrictions. |
| Make the selected interpretation consistent | Compare lists and objects by content, require a complete check at every depth, and explain holes from the same inputs that were used. Exercise `matches-target`, `offers`, traces, the review and the final post together. A lost or changed outcome on an unchanged schema blocks release. |
| Rehearse the upgrade | Extend the comparisons to the other probes, [release 2](../../cases/release-2/), [course credit](../../cases/course-credit/) and the retained SIBAR assignment. Test both a pending review and a retry of an answered request. Run [all checks](README.md#run-the-evidence), including packed installs on Node 20 and 24. Publish the exact changes and the recovery procedure in the upgrade notes. |

**Where to cut the release.** If the reader decision is still open, 0.9 can ship stricter authoring and admission with a way to identify affected histories. Defer changes to how stored lines are interpreted. If a reader change is included, require a test that an old schema keeps its reading and that a new schema explicitly selects the new behaviour.

## In parallel

- **On 0.8.x**, add tests for changed review payloads and writers, rollback followed by another post, and an ambiguous reply from a registry. Run checks on proposed changes without publishing credentials. The [current workflow](../../.github/workflows/publish.yml) starts on release tags. Keep any change that rejects previously valid input for the next breaking release.
- **In [the host](plan-a-real-host.md)**, watch a real release, including a restart and an independent restore. Decide [which approval a failure answers](review-after-0.8.md#which-approval-did-the-failure-answer) before letting the worker act. Keep publishing under human control during the trial.
- **Investigate separately** the [settlement bound, nested input limits and special keys](review-0.8-findings.md). Test a chain alternating records, goals and policy changes, and a kind that never settles. A larger constant alone gives no termination argument. Treat any newly refused inputs or different stored readings by the same upgrade rules.

The remaining choices about fired goals reported lost, held versus expected membership in `keeps-set`, editorial overrides and shared goal names in consolidation each need a domain example and a decision. Keep them out of the reference change. [The earlier review](review-0.8.md#what-only-the-owner-can-decide) records the questions.
