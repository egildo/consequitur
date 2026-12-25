# consequitur-sqlite

**Consequitur threads kept in one SQLite file.**

Two people decide at the same moment, a process dies halfway, a response gets lost. The store keeps the thread whole through all three: a batch is written entirely or not at all, only on the thread its writer reviewed, and an accepted request sent again gets the same answer and writes nothing.

```sh
npm install consequitur-sqlite consequitur
```

It uses the `node:sqlite` module that comes with Node, so it needs Node 22.13 or later. It installs nothing else.

```ts
import { openStore } from 'consequitur-sqlite';

const store = await openStore('threads.db', 'review/42', { schema, code: 'consequitur@0.9.0', copies: 'copies' });

const shown = await store.preview(draft, now);
if ('refused' in shown) throw new Error(shown.detail);
// show shown.run to the writer; when they confirm, from this process or another:
const reply = await store.submit(request, shown.ref, draft.writer, now);

await store.copy(); // the second copy, which finds out a database that was rolled back
store.close();
```

You still authenticate the writer, supply the instant and decide where the second copy goes. The [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/sqlite.md) has each call and what the store does not prove.

Peer dependency: `consequitur`, so that this package and yours share one copy.

## Documents

The documents are in five shelves: [tutorial](https://codeberg.org/egildo/consequitur/src/branch/main/docs/tutorial/), [how-to guides](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/), [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/), [explanation](https://codeberg.org/egildo/consequitur/src/branch/main/docs/explanation/) and [project](https://codeberg.org/egildo/consequitur/src/branch/main/docs/project/), all in [`docs/`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/) of the repository.

MIT.
