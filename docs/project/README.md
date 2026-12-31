# Project

For whoever works on consequitur. Whoever uses it needs the other four shelves.

- [What is next](next.md) starts with a proposal for 0.9.1. Tabularius needs to record a reply written down by somebody else.
- [Known faults](known-faults.md): what the reviews found and nobody has fixed.
- [A real host](plan-a-real-host.md) follows the first release watched by `imprimatur`, from the local tag to an independent reading of the second copy.
- [What a post costs](cost.md) compares the 0.4 development build with 0.3.2 on editorial histories up to 10,000 lines.
- [How it got here](history.md): the plans, specs and reviews that are done, each linked at the commit that last held it.

## What the evidence rests on

Read the closing comments as well as the proposals. In particular, [#7](https://codeberg.org/egildo/consequitur/issues/7) supersedes the durable runtime suggested in #6. The authority owns storage, concurrency and recovery.

| Plan | What shipped | Where to test the claim |
|---|---|---|
| [#6 · Preserve a decision](https://codeberg.org/egildo/consequitur/issues/6) · 0.4 | A review binds confirmation to the consequences shown. Verification separates consistency, revision, declaration and projection. | [Review](../../packages/consequitur/test/review.test.ts), [verification](../../packages/consequitur/test/verify.test.ts), [ownership](../../packages/consequitur/test/ownership.test.ts) and [0.3.2 histories](../../packages/consequitur/test/baseline.test.ts) |
| [#7 · Publish and recover it](https://codeberg.org/egildo/consequitur/issues/7) · 0.5 | A host can show a whole batch once and return the original answer after a restart. Outside work needs its own evidence. | [Twelve host checks](../../packages/consequitur/examples/checks.ts), [two hosts and deliberately broken variants](../../packages/consequitur/test/authority.test.ts), [release worker](../../packages/consequitur/examples/release-worker.ts) |
| [#8 · Read it years later](https://codeberg.org/egildo/consequitur/issues/8) · 0.6 | Kit registration is checked. A fingerprint identifies conf. An old poll shows why the authority also keeps the implementation and the requests. | [Compatibility example](../../packages/consequitur/test/old-thread.test.ts), [kit checks](../../packages/consequitur-scenarios/test/conformance.test.ts) and [fingerprints](../../cases/fingerprints.json) |

For the design, see [how it works](../explanation/how-it-works.md). For the public contract use the [reference](../reference/README.md). For upgrades use the [changelog](../../CHANGELOG.md).

## Run the evidence

From the repository root use pnpm 10 and Node 24 for development. The [checks](../../.github/workflows/checks.yml) run on every pushed branch and proposed change, and the [publish workflow](../../.github/workflows/publish.yml) repeats them on a tag, except the playground build. Both also run the packed consumer on Node 20. The TypeScript examples need a Node with type stripping enabled.

```sh
pnpm install --frozen-lockfile
node packages/consequitur/examples/host.ts lost
node packages/consequitur/examples/release-worker.ts overtaken
node packages/consequitur/examples/old-thread.ts tally
node packages/consequitur/examples/old-thread.ts cap
pnpm typecheck
pnpm test
pnpm build:packages
pnpm consumer
pnpm build
```

[The consumer check](../../scripts/consumer.mjs) packs every package, installs them in an empty directory and runs the imports, the quickstart, the case fingerprints, the course with its own kit and a consolidation on the current Node. Where Node has `node:sqlite`, it also opens, closes and verifies a stored thread. It also installs the core alone and runs a kit written by hand there. To exercise both release runtimes, run `node scripts/consumer.mjs /path/to/node20 /path/to/node24` instead. The last build above is the playground.
