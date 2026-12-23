# consequitur-scenarios

**A story played on a consequitur thread, one saved from a thread, and a check of a kit.**

A scenario is a list of steps. It is what a template is, and what a test of a schema or a kit is.

```sh
npm install consequitur-scenarios consequitur
```

```ts
import { checkKit, readScenarios } from 'consequitur-scenarios';

for (const { id, steps } of readScenarios(text)) {
  const problems = await checkKit(schema, steps, now);
  if (problems.length > 0) throw new Error(`${id}: ${problems.join(' ')}`);
}
```

`playScenario` plays the steps on a thread of yours, and `prune` and `stepsOf` save one from a thread.

Peer dependency: `consequitur`, so that this package and yours share one copy.

## Documents

The documents are in five shelves: [tutorial](https://codeberg.org/egildo/consequitur/src/branch/main/docs/tutorial/), [how-to guides](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/), [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/), [explanation](https://codeberg.org/egildo/consequitur/src/branch/main/docs/explanation/) and [project](https://codeberg.org/egildo/consequitur/src/branch/main/docs/project/), all in [`docs/`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/) of the repository.

MIT.
