# A review of 0.8

An adversarial review of the whole repository at commit `faa09d5`, on 23 December 2026, before 0.8.0 is published. Claude ran it and wrote this page, so «I» below is Claude. The list [before 0.8.0 is published](#before-080-is-published) has been fixed since, and Egildo decided on 24 December 2026 that consolidation is published with 0.8.0. Nothing else has been changed. Below, the page describes the code as it was reviewed. Every finding, with its place and its remedy, is in [the findings](review-0.8-findings.md). This page says which matter, what they mean together and what to do first.

**The core and its modules are in the right shape. The hash chain, the admission and the logic of conditions held under heavy attack. The weak place is what a reference means once its line is stored**: most of the wrong results come from there, or from a condition that is quietly true when a value is missing.

Two things should happen before the first real thread is opened, since a stored line cannot be changed later: correct how references are read, and say what may be written about people.

## How it was done

Reviewers each took one area, tried to break it and wrote programs to prove what they claimed. Two sceptics then tried to disprove each finding, and a second round took the areas the first had missed. Four more reviewers wrote on the shape of the project, each answered by a critic. In all 66 agents took part, on copies of the repository.

- **111 findings.** Both sceptics confirmed 57. The other 54 were narrowed, called a design choice by at least one sceptic, or in one case refuted by one. Where the sceptics lowered the weight, the lower one usually stands.
- **I ran 13 of them again myself**, on the shipped code: the five serious ones and eight others. I also ran the README's example, which came from the reviewers on the project's shape and is not among the 111. All behave as described. The rest stands on the reviewers' and sceptics' runs.
- **Two incidents.** Two sceptics deleted other agents' working copies in the temporary folder. The copies later looked whole, though a run in progress may have been disturbed. One reviewer asked the public npm registry for the published packages, and only read. The repository was unchanged at the end.

## What to fix first

**An approval rule can be walked round in the README's own example.** The first sentence says an editor needs two approvals. In the quickstart any user may set a goal, and a goal's outcome skips the `when` of its gist. So `user::mallory` sets a goal that waits for the submission and the draft is `ready` with no approval. Give `set_goal` to `system` and have `system::review` post the goal: I ran it, Mallory is refused and only Ana's and Bruno's approvals count. The rule behind it belongs in [the guide to writing a schema](../how-to/write-a-schema.md): what nobody may avoid goes in the `when` of a gist that goals cannot write.

**The advice for «at least» and «on or before» opens the guard when a value is missing.** `not more ($draft amount) 1000` refuses 5000 and admits a post with no amount. [The page on conditions](../reference/conditions.md#comparisons) recommends the form, and the editorial case uses it for its deadline.

**A reference the engine does not support inside a `line` check is accepted and never matches.** «Nobody votes twice» written with `$writer` in the check reads without a problem and stops nobody. KDL refuses it and JSON does not.

**One reference in a line hides the rest of that line.** A fill whose note refers to an unknown value states its own value in the handle, but the lines that wait for it never see it. The thread says it is settled with the hole still open.

**Consolidating two threads of one template silences the first one's goals.** Goals of the same name replace each other, and a template gives every thread the same names.

**A drill saved as JSON and restored decides the remaining conflicts by itself.** Unanswered becomes `null`, and `null` counts as an answer.

## What the findings say together

**A missing value is false, and `not` turns it into permission.** The advice on comparisons, the misspelt gist and the unsupported reference are one problem. The reading is closed-world, which is a sound choice, so the readers have to refuse what can never be true. They already do for most things.

**A reference has more than one meaning.** Admission, the first pass, the full reading, the conditions and one law each resolve it in their own way. Nine findings come from the differences. The remedy is a rule on one page that says what a reference reads and when, then one function that everybody calls. Patches one at a time would keep the differences alive.

**Silence is the worst result.** Most of the moderate findings are not wrong sums. They are goals that will never fire, holes that close without effect and warnings that never come. When the engine cannot act, it should say so in the reading.

**The documents are truthful, and they place warnings far from where they are needed.** Twelve findings are settled rules that a reader may not expect. Most need one sentence, beside the word it qualifies.

## The promise about stored threads

The [changelog](../../CHANGELOG.md) promises that a stored thread keeps its reading in every release. Several fixes break that for the threads they concern: one reference hiding a line, references nested in a check, equal lists under `is`, a goal line's other rules, a list inside `join`, goals already fired.

There are three ways. Leave the faults and document them. Mark each schema with the reading it was written for and keep both for ever. Or correct them now, in one release that names each change.

**I recommend correcting them now.** The one real host, imprimatur, has no thread in its usual place on this machine, and we know of no other. The histories of 0.3.2 stayed green with the main fix. The third way gets more expensive with every thread that is opened, and the second is work for readers nobody has met. This is the owner's decision, since it spends the promise once.

## The shape of the project

### The core and its modules

The line is in the right place. `value` and `set` belong in the core, because conditions read them, and so do goals and revokes. No registry is needed. An outside module with a handle, two rules and a law was written with public exports only, packed and used without trouble.

- **The written criterion is too loose.** «What every reader of a thread must agree on» also describes a rule. It should say: every reader of every thread, whatever its kit.
- **The ProseMirror precedent is exact, and can be stated as checked.** Its core holds the code of `text`, and the schema declares it. [The decision](../explanation/decisions/the-core-holds-what-every-reader-must-agree-on.md) still says «from memory».
- **The modules should take the core as a peer dependency.** As an ordinary dependency, a module can bring a second and older engine beside the host's, and nobody is told. This is cheap before the new names are published and awkward after.
- **No condition can read a handle a module adds.** A prototype took about thirty lines. It weakens KDL's error positions, and no case asks for it. Wait for one.

### Against the prior art

In established terms this is event sourcing with a reconciliation loop, on a hash chain, with one authority. The project already avoids what that field regrets. It does not rewrite old events, and it needs no snapshots, Merkle trees or merging of concurrent edits.

**Personal data is the gap.** The writer and the payload are inside the hash, so erasing one line makes the whole verification fail, and no later version can repair lines already written. The European Data Protection Board's guidelines on blockchains, 02/2025, ask for erasure to be possible by design. Applying them to a chain with one authority is an analogy, and I am not a lawyer. The remedy needs no change in the engine: a writer is an opaque id, names and free text stay in the host's store behind a random reference, and a payload contract refuses the rest. What remains is pseudonymous, not anonymous. [The authority guide](../how-to/be-the-authority.md) says nothing of this today.

**A tempting shortcut is unsafe.** When a review is stale only because the thread moved, a host may want to compare the consequences and resubmit. On the release case, a build redone between preview and approval leaves the consequences identical, and the approver has approved a build they never saw. The guide should warn against it.

**Renaming was refused.** `policy`, `handle`, `law`, `denunciation` and `gist` all differ from the usual English terms, or collide with them. Stored schemas and goals already hold some of the words. If outside readers stumble, the glossary can gain an «also known as» column.

### What could be removed

The boldest proposal was to stop writing record lines, which are 56 per cent of the lines in the scenarios, and with them the policy and the law `settles`. The critic refused it, and I agree. Records are the only thing on a thread that says what was concluded under the code of the day. They also give back every held value, even one a policy kept, which the authority guide says cannot be recovered. The guide should use them.

Two smaller cuts stand:

- **Ten exported names have no user outside their package**: `changes`, `keyOf` and `keyOfCheck` in render, and `expectations`, `holds`, `resolveCheck`, `guardsProblems`, `readGists`, `readLaws` and `payloadProblem` in the core. Remove nine now. Keep `expectations`, since the best fix for `matches-target` needs it. `changes` is taught in [the preview guide](../how-to/preview-a-draft.md), which would change with it.
- **Consolidation has no real user yet**, and two of the five serious findings are in it. It could wait for one. Publishing later is easy and taking back is not.

Publishing the modules as paths inside one package came up again and was refused again. It would save three first publications and lose the manifest that states what depends on what.

### Who should adopt it

It is a good choice for a low-volume case with one authority, where a person confirms a decision after seeing its exact consequences and somebody later has to show what was decided and what is still owed. Approvals and releases are the best examples.

It is a poor choice for rules that span several cases, such as stock or credit, for high volume and for records full of personal text. The README should say so in five lines and point to [the vision](../explanation/vision.md).

**The hash chain is not the strongest argument.** Databases offer it: SQL Server has ledger tables, and Amazon closed its ledger database in 2025. What a table does not give is a review bound to the commit and a list of the work still owed. The README should lead with those.

## What held

- **The hash.** 3,000 random payloads gave the same ids as an independent implementation. 1,668 values gave the same bytes in Node 20, 24 and 25, Chromium, Firefox and WebKit.
- **The menu and admission.** Over about 15,600 accepted drafts on random threads, the menu never hid what admission would take, apart from threads broken by the faulty opening.
- **Conditions.** 6,000 random conditions, with their traces, and 20,000 pairs of times agreed with separate arithmetic.
- **KDL.** 18,000 schemas survived the round trip, and 20,000 damaged texts never made the reader throw.
- **Two processes on one SQLite file**, killed twelve times in the middle of a write, lost and doubled nothing.
- **The move to 0.8.0.** imprimatur moved by changing two import lines and passed its 116 tests. No slowdown from 0.7.0 was found. Every exported name is documented and every link resolves.

## What was not covered

Real Safari and iOS, screen readers, Postgres, memory, threads of 10,000 lines or more, chains of three or more posts by several writers, how npm itself resolves mixed versions, and whether a new name can be published first by the workflow.

## What I suggest, in order

### Before 0.8.0 is published

1. Correct the README's example and the advice on comparisons, and state that a goal's outcome skips `when`.
2. Make `consequitur` a peer dependency of the five modules, and let the message «more than once» say that two copies may be installed. Tell outside authors to use a range such as `>=0.8.0 <1`.
3. Decide whether consolidation is published now. If it is, fix the restored drill and the old ids left by `stepsOf`, and warn about threads of one template.
4. Remove the nine exported names.
5. Write down the command for a first publication, `pnpm --filter <name> publish --access public`, and stop a plain `npm publish`, which would use up the version with a package nobody can install. Correct the plan: the new names come before the tag, not with it.
6. Extend the test that forbids a clock to the three new packages. The split in 0.8 left them out by mistake.
7. Say in the upgrade notes that a host must now record the base kit's version too, and correct the criterion for what is core.

### In the next breaking release

8. Decide on the promise about stored threads, then correct references in one piece.
9. Refuse what can never be true: an unsupported reference in a check, a gist the schema does not have, an opening nobody can write.
10. Correct the bound on settling, the key `__proto__` and the depth of nesting.
11. Report what is now silent: a replaced goal, a hole filled with a value that does not fit.

### Before the first real thread

12. Add the section on personal data, and the warning about resubmitting a stale review.
13. Correct the checkpoint in the guide and the example host, so that a rollback cannot be covered by the next post, and the worker that records a failure too early.
14. Have imprimatur write the schema's fingerprint and the versions of the core and the base kit in its opening line.

### When convenient

15. Run the tests on every push. Today they run on release tags only.
16. Add the missing tests, first those of the review. Its payload and its writer can be dropped from the comparison and all 1,130 tests still pass.
17. Rewrite [the next work](review-0.6.md), which opens with a job settled in 0.6.1.

## What only the owner can decide

- Is the promise about stored readings spent once, now?
- Is consolidation published with 0.8.0, or when somebody needs it? Decided: with 0.8.0.
- Should a goal that has already fired still be reported as lost? Decided on 25 December 2026: no.
- Should `keeps-set` read what the lines expect, so that a policy cannot switch it off? Decided the same day: yes.
- Is a direct `publish` by an editor, in the editorial case, an override? If so it could be a gist of its own, so that the record shows it. Decided the same day: yes, `publish_override`, with a reason.
- What does a consolidation do with two goals of one name? Decided the same day: the drill stops and asks.
- Who is the first person, other than the owner, whose data will be on a thread? The answer dates the work on personal data better than any argument here.
