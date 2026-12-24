// Observations at v0.8.0. Run with Node 24 against the original reader, given as another checkout: later code refuses
// the first of them (`packages/consequitur/test/references.test.ts`).
//
//   mkdir old && git archive v0.8.0 | tar -x -C old && (cd old && pnpm install --frozen-lockfile)
//   node scripts/review-0.8.mjs old
//
// All threads and schema variations live in memory. See docs/project/next.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.argv[2]) throw new Error('Name a checkout of v0.8.0: node scripts/review-0.8.mjs <folder>.');
const root = pathToFileURL(`${resolve(process.argv[2])}/`);
const { admit, dryRun, emptyState, post, readSchema, verifyThread, withContracts } = await import(new URL('packages/consequitur/src/index.ts', root).href);
const { BASE_KIT } = await import(new URL('packages/consequitur-base-kit/src/index.ts', root).href);

const json = path => JSON.parse(readFileSync(new URL('cases/' + path, root), 'utf8'));
const warehouse = () => json('warehouse-arrival/schema.json');
const now = '2026-12-24T10:00:00.000Z';
const draft = (gist, payload) => ({ gist, writer: 'user::ana', payload });
const open = draft('open', { name: 'W', team: ['ana'] });

function thread(raw) {
  const read = readSchema(raw, BASE_KIT);
  assert.deepEqual(read.problems, []);
  let schema = read.schema;
  let state = emptyState(schema);
  return {
    attach(contracts) { schema = withContracts(schema, contracts); },
    refusal: d => admit(state.lines, d, schema, now)?.code,
    async send(d) {
      const options = { nonce: '0.8-review' };
      const { review } = await dryRun(state, d, schema, now, options);
      assert.ok(review, d.gist);
      const result = await post(state, d, schema, now, { ...options, reviewed: review });
      assert.equal(result.refusal, undefined);
      state = result.state;
      return { ...result, review };
    },
    async verify() {
      const { lines, handles } = JSON.parse(JSON.stringify(state));
      const { claims, findings } = await verifyThread(lines, { schema, handles });
      assert.deepEqual(findings, []);
      assert.equal(claims.projection, 'agrees');
    },
  };
}

// The warehouse's 'closed' gist reserves 'status'. Vary only the fill binding.
{
  const raw = warehouse();
  raw.gists.find(g => g.gist === 'fill').rules[0].where = { use: 'data' };
  const t = thread(raw);
  await t.send(open);
  const close = { key: 'status', value: 'closed' };
  assert.equal(t.refusal(draft('fill', { ...close, use: 'data' })), 'invalid-payload');
  const dormant = draft('fill', { ...close, use: { $value: 'mode' } });
  const first = await t.send(dormant);
  assert.equal(first.reading.expected.value.status, undefined);

  // The host tightens its contract between the two fills.
  t.attach({
    fill: {
      '~standard': {
        version: 1,
        vendor: 'warehouse',
        validate: value => typeof value.use === 'string' ? { value } : { issues: [{ message: 'use must be a string' }] },
      },
    },
  });
  assert.equal(t.refusal(dormant), 'invalid-payload');
  const later = await t.send(draft('fill', { key: 'mode', value: 'data', use: 'data' }));
  assert.equal(later.state.handles.value.status, 'closed');
  assert.ok(later.review.changes.some(c => c.key === 'status' && c.after === 'closed'));
  assert.ok(!later.state.lines.some(l => l.gist === 'closed'));
  await t.verify();
  console.log('A later fill sets a reserved key. The review shows it and the projection agrees.');
}

// Only the unrelated comment and its revocation change between checks.
for (const value of [1, { n: 1 }, ['ana']]) {
  const raw = warehouse();
  raw.gists.push(
    { gist: 'check', writers: ['user'], rules: [], when: { is: { $draft: 'v' }, values: [{ $value: 'v' }] } },
    { gist: 'undo', writers: ['user'], rules: [{ rule: 'revoke', from: 'target', gists: ['comment'] }] },
  );
  const t = thread(raw);
  await t.send(open);
  const start = await t.send(draft('fill', { key: 'v', value }));
  const check = draft('check', { v: { $value: 'v' } });
  assert.equal(t.refusal(check), undefined);
  const expected = value === 1 ? undefined : 'not-now';
  assert.equal(t.refusal(draft('check', { v: value })), expected);
  const comment = await t.send(draft('comment', { unused: { $value: 'v' } }));
  assert.equal(t.refusal(check), expected);
  const end = await t.send(draft('undo', { target: comment.added[0].id }));
  assert.equal(t.refusal(check), expected);
  assert.deepEqual(end.reading.inForce, [...start.reading.inForce, end.added[0].id]);
  assert.deepEqual(end.state.handles, start.state.handles);
}
console.log('A revoked comment changes admission for a list or object. The number is unaffected.');

