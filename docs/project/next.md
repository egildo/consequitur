# What is next

## Proposed for 0.9.1 · Record somebody else's answer

Marta asks Anna and Bruno. Anna replies by mail. Marta records the reply. The thread should name Marta as the writer and leave only Bruno on the waiting list.

[The open issue on Codeberg](https://codeberg.org/egildo/consequitur/issues/9) reproduces the gap in 0.9.0. `leave` takes the writer out of the set. Marta was never in it, so both names remain. [Tabularius](https://codeberg.org/egildo/tabularius/src/branch/main/src/history.ts) fills the gap with a rule of its own, `answered`.

**The proposed change adds an optional `from` to [`leave`](../../packages/consequitur-base-kit/src/rules/leave.ts).** The [version policy](../../CHANGELOG.md#what-a-version-number-says) makes this an addition if every existing binding keeps its meaning. A separate `remove` rule would make the distinction visible in the verb, at the cost of another public name. `from` already tells a reader of [`join`](../../packages/consequitur-base-kit/src/rules/join.ts) where the names come from.

```kdl
leave set=waiting
leave set=waiting from=of required=#true
```

The first removes the writer. The second removes the people named under `of`. In either case `collect-writer` still records Marta if the schema asks for the writer.

The host authenticates Marta. The gist's `writers` and `when` decide whether she may record a reply. Her line establishes who reported the answer. It cannot prove who sent the mail.

### First change

Start in [the thread tests](../../packages/consequitur/test/thread.test.ts). One test uses `leave` with `from: 'x'` as its example of an unknown key. Use `form` as the misspelling. Add the example from the issue as a separate test that requires the binding to read. Include Marta among the people waiting in a second example so the test catches removal of both people.

| Binding or draft | What to check |
|---|---|
| No `from` | Only the writer leaves, even with `of` in the payload. Refuse `required` on this binding. Keep the existing rejoin test. |
| With `from` | Remove the named string or flat list. Duplicates and absent members cause no extra change. An omitted optional field removes nobody. Never fall back to the writer. |
| Missing required field, wrong type or mixed list | Refuse the draft without adding lines. Check an undeclared set and malformed bindings when reading the schema. Name `leave` in its errors. |
| A reference in the field | Apply the same admission and substitution rules as `join`. Test a missing name, a later fill and a revocation. Keep the [known limits on lists and names](known-faults.md) separate. |
| A reviewed post | The action names Marta. The change and the authority's `left` record name Anna. Revoke the answer and check who returns. Exercise `keeps-set` on the last member and refuse an unauthorised writer. |

Keep the work in the base kit. Share the checks on names with `join`. Round-trip both bindings through [KDL](../../packages/consequitur-kdl/test/schema.test.ts) and JSON. Keep the existing [fingerprints](../../cases/fingerprints.json) and [stored histories](../../packages/consequitur/test/baseline.test.ts) unchanged. Update the [schema reference](../reference/schema.md#join-and-leave), [glossary](../reference/glossary.md) and changelog with the implementation.

### Check the application before releasing

Tabularius uses `admit`, `stamp` and `expectations` directly. It writes no `left` record. Its `yes` names **one literal person** already asked, with a note of how they replied. Keep those checks when trying `leave set=waiting from=of required=#true`. A list or a reference would change what an answer means.

Run the [history tests](https://codeberg.org/egildo/tabularius/src/branch/main/test/history_test.ts) against the candidate. Read an edition written with `answered` after every row. Compare the bytes, waiting list, answers and permission to send. Cover a later `no` and conflicting answers from two machines. Replacing a binding changes the schema fingerprint even if the rows agree. Check that distinction before retiring the local rule.

On 31 December 2026 a temporary implementation passed all 29 history tests in a copy of Tabularius. One extra test wrote a sample edition with `answered` and reread it with the proposed rule after each row. The bytes, state and permission to send agreed. Repeat with the packaged code. Adoption in Tabularius is a separate change.

## Release and follow-up

1. Run [the repository checks](README.md#run-the-evidence). Use this release for [the first watch by imprimatur](plan-a-real-host.md#2-it-watches). Prepare the local tag and review the build before pushing. The watch includes the release-day npm setup for `consequitur-sqlite`.
2. Decide [which approval a failure answers](plan-a-real-host.md#before-the-worker-can-push) before allowing the worker to push a tag.
3. Cap the size of a request in the host. Many references to one large value can make a small line state a very large one. The engine limits depth.
4. Before another person opens a thread, decide [what personal data may stay on it](../how-to/be-the-authority.md#before-you-begin). Find out which histories people depend on before changing an existing reading again. [The exception made for 0.9](../explanation/decisions/references-are-read-one-way.md) was a one-off. Keep a second set of [frozen histories](known-faults.md#minor) from a released version.
5. Mend the remaining [known faults](known-faults.md), the moderate ones first. Give any change to existing behaviour its own compatibility assessment.
