# How to commit a reviewed decision

This guide gets you a host that commits a line only as the writer reviewed it, and the evidence that says why it did or did not. It walks through one runnable example: an in-memory host for the editorial case, and cneri's final approval sent through it with something happening at each boundary.

The engine gives the review and checks it; the host keeps it, checks who sends it back, and writes the batch only where the engine judged it. This page is about the host's part. The engine's part is [the reviewed post](../reference/posting.md#the-reviewed-post).

## Before you begin

You need a clone of the repository and Node 22.18 or later, which runs TypeScript as it is. You have already read [How to be the authority of a thread](be-the-authority.md).

```sh
node packages/consequitur/examples/host.ts            # every run
node packages/consequitur/examples/host.ts race       # one run, by name
```

The example is [packages/consequitur/examples/host.ts](../../packages/consequitur/examples/host.ts). In your own code, import from `consequitur` as the example does; its store is a variable, and yours is a database.

## Steps

1. **Preview, and give the writer a reference, not the review.** `dryRun` returns the review: the head it was made on, the lines the batch would write, the changes, the verdicts and the work newly owed. Show it, keep it on the server, and hand back an opaque reference. A writer who could send the review back could send another one.

   ```ts
   const run = await dryRun(stored, draft, schema, now);
   const ref = `review-${++made}`;
   reviews.set(ref, { draft, review: run.review! });
   ```

2. **On submit, find the review for the writer you authenticated now.** A reference sent by someone else, or sent twice, names no review.

   ```ts
   const kept = reviews.get(ref);
   if (kept === undefined || kept.draft.writer !== writer) return { unknownReview: true };
   ```

3. **Post with the review and your clock now.** The engine judges the thread as it stands. A refusal of now wins: a deadline passed or a changed status refuses with its own code. Otherwise, if the batch differs from the review in any way, the post refuses with `stale-review` and the review as it stands: show it, and ask again.

   ```ts
   const read = stored;
   const out = await post(read, kept.draft, schema, now, { reviewed: kept.review });
   if (out.refusal) return { refused: out.refusal.code, detail: out.refusal.detail };
   ```

4. **Write the batch only on the head the post read.** This is the conditional write, as HTTP's `If-Match` or a database's compare-and-set: in one transaction, check that the thread's last line is still the one `read` ended with, then append every line of `out.added` and the new handles. If the head moved, append nothing; the writer reviews again.

   ```ts
   if (head(stored) !== head(read)) return { conflict: true };
   commit(out.state);
   reviews.delete(ref);
   ```

5. **Keep a checkpoint apart from the lines.** After each commit, keep the thread's first and last line ids where the store's writers cannot reach: another store, a witness, a note the writer keeps. Pass it to `verifyThread`, which then tells the revision you expect from a cut or rolled-back one.

   ```ts
   checkpoint = { first: inOrder(lines)[0].id, last: inOrder(lines).at(-1)!.id };
   const v = await verifyThread(lines, { schema, handles, checkpoint });
   ```

6. **Keep your own record of commands.** If the response is lost after the commit, the writer sends the same reference again and finds it gone. Telling them it was already committed is for the host to keep, by command id; the engine has no store.

## What the example prints

Each run stops at one boundary: 2 is between preview and submit, 3 between the engine's check and the host's write, 4 after the commit. The last two runs take one guarantee away.

<!-- host-example-output -->
```text
quiet: Nothing happens between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  submit    committed: approve, publish, value_set, value_set
  why       the head is the one reviewed, the batch is the one shown, and the write landed on that head

gap: Boundary 2: aconti comments between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  between   aconti comments
  submit    refused, stale-review: What the line would do is no longer what the writer reviewed: show the review again.
  why       the head moved, so the approval is not what cneri reviewed: further evidence, a new review, is required
  preview   cneri sees approve, publish, value_set, value_set on head 4e2f6817
  submit    committed: approve, publish, value_set, value_set

changes: Boundary 2: bgalli asks for changes between preview and submit
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  between   bgalli asks for changes
  submit    refused, not-now: The gist "approve" may not be written by "user::cneri" on the thread as it stands.
  why       a refusal of now wins over a stale review: the review is moot, the thread no longer takes an approval

race: Boundary 3: aconti's comment lands after the engine's check and before the host's write
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  between   aconti comments
  submit    conflict: the head moved, nothing appended
  why       the engine judged a head that is no longer the last; the conditional write refuses, and cneri must review again

lost: Boundary 4: the response is lost after the commit, and cneri sends again
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  submit    committed: approve, publish, value_set, value_set
  again     unknown review: the reference is gone
  why       a reference is used once, so the second send writes nothing; telling cneri it was already committed is for the host to keep

no-conditional-write: Without the conditional write: the race again, and the host stores the batch anyway
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  between   aconti comments, and the host's checkpoint records it
  submit    committed: approve, publish, value_set, value_set
  stored    comments on the thread: 0
  alone     consistent true, revision unknown, projection agrees
  checked   consistent true, revision differs (last-not-found), projection agrees
  why       the batch was written on the old head, over aconti's comment: the lines alone are consistent and say nothing; only a checkpoint taken after the comment shows it gone

no-checkpoint: Without a trusted checkpoint: the store is rolled back to before the approval
  preview   cneri sees approve, publish, value_set, value_set on head 58b029d0
  submit    committed: approve, publish, value_set, value_set
  tamper    someone with access to the store puts back the lines and handles of before
  alone     consistent true, revision unknown, projection agrees
  checked   consistent true, revision differs (last-not-found), projection agrees
  older     consistent true, revision extends, projection agrees
  why       the lines show only that they agree with one another; whether they are the latest is unknown without a checkpoint kept apart, and an older one shows only that they extend it
```

## What each guarantee rests on

| The host omits | What still holds | What is lost |
| --- | --- | --- |
| Nothing | The batch stored is the one the writer reviewed, on the head it was reviewed on; a cut or rollback is found against the checkpoint. | — |
| The reference (it sends the review to the client) | The engine still refuses a review that does not match. | Nothing stops a client from sending back a review it made itself, for a decision it was never shown. |
| The conditional write | The engine's check, at the instant it ran. | A line written in the gap is overwritten, and the lines alone stay consistent: nothing in them shows the loss. |
| The checkpoint | The lines agree with one another and with the handles. | Whether they are the latest: a rollback or a cut tail reads as a whole thread. An older checkpoint proves only the part up to it. |
| The record of commands | Nothing is written twice. | The writer cannot tell a lost commit from a refused one. |

## See also

- [Posting](../reference/posting.md#the-reviewed-post): the reviewed post and `stale-review`.
- [The thread](../reference/thread.md#verifythread): `verifyThread`, its claims and its findings.
- [How to be the authority of a thread](be-the-authority.md): the writer, the clock, the store.
