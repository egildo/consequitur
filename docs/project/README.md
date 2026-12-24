# Project

Start with [the road to 0.9](next.md) and [the review after 0.8](review-after-0.8.md). The latest release is [0.8.0](https://codeberg.org/egildo/consequitur/src/tag/v0.8.0), on 24 December 2026. The work proposed for 0.9 is open for discussion.

- [The facts of a decision belong together](plan-facts-belong-together.md) shipped in 0.6.1 and 0.7.0. It covers retractions, contracts on consolidation and a course with its own rule.
- [A core and its modules](plan-a-core-and-its-modules.md) shipped in 0.8.0. The six packages share a version. See [the upgrade instructions](../../CHANGELOG.md#upgrading-from-070).
- [What a reference reads](plan-what-a-reference-reads.md) is built and not released. It adds `edition: 2` and a stricter admission.
- [How far a post runs](settling-and-limits.md) investigates the bound on settling, deep nesting and the key `__proto__`. It changes nothing and asks for decisions.
- [A real host](plan-a-real-host.md) is in progress. The SQLite store is built. The next evidence is a real release watched by `imprimatur`.

## What the three plans established

Read the closing comments as well as the proposals. In particular, [#7](https://codeberg.org/egildo/consequitur/issues/7) supersedes the durable runtime suggested in #6. The authority owns storage, concurrency and recovery.

| Plan | What shipped | Where to test the claim |
|---|---|---|
| [#6 · Preserve a decision](https://codeberg.org/egildo/consequitur/issues/6) · 0.4 | A review binds confirmation to the consequences shown. Verification separates consistency, revision, declaration and projection. | [Review](../../packages/consequitur/test/review.test.ts), [verification](../../packages/consequitur/test/verify.test.ts), [ownership](../../packages/consequitur/test/ownership.test.ts) and [0.3.2 histories](../../packages/consequitur/test/baseline.test.ts) |
| [#7 · Publish and recover it](https://codeberg.org/egildo/consequitur/issues/7) · 0.5 | A host can show a whole batch once and return the original answer after a restart. Outside work needs its own evidence. | [Twelve host checks](../../packages/consequitur/examples/checks.ts), [two hosts and deliberately broken variants](../../packages/consequitur/test/authority.test.ts), [release worker](../../packages/consequitur/examples/release-worker.ts) |
| [#8 · Read it years later](https://codeberg.org/egildo/consequitur/issues/8) · 0.6 | Kit registration is checked. A fingerprint identifies conf. An old poll shows why the authority also keeps the implementation and the requests. | [Compatibility example](../../packages/consequitur/test/old-thread.test.ts), [kit checks](../../packages/consequitur-scenarios/test/conformance.test.ts) and [fingerprints](../../cases/fingerprints.json) |

For the design, see [how it works](../explanation/how-it-works.md). For the public contract use the [reference](../reference/README.md). For upgrades use the [changelog](../../CHANGELOG.md).

## Run the evidence

From the repository root use pnpm 10 and Node 24 for development. The [checks](../../.github/workflows/checks.yml) run on every pushed branch and proposed change, and the [publish workflow](../../.github/workflows/publish.yml) repeats them on a tag. Both also run the packed consumer on Node 20. The TypeScript examples need a Node with type stripping enabled.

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

- [The assessment after 0.6](review-0.6.md) includes the original retraction and course experiments.
- [The pre-release review of 0.8](review-0.8.md) and [its findings](review-0.8-findings.md) distinguish the changes made before publication from the remaining proposals.
- [Extraction plan](plan.md) covers rounds 1–24 and the founding decisions.
- [Specs](specs/) record what each round proposed and built. They stay as written.
- [What a post costs](cost.md) compares the 0.4 development build with 0.3.2 on editorial histories up to 10,000 lines.
- [What did not fit](misfits.md) records the five questions the editorial case raised. All five were answered.
