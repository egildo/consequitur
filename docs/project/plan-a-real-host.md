# Plan: a real host

Status: approved on 23 December 2026. Step 1 is built and the tool for step 2 is ready: it waits for a real release to watch. It takes up «A real host», which the assessment after 0.6 listed as evidence still missing.

The tests pass and a person says go. A tag is pushed and a workflow publishes the packages to npm, three when the plan began and seven since 0.9.0. The go is said in a conversation. Nothing ties it to the build that was tested. If the work stops between the tag and npm, whoever comes next must work out what happened.

consequitur has a [case for exactly this](../../cases/release-2/schema.kdl). When the plan began, the example hosts kept their threads in memory and played against a pretend registry. **This plan puts the releases of our own packages on real threads: a real database, a process that can really die, and the real npm.**

## Which host

| Candidate | What it would prove | Verdict |
|---|---|---|
| **The releases of our own packages** | Storage, restarts, work in the outside world, old threads read by newer versions | **This one.** The case exists, releases are frequent and a mistake is visible |
| A web application with several users | Also sign-in and many writers at once | Later. None of ours is ready to take it, and building one to prove a library proves little |
| The playground, with its threads saved | Storage in a browser | No. Nobody depends on its data |

**What this host will not prove.** Everything runs on one Mac under one account, so the writer's name is a claim: a program can call itself anyone. It also has one approver, so it says little about people competing for the same thread.

## What it is

A small command-line tool in a repository of its own. It installs `consequitur` from npm, as a stranger would. A folder in this repository would read the source directly and hide what a stranger meets.

**Name: `imprimatur`**, «let it be printed», the licence a censor gave to one exact text before it went to press. It is a Latin verb, like consequitur, and it says what the tool is for. `colophon` names the note at the end of a book, which is only the record. `tabularium` is taken by the writer in the case. The name is in use on npm, which matters only if the tool is ever published. It need not be.

| Command | What it does | Writes as |
|---|---|---|
| `open` | Starts the thread of a repository and names its approvers | `user::…` |
| `build` | Runs the repository's own checks on a tag and packs it. Records the tag, the commit and a hash for each package | `system::git`, `system::mac` |
| `approve` | Shows what the approval sets off, then records it if the thread has not moved | `user::…` |
| `work` | Reads what is owed, asks npm, acts and records the answer | `system::tabularium` |
| `status` | Says what is published, what is owed and what a person must look at. Writes nothing | |

