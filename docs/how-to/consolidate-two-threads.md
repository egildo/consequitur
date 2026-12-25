# How to consolidate two threads

This guide gets you one new thread that holds the story of two, built by replay, with every choice answered by a person or by your code, and its seals checked.

A [consolidation](../reference/glossary.md) is never a merge. Each [source](../reference/glossary.md) is replayed into the new thread through `post`, the first's lines and then the second's, and the sources are not changed.

## Before you begin

Install the module beside the engine:

```sh
npm install consequitur consequitur-consolidation
```

You need the lines of both threads and the schema each is read by (a `Source` is `{ lines, schema }`), and the host's `now`. For each source recover [the interpretation you kept](be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read). Check its lines with [`verifyThread`](../reference/thread.md#verifythread) against a checkpoint you trust. Require consistency, the intended revision and agreement with the declaration before replay. `consolidate` checks order and declaration only.

## Steps

1. **Prepare the consolidation.** `consolidate` posts nothing. It throws an `Error` that begins «The first source» or «The second source» when a source has no lines, is not one chain, or is declared for another schema, so catch it and say so.

   ```ts
   import { consolidate, type Source } from 'consequitur-consolidation';

   const first: Source = { lines: await store.lines(firstId), schema: firstSchema };
   const second: Source = { lines: await store.lines(secondId), schema: secondSchema };
   const c = consolidate(first, second); // the order of the arguments is the order of the replay
   ```

   **Check the names the two threads share.** A reference reads the latest value of its key, and two threads opened from one template share all their keys. The second's fills then change what the first's lines refer to, and the thread can still say it is settled. No stop tells you. Of two goals with one name only the later is read, and there the drill stops and asks. A goal answers any line of the new thread, whichever side it came from: if both sides fill the same keys, or their goals wait for the same lines, leave the threads apart.

   Look at `c.steps` (the lines to replay, labels prefixed `1:` and `2:`), `c.taken` (how many each source gave), and `c.from` (the two seals).

2. **See whether the schemas conflict.** If `c.derived.same` is true, the conf agrees. Check the code too, which is not compared. The drill uses the first source's kit. If that kit lacks a kind the second needs, [give the first source a kit that holds both](../reference/consolidation.md#deriveschema). The contracts are yours to choose at step 4. If the conf agrees, continue there. For different conf, `c.derived.conflicts` lists the parts that need a choice. The [reference](../reference/consolidation.md#deriveschema) says what a conflict is, and which parts are added without a question.

   ```ts
   for (const [index, conflict] of c.derived.conflicts.entries()) {
     console.log(index, conflict.part, conflict.name); // 0 'guard' 'reviewer', 1 'one-sided-law' '{"law":"settles"}'
   }
   ```

3. **Try the answers before you start.** `deriveSchema` is what the drill calls. Give it an answer for each conflict, by index, and a name for the new schema (lower kebab case, which it takes at version 1).

   ```ts
   import { deriveSchema } from 'consequitur-consolidation';

   const derived = deriveSchema(firstSchema, secondSchema, { answers: ['second', 'keep'], name: 'review-merged' });
   console.log(derived.problems, derived.schema?.name); // [] 'review-merged'
   ```

   The answers: `'first'`, `'second'` or `{ by: part }` for a conflict; `'keep'` or `'drop'` for a one-sided law. With a conflict unanswered there is no `schema` and no problem; with all answered, `problems` says what does not fit.