// One case loses a list item. The other finds the whole list through a different source.
for (const key of ['second', 'lead']) {
  const t = thread(warehouse());
  await t.send(open);
  await t.send(draft('memo', { assignTo: ['ana'] }));
  if (key === 'lead') await t.send(draft('fill', { key, value: 'ana', note: { $value: 'name' } }));
  const assignTo = key === 'second' ? ['ana', { $value: key }] : [{ $value: key }];
  const when = { line: { gist: 'memo', payload: { assignTo } } };
  const { reading, added } = await t.send(draft('set_goal', { name: 'match', when, then: 'notice' }));
  assert.deepEqual(reading.holes, [{ key, lines: [added[0].id] }]);
  assert.equal(reading.goals[0].met, true);
  assert.equal(added[1].gist, 'notice');
  if (key === 'second') {
    const later = await t.send(draft('fill', { key, value: 'bob' }));
    assert.equal(later.reading.goals[0].met, false);
    assert.equal(later.reading.goals[0].outcome, added[1].id);
  }
  await t.verify();
  console.log('The goal fires while its own check still lists a hole for', key);
}

const { steps } = json('release-2/scenarios.json').find(s => s.id === 'approved-after-failure');
const step = name => {
  const { writer, gist, payload } = steps.find(s => s.label === name);
  return { writer, gist, payload };
};
const rebuild = structuredClone(step('build-r1'));
rebuild.payload.outputs['consequitur-1.0.0.tgz'] = 'sha256:bbbbbb';

for (const failed of [false, true]) {
  const t = thread(json('release-2/schema.json'));
  for (const name of ['open', 'tag-r1', 'build-r1', 'approve-r1']) await t.send(step(name));
  if (failed) await t.send(step('failed-r1'));
  await t.send(rebuild);
  if (failed) {
    const { review } = await t.send(step('approve-r1'));
    assert.equal(review.actions[0].gist, 'approved');
    assert.deepEqual(review.changes, []);
    assert.deepEqual(review.owed, []);
  } else {
    assert.equal(t.refusal(step('approve-r1')), 'not-now');
  }
  await t.send(step('tag-r2'));
  await t.send(step('build-r2'));
  if (!failed) {
    assert.equal(t.refusal(step('approve-r2')), 'not-now');
    continue;
  }
  const { review, reading } = await t.send(step('approve-r2'));
  assert.deepEqual(review.owed, []);
  assert.deepEqual(reading.denunciations, [{ sort: 'line', gist: 'published', kin: 'system' }]);
  assert.equal(t.refusal(step('publish-r1-late')), 'not-now');
}
console.log('One failure answers two approvals of R1. Switching to R2 adds no new kind of work.');

// Trial only. The host supplies a fresh literal attempt per approval and checks
// the build separately. A failure is an answer only to the attempt it names.
{
  const raw = json('release-2/schema.json');
  raw.name = 'release-trial';
  const gist = name => raw.gists.find(g => g.gist === name);
  gist('approved').rules.push({ rule: 'value', key: 'attempt', from: 'attempt', required: true });
  const failure = raw.guards.answered.any.find(c => c.line?.gist === 'publish_failed');
  failure.line.payload.attempt = { $value: 'attempt' };
  for (const name of ['publish_failed', 'published']) {
    gist(name).when.all.push({ is: { $draft: 'attempt' }, values: [{ $value: 'attempt' }] });
  }
  const attempt = (name, id) => {
    const d = step(name);
    return { ...d, payload: { ...d.payload, attempt: id } };
  };
  const t = thread(raw);
  for (const name of ['open', 'tag-r1', 'build-r1']) await t.send(step(name));
  await t.send(attempt('approve-r1', 'A'));
  await t.send(attempt('failed-r1', 'A'));
  await t.send(rebuild);
  const { review } = await t.send(attempt('approve-r1', 'B'));
  assert.ok(review.changes.some(c => c.key === 'attempt' && c.before === 'A' && c.after === 'B'));
  assert.equal(t.refusal(attempt('failed-r1', 'A')), 'not-now');
  assert.equal(t.refusal(attempt('publish-r1-late', 'A')), 'not-now');
  await t.send(step('tag-r2'));
  await t.send(step('build-r2'));
  assert.equal(t.refusal(attempt('approve-r2', 'C')), 'not-now');
  await t.send(attempt('failed-r1', 'B'));
  await t.send(attempt('approve-r2', 'C'));
  await t.send(attempt('publish-r2', 'C'));
  await t.verify();
  console.log('Trial with an attempt per approval: R2 waits for an answer to B.');
}
