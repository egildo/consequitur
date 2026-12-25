# consequitur-consolidation

**Two consequitur threads made one.**

The schema is derived from the two sources, their lines are replayed into a new thread, and a drill stops where a person has to choose.

```sh
npm install consequitur-consolidation consequitur
```

```ts
import { consolidate, startDrill, stepDrill } from 'consequitur-consolidation';

let drill = startDrill(consolidate(first, second), {});
while (drill.status === 'going') drill = await stepDrill(drill, now, drill.stop && { do: 'skip' });
```

`first` and `second` are sources: the lines of a thread and the schema it is read by. Here one schema reads both, and the loop skips every step the drill stops at, a goal of `second` included when `first` has one of the same name. When the schemas differ, name the new one and answer its conflicts: see [how to consolidate two threads](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/consolidate-two-threads.md).

Dependency: `consequitur-scenarios`. Peer dependency: `consequitur`, so that these packages and yours share one copy.

## Documents

The documents are in five shelves: [tutorial](https://codeberg.org/egildo/consequitur/src/branch/main/docs/tutorial/), [how-to guides](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/), [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/), [explanation](https://codeberg.org/egildo/consequitur/src/branch/main/docs/explanation/) and [project](https://codeberg.org/egildo/consequitur/src/branch/main/docs/project/), all in [`docs/`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/) of the repository.

MIT.
