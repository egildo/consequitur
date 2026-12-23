# Project

Start with [the next work](next.md). The three architectural plans on Codeberg are closed. The last release is [0.7.0](https://codeberg.org/egildo/consequitur/src/tag/v0.7.0), on 23 December 2026. The next work is a proposal, with no release assigned. A plan drawn from it, [the facts of a decision belong together](plan-facts-belong-together.md), is complete: its first part is in 0.6.1, and the other two are in 0.7.0. Another, [a real host](plan-a-real-host.md), has its first step built and waits for a real release to watch. The current plan is [a core and its modules](plan-a-core-and-its-modules.md), built for 0.8.0 and not yet released. [A review of 0.8](review-0.8.md) says what to correct before it goes out, and what to discuss.

## What the three plans established

Read the closing comments as well as the proposals. In particular, [#7](https://codeberg.org/egildo/consequitur/issues/7) supersedes the durable runtime suggested in #6. The authority owns storage, concurrency and recovery.

| Plan | What shipped | Where to test the claim |
|---|---|---|
| [#6 · Preserve a decision](https://codeberg.org/egildo/consequitur/issues/6) · 0.4 | A review binds confirmation to the consequences shown. Verification separates consistency, revision, declaration and projection. | [Review](../../packages/consequitur/test/review.test.ts), [verification](../../packages/consequitur/test/verify.test.ts), [ownership](../../packages/consequitur/test/ownership.test.ts) and [0.3.2 histories](../../packages/consequitur/test/baseline.test.ts) |
| [#7 · Publish and recover it](https://codeberg.org/egildo/consequitur/issues/7) · 0.5 | A host can show a whole batch once and return the original answer after a restart. Outside work needs its own evidence. | [Twelve host checks](../../packages/consequitur/examples/checks.ts), [two hosts and deliberately broken variants](../../packages/consequitur/test/authority.test.ts), [release worker](../../packages/consequitur/examples/release-worker.ts) |
| [#8 · Read it years later](https://codeberg.org/egildo/consequitur/issues/8) · 0.6 | Kit registration is checked. A fingerprint identifies conf. An old poll shows why the authority also keeps the implementation and the requests. | [Compatibility example](../../packages/consequitur/test/old-thread.test.ts), [kit checks](../../packages/consequitur-scenarios/test/conformance.test.ts) and [fingerprints](../../cases/fingerprints.json) |

For the design, see [how it works](../explanation/how-it-works.md). For the public contract use the [reference](../reference/README.md). For upgrades use the [changelog](../../CHANGELOG.md).

## Run the evidence

From the repository root use pnpm 10 and Node 24 for development. The [publish workflow](../../.github/workflows/publish.yml) also runs the packed consumer on Node 20. The TypeScript examples need a Node with type stripping enabled.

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

[The consumer check](../../scripts/consumer.mjs) packs all six packages, installs them in an empty directory and runs the imports, the quickstart, the case fingerprints, the course with its own kit and a consolidation on the current Node. It also installs the core alone and runs a kit written by hand there. To exercise both release runtimes, run `node scripts/consumer.mjs /path/to/node20 /path/to/node24` instead. The last build above is the playground.

## Archive

- [Extraction plan](plan.md) covers rounds 1–24 and the founding decisions.
- [Specs](specs/) record what each round proposed and built. They stay as written.
- [What a post costs](cost.md) compares the 0.4 development build with 0.3.2 on editorial histories up to 10,000 lines.
- [What did not fit](misfits.md) records the five questions the editorial case raised. All five were answered.
