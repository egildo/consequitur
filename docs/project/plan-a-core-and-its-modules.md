# Plan: a core and its modules

Built on 23 December 2026 and released in [0.8.0](../../CHANGELOG.md#080--2026-12-24) on 24 December. It moves code between packages. The line format, ids, fingerprints, schemas and readings do not change.

In 0.7 you install `consequitur` and get everything: the engine, the rules most schemas start from, a scenario player and the replay that consolidates two threads. You cannot see where the engine ends, and neither can someone writing a kit. **This plan makes the engine a core that stands alone, and everything built on it a package you add when you need it**, as [ProseMirror](https://prosemirror.net/docs/guide/) does.

## 1. What is core

A part is core when every reader of every thread must agree on it, whatever its kit, or when the core itself reads it. Everything else is a module.

| Package | Holds | You add it when |
|---|---|---|
| `consequitur` | The thread, conditions, schemas, the reading, posting, offers and verification. The handles `value` and `set`. The types a kind is written against, and `combineKits` | Always |
| `consequitur-base-kit` | `BASE_KIT`: the rules `value`, `collect-writer`, `join`, `leave`, and the laws `keeps-set`, `keeps-goals`, `matches-target`, `settles` | You write a schema with the usual rules. Almost everybody |
| `consequitur-scenarios` | A story played on a thread, one saved from a thread, and `checkKit` | You keep templates, or test a schema or a kit |
| `consequitur-consolidation` | `deriveSchema`, `consolidate`, `startDrill`, `stepDrill` | You make one thread out of two |
| `consequitur-kdl` | A schema in KDL | You write schemas by hand |
| `consequitur-render` | A reading in the DOM | You show a thread on a screen |

```text
consequitur ◄── consequitur-base-kit
            ◄── consequitur-scenarios ◄── consequitur-consolidation
            ◄── consequitur-kdl
            ◄── consequitur-render
```

- **The arrows go one way.** The core imports no module, and `consequitur-consolidation` is the only module that imports another.
- **`value` and `set` stay in the core.** Conditions read them as `$value` and `$set`, a hole is a missing `value`, and a schema's head declares the sets. ProseMirror's core does the same with the node type `text`: it requires one by name, and leaves paragraphs to `prosemirror-schema-basic`. So a new rule that states into `value` needs only the core.
- **Each name is the word the documents already use.** `consequitur-base-kit` exports `BASE_KIT`, and the reference has a page called scenarios and one called consolidation. `consequitur-kit` was weighed and left: «the kit» is the one a host puts together.
- **No package that installs them all.** It would hide the boundary this plan draws.

## 2. How modules meet

A module that adds kinds exports a kit, whole or partial. A host puts them together:

```ts
import { combineKits, readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

const kit = combineKits(BASE_KIT, { rules: [sumRule] });
const { schema, problems } = readSchema(json, kit);
```

`combineKits(...kits: Partial<Kit>[]): Kit` joins the three lists in the order given. The same kind object in two kits counts once, since two modules may both bring `valueHandle`. Two different kinds under one name both stay, and `readSchema` refuses the kit, as it does today. It takes no options and checks nothing itself.

There is no register, no hook and no discovery. A kit stays a plain value, which is what lets an old thread be read with the kit it was written under.

## 3. What the core must open

The modules are written with public exports only. Today's base kinds use three functions that are not public, so an outside author could not have written them. The core exports `has`, `isRecord` and `revokeOf`, and nothing else for this purpose.

## 4. What changes for you

It is a breaking release, so the second number moves. A name that leaves `consequitur` keeps its spelling and moves to one package:

| Import from | Names |
|---|---|
| `consequitur-base-kit` | `BASE_KIT`, `valueRule`, `collectWriterRule`, `joinRule`, `leaveRule`, `keepsSet`, `keepsGoals`, `matchesTarget`, `settles` |
| `consequitur-scenarios` | `playScenario`, `readScenarios`, `resolve`, `draftOf`, `prune`, `stepsOf`, `holed`, `replayed`, `checkKit`, and the types `Io`, `Labels`, `Played`, `Pruned`, `Scenario`, `Step` |
| `consequitur-consolidation` | `deriveSchema`, `consolidate`, `startDrill`, `stepDrill`, and the types `Answer`, `DerivedSchema`, `SchemaConflict`, `Consolidation`, `Source`, `Choice`, `Drill`, `Stop` |

No stored thread, schema or fingerprint needs a change.

## 5. How it gets built

Sonnet agents do the work on one branch, `modules-0.8`. One moves the code; the others start when it is green, each on files of its own.

1. **The move.** Files go with `git mv`, so their history follows. Tests go with what they test when they test one module, and stay in the core when they test the engine through the base kit. The core then has `consequitur-base-kit` among its development dependencies, as `prosemirror-model` has `prosemirror-test-builder`.
2. **The boundary, tested.** Each package's test reads its imports and fails on one the table above does not allow. `combineKits` has tests of its own. The packed consumer installs all six packages, and also the core alone, with a small kit written by hand.
3. **The documents.** Reference, guides, tutorial, READMEs, the changelog with its table of moved names, and a decision that says what is core and why.
4. **A review by agents who did not write it**, then the merge.

It is done when:

- typecheck, all tests, the builds and the packed consumer pass on Node 20 and 24;
- `test/baseline` and `cases/fingerprints.json` pass **with their data unchanged**;
- no test has been removed or loosened: the count is at least today's;
- the core's sources import nothing but `kdlet-guards`.

## 6. Left out

- **An organisation or a scope on npm.** The names follow `consequitur-kdl` and `consequitur-render`.
- **Versions of their own.** The six packages move together. One can leave the group when it has a reason to.
- **Making `$value` and `$set` pluggable.** No case has asked for a third reference to a handle. A rule that needs a guard to read its result states it under a key of `value`.
- **Publishing.** Three names are new on npm, and the publish workflow has never published a new name by trusted publishing. Their first version needs the owner, before the tag, [published by hand with pnpm](../explanation/how-it-works.md#publishing).
