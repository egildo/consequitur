# How to be the authority of a thread

This guide gets you the host's side of a thread: you state who writes, post lines with your own clock, store what is added, read a refusal, check a stored thread, and answer the lines the thread expects of you. It also says what the thread proves by itself, and what rests on you.

The host is the [authority](../reference/glossary.md): the engine trusts the writer, the instant and the nonce you give it, and reads no clock and no database of its own.

## Before you begin

You need a schema that reads without a problem (see [How to write a schema](write-a-schema.md)), here as `schema`, and somewhere to keep lines. `store` below stands for yours. On Node 22.13 or later, [`consequitur-sqlite`](../reference/sqlite.md) does step 5 for you, with the review, the conditional write and the answers of [a reviewed decision](commit-a-reviewed-decision.md). For step 7 it has `verify` and `copy`, which you call yourself.

**Decide what can stay on the thread before the first post.** The writer and payload are covered by the line id. Revocation leaves the original bytes in every copy. Use opaque writer ids, keep names and private text in a store where you can correct or delete them, and put a random reference on the line. Use [payload contracts](../reference/schema.md#payload-contracts) to limit what can enter. Consider reviews, rejected requests and backups too. A person may still be identifiable from the remaining facts.

## Steps

1. **State the writer from the identity you authenticated.** A writer is `KIN::ID`. Build it on the server from the session, never from the request body, since the engine cannot tell who is really speaking. The kin must be one the gist lists.

   ```ts
   import type { LineDraft, Writer } from 'consequitur';

   const writer: Writer = `user::${session.userId}`;
   const draft: LineDraft = { gist: 'approve', writer, payload: {} };
   ```

   A draft of kin `goal` or of a record gist is never admitted: the engine writes those.

2. **Load the thread.** The state is the lines and the handles: your own copy of the record that the thread governs. Use `emptyState(schema)` only when the case is known to be new. A missing history for an existing case needs investigation. Before evaluating a draft, check the loaded revision and its governing inputs as described in step 7. A value the case does not have is a missing key, not `null`: a `NULL` column read as `null` differs from what the thread expects.

   ```ts
   import { emptyState, type ThreadState } from 'consequitur';

   const state: ThreadState = isNewCase ? emptyState(schema) : await store.loadExisting(threadId);
   ```

3. **Post with your clock.** `now` is an argument of every call; give the same instant to everything you do for one request. An invalid `now` is your mistake, not a refusal: `post` throws a `RangeError`. End it with `Z` or an offset, since without one it names another instant on each machine. Refuse a request over a size of your own before you post it: the engine limits how deep a payload is and not how large, and many references to one large value are each replaced by the whole of it.

   ```ts
   import { post } from 'consequitur';

   const result = await post(state, draft, schema, new Date().toISOString(), { policy });
   ```

4. **Read the refusal.** A refusal leaves the state as it was and adds nothing. `code` is for your program, `detail` is an English sentence for a developer. Tell the person in your own words.

   ```ts
   if (result.refusal) {
     const { code, detail, verdicts } = result.refusal;
     // code: 'not-now', detail: 'The gist "approve" may not be written by "user::zzz" on the thread as it stands.'
     return reply(code, detail);
   }
   ```

   The codes are in [one table](../reference/posting.md#refusal-codes). Two come from the [laws](../reference/glossary.md). `law` is a `refuse` verdict: the line would leave the thread in a state the schema forbids, and `verdicts` says which law and why. For `unconfirmed`, preview the draft with `dryRun`, show its consequences and keep the review. On confirmation, [submit with `reviewed`](commit-a-reviewed-decision.md). A changed decision needs a new review. Use `confirmed: true` only if you bind consent to the decision yourself.

5. **Store what was added, then keep the new state.** `result.added` is the draft's line and every line reconciliation wrote after it, in order. Store them all or none, and the new handles with them, in one transaction. `diff` says what changed in the handles, for you to apply to your own copy.

   ```ts
   import { diff } from 'consequitur';

   const changes = diff(state.handles, result.state.handles, schema.kit);
   // [{ kind: 'value', key: 'status', before: 'open', after: 'closed' }, …]
   const basis = result.added[0].previous;
   // This host checks the basis and the input revision in the same write.
   const saved = await store.appendIfCurrent(threadId, basis, inputRevision, result.added, changes);
   if (!saved) return reply('conflict', 'Reload the case and review again.');
   ```

   Run one post at a time for each thread, or write only if the thread's last line is still `result.added[0].previous`, which is `null` for an opening. A second post made against the same state would write a line with the same `previous`, and `inOrder` refuses a thread that forks.

   Here `inputRevision` identifies the other inputs you loaded in step 2. A line id covers only the lines. The post was also judged on the handles, the schema with its kit and contracts, and the policy. If anything but a post can change them while one is running, give them a version and check it in the same step.

6. **Use a policy for what you do not enforce.** The [policy](../reference/glossary.md) is your configuration, outside the thread: it lists denunciations the authority leaves unanswered. Read it once against the schema, and pass it to every `post` and `dryRun`.

   ```ts
   import { readPolicy } from 'consequitur';

   const { policy, problems } = readPolicy(JSON.parse(policyText), schema);
   if (problems.length > 0) throw new Error(problems.join('\n'));
   ```

   A policy with a problem reads as the empty policy. Stop on any problem before posting. The entries are on the [posting](../reference/posting.md#the-policy) page.

7. **Verify a stored thread, against a checkpoint you keep apart.** Check the stored history against the previous checkpoint before allowing a new write. Otherwise the next successful post could cover up a rollback. After each commit, keep the thread's first and last line ids somewhere the store's writers cannot reach. When you load lines from a place you do not control, or on a schedule, hand them to `verifyThread` with that checkpoint, the schema and the handles.

   ```ts
   import { inOrder, verifyThread, type Seal } from 'consequitur';

   // after step 5: kept apart from the store
   const committed = inOrder(result.state.lines);
   const checkpoint: Seal = { first: committed[0].id, last: committed.at(-1)!.id };

   // later
   const { lines, handles } = await store.load(threadId);
   const { claims, findings, owed } = await verifyThread(lines, { checkpoint, schema, handles, policy });
   // claims: { consistent: true, revision: 'matches', declaration: 'agrees', projection: 'agrees' }
   ```

   For the exact stored revision require `consistent`, `revision: 'matches'`, `declaration: 'agrees'` and `projection: 'agrees'`. A result of `extends` leaves the newer tail unwitnessed. This matters if publication succeeded and the checkpoint write failed. Recover the committed head from independent evidence before advancing the checkpoint. An empty list of findings alone is insufficient. `owed` lists outstanding work when the projection was checked. The claims and findings are on the [thread](../reference/thread.md#verifythread) page. `verify` and `inOrder` still check one line and the order.

## What the thread proves, and what you do

The hashes prove less than they seem to. Three claims are different, and each rests on something else.

| Claim | Rests on | Without it |
| --- | --- | --- |
| **Internal consistency**: every line is its hash, and the lines are one chain. | The lines alone. `verifyThread` says `consistent`. | — |
| **Independently witnessed history**: these are the lines of the revision you expect, or a later one. | A checkpoint kept where the store's writers cannot reach: another store, a witness, a note the writer keeps. `verifyThread` says `matches` or `extends`. | A thread cut short, rolled back or rewritten whole is still consistent. `revision` is `unknown`. |
| **Host-enforced authorization**: the writer is who they say, the instant is now, and the batch stored is the one judged. | You: the writer from the authenticated session, your clock, one post at a time per thread, a write conditional on the head the post read. | The engine admits whatever writer and instant you pass, and judges the head you gave it, not the one you write on. |

A seal stored beside the only copy of the lines fails with them. An older checkpoint proves the lines up to it; the tail after it is unproven. [How to commit a reviewed decision](commit-a-reviewed-decision.md) runs each case, and shows what is lost without the conditional write or the checkpoint.

## When the handles fall behind the lines

Check the revision of the handles before using them. A lagging handle can make the next post write a second record of a change already recorded. A projection difference can also mean you used the wrong kit. Check the history and its interpretation before repairing anything.

For the base kit with no policy exceptions, rebuild the handles from the verified lines without writing records.

```ts
import { consequitur, emptyState, reconcile, type EventLine, type Handles } from 'consequitur';

function rebuilt(lines: EventLine[]): Handles {
  const { handles } = emptyState(schema);
  const reading = consequitur(lines, handles, schema);
  const denunciations = reading.denunciations.filter((d) => d.sort === 'handle');
  return reconcile({ ...reading, denunciations }, handles, schema).handles;
}
```

| To rebuild | You need | Because |
| --- | --- | --- |
| What the thread governs | The lines, checked against a checkpoint, and the schema and kit that read them | The handles follow from them. |
| What your policy leaves | Your own copy of those values | The helper computes what the lines expect. The host can hold a different value. |
| Who sent which request, and the reviews not yet submitted | Your own record of them | They were never on the thread. |

**A conditional policy can hide the difference.** The [SIBAR policy](../../cases/sibar-activity/policy.json) leaves assignees alone while the held status is closed. Create with Ana assigned, close, then have Ana quit. The lines expect an empty set. The host still holds Ana. Both sets pass the projection check under this policy. Starting with empty handles also loses the status that the policy tests.

Restore the independently held values from the same revision, including values the policy reads. Check the result with `verifyThread` and the original policy before publishing it conditionally on that revision. If those values are lost, report the gap. A passing projection check cannot recover them.

## What to keep so that an old thread can be read

The lines say what was written, and the declaration names the schema. No line says which code read it. Keep these together, and bind them to the revision they are about by its first and last line ids:

| Keep | It identifies |
| --- | --- |
| The first and last line ids: the checkpoint of step 7 | The history |
| The schema as JSON, and its [`fingerprint`](../reference/schema.md#fingerprint) | The conf |
| A name of yours for the code that read it, a release tag for example, and that code | The interpretation: the version of `consequitur` and of each module you use, the [kit](../reference/schema.md#the-kit) with its kinds in their order, the [contracts](../reference/schema.md#payload-contracts) attached to the schema, and everything these import |

The contracts count. They are in neither the schema's JSON nor the kit, and a stricter one refuses today what was admitted then.

That is enough to derive expectations. To reproduce the **comparison**, keep the handles at that revision and the policy used to count it settled. To **make a decision again**, retain the starting head, those inputs, the draft, the instant, and any confirmation or review. For an opening keep the nonce and any `from`. Keep the answer, including refusals, and the ordered ids added by each success. Those ids tell a later reader where each batch ended.

**Keep outside facts on the thread, not in the code.** A rule that counts working days from a calendar of its own gives another date once the calendar is corrected. Two things can be stated instead, and they are not the same:

| The line states | A later reader can |
| --- | --- |
| The days that did not count | Do the sum again, and check it |
| The date that came of it | Read what you asserted, and not check it |

When the code changes, there are three things to do with an old thread, all in [How to change a kit that old threads were written under](change-a-kit.md):

- **Read** it with the code that wrote it. This is always right, and is why you keep that code.
- **Rehearse** its requests under the new code, on a thread apart, to see what would have been different. Send the drafts you were sent, not the lines the engine wrote.
- **Succeed** it with a new thread that names it, when your domain allows the proceeding to go on under new rules.

If the name of the code was lost, say that the original interpretation is unknown. The same holds for a thread exported as lines alone. A schema name and version that match do not fill the gap.

## What you may claim

Claim only what you can show. The first three are needed for the thread to be one coherent history; the others are promises you may make or not.

| Claim | Needed | Show it with |
| --- | --- | --- |
| A reader finds a decision whole or not at all, and no accepted decision is lost | Yes | The `publication` checks, on [your own host](commit-a-reviewed-decision.md#check-your-own-host) |
| A case has one opening | Yes | The same checks |
| The handles agree with the lines | Yes | `projection: 'agrees'` before each post, or both written in one transaction |
| These are the lines of the revision expected | No | `verifyThread` with a checkpoint kept apart |
| This is how the thread was read at the time | No | The name of the code that read it, kept with the checkpoint, and [that code](#what-to-keep-so-that-an-old-thread-can-be-read) |
| A request sent again gets its first answer | No | The `retry` checks, and how long you keep the answers |
| The work a line stands for was done | No | What the world answers, [asked by name](#answer-the-lines-the-thread-expects-of-you) |

## Give a nonce when two runs must agree

Leave the nonce out for a real thread: `post` draws one for the first line, so two threads opened with the same draft at the same instant stay two threads. Give one yourself when two runs must give the same ids, with `{ nonce }`:

- for a [dry run](../reference/glossary.md) and the post that follows it on an empty thread;
- for a test or a replay.

The nonce is part of the [declaration](../reference/thread.md#the-declaration).

```ts
const nonce = crypto.randomUUID().replaceAll('-', ''); // any string; 32 hex characters here
const preview = await dryRun(emptyState(schema), draft, schema, now, { nonce });
const sent = await post(emptyState(schema), draft, schema, now, { nonce });
// preview.added and sent.added hold the same ids
```

## Answer the lines the thread expects of you

A gist whose schema has an [`expect`](../reference/schema.md#expected-lines) is expected from a kin while its condition holds, and the reading denounces it with that kin. The engine never writes it, and the thread stays settled. When the kin is one of yours, a worker of yours does the work in the world and posts the line.

1. **Find the threads that expect something of your kin.** After each post, look at `result.reading.denunciations`; when one names your kin, put the thread on your worker's queue. A sweep over the threads still open finds the rest, after a restart for example.

2. **Read what is expected.** Read the thread again: the queue says where to look, the reading says what is due now.

   ```ts
   import { consequitur, type Denunciation } from 'consequitur';

   type Expected = Extract<Denunciation, { kin: string }>;

   const { lines, handles } = await store.load(threadId);
   const reading = consequitur(lines, handles, schema);
   const mine = reading.denunciations.filter((d): d is Expected => 'kin' in d && d.kin === 'system');
   // [{ sort: 'line', gist: 'published', kin: 'system' }]
   ```

   The denunciation names the gist. Take what the work needs from `reading.expected` and the lines in force at that revision. In the release case, identify the build the approver saw, even if a newer build now has the same tag. Recheck outstanding work after each commit and on restart. [A new approval](../../cases/README.md#the-release) can replace the old one while `review.owed` stays empty.

3. **Ask the world before you do the work, and again before you write what came of it.** The worker may stop after the work and before the line is posted. While the condition holds, the next reading still asks for the gist. It cannot say whether the work was done. So name the work by what it acts on, a tag and what was built for a publication, and make it safe to repeat under that name: two workers can both find it undone, and the conditional write protects the thread and not the world. Ask for it by its name where it is done:

   | The world answers | So | The worker |
   | --- | --- | --- |
   | It is not there | The work is owed | does it, then asks again |
   | It is there, as approved | The work is done | posts the line, and does nothing else |
   | Something else is there | It is not this work | posts nothing, and tells a person |
   | Nothing: no answer | Nobody knows | posts nothing, and tells a person or tries later |

   Treat absence as conclusive only when the outside service guarantees it. A registry can take time to show a package it has accepted. After a timeout, wait for a definitive answer or ask a person. Repeat work with an unknown outcome only if doing it twice does no harm.

4. **Post the line, as your kin, through steps 3 to 5 above.** Give it the writer of your kin that does the work, `system::tabularium` for example, and store what the post adds. The line is admitted as any line is, so its gist's `when` must hold: on refusal, reload the thread and check whether the same work is still expected. The approval may have changed. If the obligation persists, check the writer, payload and schema before retrying.

5. **Post a failure, if the schema has a gist for it** and the world refused the work. An error with no answer, or a tag not shown yet, is not a refusal. A refusal speaks for its own attempt: an earlier one that got no answer may still have gone through. The line is still expected after a failure, so a retry needs nothing new: the next reading finds it. A line such as `publish_failed` keeps on the thread that the work was tried and why it failed.

6. **Look for work the thread has left behind.** A schema may stop expecting a line before it is posted. In the release case, approving R2.0 ends the wait for R1.0: if R1.0 went out and was not recorded, nothing on the thread asks for it any more, and it can no longer be posted. Compare the approvals with the publications, ask the world about those left without an answer, and tell a person.

How long a line has been expected, the engine does not say, since it reads no clock: keep the instant you first saw the denunciation, and lateness is yours to judge.

### The worker, stopped at each point

[release-worker.ts](../../packages/consequitur/examples/release-worker.ts) runs these steps on the release case, with a registry that takes each tag once, as npm does. The last two runs leave something out: one never asks, the other posts the line before it does the work.

```sh
node packages/consequitur/examples/release-worker.ts            # every run
node packages/consequitur/examples/release-worker.ts after      # one run, by name
```

<!-- worker-example-output -->
```text
quiet: Nothing happens: the worker publishes, and records it
  worker    published R1.0
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  worker    nothing is owed
  then      the registry has R1.0; the thread has published R1.0; nothing is owed

before: Owed: the worker stops before it publishes
  worker    the worker stops just before publishing
  then      the registry has nothing; the thread has nothing; the publication is owed
  worker    published R1.0
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  why       the registry does not have it, so the work is still to do

after: Known: the worker publishes, and stops before it records
  worker    the worker stops just after publishing
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    found R1.0 in the registry, as approved
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  why       the thread reads as it did in the run before; the registry is what tells the two apart

lost-reply: Known: the registry takes the publication, and its response is lost
  worker    tried to publish R1.0: the registry did not answer
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  why       an error from the registry is not a failure: asked again, it has the tag

slow: Unknown: the registry takes the publication, its response is lost, and it does not show the tag yet; later it does
  worker    tried to publish R1.0: the registry did not answer
  worker    a person must look, or a later pass: whether R1.0 is out is unknown, and nothing is recorded
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    tried to publish R1.0: R1.0 is already in the registry
  worker    a person must look, or a later pass: whether R1.0 is out is unknown, and nothing is recorded
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    found R1.0 in the registry, as approved
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  why       a tag not shown is not a tag refused, so no failure is recorded for work that was done

refused: Failed: the registry refuses the publication, and does not have it
  worker    tried to publish R1.0: the registry refused it
  worker    recorded publish_failed R1.0
  then      the registry has nothing; the thread has publish_failed R1.0; the publication is owed
  why       it took nothing at this attempt and said so; the publication is still owed, so a later pass that finds the tag records it

unknown: Unknown: after the stop, the registry does not answer; later it does
  worker    the worker stops just after publishing
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    a person must look, or a later pass: whether R1.0 is out is unknown, and nothing is recorded
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    found R1.0 in the registry, as approved
  worker    recorded published R1.0
  then      the registry has R1.0; the thread has published R1.0; nothing is owed
  why       no answer is neither a success nor a failure, so neither line is written

another: Not ours: what is in the registry is a later build, which nobody approved
  worker    a person must look: the registry has something else under R1.0, and nothing is recorded
  then      the registry has R1.0; the thread has nothing; the publication is owed
  why       a tag in the registry is this publication only if it holds what was approved

overtaken: The thread goes on: R1.0 is published and not recorded, and R2.0 is approved meanwhile
  worker    the worker stops just after publishing
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    a person must look: R1.0 is in the registry, and the thread went on without recording it
  worker    published R2.0
  worker    recorded published R2.0
  then      the registry has R1.0, R2.0; the thread has published R2.0; nothing is owed
  why       this schema expects the last tag approved and no other, so R1.0 can no longer be recorded; only the approval left without an answer gives it away

no-question: Without asking: the worker trusts the reading, and stops after it publishes
  worker    the worker stops just after publishing
  then      the registry has R1.0; the thread has nothing; the publication is owed
  worker    tried to publish R1.0: R1.0 is already in the registry
  worker    recorded publish_failed R1.0
  then      the registry has R1.0; the thread has publish_failed R1.0; the publication is owed
  why       the thread says the publication failed, and it is out; a registry that took a tag twice would have it twice

record-first: Recording first: the worker writes the line, and stops before it publishes
  worker    the worker stops just before publishing
  then      the registry has nothing; the thread has published R1.0; nothing is owed
  worker    nothing is owed
  then      the registry has nothing; the thread has published R1.0; nothing is owed
  why       a thread that owes nothing says the line was written, not that the work was done
```

An empty list of current expectations says nothing about an earlier obligation whose condition stopped holding. In the `overtaken` run, both versions are in the registry and only R2.0 has a publication line. The example runs version 1 of the case. [Version 2](../../cases/release-2/schema.kdl) prevents that run: its guard `answered` refuses the next approval until the last one is published, retracted or recorded as failed. The wait lasts as long as the worker records nothing, so give it a line for failure. Keep the comparison with the registry, since a retry after a recorded failure can still go unrecorded.

## Variations

- **What a writer may post.** `offers(lines, writer, schema)` lists the gists, for a menu.
- **Preview before sending.** `dryRun(state, draft, schema, now, { policy })` shows the proposed additions, rounds and verdicts. A law can still refuse the post. See [How to preview a draft](preview-a-draft.md).
- **Commit only what the writer reviewed.** Keep the review behind a reference, post with `reviewed`, write on the head the post read, and keep a checkpoint apart. See [How to commit a reviewed decision](commit-a-reviewed-decision.md).
- **Answer a request sent again.** When a response is lost, the writer cannot tell whether the line was written. Record the answer in the same write as the lines, under a name the client gives the request. The same page shows it, steps 5 and 6.
- **Check what your host promises.** Twelve checks run on any host through its own entry points, whatever it stores its lines in. See [Check your own host](commit-a-reviewed-decision.md#check-your-own-host).
- **A line expected of a person.** An `expect` may name the kin `user`. The reading then lists what a person is expected to write, and your application decides whether to remind them, wait or ignore it.
- **A thread that is not settled.** A handle kind did not make its handle equal. Correct the kind, then `settle(state, schema, now, policy)` answers what is left; the next `post` does the same.

## See also

- [Posting](../reference/posting.md): admission, the dry run, the laws, the policy, `diff` and every refusal.
- [The thread](../reference/thread.md): `stamp`, `verify`, `inOrder` and the declaration.
- [The reading](../reference/reading.md): what `consequitur` returns.
- [Offers](../reference/offers.md): `offers` and `whenHolds`.