- **One thread for each repository**, across its releases. Packages that share a version share the thread, and `built` holds one hash for each.
- **The schema** began as version 2 of the release case, copied into the tool. It is now version 3, for one finding: [an approval could not be taken back](#what-the-build-found). The case itself is unchanged until the new version has proved itself on real releases.
- **The past stays out.** A thread starts at the next release. Approvals written afterwards for old releases would be claims about a day nobody recorded.

### Where it keeps things

- **One SQLite file**, through the `node:sqlite` module that comes with Node, so there is no dependency to add. The lines, the handles and the answer to the request go in one transaction, written only if the last line is still the one the post read.
- **Reviews are in the file too**, so an approval can be shown by one process and confirmed by another.
- **A second copy elsewhere.** The lines and the [seal](../reference/glossary.md) go to a private git repository after every line written, and it is pushed after each release. The seal is what shows that the file was cut or rolled back, so a thread is checked before it is copied: otherwise a file rolled back would overwrite the only evidence of it.
- **What reads a thread:** the version of `consequitur` and the schema's fingerprint, [kept with it](../how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read).

### What npm can answer

The [example worker](../../packages/consequitur/examples/release-worker.ts) knows four answers. The real world adds a fifth, because publishing takes minutes and moves the packages one at a time.

| npm says | The tag on the forge | The worker |
|---|---|---|
| None of them is there | Not pushed | Pushes the tag: this is the work |
| Not all of them are there | Pushed, a run is going | Records nothing and looks again later |
| Not all of them are there | Pushed, every run has failed | Records `publish_failed`. Running the workflow again is safe, since it publishes only what is missing |
| Not all of them are there | Pushed, a run has succeeded | Records nothing and looks again later: npm takes minutes to show what it accepted |
| All there, as approved | Pushed | Records `published` |
| Something else under that version | Any | Records nothing and tells a person |
| No answer | Any | Records nothing and looks again later |

**Compare the unpacked archive, not the file npm serves.** The same tag packed on a Mac and on the workflow's Linux gives the same archive, byte for byte, in two different compressions. npm's own `shasum` covers the compressed file, so it would call every release somebody else's.

**A tag on the forge must point at the commit that was built.** The worker checks before it pushes and before it records.

## In what order

Each step is useful alone, and the next starts only if the one before it holds.

### 1. The store

The SQLite host and nothing else, with the [twelve checks](../how-to/commit-a-reviewed-decision.md#check-your-own-host) as its first test.

- [x] All of them hold, except the one about a review that time overtakes, which this schema cannot raise, with two processes on one file, each stop being a real `SIGKILL`, on Node 24 and on the current Node.
- [x] A host without the transaction and one without the check on the last line both fail, so the test can fail.
- [x] A thread whose file is replaced by an older copy is found out by its seal.

### 2. It watches

The next release of consequitur goes out exactly as today, and `imprimatur` records it. It pushes nothing, so it cannot do harm.

- [ ] The thread says what npm says, with no line written by hand.
- [ ] `work` is killed after npm has the packages and before it records them. The next run records them once.
- [ ] What the thread could not say, or said awkwardly, is written down.

### 3. It acts

`approve` replaces the go, and `work` pushes the tag. The workflow that publishes does not change.

- [ ] A build that nobody approved is not pushed, and neither is one rebuilt after the approval.
- [ ] `work` is killed after the push. The next run does not record a failure while the workflow is still going.
- [ ] A second repository uses it, one that is published by hand. There the tool pushes nothing and only records what npm has.

### 4. It lasts

This is the evidence no test gives, so it needs releases and not code.

- [ ] Three real releases across two repositories, at least one of which failed or was interrupted.
- [ ] A newer `consequitur` reads the threads an older one wrote, with the same ids and the same reading.
- [ ] The threads are restored on an empty machine from the second copy, and they verify.

**When to stop.** If after three releases the thread has told us nothing that npm and git did not, say so here and go back to the drill. That is a result too: it says which kind of work the library is not for.

## What comes back to the library

The store has come back as a package, [`consequitur-sqlite`](../reference/sqlite.md): most of it had nothing to do with releases, and almost any host on Node needs it. `imprimatur` moves to it after the release that brings it out. What the host finds goes to [the next work](next.md), and each fix takes its version number from [what it changes](../../CHANGELOG.md#what-a-version-number-says). Two more things are expected:

- A passage in [the authority's guide](../how-to/be-the-authority.md) on keeping a thread in a database, taken from code that runs.
- Either proof that version 2 of the release case is enough, or the smallest example of what it cannot say.

## Decided

On 23 December 2026:

- **The host is the releases of our own packages.**
- **The approval is a claim at first.** The tool says so in its README and in `status`. Real proof needs a gesture that only the person can make, such as a signature with a key that waits for a touch. It becomes necessary when a second person approves, or when an agent may run `approve` unattended.
- **It has its own repository, called `imprimatur`.** Weighed again on 25 December and kept: it is for any package that is released, and what approves releases stands outside what it approves. If it only ever watches consequitur, it can come in beside the playground, pinned to a published version.

## What the build found

- **An approval could not be taken back.** In version 2 of the release case, a tag that is approved and never published stops every later approval. A repository published by hand could not even record a failure to get past it. No scenario of the case shows this. The library could already say it, so version 3 of the tool's schema has a gist `withdrawn` that revokes the approval in force: open to any approver, with a reason, until the tag is published. Before it takes one, the tool asks npm, the forge and GitHub whether the packages are out or on their way. It was added on 23 December, before any real thread existed, because a thread stays under the schema it was opened with.
- **A withdrawal gives back the approval before it.** If an earlier tag was approved and failed, its approval stands again and is owed an answer. That is what revoking means, and a person has to be told.
- **`publish_failed` is admitted any number of times, even after `published`.** The tool holds itself to one for each approval.
- **A second approval of the same tag can leave both `changes` and `owed` empty.** The review includes the new approval in `actions`, but the tag alone cannot identify the build. A host that shows only the review hides what matters, so the tool shows the build too. See [the release case](../../cases/README.md#the-release).
- **The host needs to check a thread before copying it** and keep the copy up to date after each committed batch. See [the checkpoint guidance](../how-to/be-the-authority.md#steps).
- **`consequitur` does not export its version**, though the guide tells a host to keep it with each thread. The store asks the host for a name of the code, which can include the kit's.
- **A preview gives a review even when a law will refuse the post.** A host has to look at `verdicts` as well.

## What was tried

On 23 December, in throwaway scripts against 0.7.0. Nothing was written to npm or to a forge.

- **The twelve checks on SQLite**, with two processes sharing one file: eight rounds, four on Node 24.7 and four on 25.6, with 128 processes killed in the middle of a request. All held. Without the transaction, both checks that stop the host failed. Without the check on the last line, both checks that race two decisions failed.
- **Two processes opening the file at once** locked each other out. A test with one process would not have shown it. Setting the waiting time first seemed to cure it, and the build found it was not enough: with SQLite's write-ahead log, four processes on a new file still failed 12 times in 160. Without that log they never did, in 400.
- **The same archive twice.** The six packages of 0.6.1 and 0.7.0, packed on a Mac from their tags, match npm's once unpacked and differ before.
- **The release case against the real npm**, read only: both releases were found as approved, a version that does not exist was absent and the hashes of another build were told apart.

`node:sqlite` still prints a warning that it is experimental, on Node 24.7 and on 25.6.

**Not tried:** pushing a tag from the tool, reading the state of a workflow run, npm answering for only some of the packages, a power cut rather than a killed process and any kind of signature.

## Left out

- **A server, a page or notifications.** `status` is enough for one person.
- **Publishing from the tool itself.** The workflow holds the right to publish and keeps it.
- **Retractions.** The case has them, but taking a package off npm is rare and mostly forbidden. `retracted` waits for a real one.
- **Sign-in and many writers at once.** They need a host with several people.
