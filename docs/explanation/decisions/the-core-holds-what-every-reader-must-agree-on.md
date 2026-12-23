# The core holds what every reader must agree on

Status: settled 2026-12-23, built for 0.8.0 ([plan](../../project/plan-a-core-and-its-modules.md)).

## Context

Installing `consequitur` brought everything: the engine, the rules most schemas start from, a scenario player and the replay that consolidates two threads. Nobody could see where the engine ended, neither a host nor someone writing a kit. The base kinds used three functions that were not exported, so an outside author could not have written them.

## Decision

**A part is core when every reader of every thread must agree on it, whatever its kit, or when the core itself reads it. Everything else is a module.** A module is a package of its own, added when it is needed: `consequitur-base-kit`, `consequitur-scenarios`, `consequitur-consolidation`, `consequitur-kdl`, `consequitur-render`. The core imports no module, and modules are written with its public exports only, so it also exports `has`, `isRecord` and `revokeOf`.

**The handles `value` and `set` stay in the core.** Conditions read them as `$value` and `$set`, a hole is a missing `value`, and a schema's head declares the sets. The rules and laws that write and judge them are not read by the core and are in the base kit. A new rule that states into `value` needs only the core.

**Modules meet in a kit.** `combineKits` joins the kits a host needs. There is no register, no hook and no discovery, so a kit stays a plain value and an old thread can be read with the kit it was written under.

## Nuance

**The precedent is ProseMirror.** `prosemirror-model` requires a node type named `text`, since it reads it, and leaves paragraphs to `prosemirror-schema-basic`. tiptap ships a starter kit, one package that brings the usual extensions at once (both from memory, not re-read for this decision). We have no package that installs them all: it would hide the boundary this decision draws. `consequitur-base-kit` is rules and laws only.

**One package with subpath exports** was weighed. It moves less and publishes one name. It also installs everything for everybody, and the boundary is then a convention of paths, which no manifest states.

**The handles in the base kit** were weighed. The core would then ship no kind at all. It would still read two of them by name, in conditions, holes and the schema's head, so it would depend on kinds it did not have.

## Consequences

A breaking release: the names that left the core keep their spelling and move to one package each, listed in the [changelog](../../../CHANGELOG.md). No line, id, fingerprint, schema or reading changes.

The modules take the core as a peer dependency. As an ordinary one, a module could bring a second copy of it, and the two `value` handles would then be two kinds of one name.

It costs six packages to publish where there were three, one more line to install and import for almost everybody, three more names the core has to keep, and a cycle of development dependencies between the core and the modules its tests use. The six versions move together until one has a reason to leave.
