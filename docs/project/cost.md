# What a post costs

The cost report of [#6](https://codeberg.org/egildo/consequitur/issues/6): preview, post and verification on editorial histories of 100, 1,000 and 10,000 lines, against 0.3.2 on the same machine. It is a measure to hold a release to the one before, not a promise of service.

## How it is made

```bash
node scripts/cost.mjs 0.4-dev=packages/consequitur/src/index.ts 0.3.2=<0.3.2's packages/consequitur/src/index.ts>
```

The other source is a release's `src`, taken with `git archive v0.3.2 packages/consequitur/src` into a folder of its own, with this checkout's `packages/consequitur/node_modules` linked beside it.

- **The histories** are built once, with the first source given, and read by every source: comments with distinct texts, approvals from 49 distinct reviewers, a third of them taken back, and two goals that wait, one to publish on the 50th reviewer's approval, the other to answer the publication with a request for changes.
- **The operations**: a comment, previewed and posted; the 50th approval, previewed and posted, which sets off both goals (approve → publish → request_changes, and the records); every line's hash checked; and `verifyThread` with the schema and the handles, which 0.3.2 does not have.
- **Each operation** is timed in a Node process of its own: five calls to warm up, then thirty timed. Allocated is V8's `total_allocated_bytes` over the thirty, per call. Peak rise is how far the process's resident high-water mark rose over the timed calls above what loading the history took: a floor, and noisy, since a collection can fall in or out of the window.

## December 2026

Apple M1 Max, 32 GB, Node v25.6.1, five warmups and thirty timed calls each.

| Lines | Operation | Source | Median | p95 | Max | Allocated per call | Peak rise |
|---:|---|---|---:|---:|---:|---:|---:|
| 100 | preview a comment | 0.4-dev | 1.1 ms | 1.5 ms | 1.8 ms | 2.3 MB | 0.6 MB |
| 100 | preview a comment | 0.3.2 | 1.1 ms | 1.5 ms | 1.7 ms | 2.0 MB | 0.7 MB |
| 100 | post a comment | 0.4-dev | 1.1 ms | 1.5 ms | 1.8 ms | 2.4 MB | 0.6 MB |
| 100 | post a comment | 0.3.2 | 1.1 ms | 1.4 ms | 1.7 ms | 2.1 MB | 0.7 MB |
| 100 | preview the cascade | 0.4-dev | 2.0 ms | 2.6 ms | 2.9 ms | 3.8 MB | 4.8 MB |
| 100 | preview the cascade | 0.3.2 | 2.0 ms | 2.5 ms | 2.9 ms | 3.6 MB | 4.6 MB |
| 100 | post the cascade | 0.4-dev | 2.0 ms | 2.5 ms | 3.0 ms | 3.6 MB | 4.7 MB |
| 100 | post the cascade | 0.3.2 | 1.9 ms | 2.4 ms | 3.0 ms | 3.4 MB | 4.6 MB |
| 100 | verify each line | 0.4-dev | 1.1 ms | 1.4 ms | 1.4 ms | 1.3 MB | 4.0 MB |
| 100 | verify each line | 0.3.2 | 1.1 ms | 1.4 ms | 1.5 ms | 1.3 MB | 4.0 MB |
| 100 | verifyThread | 0.4-dev | 2.2 ms | 2.7 ms | 2.9 ms | 2.2 MB | 0.6 MB |
| 1,000 | preview a comment | 0.4-dev | 4.1 ms | 6.3 ms | 7.5 ms | 10.2 MB | 0.4 MB |
| 1,000 | preview a comment | 0.3.2 | 3.9 ms | 5.3 ms | 6.3 ms | 9.9 MB | 0.0 MB |
| 1,000 | post a comment | 0.4-dev | 4.2 ms | 5.7 ms | 6.4 ms | 10.2 MB | 0.5 MB |
| 1,000 | post a comment | 0.3.2 | 4.0 ms | 6.8 ms | 7.4 ms | 9.9 MB | 4.6 MB |
| 1,000 | preview the cascade | 0.4-dev | 8.2 ms | 9.6 ms | 10.7 ms | 17.7 MB | 8.7 MB |
| 1,000 | preview the cascade | 0.3.2 | 7.9 ms | 9.9 ms | 11.0 ms | 17.6 MB | 8.5 MB |
| 1,000 | post the cascade | 0.4-dev | 8.0 ms | 9.6 ms | 10.7 ms | 17.8 MB | 0.8 MB |
| 1,000 | post the cascade | 0.3.2 | 7.5 ms | 8.9 ms | 10.2 ms | 17.9 MB | 0.6 MB |
| 1,000 | verify each line | 0.4-dev | 8.6 ms | 9.7 ms | 11.4 ms | 9.2 MB | 36.7 MB |
| 1,000 | verify each line | 0.3.2 | 8.5 ms | 10.0 ms | 12.8 ms | 9.2 MB | 36.7 MB |
| 1,000 | verifyThread | 0.4-dev | 16.8 ms | 24.6 ms | 24.7 ms | 12.6 MB | 0.7 MB |
| 10,000 | preview a comment | 0.4-dev | 37.7 ms | 50.8 ms | 58.6 ms | 92.0 MB | 119.0 MB |
| 10,000 | preview a comment | 0.3.2 | 37.1 ms | 47.8 ms | 56.9 ms | 90.7 MB | 97.5 MB |
| 10,000 | post a comment | 0.4-dev | 36.9 ms | 52.7 ms | 55.7 ms | 92.1 MB | 100.8 MB |
| 10,000 | post a comment | 0.3.2 | 37.5 ms | 52.4 ms | 56.2 ms | 91.0 MB | 116.2 MB |
| 10,000 | preview the cascade | 0.4-dev | 75.7 ms | 93.7 ms | 93.9 ms | 170.0 MB | 134.9 MB |
| 10,000 | preview the cascade | 0.3.2 | 73.3 ms | 85.0 ms | 91.7 ms | 168.5 MB | 73.7 MB |
| 10,000 | post the cascade | 0.4-dev | 72.7 ms | 93.2 ms | 101.5 ms | 170.0 MB | 128.8 MB |
| 10,000 | post the cascade | 0.3.2 | 70.8 ms | 83.1 ms | 90.2 ms | 168.4 MB | 74.6 MB |
| 10,000 | verify each line | 0.4-dev | 81.9 ms | 92.6 ms | 93.6 ms | 88.6 MB | 20.0 MB |
| 10,000 | verify each line | 0.3.2 | 81.1 ms | 93.0 ms | 97.2 ms | 88.6 MB | 47.8 MB |
| 10,000 | verifyThread | 0.4-dev | 158.3 ms | 170.3 ms | 171.8 ms | 117.4 MB | 46.5 MB |

- **No slower than 0.3.2.** Time and allocations are within a few per cent at every size: noise on one laptop. The table has not been run again since. On 25 December 2026, before 0.9, a preview of a comment on 1,000 lines allocated 8.8 MB against 8.3 MB in 0.8.0. The time was not compared, since the machine was busy. Peak rise varies from run to run by more than the two versions differ.
- **A regression found, and undone.** The first run had 0.4-dev 20% slower at 10,000 lines (46 ms against 38 for a comment, 90 against 75 for the cascade). A profile put all of it in the chain walk, which since #3 built a set of every id on each call to find one held twice. The set is now built only once the walk has found something wrong: a walk that ends by itself having read every line read no id twice. The table is the run after.
- **Linear in the lines**: from 1,000 to 10,000 lines, ten times the lines costs about nine times as much; below that a fixed cost weighs. A post reads the whole thread several times over, once a round; incremental reading stays out of scope (#6, scope).
- **`verifyThread` costs about twice the hashes alone**: it hashes every line, walks the chain and reads the thread to compare the projection.

Not measured here: histories of other cases, the KDL reader, the playground, storage, and a machine other than this one.
