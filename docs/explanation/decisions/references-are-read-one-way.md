# References are read one way

Status: settled 2026-12-24, built for the release after 0.8.0.

## Context

A reference, `{ "$value": "lead" }`, was read in four ways: by admission, by the rules, by a condition and by a law. A goal could fire on a check with a hole in it, and two equal lists were equal only when they were one object in memory. [The review after 0.8](../../project/review-after-0.8.md) shows both.

Correcting this changes what some stored lines mean. The library promises that a thread read with the same schema and kit keeps its reading in every release.

## Decision

- References are read as [one table](../../reference/conditions.md#what-a-reference-reads) says, for every schema.
- Admission and `readSchema` refuse what nobody could have meant, for every schema.
- The promise is broken once, and [the changelog](../../../CHANGELOG.md#what-a-version-number-says) says so. Nobody but the author has threads.

## What was weighed

**A key in the schema's head**, `edition: 2`, that asked for the corrected reading and left old schemas on the old one. It was built, and removed the same day before any release. It kept the promise, and it made the engine carry two readings, a table with two columns and a line every new schema had to remember, all for readers who do not exist.

**Taking the reading from the release number or from the schema's `version`.** The first gives one thread two readings on two machines. The second belongs to the domain, and says nothing of the library.

## Consequences

The correction gets dearer with every thread somebody else opens. Once others keep threads, a change like this one needs a way to keep the old reading, and the key above is a known one.

The [histories of 0.3.2](../../../packages/consequitur/test/baseline.test.ts) still read as they did: none of them holds what changed.
