# The next work after 0.6

Assessment of [0.6.0](https://codeberg.org/egildo/consequitur/src/tag/v0.6.0) on 21 December 2026. [The three plans](README.md) established what a writer reviewed, how a host publishes it and how to recover its meaning. The next question is whether a domain actually connects the facts on which its decisions depend.

**Start with the retraction below.** It is a small, reproducible case where all three guarantees can hold and the wrong publication can still be withdrawn. Then test the extension boundary with a new domain, as [#8](https://codeberg.org/egildo/consequitur/issues/8) proposed. This is a recommended order. Neither a release nor a change to the engine has been agreed.

## First session · Which publication did the approver retract?

**Settled in 0.6.1**, with a law instead of the rule tried below: see [the plan](plan-facts-belong-together.md#1-a-retraction-agrees-with-what-it-takes-back). The page is kept as it was assessed.

Run `pnpm --filter consequitur exec vitest run test/release.test.ts`. In [that test](../../packages/consequitur/test/release.test.ts), take the state from `play('two-releases')` and post one more draft. The following reproduces the result on 0.6.0 inside an async test.

```ts
const { state } = await play('two-releases');
const first = state.lines.find(l => l.gist === 'published' && l.payload.tag === 'R1.0')!;
const draft: LineDraft = {
  gist: 'retracted', writer: 'user::lbianchi',
  payload: { tag: 'R2.0', target: first.id },
};
const out = await post(state, draft, SCHEMA, NOW);
expect(out.refusal).toBeUndefined();
expect(valuesOf(out.state.handles)).toMatchObject({ published: 'R2.0', history: ['R2.0'] });
```

The [release schema](../../cases/release/schema.kdl) checks that the writer is an approver and the stated tag is current. [Admission](../../packages/consequitur/src/settle.ts) checks that the target is a revocable `published` line in force. Each check succeeds independently. The retraction takes R1.0 out of force, yet its payload says R2.0. A payload contract sees only the draft. A review can faithfully describe this decision without proving the two fields belong together.

**A trial with the public API worked.** The [line check](../reference/conditions.md#where-a-line-node-looks) matches gist, kin, writer and payload fields. It has no field for the envelope id. In a separate version 2 schema, an example rule on `published` put `line.id` under `publication` in the value accumulator, just as [the stamped rule](../how-to/add-a-kind.md) puts a timestamp there. Each later publication in force replaces it. Adding this child to the retraction's existing `when.all` bound the target to that id.

```json
{ "is": { "$draft": "target" }, "values": [{ "$value": "publication" }] }
```

With two releases, the wrong target returned `not-now` and the right one restored R1.0. With a second publication of R2.0, the guard also refused the older R2.0 id. Retracting the latest left the earlier R2.0 in force. The two-release sequence also passed with each post made a minute after its preview. The review represents the new publication id by its position in the batch. These were in-memory experiments. The repository still ships version 1.

1. Pin the version 1 behaviour above and test the proposed guarantee alongside it in [the release tests](../../packages/consequitur/test/release.test.ts). Keep the 0.3.2 histories and frozen fingerprints intact.
2. Choose the domain rule explicitly. The [existing scenario](../../cases/release/scenarios.json) suggests retracting only the current publication. Decide whether duplicate publications of one tag are allowed. If one tag can be published only once, enforce that at admission too. The simulated registry already has this restriction.
3. For a guarantee every reader can apply, start with the example rule and guard. They cost an extra record when the current id changes and require keeping the new kit. Test that a preview and a later reviewed post agree when the new id changes with the stamping instant. If version 1 must stay in service unchanged, a host can check the current line in force on the same revision it conditionally advances. That protects only submissions through that host.
4. Assert that wrong or revoked targets add nothing. Check `history`, the ids in force and outstanding work after each accepted step. Rehearse from drafts, mapping earlier targets to the new ids. Preserve a matching and a mismatched example in the guide.
5. Keep the independent question of a late acknowledgement visible. Run `node packages/consequitur/examples/release-worker.ts overtaken`. R1.0 went out before R2.0 was approved, but the worker can no longer record R1.0. Decide separately whether to record a late observation or leave it to a person. A late observation must not silently make R1.0 current.

The first session is complete when a test shows where the retraction rule is enforced and a reader can see its limits. The trial gives no reason yet to add a general operation for inspecting a target.

## Next experiment · A consequence that changes a goal

**Settled in 0.7.0**, as [the course](../../cases/course-credit/scenarios.json): see [the plan](plan-facts-belong-together.md#3-a-course-that-grants-a-certificate). The section is kept as it was written, before the case existed.

The poll in [the compatibility example](../../packages/consequitur/examples/old-thread.ts) has a rule and a law but no goals. The four cases use the base kit. A fifth case should make a new rule change both a goal and what a person is asked to do. Here is one proposed test of that boundary.

A course grants a certificate after 60 minutes of supervised practice. Two sessions may have the same duration. Both count. A correction can take one back. The base `collect` rule keeps distinct values, so collecting durations alone loses the second contribution.

- In `cases/course-credit/`, keep JSON, KDL and the steps together. Let the opening state the threshold. Give `session` a positive whole number of minutes, and `correct` a specific session to revoke. Express the threshold in a goal with the existing numeric guards. Let its outcome record that the threshold was reached. Use `expect` for the separate act of issuing the certificate.
- In an example using public exports, try one reusable sum rule writing to [`ValueAcc`](../reference/schema.md#handle-kinds). A goal can then read `$value`. Use a dedicated key that no other binding writes. Start with literal minutes and refuse references in that field so a later fill cannot change the units counted. Keep arithmetic deterministic and state the bounds. No new handle, reference or condition is needed for this trial.
- Play 30, 30, revoke the first, then 30. Expect totals 30, 60, 30, 60. Assert the goal's trace and `met` at each step. The first outcome survives the correction and the goal fires only once. If issuance requires current eligibility, make its `while` and admission read the current total too. Check that work disappears and returns before issuance, and stays answered after issuance. Decide separately what a correction after issuance means.
- Keep a baseline with fixed instants, nonce, drafts, refusals, complete batches and handles. Try a deliberately changed rule that counts equal durations once. Read the stored lines under both kits, then rehearse the requests separately. The second session should be the first difference. On the old lines the outcome still exists even though the changed rule gives `met: false`. In rehearsal the outcome should be absent. Reinstate the original kit and reproduce the ids. Compare the reviews as well as the final handles.

A small in-memory trial confirmed the totals, the single outcome and the change in the reading versus rehearsal. The goal used `any` of `more` and `is` against the stated threshold. The condition for issuance also required the outcome in force and no issuance yet. A missing total must fail the test, so avoid negating `less` on its own. The complete case, KDL, validation and compatibility fixtures remain to be built.

**Watch the test harness.** [Conformance](../../packages/consequitur-scenarios/test/conformance.test.ts) and [handle recovery](../../packages/consequitur/test/handles.test.ts) discover case directories and assume the base kit. [Schema JSON](../../packages/consequitur/test/schema-json.test.ts) and [KDL](../../packages/consequitur-kdl/test/schema.test.ts) enumerate four cases. [The packed consumer](../../scripts/consumer.mjs) reads every frozen vector with `BASE_KIT`. Teach the test callers which kit to supply and exercise the new kit from a packed install. Keep that choice out of the engine. A new domain has no 0.3.2 baseline.

The experiment succeeds if the original kit reproduces the decisions, the changed kit exposes the first changed goal, and the domain lives entirely in conf, the example kit and the authority. Run [the repository checks](README.md#run-the-evidence). If a step cannot be expressed, keep the smallest failing case and [locate the missing operation](../explanation/how-it-works.md#where-a-new-feature-belongs) before proposing an API.

## Other findings to pin with tests

These observations were reproduced against 0.6.0. Each can be pursued independently.

| Boundary | Observation | Next check |
|---|---|---|
| [Policy and recovery](../how-to/be-the-authority.md#when-the-handles-fall-behind-the-lines) | In SIBAR, create with one assignee, close, then quit under the case policy. The stored set still names the assignee. Rebuilding from empty yields an empty set. Both projections agree under the policy. | Extend [the recovery tests](../../packages/consequitur/test/handles.test.ts) beyond an unconditional leave. Restore the actual retained set and compare the next decision. |
| [Consolidation](../reference/consolidation.md#deriveschema) | Attach a rejecting contract to one copy of a schema. Swapping the two sources changes admission even with `same: true`. Change only the second version and derive a named schema. Neither source's contracts survive. | Exercise both orders and the first replayed draft in [the drill tests](../../packages/consequitur-consolidation/test/drill.test.ts). Decide how a host selects the destination interpretation before replay. **Settled in 0.7.0:** the host says which contracts apply, see [the plan](plan-facts-belong-together.md#2-a-consolidation-says-which-contracts-apply). |
| [Review and time](../how-to/add-a-kind.md) | The sample `stamped` rule puts the envelope time into a handle. Posting one second after preview returns `stale-review` even with the same head and nonce. | Add a two-instant test beside [the reviews](../../packages/consequitur/test/review.test.ts). Preserve visible business times. A same-instant kit check cannot detect this. |

## Evidence still missing

- **Checks before a release.** Only tags trigger the mirror workflow. Establish which proposed changes can reach a runner. Keep verification separate from the job with publishing credentials. Exercise a failing change before claiming coverage.
- **A real host.** The two example hosts and registry simulate interruptions in one process. Run the existing checks through a real application's transaction and restart boundaries before relying on its retry or delivery guarantees. Keep the library storage-agnostic. The plan: [a real host](plan-a-real-host.md).
- **Breadth.** Generated histories cover editorial review. The browser evidence in #7 and #8 is a manual Chromium run for each exercise. Firefox and Safari remain untested. The [cost measurements](cost.md) predate 0.6. Repeat them before deciding on incremental reading.
- **Older proposals.** [The extraction plan](plan.md) parked handle recovery and old versions. Recovery is conditional, and [succession](../how-to/change-a-kit.md) keeps the old thread readable under its original interpretation. Automatic upcasting, two-parent histories, valid time, erasure and a general replacement for diagnostic sentences have no scheduled round.
