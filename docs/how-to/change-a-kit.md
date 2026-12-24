# How to change a kit that old threads were written under

This guide gets you an answer to one question before you change a [kit](../reference/glossary.md): which old [threads](../reference/glossary.md) would mean something else, and where. It reads the stored lines under the old kit and the new, posts the old requests again, and names the first place they part.

A kit is code. The thread declares the name and the version of its schema, and the schema names its kinds; neither says which implementation ran. Correct a rule under the same name and the chain still verifies, the schema has the same [fingerprint](../reference/schema.md#fingerprint), and a proceeding closed five years ago may have a different outcome.

## Before you begin

You need a clone of the repository and Node 22.18 or later, which runs TypeScript as it is. You have already read [How to add a kind to a kit](add-a-kind.md) and [How to be the authority of a thread](be-the-authority.md).

```sh
node packages/consequitur/examples/old-thread.ts            # every run
node packages/consequitur/examples/old-thread.ts tally      # one run, by name
```

The example is a poll. Its kit, [counter-kit.ts](../../packages/consequitur/examples/counter-kit.ts), has a `counter` handle, a `tally` rule that adds one for each vote in force, and a `cap` law that stops the counter at a limit. The poll itself is a file that is never written again, [old-thread.json](../../packages/consequitur/examples/old-thread.json). [old-thread.ts](../../packages/consequitur/examples/old-thread.ts) compares.

## Steps

1. **Keep the requests with their answers, not only the lines.** For each request: the draft as it was sent, your clock's instant, and what you answered. If you pass a policy, a confirmation or a review to `post`, keep those too. A refused request leaves no line, so a thread alone cannot say that a vote was once refused.

2. **Keep the old kit, and build the new one beside it.** A kit is a value, so both can be loaded at once. Replace the kind in its list:

   ```ts
   const changed: Kit = { ...COUNTER_KIT, rules: COUNTER_KIT.rules.map((r) => (r.rule === 'tally' ? tallyNoBlanks : r)) };
   ```

3. **Read the stored lines under both.** Nothing is posted. Compare the two readings whole: the lines in force, the expected handles, the goals and the denunciations. Use [chain order](../reference/thread.md#inorder). Compare at each committed head with the handles held there, since a later revocation can hide an earlier difference. The poll file is already ordered. For diagnosis, `readApart` tries every prefix and supplies the old kit's expectations as handles. A prefix can fall inside a batch, and a policy can leave the actual handles different.

4. **Rehearse the requests under the new kit.** Post them again, in order, to an empty thread that is not the stored one, each at its own instant and with the [nonce](../reference/thread.md#the-declaration) of the thread's first line. With the same inputs, the same answer has the same ids. `rehearseApart` in the example stops at the first answer that is not the one you kept: from there the two threads are different threads.

   First reproduce the baseline with the original kit. Send only the submitted drafts. The engine writes records and goal outcomes again. The poll checks refusal objects and ordered ids. If the review itself matters, also compare the previews, including changes, verdicts and newly owed work. Two decisions can write the same lines and show different consequences.

5. **Do both, for a rule and for a law.** A changed rule can show in the reading. A changed law does not: a law judges a post and leaves nothing on the thread, so only the rehearsal can meet it.

6. **Decide what the old threads are read with.** If nothing parts, you know it for these threads and these requests, and for no others: the `early` run below is a changed law that three requests do not notice and a fourth would. If something parts, go on reading the old threads with the old kit, and give the corrected kind to new ones.

7. **Give the schema a new version with the new kit**, even if nothing else in the schema changes. The declaration is the one thing on a thread that tells the two apart: a thread of version 1 is then refused by the schema you read with the new kit, where under one version it would be read without a word.

8. **If an old proceeding must go on under the new kit, open a new thread in its place.** Nothing is converted. Pass `from` to `post` with the [seal](../reference/glossary.md) of the old thread, the ids of its first and last lines, and let the opening state what carries over:

   ```ts
   const seal: Seal = { first: lines[0].id, last: lines.at(-1)!.id }; // the old thread's lines, in order
   const draft = { gist: 'open', writer, payload: { title: 'Which colour?', carried: 2 } };
   const opened = await post(emptyState(schema), draft, schema, now, { from: [seal] });
   ```

   The seal says which thread came before, and where it was when the new one opened. It brings nothing with it: what survives is for your domain to decide, and the new schema needs a binding for whatever the opening states. The old thread stays as it is, and is still read with its own kit. The engine does not close it: if it must take no more lines, refuse them in your host.

## What the example prints

<!-- old-thread-example-output -->
```text
original: The kit that wrote the thread
  verify    chain consistent, declaration agrees, handles agree
  read      the same at each of the 12 lines
  rehearse  the same answer to each of the 7 requests
  why       this is what keeping the kit gives: the same reading, and the same answers down to the ids

tally: A changed rule: tally no longer counts a blank vote
  verify    chain consistent, declaration agrees, handles differ
  read      differs from line 5, vote by user::bgalli: 2 votes then, 1 now
  rehearse  differs from request 3, vote by user::bgalli
            then: vote, counted
            now:  vote
  why       the schema is the same to the byte, and the chain still verifies: neither says that the rule changed

cap: A changed law: cap refuses the vote that reaches the limit, not the one that passes it
  verify    chain consistent, declaration agrees, handles agree
  read      the same at each of the 12 lines
  rehearse  differs from request 4, vote by user::lbianchi
            then: vote, counted
            now:  refused, law
  why       a law judges a post and leaves nothing to read, so only the rehearsal can meet it

early: The same changed law, on the thread as it stood after three requests
  verify    chain consistent, declaration agrees, handles agree
  read      the same at each of the 6 lines
  rehearse  the same answer to each of the 3 requests
  why       no request had come near the limit: agreement covers what was asked, and no more

succeed: A new thread in the old one's place, under the changed rule and version 2 of the schema
  old       its declaration differs: version 2 does not read it
  new       open by user::mrossi, version 2, carrying over 2 votes
  seal      the old thread matches it, and still reads under its own kit: handles agree
  why       the seal says which thread came before; what survives of it is what the opening states
```

The handles you keep are the cheapest alarm: in the `tally` run, `verifyThread` says that they differ from what the lines give. It cannot say whether the kit changed or the handles [fell behind](be-the-authority.md#when-the-handles-fall-behind-the-lines), and it says nothing of a changed law.

## When the change reaches a goal

The poll has no goals. Where a schema has them, a changed rule can part the reading from the rehearsal, because the outcome of a goal is a line. Once written it stays on the thread, whatever the new kit makes of the condition.

[The course](../../cases/course-credit/schema.kdl) grants a certificate after 60 minutes of supervised practice. Its kit, [course-kit.ts](../../packages/consequitur/examples/course-kit.ts), has one rule of its own, `sum`, which adds up the sessions in force. The first of its [scenarios](../../cases/course-credit/scenarios.json) records two sessions of 30 minutes, takes one back, records a third and issues the certificate. Now change `sum` so that equal sessions count once:

| | Total | Goal met | `reached` on the thread | Certificate |
|---|---|---|---|---|
| The old lines, under the old kit | 60 | yes | yes | issued |
| The old lines, read under the new kit | 30 | no | yes | issued |
| The old requests, rehearsed under the new kit | 30 | no | never written | refused, `not-now` |

The reading says that the goal is not met and shows its outcome beside it. It cannot say that the outcome would not have been written, nor that the certificate would have been refused: only the rehearsal does. [The test](../../packages/consequitur/test/course.test.ts) holds the changed rule and both checks. That rule must remember which sessions it has counted, and it keeps them with the accumulator of one reading, never in the module: a kind [reads nothing but its arguments](../reference/schema.md#what-a-kind-owes-the-engine).

## Find the lines admission would refuse today

A release or a kit can start to refuse a draft it used to take. The lines it already took are still there, are read as before and can still act. In the warehouse with a [conditional fill](../project/review-after-0.8.md#a-fill-can-change-who-controls-a-key), a stored fill sets a reserved key once a later line states its selector.

[refused-today.ts](../../packages/consequitur/examples/refused-today.ts) puts each submitted line to admission again, on the lines before it and at its own instant:

```ts
const found = refusedToday(lines, schema);
// [{ line: 'sha256:821b…', refusal: { code: 'invalid-payload', detail: 'The key "use" selects whether …' } }]
```

1. **Run it over your threads before you take more posts** with the new release. A goal that would write such a line is found too, by its `with`.
2. **Read what each line does now.** `consequitur` still reads it as it did, and the preview of the next post shows what that post would set off.
3. **Decide as the authority.** Revoke the line, if its schema lets somebody do so. Otherwise [open a new thread](#steps) in the place of the old one. Never edit a stored line: its id would no longer be its hash. A revoked line is still listed, because it is still on the thread: `inForce` says whether it acts.

It says nothing of laws, contracts attached since or your own checks: attach the contracts first, and [rehearse](#steps) the requests for the rest.

## See also

- [The schema and the kit](../reference/schema.md#what-a-kind-owes-the-engine): what a kind owes the engine. A kind that reads the clock or a calendar outside the thread changes its answer with no change of code.
- [The thread](../reference/thread.md#verifythread): `verifyThread`, its claims and its findings.
