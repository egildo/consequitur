<p align="center"><img src="docs/logo.svg" alt="consequitur" width="360"></p>

**A ledger of what was said, and what follows from it.**

A draft needs two approvals. Ana has given hers and Bruno is about to give his. Before he does, consequitur shows what his approval would add to the record:

```
approve     user::bruno      version: 2
ready       goal
value_set   system::review   status: ready
```

Nothing is written yet, and the draft is still in review. When Bruno posts, all three lines are added together: his approval, the goal it met and the change of status that follows.

consequitur is a TypeScript library for workflows where the history matters. A schema describes who can act, when they can act and what follows. Each action becomes a line in an append-only, hash-linked thread. Your application authenticates writers, supplies timestamps and stores the result. The hashes show that the stored lines agree with one another; that they are the latest takes a checkpoint you keep apart. [Host integration guide](docs/how-to/be-the-authority.md)

It governs one case at a time. It does not suit a rule that spans many cases, such as stock or credit, a stream of many events a second or records full of personal text that must one day be erased.

## Install

The core and the base kit, with Node.js 20 or later.

```sh
npm install consequitur consequitur-base-kit
```

## Quick start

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

The `gist` names what happened on each line. Here `approve` is Bruno’s action, `ready` is the goal’s outcome, and `value_set` records the change to `status`. `$value` makes the goal match approvals against the current version. Only the application, `system::review`, may set a goal: a user who could set one could make the draft `ready` without the approvals. The full editorial case also covers revisions, withdrawn approvals and deadlines. [Editorial review scenarios](cases/editorial-review/scenarios.json)

## Playground

From a checkout, run `pnpm install` and `pnpm dev`, then open <http://localhost:5588>. Try the editorial review or SIBAR activity, preview a draft and inspect its schema as JSON or KDL. `pnpm build` builds the playground into `playground/dist`.

## Packages

The core stands alone. Add a module when you need it.

- The core: the thread, the schemas, the reading and posting. Always. [`consequitur`](packages/consequitur/README.md)
- The rules and laws most schemas start from. Add it when you write a schema with the usual rules, as almost everybody does. [`consequitur-base-kit`](packages/consequitur-base-kit/README.md)
- Scenarios and a check of a kit. Add it when you keep templates or test a schema or a kit. [`consequitur-scenarios`](packages/consequitur-scenarios/README.md)
- Consolidation and the drill. Add it when you make one thread out of two. [`consequitur-consolidation`](packages/consequitur-consolidation/README.md)
- Schemas in KDL. Add it when you write schemas by hand. [`consequitur-kdl`](packages/consequitur-kdl/README.md)
- A reading in the DOM. Add it when you show a thread on a screen. [`consequitur-render`](packages/consequitur-render/README.md)
- Threads kept in one SQLite file. Add it when your host runs on Node and has no store of its own. [`consequitur-sqlite`](packages/consequitur-sqlite/README.md)

## Documentation

- Build a workflow from scratch. [Tutorial](docs/tutorial/your-first-thread.md)
- Write a schema, integrate the engine or preview a draft in an app. [How-to guides](docs/how-to/README.md)
- Look up the API, schema format and terminology. [Reference](docs/reference/README.md)
- Follow [one approval through the system](docs/explanation/how-it-works.md#one-approval-through-the-system) or explore the [design decisions](docs/explanation/README.md).

## Status

Before 1.0. An upgrade that moves the third number of the version asks nothing of you; one that moves the second may need a change, and the [changelog](CHANGELOG.md) says which.

## Working on it

With pnpm 10 and Node 24:

```sh
pnpm install
pnpm typecheck
pnpm test
```

[The project and its checks](docs/project/README.md) has the full list, and [the next work](docs/project/next.md) says where to start.

## License

[MIT](LICENSE)
