# How to add a kind to a kit

This guide gets you a [rule kind](../reference/glossary.md) of your own, registered in a [kit](../reference/glossary.md) and used by a schema. It then says where a handle kind and a law kind differ.

The example is `stamped`: a rule that states, under a key, the timestamp of the latest line of the gist.

## Before you begin

You need `consequitur`, `consequitur-base-kit` and a schema that reads without a problem: see [How to write a schema](write-a-schema.md). The kind itself needs only `consequitur`, which holds the handles `value` and `set`. The rule kinds of the base kit are a model; [`collect-writer`](../../packages/consequitur-base-kit/src/rules/collect-writer.ts) is the shortest.

## Steps

1. **Write the kind.** A rule kind names itself and its handle kinds, and supplies three functions. `read` returns a sentence when something is wrong. `admit` returns a fragment with no full stop, since the engine adds the gist after it. `expect` states what a line expects.

   ```ts
   import { keysAre, type RuleKind, type ValueAcc } from 'consequitur';

   export const stampedRule: RuleKind = {
     rule: 'stamped',
     // the handle kinds it states into: a kit without `value` cannot hold it
     handles: ['value'],
     // the binding as typed, or a problem; keysAre refuses a key the kind does not know
     read: (binding) =>
       keysAre(binding, ['key']) && typeof binding.key === 'string'
         ? { rule: 'stamped', key: binding.key }
         : 'a stamped binding has exactly a key.',
     // why a payload cannot carry the binding; this rule reads the envelope, so any payload does
     admit: () => undefined,
     // what the line expects of the handles: the value handle holds the line's timestamp under the key
     expect(binding, line, acc) {
       const stated = acc('value') as ValueAcc | undefined;
       stated?.set(binding.key as string, { value: line.timestamp, line: line.id, collected: false });
     },
   };
   ```

   Use `read` to validate. Returning a binding with a default filled in does not change the stored binding. Apply defaults consistently when using it, or require the key.

   The rule states and never compares: the handle kind compares what the thread expects with the handle. The lines reach `expect` in reading order, so the latest line of the gist wins. The members are on the [schema](../reference/schema.md#rule-kinds) page.

2. **Put it in a kit.** A kit is three lists. `combineKits` joins the base kit and yours:

   ```ts
   import { combineKits, type Kit } from 'consequitur';
   import { BASE_KIT } from 'consequitur-base-kit';

   export const kit: Kit = combineKits(BASE_KIT, { rules: [stampedRule] });
   ```

   Give the kind a name no other rule of the kit has: `readSchema` refuses a kit with [two kinds of one name](../reference/schema.md#the-kit). To replace a base kind, leave it out of the base kit's list before you combine: `{ ...BASE_KIT, rules: BASE_KIT.rules.filter((r) => r.rule !== 'value') }`.

3. **Bind it in a schema.** Replace the `rules` of `approve` with this binding. Keep its reviewer guard if present. The example shows the gist before the guard is added.

   ```json
   { "gist": "approve", "writers": ["user"], "rules": [{ "rule": "stamped", "key": "approvedAt" }] }
   ```

   In KDL it is `stamped key=approvedAt`.

4. **Read the schema against the new kit.** The base kit refuses the binding; yours reads it.

   ```ts
   import { readSchema } from 'consequitur';
   import { BASE_KIT } from 'consequitur-base-kit';

   console.log(readSchema(json, BASE_KIT).problems);
   // ['binding 0 of gist "approve": it names the rule "stamped", which the kit does not have.']
   const { schema, problems } = readSchema(json, kit);
   // problems is []
   ```

5. **Post a line and read the handle.** Post a `create` and an `approve`, as in [How to be the authority](be-the-authority.md):

   ```ts
   console.log(state.handles.value);
   // { name: 'Review', status: 'open', approvedAt: '2026-10-19T09:00:00.000Z' }
   ```

   The schema keeps the kit it was read against, so reading, admission and the laws use `stampedRule` with no further step.

6. **Check what the kind owes the engine.** A kind shares no object with a line, changes nothing it is handed, and reads nothing but its arguments ([the obligations](../reference/schema.md#what-a-kind-owes-the-engine)). `checkKit`, from `consequitur-scenarios`, plays steps through the schema and says where a kind breaks one. Put it in your tests, with steps that reach every binding of your kind:

   ```sh
   npm install -D consequitur-scenarios
   ```

   ```ts
   import { checkKit, type Step } from 'consequitur-scenarios';

   const steps: Step[] = [
     { writer: 'user::mrossi', gist: 'create', payload: { name: 'Review', assignTo: ['bgalli'] } },
     { writer: 'user::bgalli', gist: 'approve', payload: {} },
   ];
   console.log(await checkKit(schema, steps, '2026-10-19T09:00:00.000Z'));
   // []
   ```

   `stampedRule` keeps a string, so it has nothing to copy. A rule that keeps an object or a list from a payload copies it first, with `structuredClone`.

7. **Try the review at a later instant.** This rule makes the stamping time visible as `approvedAt` and in a record payload. Preview an approval, then [post with that review](../reference/posting.md#the-reviewed-post) one second later. The result is `stale-review` even if no other line was added. Repeating the preview while the clock advances will keep changing the decision. For an audit timestamp use the line's own timestamp. For a date the writer must approve, put the agreed date in the draft and validate it separately from the posting time.

8. **Publish it as a module of your own, if others should have it.** A module exports a kit, whole or partial. Put the handle kinds its rules state into in it too: a kind that two kits bring counts once.

   ```ts
   import { valueHandle, type Kit } from 'consequitur';
   import { stampedRule } from './stamped.ts';

   export const STAMPED_KIT: Partial<Kit> = { handles: [valueHandle], rules: [stampedRule] };
   ```

   Declare `consequitur` as a peer dependency, so that your module and its host share one copy:

   ```json
   "peerDependencies": { "consequitur": ">=0.9.0 <1" }
   ```

   As an ordinary dependency it could bring a second copy, whose `value` handle is another object, and `readSchema` would refuse the kit. The range is wide because the second number moves at each breaking release, and most of them will not touch your kind. For your tests, `consequitur` is a development dependency too. So is `consequitur-scenarios`, for `checkKit`, and `consequitur-base-kit` if they read a schema with the usual rules. A host adds it as it adds the base kit: `combineKits(BASE_KIT, STAMPED_KIT)`. It names no register and no hook. A change of its code can change what old threads mean: see [How to change a kit](change-a-kit.md).

## Name a kind and its keys

A schema author meets these names in KDL, in problems and in refusals, often without your code at hand. Follow the ones they already know:

- **A law is a verb whose subject is the line or the thread**: `keeps-set`, `keeps-goals`, `matches-target`, `settles`. A refused post builds its sentence from the name: «The line would break: keeps-set.» Read yours in that sentence before you settle on it.
- **`from` is a payload key, and `key` is a key of the value handle.** In `value from=tag key=published`, the payload's `tag` is held as `published`. Do not call a payload key `key`: a thread may hold a value of the same name, and the reader will take the binding to mean that one.
- **One word for one thing.** Look in the [glossary](../reference/glossary.md) before you bring in a word from elsewhere, even a better known one.

## Variations

- **A rule that refuses a payload.** Return a fragment with no full stop from `admit(binding, payload, written, schema)`, such as `The key "to" is required`. It becomes an `invalid-payload` refusal with the gist added. `payload` has each reference that resolves replaced; a reference that does not resolve counts as present.
- **A handle kind.** Add it to `handles` of the kit. It owns one sort of handle, so it gives `empty`, `start`, `expected`, `compare`, `answer` and `diff`, and names its `roles`. The schema must then name a record gist for each role in `records`, or `readSchema` refuses it. The order of `handles` is the order of the [denunciations](../reference/reading.md#denunciations). A rule that states into it lists its name in `handles`, and reaches its accumulator with `acc('<kind>')`. `counterHandle` in [`counter-kit.ts`](../../packages/consequitur/examples/counter-kit.ts) is a small model, with a rule and a law that go with it. Name a role after its handle kind, since two kinds that answer with one role leave records that look alike.
- **A law kind.** Add it to `laws`. It gives `read` and `judge`; `judge` returns one entry, with a `detail` in English, for each breach. A schema binds it in `laws` with its `strength`:

  ```json
  { "law": "cap", "counter": "votes", "limit": 2, "strength": "refuse" }
  ```

  `read` receives the binding with `strength` among its keys: pass `strength` to `keysAre` as a required key, and return it in the binding.

  A law that evaluates a condition with `conditionHolds` takes its lines and its handles from `expectations(after.lines, schema)`, its `read` and its `handles`, as `keeps-set` does. A check then meets each line as the rules read it, and a policy cannot switch the law off.
- **A smaller kit.** Leave kinds out: `{ handles: [valueHandle], rules: [valueRule], laws: [] }`. The kinds are exported alone. A schema that needs a kind you left out does not read, and the problem names it.

## See also

- [How to change a kit that old threads were written under](change-a-kit.md): what to check before you correct a kind that threads already use.
- [The schema and the kit](../reference/schema.md#the-kit): the interfaces of the three kinds, the base kinds and their accumulators.
- [Posting](../reference/posting.md#laws-and-verdicts): how a verdict is made from a law's entry.
- [How it works: mechanics and kinds](../explanation/how-it-works.md#the-boundary-mechanics-and-kinds): why these are kinds and the rest are not.