4. **Start the drill.** `startDrill` makes a value that waits for your choice. It throws before any step when the derived schema would not read even with every conflict answered the easy way: usually, a missing or ill-formed `name` when the schemas differ. Give the new schema a name that none of yours has. It starts at version 1, and a thread declares its schema by name and version alone, so a name in use would let the new thread be read under the wrong schema without an error.

   ```ts
   import { startDrill } from 'consequitur-consolidation';

   let drill = startDrill(c, { name: 'review-merged', policy, contracts });
   ```

   Pass a `nonce` to make the new thread's first line reproducible. Pass the `policy` your authority uses.

   **Say which contracts the new thread applies.** `contracts` is a record from gist to [payload contract](../reference/schema.md#payload-contracts), and it takes the place of any the sources had. Pass `{}` for none. The contracts of the sources can disagree, and the engine cannot choose between them. If either source has contracts and you leave the option out, `startDrill` throws and names their gists. It also throws for a gist the new schema lacks and for one that either source uses as a record.

5. **Walk it, and answer each stop.** `stepDrill` plays one step a call, or takes your `choice` at a stop. A drill is never changed: keep the one it returns. A stop is a schema conflict, a law only one source has, a step that was refused or a goal that would take the place of another of its name.

   ```ts
   import { stepDrill, type Choice, type Stop } from 'consequitur-consolidation';

   const now = new Date().toISOString();
   while (drill.status === 'going') {
     const choice = drill.stop && (await ask(drill.stop)); // your code or your person
     drill = await stepDrill(drill, now, choice);
   }
   ```

   `ask` gives a `Choice` that fits the stop:

   | The stop | The choices |
   |---|---|
   | a schema conflict | `{ do: 'first' }`, `{ do: 'second' }`, `{ do: 'by-hand', part }` |
   | a law only one source has | `{ do: 'keep' }`, `{ do: 'drop' }` |
   | a step | `{ do: 'skip' }`, `{ do: 'edit', step }`, `{ do: 'again' }` |
   | a goal that would take another's place, `stop.replaces` | those of a step, and `{ do: 'replace' }` |
   | any | `{ do: 'abort' }` |

   The usual step stop is the second source's opening line: the new thread already has one, so it is refused as `unreconcilable`. `stop.why` says so, and `stop.refusal` has the refusal. Skip the step, or edit it into a line that states what it stated (here, in the review domain, a `memo` by the first thread's reviewer):

   ```ts
   async function ask(stop: Stop): Promise<Choice> {
     if (stop.at === 'schema') return stop.conflict.part === 'one-sided-law' ? { do: 'keep' } : { do: 'first' };
     if (stop.refusal?.code !== 'unreconcilable' || stop.step.gist !== 'create') return { do: 'abort' };
     return { do: 'edit', step: { ...stop.step, gist: 'memo', writer: 'user::mrossi', payload: { assignTo: ['lbianchi'] } } };
   }
   ```

   A step that points at a skipped one stops again, at a placeholder that finds no line. A `by-hand` part that does not read is not kept: the drill stops at the same conflict and `stop.problems` says why. `again` plays the step against the thread as it stands; to answer the cause first, post a line to `drill.state` yourself and hand the drill back as `{ ...drill, state }`.

6. **Check the new thread before saving.** An aborted drill leaves no result to publish. A finished drill can be empty if all steps were skipped. Check the opening against the two source seals in argument order.

   ```ts
   import { inOrder, verifyThread } from 'consequitur';

   if (drill.status === 'done' && drill.state && drill.schema) {
     const { lines, handles } = drill.state;
     const { claims } = await verifyThread(lines, { schema: drill.schema, handles, policy });
     if (!claims.consistent || claims.declaration !== 'agrees' || claims.projection !== 'agrees') {
       throw new Error('The result needs review.');
     }
     const seals = inOrder(lines)[0]?.thread?.from;
     if (seals?.length !== 2 || !c.from.every((s, i) =>
       s.first === seals[i].first && s.last === seals[i].last
     )) throw new Error('The sources differ.');
     await store.save(newId, drill.state, drill.schema);
   }
   ```

   Here `save` publishes a complete new revision and keeps its conf and interpretation. Retain the choices separately if you need to explain edits and omissions. The seals identify the sources and where each ended. They say nothing about which steps survived.

## Variations

- **Always the same answer.** A host with no person can choose by rule: `'first'` for each conflict, `'keep'` for each one-sided law, `'skip'` for each refused step. For a goal whose name is taken, `'skip'` loses the second's and `'replace'` the first's: an `edit` with a new name keeps both. Between two domains, `'keep'` for every one-sided law can stop every step, since a law of one source then judges the lines of the other. There, let a person answer for each law.
- **Show it and take it up again.** Keep the drill in memory, show `drill.steps`, `drill.skipped` and `drill.edited`, and call `stepDrill` later. Across a restart, restore the labels as a map, and the schemas and the contracts with their code. A JSON round trip of the drill loses all three. It also writes each unanswered conflict as `null`, which the drill still counts as unanswered.
- **The playground.** Its «Consolida» tab is a working host: [`consolidation.ts`](../../playground/src/consolidation.ts) is the logic and [`consolidation-view.ts`](../../playground/src/consolidation-view.ts) the drawing.

## See also

- [Consolidation](../reference/consolidation.md): every type, the table of conflicts and the choices of a stop.
- [Scenarios](../reference/scenarios.md): the steps, and the placeholders that stand for a line's id.
- [The thread](../reference/thread.md#the-declaration): the declaration and its seals.
- [Threads are consolidated, never merged](../explanation/decisions/threads-are-consolidated-never-merged.md): why.
