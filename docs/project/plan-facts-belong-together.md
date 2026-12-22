# Plan: the facts of a decision belong together

Status: draft of 22 December 2026. The first part is built and ships as 0.6.1; the other two are not agreed. It builds on [the next work after 0.6](next.md), which holds the reproductions. Names in the parts not yet built are provisional. The plan has no number: each release takes its own from [what it changes](../../CHANGELOG.md#what-a-version-number-says).

An approver retracts a release. The line says R2.0 and points at the publication of R1.0. Every check passes, the review shows exactly what will happen, the thread verifies, and the wrong release is withdrawn.

0.4 to 0.6 established what a writer reviewed, how a host publishes it and how to read it years later. **This plan asks whether the facts inside one decision agree, and whether a domain with a rule of its own can be built without touching the engine.** Three pieces of work follow, in this order. The line format and existing ids do not change.

## 1. A retraction agrees with what it takes back

### The law

Add a law kind, `matches-target`, to the base kit:

```kdl
law matches-target from=tag strength=refuse
```

When a new line revokes another and states `tag`, the line it takes back must state the same `tag`. Otherwise the law is broken. The law finds the target through the gist's own `revoke` binding, so it names no gist and a misspelt gist cannot switch it off.

- **The name** is a verb with the line as its subject, like `keeps-set` and `settles`, because the refusal is built from it: «The line would break: matches-target.» It follows the [naming of kinds](../how-to/add-a-kind.md#name-a-kind-and-its-keys).
- **`from`** names a payload key, as it does in `value`, `join` and `revoke`. `key` would mislead: a release thread also holds a value called `tag`, and the law does not read it.
- **Databases know this check** as a composite foreign key: a row points at its target by id and tag together, so the two cannot disagree. The reference should say so in one line.
- **References.** A payload may hold `{ "$value": "published" }` instead of a tag. Both sides are resolved against the thread as it stood before the line. Comparing them as text refuses honest retractions.
- **Whom it judges.** Laws apply only to the kins a schema lists in `judged`. In the release case that is `user`, which covers every approver.
- **What it leaves alone.** It adds no line and changes no reading. Its verdict appears in the preview, and the post is refused as `law`.

Two other ways were weighed:

| Way | Why not |
|---|---|
| A rule that records the current publication's id, with a guard on it, as [the next work](next.md) tried | It works, for any kin. It adds a record each time the current publication changes, and needs a kit of its own. |
| A new key on the `revoke` binding | It would change a mechanic of the engine. A need that a kind can meet [is no change to the engine](misfits.md). |

### Version 2 of the release

Put it in `cases/release-2/`, beside version 1. Version 1 is frozen evidence: the 0.3.2 histories and its fingerprint are checked against `cases/release/`, so that folder stays as it is.

Version 2 differs in five ways:

1. It has the law above.
2. **A tag is published once**, even after a retraction, as on npm. A guard, `never-published`, says so with the words the schema already has: no line in force has published the approved tag, and none has retracted it. **The `when` and the `expect` of `published` both ask it.** Asked by the `when` alone, a tag approved again after it was published would be owed for ever, and refused each time.
3. **Every line that states a tag states it outright.** Version 1 lets it state a reference, which is read again as the thread goes on. Approve «the built tag», build R2.0, and R2.0 is approved by nobody. Retract «the published tag» and the retracted release is owed again. A [payload contract](../reference/schema.md#payload-contracts) on the six gists that state a tag refuses this. A contract is code, so a host must attach it: the [guide](../how-to/write-a-schema.md#variations) shows how.
4. **Any publication still out can be retracted**, the current one or an older one. Version 1 asks that the tag be the current one, so a fault found in R1.0 while R2.0 is out could be answered only by withdrawing R2.0 first. The law already ties the tag to its target, so the `when` asks only that a tag be stated. Retracting R1.0 leaves R2.0 current.
5. **An approval waits for the answer to the one before it.** R1.0 goes out and the worker stops before it records it. In version 1, R2.0 is then approved, and R1.0 can no longer be recorded or retracted. A guard, `answered`, holds the next approval until the last approved tag is published, retracted or recorded as failed. The engine does not change.

**What the wait costs.** While the registry does not answer, or holds a build nobody approved, nothing is recorded and the next approval waits too. `publish_failed` ends the wait. **One gap is left:** a publication recorded as failed can still succeed on a retry, and if the worker stops before recording that one, the next approval goes through. The worker's comparison with the registry still finds it.

**This does not protect a thread already open.** A version 1 thread is refused by the version 2 schema, and a release thread lives as long as its package. Such a thread stays on version 1 or is [succeeded by a new one](../how-to/change-a-kit.md).

### Done when

- [x] A test pins what version 1 does today with the wrong target.
- [x] Version 2 refuses the wrong target, adds nothing and accepts the right one. Both are tried with a literal tag and with a reference.
- [x] A second publication of a tag is refused, before and after its retraction, and is not expected.
- [x] The four scenarios of version 1 play on version 2 with the same lines, and refuse the same steps. One is refused for another reason: retracting a tag that was never published now breaks the law, where the `when` used to stop it.
- [x] An older publication is retracted once, and the current one stands.
- [x] An approval is refused until the one before it has its answer, and taken after a publication or a failure.
- [x] The law is in the reference, the changelog and the KDL tests, and `cases/fingerprints.json` has the new value beside the old ones.

## 2. A consolidation says which contracts apply

Two threads can be read by the same schema while only one host attached [payload contracts](../reference/schema.md#payload-contracts). The drill then applies the contracts of the first source, so swapping the sources changes what is admitted. When the schemas differ, no contracts are applied at all. The [guide](../how-to/consolidate-two-threads.md) shows how to attach them by hand before the first step, and nothing says so to a host that forgets.

Give `startDrill` an option, `contracts`, for the new thread. If either source has contracts and the option is absent, `startDrill` throws before any step and names the gists. `contracts: {}` means none.

**This breaks a host that consolidates threads with contracts today.** It must add the option, so the release that carries this moves the second number. The changelog says so.

### Done when

- [ ] Either order of the sources, with the same option, admits and refuses the same drafts, for equal schemas and for different ones.
- [ ] A host that forgets is stopped before the first step.
- [ ] A consolidation without contracts behaves as before.

## 3. A course that grants a certificate

A fifth case, with a rule the library does not have. A course grants a certificate after 60 minutes of supervised practice. Two sessions of 30 minutes both count, and a correction can take one back. The base kit's `collect` keeps distinct values, so it would count one of them.

- **The rule.** `sum` adds a payload's whole number of minutes to a value. It lives in an example kit, written with public exports only. It refuses zero, negatives, fractions, text and references.
- **The goal.** It is met when the total reaches the threshold stated at enrolment, and writes `reached` once.
- **The person.** `issued` is expected of the school, and admitted, only while the total still stands and no certificate exists.

| Step | Total | Goal met | Certificate expected |
|---|---|---|---|
| A session of 30 | 30 | no | no |
| A session of 30 | 60 | yes | yes |
| The first is corrected | 30 | no | no |
| A session of 30 | 60 | yes | yes |
| The certificate is issued | 60 | yes | no |

Then change the rule so that equal sessions count once. Reading the old lines, `reached` is still there and the goal is no longer met. Playing the requests again, `reached` is never written. That is the difference between reading and rehearsing which 0.6 could not show, because its example has no goals.

**The tests must learn about kits.** Several find the cases by folder or by list and read them with the base kit, and so does the packed consumer. Give them one place that says which kit a case needs. Keep it out of the engine.

### Done when

- [ ] The table above is a test, and so are the readings under the changed rule.
- [ ] The case is in JSON and in KDL, with one fingerprint for both.
- [ ] The example kit runs against the packed packages, outside the repository.
- [ ] Nothing in the engine changed for this case. If something had to, stop and write down the smallest failing example first.

## To decide

- **A correction after the certificate is issued.** In the trial the certificate stands and nobody is told. Proposed: leave it so, and say so in the case.

## Decided

On 22 December 2026, on the retraction:

- **Any publication still out can be retracted**, not only the current one.
- **The next approval waits** for the answer to the last. Two other ways were weighed: leaving a lost publication to a person, as version 1 does, and a line of its own for one noticed late, which would need extra bookkeeping, since a condition cannot compare a past line with the draft's tag.
- **This part ships alone, as 0.6.1.** It only adds. The second part asks a change of some hosts, so it waits for 0.7.

## What was tried

On 22 December, in throwaway scripts against 0.6.0 and outside the repository:

- The law, with literal tags and references, on the four release scenarios and through KDL.
- Publishing a tag once, and the publication that states a reference.
- Both orders of a consolidation in which one source has contracts.
- The course as in the table, its refusals, its KDL and the changed rule.

Building the first part found two faults in the plan as it was drafted, both now corrected above: the publication owed for ever, and the contract on `published` alone.

Not tried: the `contracts` option, the packed consumer with a second kit and the playground.

## Left out

- **A publication acknowledged late, after a recorded failure.** Version 2 holds the next approval until the last has an answer, and a failure is one. If a retry then succeeds and is not recorded, a person still has to look. So they do on every thread of version 1.
- **Only your own approval.** In the editorial case any reviewer may withdraw another's approval, [by choice](../reference/schema.md#payload-contracts). A law could narrow it if that choice changes.
- **Two tests from the next work:** recovery of handles under a policy, and a review of a rule that keeps the time. Both behaviours are documented.
- **Checks on proposed changes, Firefox and Safari, and a real host.** They stay in [the evidence still missing](next.md#evidence-still-missing).
