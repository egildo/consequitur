// The cost report of #6: preview, post and verification timed on editorial histories of 100, 1,000 and 10,000
// lines, for each consequitur source given, so a release can be held to the one before it on the same machine.
//
//   node scripts/cost.mjs <label>=<consequitur src/index.ts> [<label>=<src/index.ts> ...]
//
// The histories are built once, with the first source: comments with distinct texts, approvals from 49 distinct
// reviewers, revocations of them, and two goals that wait, the first to publish on the 50th reviewer's approval,
// the second to answer the publication with a request for changes. Each operation is then timed in a process of
// its own, so the memory one leaves does not weigh on the next: five calls to warm up, thirty timed, on Node with
// `total_allocated_bytes` (25 and later) for allocations. Peak memory is how far the process's resident high-water
// mark rose over the timed calls, above what loading the history took: a floor, not the whole.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import v8 from 'node:v8';

const root = join(import.meta.dirname, '..');
const T0 = Date.parse('2026-10-01T09:00:00.000Z');
const NOW = '2027-01-01T00:00:00.000Z';
const SIZES = [100, 1_000, 10_000];
const REVIEWERS = Array.from({ length: 50 }, (_, i) => `r${String(i).padStart(2, '0')}`);
const LAST = REVIEWERS.at(-1);
const WARMUPS = 5;
const TIMED = 30;

const load = (src) => import(pathToFileURL(resolve(src)).href);
const schemaOf = (c) => {
  const { schema, problems } = c.readSchema(JSON.parse(readFileSync(join(root, 'cases', 'editorial-review', 'schema.json'), 'utf8')), c.BASE_KIT);
  if (problems.length > 0) throw new Error(problems.join(' '));
  return schema;
};
const comment = { gist: 'comment', writer: 'user::aconti', payload: { text: 'misura' } };
const cascade = { gist: 'approve', writer: `user::${LAST}`, payload: { version: 'v1' } };

/** A line made as `stamp` makes it, without reading the chain again: its id is the recipe's hash of its five fields. */
async function chained(c, previous, draft, at) {
  const body = { previous, gist: draft.gist, writer: draft.writer, timestamp: new Date(at).toISOString(), payload: draft.payload };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.canonical([body.previous, body.gist, body.writer, body.timestamp, body.payload])));
  return { id: `sha256:${Buffer.from(digest).toString('hex')}`, ...body };
}

/** An editorial history of at least `size` lines, and its handles. */
async function historyOf(c, schema, size) {
  let state = c.emptyState(schema);
  let tick = 0;
  const posted = async (draft) => {
    const out = await c.post(state, draft, schema, new Date(T0 + tick++ * 1000).toISOString(), { confirmed: true, nonce: state.lines.length === 0 ? 'ef'.repeat(16) : undefined });
    if (out.refusal) throw new Error(`${draft.gist}: ${out.refusal.detail}`);
    state = out.state;
    return out.added[0];
  };
  const versioned = { $value: 'version' };
  await posted({ gist: 'submit', writer: 'user::aconti', payload: { title: 'Le biblioteche', version: 'v1', authors: ['aconti'], editor: 'drusso' } });
  await posted({ gist: 'request_review', writer: 'user::aconti', payload: { reviewers: REVIEWERS } });
  await posted({ gist: 'set_goal', writer: 'user::drusso', payload: { name: 'publish', then: 'publish', when: { line: { gist: 'approve', writer: `user::${LAST}`, payload: { version: versioned } } } } });
  await posted({ gist: 'set_goal', writer: 'user::drusso', payload: { name: 'answer', then: 'request_changes', when: { is: { $value: 'status' }, values: ['published'] } } });

  const approvals = [];
  let last = c.inOrder(state.lines).at(-1).id;
  for (let i = 0; state.lines.length < size; i++) {
    if (i % 10 === 0) {
      // every third real line takes back the oldest approval in force, by its own reviewer
      if (approvals.length > 0 && i % 30 === 0) {
        const { id, writer } = approvals.shift();
        await posted({ gist: 'approve_revoke', writer, payload: { target: id } });
      } else {
        const writer = `user::${REVIEWERS[(i / 10) % (REVIEWERS.length - 1)]}`;
        approvals.push({ id: (await posted({ gist: 'approve', writer, payload: { version: 'v1' } })).id, writer });
      }
      last = c.inOrder(state.lines).at(-1).id;
    } else {
      const line = await chained(c, last, { gist: 'comment', writer: 'user::aconti', payload: { text: `nota ${i}` } }, T0 + tick++ * 1000);
      state = { lines: [...state.lines, line], handles: state.handles };
      last = line.id;
    }
  }
  return state;
}

