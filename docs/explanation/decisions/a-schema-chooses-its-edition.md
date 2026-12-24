# A schema chooses its edition

Status: built 2026-12-24 for the release after 0.8.0, with [the plan](../../project/plan-what-a-reference-reads.md). The owner has still to confirm it, the key's name included.

## Context

A reference, `{ "$value": "lead" }`, was read in four ways: by admission, by the rules, by a condition and by a law. A goal could fire on a check with a hole in it, and two equal lists were equal only when they were one object in memory. [The review after 0.8](../../project/review-after-0.8.md) shows both.

Correcting this changes what stored lines mean. The library promises that a thread read with the same schema and kit keeps its reading in every release.

## Decision

- A schema's head may hold `edition: 2`. References are then read as [one table](../../reference/conditions.md#what-a-reference-reads) says. Without the key a schema is read as 0.8 reads it.
- The key has one value and is never written for the first edition, so old fingerprints stand.
- It goes with `name` and `version`. A thread declares those two, so a new edition needs a new version.
- What may be written from now on is a separate question. New refusals hold for every schema, unless they would leave a stored thread with no schema to read it.

## What was weighed

**Correcting the reading for everybody**, once, with a note. It is the least code. It breaks the promise for people we cannot count, and an outcome already written would stand beside a condition that never held.

**Taking the reading from the release number or from the schema's `version`.** The first gives one thread two readings on two machines. The second belongs to the domain, and says nothing of the library.

**The names `reading` and `references`.** The first already names what the engine returns and the act of reading. The second looks like a list. Rust calls the same device an edition.

## Consequences

The engine carries two ways of reading for as long as it carries the first. They part in few places, each marked by the key, and the histories written by 0.8.0 hold the first in place. A third edition would be another value of the same key.

An author who does not know of the key gets the first edition. The guide to writing a schema and the reference both say to write it.
