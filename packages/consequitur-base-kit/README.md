# consequitur-base-kit

**The rules and laws most consequitur schemas start from.**

`BASE_KIT` holds the handles `value` and `set`, the rules `value`, `collect-writer`, `join` and `leave`, and the laws `keeps-set`, `keeps-goals`, `matches-target` and `settles`. Each rule and law is exported on its own too.

```sh
npm install consequitur-base-kit consequitur
```

```ts
import { readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

const { schema, problems } = readSchema(json, BASE_KIT);
```

A module that adds kinds of its own is put together with this one by `combineKits`, from `consequitur`.

Peer dependency: `consequitur`, so that this package and yours share one copy.

## Documents

The documents are in five shelves: [tutorial](https://codeberg.org/egildo/consequitur/src/branch/main/docs/tutorial/), [how-to guides](https://codeberg.org/egildo/consequitur/src/branch/main/docs/how-to/), [reference](https://codeberg.org/egildo/consequitur/src/branch/main/docs/reference/), [explanation](https://codeberg.org/egildo/consequitur/src/branch/main/docs/explanation/) and [project](https://codeberg.org/egildo/consequitur/src/branch/main/docs/project/), all in [`docs/`](https://codeberg.org/egildo/consequitur/src/branch/main/docs/) of the repository.

MIT.
