# consequitur

**A ledger of what was said, and what follows from it.**

A **thread** is an append-only list of **lines**. Each line has a **gist** (what happened), a **writer**, a timestamp and a free JSON payload, and its id is the hash of its content and of the line before it, so a line changed or taken from the middle shows. A thread cut short or rewritten whole still reads as one chain: telling it from the latest takes a checkpoint you keep apart, and who may write is yours to enforce ([what the thread proves](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/be-the-authority.md#what-the-thread-proves-and-what-you-do)). A **schema**, written as JSON, says who may write each gist, when, and what it implies: a value on the record, someone joining or leaving a set, another line taken out of force. Consequitur compares what the thread implies with what the record holds. A post reconciles differences under the host's policy and lists work still owed by people or other systems. **Goals** wait for lines and write one when met; **laws** judge what a line would cause; a **dry run** tells you before you send it.

The reading is pure: no clock, no randomness, no I/O. Two readers agree given the same lines, handles, schema and deterministic kit. [What to retain for a later reader](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read)

Install the core and the base kit, with Node.js 20 or later.

```sh
npm install consequitur consequitur-base-kit
```

Save this as `review.mjs` and run `node review.mjs`. The goal waits for Ana and Bruno to approve the version named on the record. `dryRun` previews Bruno’s approval while the draft is still in review.

```js
import { dryRun, emptyState, post, readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

const { schema, problems } = readSchema({
  name: 'review',
  version: 1,
  opening: 'submit',
  authority: 'system::review',
  records: { value: 'value_set', join: 'joined', leave: 'left' },
  gists: [
    { gist: 'submit', writers: ['user'], rules: [
      { rule: 'value', key: 'version', from: 'version', required: true },
      { rule: 'value', key: 'status', value: 'in_review' },
    ] },
    { gist: 'set_goal', writers: ['system'], rules: [{ rule: 'goal' }] },
    { gist: 'approve', writers: ['user'], rules: [] },
    { gist: 'ready', writers: ['goal'], rules: [{ rule: 'value', key: 'status', value: 'ready' }] },
    { gist: 'value_set', writers: ['system'], rules: [] },
    { gist: 'joined', writers: ['system'], rules: [] },
    { gist: 'left', writers: ['system'], rules: [] },
  ],
}, BASE_KIT);
if (problems.length > 0) throw new Error(problems.join('\n'));

const reviewers = ['user::ana', 'user::bruno'];
const goal = {
  name: 'both-reviewers-approved',
  when: { all: reviewers.map((writer) => ({
    line: { gist: 'approve', writer, payload: { version: { $value: 'version' } } },
  })) },
  then: 'ready',
};

const now = new Date().toISOString();
let state = emptyState(schema);
for (const draft of [
  { gist: 'submit', writer: 'user::editor', payload: { version: 2 } },
  { gist: 'set_goal', writer: 'system::review', payload: goal },
  { gist: 'approve', writer: 'user::ana', payload: { version: 2 } },
]) {
  const result = await post(state, draft, schema, now);
  if (result.refusal) throw new Error(result.refusal.detail);
  state = result.state;
}

const finalApproval = { gist: 'approve', writer: 'user::bruno', payload: { version: 2 } };
const preview = await dryRun(state, finalApproval, schema, now);
if (preview.refusal) throw new Error(preview.refusal.detail);
console.log(preview.added.map((line) => line.gist).join(' → '));
// approve → ready → value_set
console.log(state.handles.value.status); // in_review

const result = await post(state, finalApproval, schema, now);
if (result.refusal) throw new Error(result.refusal.detail);
state = result.state;
console.log(state.handles.value.status); // ready
```

The `gist` names what happened on each line. Here `approve` is Bruno’s action, `ready` is the goal’s outcome, and `value_set` records the change to `status`. `$value` makes the goal match approvals against the current version. Only the application, `system::review`, may set a goal: a user who could set one could make the draft `ready` without the approvals. The full editorial case also covers revisions, withdrawn approvals, and deadlines. [Editorial review scenarios](https://codeberg.org/egildo/consequitur/src/branch/main/cases/editorial-review/scenarios.json)

## What is in it

This package is the core. It holds the thread, conditions, schemas, the reading, posting, offers and verification, the handles `value` and `set`, and the types a kind is written against. Everything built on it is a [module](#what-the-modules-add) you add when you need it.

- [the line](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/thread.md), its id (`sha256:` and the hash, in RFC 8785's canonical form), the chain that is the reading order, and the first line's **declaration** (a nonce, and the name and version of the schema that reads it);
- [`readSchema`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/schema.md), with **kinds** registered in a kit: a domain is data, and a new kind of consequence is registered, not forked in. `combineKits` puts kits together;
- [`fingerprint`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/schema.md#fingerprint) identifies the schema data. The host supplies the kit and any payload contracts separately.
- [`verifyThread`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/thread.md#verifythread) checks consistency, checkpoint, declaration and projection.
- [conditions](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/conditions.md) (`when`, goals, laws) written in the condition language of [`kdlet-guards`](https://www.npmjs.com/package/kdlet-guards), the one runtime dependency;
- [the reading](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/reading.md), `consequitur`: what is in force, what the lines expect, the goals, the holes and the denunciations;
- [`post`, `dryRun`, `settle`, `diff`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/posting.md) and a policy for what the authority leaves unanswered;
- [Reviewed decisions](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/commit-a-reviewed-decision.md) show how to check the writer's confirmation and answer a retry after a lost response.
- [`offers`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/offers.md): what a writer may post on the thread as it stands;

## What the modules add

- [`consequitur-base-kit`](https://www.npmjs.com/package/consequitur-base-kit): `BASE_KIT`, the rules and laws most schemas start from.
- [`consequitur-scenarios`](https://www.npmjs.com/package/consequitur-scenarios): [scenarios](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/scenarios.md) (`playScenario`, `prune`, `stepsOf`, `holed`), a domain's stories as data and templates saved from a thread, and `checkKit`.
- [`consequitur-consolidation`](https://www.npmjs.com/package/consequitur-consolidation): [two threads made one](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/consolidation.md) by replay, never by merge. `consolidate`, `deriveSchema`, and a **drill** (`startDrill`, `stepDrill`) that walks the replay one step at a time and stops where a schema conflict, a refused step or a goal that would take another's place needs a choice.
- [`consequitur-kdl`](https://www.npmjs.com/package/consequitur-kdl): a schema written in KDL ([reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/kdl.md)).
- [`consequitur-render`](https://www.npmjs.com/package/consequitur-render): a reading drawn into the DOM ([reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/render.md)).
- [`consequitur-sqlite`](https://www.npmjs.com/package/consequitur-sqlite): threads kept in one SQLite file, on Node 22.13 or later ([reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/sqlite.md)).

## Documents

What changed, and how to upgrade: [changelog](https://codeberg.org/egildo/consequitur/src/branch/main/CHANGELOG.md).

The documents are in five shelves: [tutorial](https://codeberg.org/egildo/consequitur/src/branch/main/docs/tutorial/), [how-to guides](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/), [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/), [explanation](https://codeberg.org/egildo/consequitur/src/branch/main/docs/explanation/) and [project](https://codeberg.org/egildo/consequitur/src/branch/main/docs/project/), all in [`docs/`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/) of the repository.

MIT.
