# What is next

[0.9.1](../../CHANGELOG.md#091--2026-12-31) is on npm, with `leave` taking a `from`. It is the first release that imprimatur watched from the approval to npm.

1. **Replace the rule `answered` in Tabularius** with `leave set=waiting from=of required=#true`, from `consequitur-base-kit` 0.9.1. This is work for [its own repository](https://codeberg.org/egildo/tabularius/src/branch/main/src/history.ts).
   - It was tried in a copy on 31 December 2026, against the packed code of 0.9.1. All 29 of [its history tests](https://codeberg.org/egildo/tabularius/src/branch/main/test/history_test.ts) passed, and editions written with `answered` read the same with the new binding.
   - The gist `yes` names one literal person already asked, with a note of how they replied. Keep those checks: a list or a reference would change what an answer means.
   - The new binding changes the schema's [fingerprint](../reference/schema.md#fingerprint). An edition records the schema's name and version and not its fingerprint, so the editions already written still open while Tabularius keeps version 1.
   - Tabularius calls `admit`, `stamp` and `expectations` itself and writes no `left` record. Its tests say nothing about the records.
2. Gather [the rest of the evidence from the first watch](plan-a-real-host.md#2-it-watches): a worker stopped after npm has the packages, the second copy verified on a clean machine, and what the thread could not say.
3. Decide [which approval a failure answers](plan-a-real-host.md#before-the-worker-can-push) before allowing the worker to push a tag.
4. Cap the size of a request in the host. Many references to one large value can make a small line state a very large one. The engine limits depth.
5. Before another person opens a thread, decide [what personal data may stay on it](../how-to/be-the-authority.md#before-you-begin). Find out which histories people depend on before changing an existing reading again. [The exception made for 0.9](../explanation/decisions/references-are-read-one-way.md) was a one-off. Keep a second set of [frozen histories](known-faults.md#minor) from a released version.
6. Mend the remaining [known faults](known-faults.md), the moderate ones first. Give any change to existing behaviour its own compatibility assessment.