/** One operation, timed in this process. */
async function measure(src, file, op) {
  const c = await load(src);
  const schema = schemaOf(c);
  const state = JSON.parse(readFileSync(file, 'utf8'));
  const ops = {
    'preview a comment': () => c.dryRun(state, comment, schema, NOW),
    'post a comment': () => c.post(state, comment, schema, NOW, { confirmed: true }),
    'preview the cascade': () => c.dryRun(state, cascade, schema, NOW),
    'post the cascade': () => c.post(state, cascade, schema, NOW, { confirmed: true }),
    'verify each line': () => Promise.all(state.lines.map((l) => c.verify(l))),
    verifyThread: () => c.verifyThread(state.lines, { schema, handles: state.handles }),
  };
  if (!ops[op] || (op === 'verifyThread' && !c.verifyThread)) return null;
  for (let i = 0; i < WARMUPS; i++) await ops[op]();
  globalThis.gc?.();
  const allocated = () => v8.getHeapStatistics().total_allocated_bytes;
  const peakBefore = process.resourceUsage().maxRSS;
  const before = allocated();
  const times = [];
  for (let i = 0; i < TIMED; i++) {
    const t = performance.now();
    await ops[op]();
    times.push(performance.now() - t);
  }
  const bytes = before === undefined ? null : (allocated() - before) / TIMED;
  times.sort((a, b) => a - b);
  return { median: times[TIMED / 2], p95: times[Math.ceil(TIMED * 0.95) - 1], max: times.at(-1), allocated: bytes, peak: (process.resourceUsage().maxRSS - peakBefore) * 1024 };
}

if (process.argv[2] === '--measure') {
  console.log(JSON.stringify(await measure(process.argv[3], process.argv[4], process.argv[5])));
} else {
  const sources = process.argv.slice(2).map((arg) => arg.split('='));
  if (sources.length === 0) throw new Error('usage: node scripts/cost.mjs <label>=<src/index.ts> ...');
  const dir = mkdtempSync(join(tmpdir(), 'consequitur-cost-'));
  const builder = await load(sources[0][1]);
  const files = {};
  for (const size of SIZES) {
    const state = await historyOf(builder, schemaOf(builder), size);
    const run = await builder.dryRun(state, cascade, schemaOf(builder), NOW);
    console.error(`${state.lines.length} lines built; the cascade adds ${run.added.map((l) => l.gist).join(' → ')}`);
    files[size] = join(dir, `history-${size}.json`);
    writeFileSync(files[size], JSON.stringify(state));
  }
  const mb = (n) => (n === null ? '–' : `${(n / 2 ** 20).toFixed(1)} MB`);
  const rows = [`Node ${process.version}, ${WARMUPS} warmups and ${TIMED} timed calls each.`, '', '| Lines | Operation | Source | Median | p95 | Max | Allocated per call | Peak rise |', '|---:|---|---|---:|---:|---:|---:|---:|'];
  for (const size of SIZES) {
    for (const op of ['preview a comment', 'post a comment', 'preview the cascade', 'post the cascade', 'verify each line', 'verifyThread']) {
      for (const [label, src] of sources) {
        const out = JSON.parse(execFileSync(process.execPath, ['--expose-gc', import.meta.filename, '--measure', src, files[size], op], { encoding: 'utf8' }));
        if (out === null) continue;
        const ms = (n) => `${n.toFixed(1)} ms`;
        rows.push(`| ${size.toLocaleString('en')} | ${op} | ${label} | ${ms(out.median)} | ${ms(out.p95)} | ${ms(out.max)} | ${mb(out.allocated)} | ${mb(out.peak)} |`);
        console.error(rows.at(-1));
      }
    }
  }
  console.log(rows.join('\n'));
}
