# What is next

`leave` with a `from` is built and merged. It goes out with [0.9.1](../../CHANGELOG.md#091--2026-12-31), which is prepared and not published yet.

1. **Release 0.9.1.** Run [the repository checks](README.md#run-the-evidence). Then follow [the release procedure](../explanation/how-it-works.md#publishing) and use this release for [the first watch by imprimatur](plan-a-real-host.md#2-it-watches). Prepare the local tag and review the build before pushing. The watch includes the release-day npm setup for `consequitur-sqlite`.
   - Tabularius was tried in a copy on 31 December 2026, against the packed code of this change. All 29 of [its history tests](https://codeberg.org/egildo/tabularius/src/branch/main/test/history_test.ts) passed, with its own rule `answered` and with `leave set=waiting from=of required=#true`.
   - Editions written with `answered` on 0.9.0 were reread with the new binding after every row, a later `no` and conflicting answers from two machines included. The bytes, the waiting list, the answers and the permission to send were the same. Repeat both trials only if the core or the base kit changes before the tag.
2. **Replace the rule `answered` in Tabularius** with that binding. This is work for [its own repository](https://codeberg.org/egildo/tabularius/src/branch/main/src/history.ts), once 0.9.1 is on npm.
   - The gist `yes` names one literal person already asked, with a note of how they replied. Keep those checks: a list or a reference would change what an answer means.
   - The new binding changes the schema's [fingerprint](../reference/schema.md#fingerprint). An edition records the schema's name and version and not its fingerprint, so the editions already written still open while Tabularius keeps version 1.
   - Tabularius calls `admit`, `stamp` and `expectations` itself and writes no `left` record. Its tests say nothing about the records.
3. Decide [which approval a failure answers](plan-a-real-host.md#before-the-worker-can-push) before allowing the worker to push a tag.
4. Cap the size of a request in the host. Many references to one large value can make a small line state a very large one. The engine limits depth.
5. Before another person opens a thread, decide [what personal data may stay on it](../how-to/be-the-authority.md#before-you-begin). Find out which histories people depend on before changing an existing reading again. [The exception made for 0.9](../explanation/decisions/references-are-read-one-way.md) was a one-off. Keep a second set of [frozen histories](known-faults.md#minor) from a released version.
6. Mend the remaining [known faults](known-faults.md), the moderate ones first. Give any change to existing behaviour its own compatibility assessment.
