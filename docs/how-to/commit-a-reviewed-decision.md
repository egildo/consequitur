# How to commit a reviewed decision

This guide gets you a host that commits a line only as the writer reviewed it, answers a request sent again with what the first one did, and holds the evidence that says why. It walks through one runnable example: an in-memory host for the editorial case, and cneri's final approval sent through it with something happening at each boundary.

The engine gives the review and checks it; the host keeps it, checks who sends it back, and writes the batch only where the engine judged it. This page is about the host's part. The engine's part is [the reviewed post](../reference/posting.md#the-reviewed-post).

## Before you begin

You need a clone of the repository and Node 22.18 or later, which runs TypeScript as it is. You have already read [How to be the authority of a thread](be-the-authority.md).

```sh
node packages/consequitur/examples/host.ts            # every run
node packages/consequitur/examples/host.ts race       # one run, by name
```

The example is [packages/consequitur/examples/host.ts](../../packages/consequitur/examples/host.ts). In your own code, import from the packages as the example does; its store is a variable, and yours is a database.

## Steps

1. **Preview, and give the writer a reference, not the review.** `dryRun` returns the review: the head it was made on, the lines the batch would write, the changes, the verdicts and the work newly owed. Show it, keep it on the server, and hand back an opaque reference. A writer who could send the review back could send another one.

   ```ts
   const run = await dryRun(seen(disk), draft, schema, now);
   if (run.refusal) return { refusal: run.refusal };
   const ref = `review-${++disk.made}`;
   disk.reviews.set(ref, { draft, review: run.review! });
   ```

   This example has one case, a fixed schema and no policy. For multiple cases bind the draft and review to the case, writer and governing revisions. Keep your own copy. A client may see the consequences but cannot supply the evidence the host trusts.

2. **On submit, authenticate the writer and check access to the case and prior answer.** Look up the request first as in step 6. Only a new request needs a live review. A successful commit consumes its reference. If neither answer nor review is available to this writer, report an unknown outcome.

   ```ts
   const kept = disk.reviews.get(ref);
   if (kept === undefined || kept.draft.writer !== writer) return { unknown: true };
   ```

3. **Post with the review and your clock now.** The engine judges the thread as it stands. A current refusal takes precedence. For example, a deadline that passed can cause `not-now`. Otherwise, a change to the [reviewed fields](../reference/posting.md#the-reviewed-post) gives `stale-review`. Preview again for a new reference and show the new consequences.

   Never resubmit automatically after comparing just the changes and work owed. A rebuild of the same tag can leave both lists unchanged while replacing the files a person inspected. Show the build from the reviewed revision and require a fresh decision if the head moved. See [two approvals of one tag](../project/review-after-0.8.md#which-approval-did-the-failure-answer).

   ```ts
   const read = seen(disk);
   const out = await post(read, kept.draft, schema, now, { reviewed: kept.review });
   if (out.refusal) return { refused: out.refusal.code, detail: out.refusal.detail };
   ```

4. **Show the batch all at once, and only on the head the post read.** A batch may add several lines. A prefix of the resulting chain can still verify. In a database, atomically condition the write of all of `out.added` and the new handles on the head that `read` saw. Where you cannot write several things at once, write the lines first and move the thread's head last, as git writes its objects before it moves the branch. Readers start from the head, so a line it does not reach does no harm.

   ```ts
   for (const line of out.added) disk.rows.set(line.id, line);
   if (disk.head !== head(read)) return { conflict: true };
   ```

   The check on the head is the conditional write, as HTTP's `If-Match` or a database's compare-and-set; make it and move the head in one step. If the head moved, publish nothing and ask for another review. If the handles, conf, code or policy can change independently, check their revisions in that same write. Decide explicitly whether a change of governing rules requires another review even when the displayed consequences agree.

5. **Record the answer to the request in the step that shows the batch.** The writer's client names each request, and sends again under the same name when no response comes. This is the idempotency key of payment services. Keep what the writer was told under the writer and that name, and under the thread when the host has more than one, together with the reference it was for. If the batch and the answer are written apart, a stop between the two loses one of them.

   ```ts
   const told = { committed: out.added.map((l) => l.gist), head: head(out.state)! };
   const answers = new Map(disk.answers).set(key, { ref, told });
   disk = { ...disk, head: head(out.state), handles: out.state.handles, checkpoint: sealOf(out.state), reviews, answers };
   ```

   Keep the name out of the lines. A line's id cannot stand in for it, since the same request stamped later has another id, and two requests may carry the same payload.

6. **Look for that answer first, and once more before saying no.** A request that committed gets its first answer back, with the head it left; where the thread is now is a separate fact. The same name with another reference is refused. Two copies sent at once both find nothing at first, and only one can commit, so the other looks again before it reports a conflict or a refusal.

   ```ts
   const before = answered();
   if (before !== undefined) return before;
   const outcome = await attempt();
   return 'committed' in outcome ? outcome : (answered() ?? outcome);
   ```

   This example remembers successes for retry. A refusal may be judged again. Keep refusals separately if you need to rehearse past decisions. Say how long you keep the answers. Once one has expired, the same request gets "unknown", and the writer reads the thread.

7. **Keep a checkpoint apart from the lines.** After each commit, keep the thread's first and last line ids where the store's writers cannot reach: another store, a witness, a note the writer keeps. Pass it to `verifyThread`, which then tells the revision you expect from a cut or rolled-back one.

   ```ts
   checkpoint = { first: inOrder(lines)[0].id, last: inOrder(lines).at(-1)!.id };
   const v = await verifyThread(lines, { schema, handles, checkpoint });
   ```

   The in-memory example models this separation by letting a change to the stored head leave the checkpoint untouched. On a real host, keep the witness outside the store's failure boundary. A stop before the new checkpoint is recorded leaves the preceding checkpoint valid only up to its own head.

## What the example prints

Each run stops at one boundary: 2 is between preview and submit, 3 between the engine's check and the host's write, 4 after the commit. The last four runs take one guarantee away.

<!-- host-example-output -->
```text
quiet: Nothing happens between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6
  why       the head is the one reviewed, the batch is the one shown, and the write landed on that head

gap: Boundary 2: aconti comments between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  between   aconti comments
  submit    refused, stale-review: What the line would do is no longer what the writer reviewed: show the review again.
  why       the head moved, so the approval is not what cneri reviewed: further evidence, a new review, is required
  preview   cneri sees approve, publish, value_set, value_set on head 35f5a66f
  submit    committed: approve, publish, value_set, value_set; head 467e258a

changes: Boundary 2: bgalli asks for changes between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  between   bgalli asks for changes
  submit    refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  why       a refusal of now wins over a stale review: the review is moot, the thread no longer takes an approval

race: Boundary 3: aconti's comment lands after the engine's check and before the host's write
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  between   aconti comments
  submit    conflict: the head moved, nothing appended
  why       the engine judged a head that is no longer the last; the conditional write refuses, and cneri must review again

stopped: Boundary 3: the host stops while it writes, after each write in turn, and cneri sends again
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  stop 0    a reader finds the thread as it was; unseen lines 0; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 1    a reader finds the thread as it was; unseen lines 1; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 2    a reader finds the thread as it was; unseen lines 2; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 3    a reader finds the thread as it was; unseen lines 3; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 4    a reader finds the thread as it was; unseen lines 4; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 5    a reader finds the whole approval; unseen lines 0; consistent true, revision unknown, projection agrees
  again     already committed: approve, publish, value_set, value_set; head e7bf91d6; the thread is now at e7bf91d6
  why       the lines are written first and the head moves last, so a reader finds the approval whole or not at all, and the request is judged again or answered

lost: Boundary 4: the response is lost after the commit, the host restarts, the thread goes on, and cneri sends again
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6 (cneri never hears)
  between   the host restarts; aconti comments
  again     already committed: approve, publish, value_set, value_set; head e7bf91d6; the thread is now at 4769fb49
  stored    approvals of v2 by cneri: 1
  why       the answer was kept in the same write as the lines, so it outlives the process and is given back as it was

copies: Boundary 4: two copies of one request arrive at once
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  one       committed: approve, publish, value_set, value_set; head e7bf91d6
  two       already committed: approve, publish, value_set, value_set; head e7bf91d6; the thread is now at e7bf91d6
  stored    approvals of v2 by cneri: 1
  why       neither found an answer at first; the conditional write let one commit, and the other looked again before saying no

reused: Boundary 4: the same request name is sent for another decision
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6
  preview   cneri sees comment on head e7bf91d6
  reused    refused, request-reused: The request "request-1" was for another review.
  why       the old answer would be about something else, and committing would leave one name for two decisions

same: The same decision is sent twice on purpose, each under its own name
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6
  second    refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  preview   cneri sees comment on head e7bf91d6
  submit    committed: comment; head cd15f3f9
  preview   cneri sees comment on head cd15f3f9
  submit    committed: comment; head db5760dc
  why       a new name is a new request, so the schema decides: it takes no second approval, and it takes the same comment twice

no-conditional-write: Without the conditional write: the race again, and the host stores the batch anyway
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  between   aconti comments, and the host's checkpoint records it
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6
  stored    comments on the thread: 0
  alone     consistent true, revision unknown, projection agrees
  checked   consistent true, revision differs (last-not-found), projection agrees
  why       the batch was written on the old head, over aconti's comment: the lines alone are consistent and say nothing; only a checkpoint taken after the comment shows it gone

no-head-last: Without moving the head last: each line is shown as it is written, and the host stops again
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  stop 0    a reader finds the thread as it was; unseen lines 0; consistent true, revision unknown, projection agrees
  again     committed: approve, publish, value_set, value_set; head f25e0d29
  stop 1    a reader finds part of it: approve; unseen lines 0; consistent true, revision unknown, projection differs
  again     refused, stale-review: What the line would do is no longer what the writer reviewed: show the review again.
  stop 2    a reader finds part of it: approve, publish; unseen lines 0; consistent true, revision unknown, projection differs
  again     refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  stop 3    a reader finds part of it: approve, publish, value_set; unseen lines 0; consistent true, revision unknown, projection differs
  again     refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  stop 4    a reader finds the whole approval; unseen lines 0; consistent true, revision unknown, projection differs
  again     refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  stop 5    a reader finds the whole approval; unseen lines 0; consistent true, revision unknown, projection agrees
  again     already committed: approve, publish, value_set, value_set; head e7bf91d6; the thread is now at e7bf91d6
  why       the lines are one chain at every stop, so alone they hide it; only the handles, left behind, show it, and from the first line on cneri is refused an approval that is already on the thread

no-record: Without the record of requests, or after it expires: the lost response again
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6 (cneri never hears)
  again     unknown: the host holds neither this request nor its review
  stored    approvals of v2 by cneri: 1
  why       the used reference still keeps a second approval out, but cneri cannot tell whether the first went through: unknown is not a refusal, and the thread must be read

no-checkpoint: Without a trusted checkpoint: the store is rolled back to before the approval
  preview   cneri sees approve, publish, value_set, value_set on head 7ca69825
  submit    committed: approve, publish, value_set, value_set; head e7bf91d6
  tamper    someone with access to the store puts back the lines and handles of before
  alone     consistent true, revision unknown, projection agrees
  checked   consistent true, revision differs (last-not-found), projection agrees
  older     consistent true, revision extends, projection agrees
  why       the lines show only that they agree with one another; whether they are the latest is unknown without a checkpoint kept apart, and an older one shows only that they extend it
```

## Check your own host

[checks.ts](../../packages/consequitur/examples/checks.ts) holds these promises as checks that any host can run on itself. A check acts as your clients do: it previews, submits, reads and sees the process restart. It asks nothing about how the host stores its lines or orders its work. The file is not in the package: copy it into your tests.

1. **Wrap your entry points in an `Authority`:** `preview`, `submit`, `read` and `restart`. Add `stopAfter` if your tests can make the host stop between two of its writes; without it, the two checks that stop the host say `not checked`.

2. **Give a `Fixture` from your domain:** a thread, a decision to review on it, a note the same writer may add before or after, someone else, two drafts that open the same case, and, if you have one, a draft that comes too late.

3. **Run the list.** `open` starts a new host on the thread it is given; each check uses its own.

   ```ts
   const done = await checkAuthority((start) => myHost(start), fixture);
   const failed = done.filter((c) => c.result === 'fails');
   ```

| Check | Promise |
| --- | --- |
| The batch on the thread is the one reviewed | publication |
| A review the thread has moved past writes nothing | publication |
| A review that time has overtaken writes nothing | publication |
| Of two decisions on one head, none that is accepted is lost | publication |
| Of two openings of one case, one is the thread | publication |
| Only the writer who reviewed may submit, or learn the outcome | publication |
| Stopped at any write, a reader finds the decision whole or not at all | publication |
| Stopped at any write, the request sent again is told the truth | retry |
| A response lost is given again, after a restart and with the thread gone on | retry |
| Two copies of one request get one answer | retry |
| A request name used for another decision is not accepted | retry |
| The same line under two names is two requests | retry |

Every authority needs the `publication` checks, or its thread is not coherent. The `retry` checks are for a host that tells its clients they may send again.

Two hosts built differently keep the whole list: the one on this page, which writes only when the head has not moved, and [serial-host.ts](../../packages/consequitur/examples/serial-host.ts), which takes one request at a time and replaces one document. [The test](../../packages/consequitur/test/authority.test.ts) also runs nine hosts broken on purpose, and each check is failed by at least one of them.

A pass is evidence, not proof. The checks that send two requests at once do it from one process, once: a host whose requests rarely overlap may pass by luck, so run them many times, and against two processes if you have them.

## What each guarantee rests on

| The host omits | What still holds | What is lost |
| --- | --- | --- |
| Nothing | The batch stored is the one the writer reviewed, on the head it was reviewed on; a cut or rollback is found against the checkpoint. | — |
| The reference (it sends the review to the client) | The engine still refuses a review that does not match. | Nothing stops a client from sending back a review it made itself, for a decision it was never shown. |
| The conditional write | The engine's check, at the instant it ran. | A line written in the gap is overwritten, and the lines alone stay consistent: nothing in them shows the loss. |
| The head moved last (each line shows as it is written) | The lines are one chain at every stop. | A reader can find part of a decision, and a writer who sends again is refused an approval that is already there. Only handles left behind show it. |
| The checkpoint | The lines agree with one another and with the handles. | Whether they are the latest: a rollback or a cut tail reads as a whole thread. An older checkpoint proves only the part up to it. |
| The record of requests | Nothing is written twice, since a reference is used once. | The writer cannot tell whether a request whose response was lost went through. |
| The second look | Nothing is written twice. | Of two copies sent at once, one is told of a conflict with itself. |

## See also

- [Posting](../reference/posting.md#the-reviewed-post): the reviewed post and `stale-review`.
- [The thread](../reference/thread.md#verifythread): `verifyThread`, its claims and its findings.
- [How to be the authority of a thread](be-the-authority.md): the writer, the clock, the store.
