# What is next

1. **Move `imprimatur` to `consequitur-sqlite`**, once both are on npm. Tried on a copy: its store becomes a file of sixty lines, and its tests pass once they read `thread` where they read `repository`.
2. **Watch a real release** with [the host](plan-a-real-host.md), including a restart and an independent restore. Keep publishing under human control during the trial.
3. **Decide which approval a failure answers** before letting the worker act. [The release case](../../cases/README.md#the-release) shows the problem. The suggestion is to keep a publication unique for each tag, and to bind the approval to the build and the failure to the attempt. It takes ordinary rules, so the engine does not change.
4. **Cap the size of a request in the host.** Many references to one large value are each replaced by the whole value, so a small line can state a very large one. The engine limits depth, not size.
5. **Before somebody else opens a thread**, decide how a later correction of the reading will treat it. Those of 0.9 [cost nothing](../explanation/decisions/references-are-read-one-way.md). The next one will. Whose data comes first on a thread also dates the work on personal data.
6. **Mend the [known faults](known-faults.md)**, the moderate ones first.
