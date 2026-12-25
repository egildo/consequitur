import { fork, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, StatementSync } from 'node:sqlite';
import { assert, afterAll, describe, it } from 'vitest';
import { fingerprint, readPolicy, readSchema, schemaJson, verifyThread, type LineDraft, type ThreadState } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';
import { checkAuthority, type Authority, type Checked, type Fixture } from '../../consequitur/examples/checks.ts';
import { copyName, openStore, threadsIn, type Store } from '../src/index.ts';
import { schema } from './release.ts';

const NAME = 'egildo/consequitur';
const folder = mkdtempSync(join(tmpdir(), 'consequitur-sqlite-'));
afterAll(() => rmSync(folder, { recursive: true }));
let made = 0;
const fresh = () => join(folder, `${++made}.db`);
const copiesOf = () => mkdtempSync(join(folder, 'copies-'));

const HOST = { schema, code: 'consequitur@test' };
const rejects = async (told: Promise<unknown>, why: RegExp) => assert.match(await told.then(() => 'It was accepted.', (e) => String(e)), why);

const NOW = '2026-12-23T10:00:00.000Z';
const OPENED: LineDraft = { gist: 'opened', writer: 'user::egildo', payload: { package: 'consequitur', approvers: ['egildo'] } };
const TAGGED: LineDraft = { gist: 'tagged', writer: 'system::git', payload: { tag: 'v0.8.0', commit: '3e571b7' } };
const BUILT: LineDraft = { gist: 'built', writer: 'system::mac', payload: { tag: 'v0.8.0', outputs: { consequitur: 'sha256:4f1c0a' } } };
const APPROVED: LineDraft = { gist: 'approved', writer: 'user::egildo', payload: { tag: 'v0.8.0' } };
const PUBLISHED: LineDraft = { gist: 'published', writer: 'system::tabularium', payload: { tag: 'v0.8.0' } };
const FAILED: LineDraft = { gist: 'publish_failed', writer: 'system::tabularium', payload: { tag: 'v0.8.0', why: 'E503' } };

async function write(store: Store, ...drafts: LineDraft[]) {
  for (const draft of drafts) {
    const shown = await store.preview(draft, NOW);
    assert.ok('ref' in shown, JSON.stringify(shown));
    assert.ok('head' in (await store.submit(shown.ref, shown.ref, draft.writer, NOW)));
  }
}

/** The thread each check starts from, written by the store itself. */
const template = fresh();
const start = await (async () => {
  const store = await openStore(template, NAME, { ...HOST, copies: folder });
  await write(store, OPENED, TAGGED, BUILT, APPROVED);
  const state = store.read();
  store.close();
  return state;
})();

// The decision is the worker's `published`, and not the approval: the decision's writer must also have a line it may
// write at any time, and in this schema an approver has none.
const FIXTURE: Fixture = {
  schema,
  start,
  decision: PUBLISHED,
  note: FAILED,
  stranger: 'user::egildo',
  openings: [OPENED, { ...OPENED, payload: { ...OPENED.payload, approvers: ['mrossi'] } }],
  now: NOW,
  // No `late`: nothing in this schema reads the clock, so no draft comes too late.
};

function startChild(file: string, variant: string) {
  const child: ChildProcess = fork(new URL('store-child.ts', import.meta.url), [file, NAME, folder, variant], { execArgv: ['--disable-warning=ExperimentalWarning'] });
  const gone = once(child, 'exit').then(([code, signal]) => `The process ended: ${signal ?? code}.`);
  const waiting = new Map<number, (answer: { value?: unknown; error?: string }) => void>();
  child.on('message', (m: { id: number; value?: unknown; error?: string }) => waiting.get(m.id)?.(m));
  const open = Promise.race([once(child, 'message'), gone]);
  let sent = 0;
  return {
    async opened() {
      const first = await open;
      if (typeof first === 'string') throw new Error(first);
    },
    async ask(name: string, ...args: unknown[]): Promise<any> {
      const id = ++sent;
      const answer = new Promise<{ value?: unknown; error?: string }>((done) => waiting.set(id, done));
      if (child.connected) child.send({ id, name, args }, () => {});
      const told = await Promise.race([answer, gone]);
      if (typeof told === 'string' || told.error) throw new Error(typeof told === 'string' ? told : told.error);
      return told.value;
    },
    async kill() {
      child.kill('SIGKILL');
      await gone;
    },
  };
}

/** Runs the checks on hosts of two processes that share one file and take the requests in turn. */
async function check(variant: string): Promise<Checked[]> {
  let children: ReturnType<typeof startChild>[] = [];
  const end = () => Promise.all(children.map((c) => c.kill()));
  const open = async (from: ThreadState): Promise<Authority> => {
    // The checks never close a host, and run one after another: the one before has ended.
    await end();
    const file = fresh();
    if (from.lines.length > 0) copyFileSync(template, file);
    const both = async () => {
      children = [startChild(file, variant), startChild(file, variant)];
      await Promise.all(children.map((c) => c.opened()));
    };
    await both();
    let turn = 0;
    const ask = (name: string, ...args: unknown[]) => children[turn++ % 2].ask(name, ...args);
    return {
      preview: (draft, now) => ask('preview', draft, now),
      submit: (request, ref, writer, now) => ask('submit', request, ref, writer, now),
      read: () => ask('read'),
      async restart() {
        await end();
        await both();
      },
      stopAfter: (writes) => void children.map((c) => c.ask('stopAfter', writes)),
    };
  };
  try {
    return await checkAuthority(open, FIXTURE);
  } finally {
    await end();
  }
}
const failing = (done: Checked[]) => done.filter((c) => c.result === 'fails').map((c) => `${c.check}: ${c.why}`);

describe.concurrent('two processes on one file', { timeout: 120_000 }, () => {
  it('keep every promise the schema lets a check ask about', async () => {
    const done = await check('sound');
    assert.deepStrictEqual(
      done.filter((c) => c.result !== 'holds').map((c) => [c.check, c.result, c.why]),
      [['A review that time has overtaken writes nothing', 'not checked', 'The fixture has no draft that comes too late.']],
    );
    assert.equal(done.length, 12);
  });

  // The hosts below run store.ts with some of its text replaced: see test/store-child.ts.
  it('are found out without the transaction', async () => {
    const found = failing(await check('no transaction'));
    // The checks that race two requests fail too, but on which one depends on who runs first.
    for (const name of ['Stopped at any write, a reader finds the decision whole or not at all', 'Stopped at any write, the request sent again is told the truth']) {
      assert.ok(found.some((f) => f.startsWith(name)), `${name}: not among ${JSON.stringify(found)}`);
    }
  });

  it('are found out without the check on the last line, though the tables still refuse the second batch', async () => {
    assert.deepStrictEqual(failing(await check('no check on the last line')), [
      'Of two decisions on one head, none that is accepted is lost: UNIQUE constraint failed: line.thread, line.position',
      'Of two openings of one case, one is the thread: UNIQUE constraint failed: line.thread, line.position',
    ]);
  });

  it('are found out without that check and the tables that back it, when an accepted line is lost', async () => {
    // Why the first of them fails depends on which of the two batches is the longer and lands last.
    assert.deepStrictEqual(failing(await check('no check at all')).map((f) => f.split(':')[0]), [
      'Of two decisions on one head, none that is accepted is lost',
      'Of two openings of one case, one is the thread',
    ]);
  });
});

describe('the second copy', () => {
  it('finds out a database replaced by an older copy of itself, and is not overwritten by it', async () => {
    const [file, older, copies] = [fresh(), fresh(), copiesOf()];
    let store = await openStore(file, NAME, { ...HOST, copies });
    await write(store, OPENED, TAGGED);
    await store.copy();
    store.close();
    copyFileSync(file, older);
    store = await openStore(file, NAME, { ...HOST, copies });
    await write(store, BUILT);
    await store.copy();
    assert.deepStrictEqual(await store.verify(), { ok: true });
    store.close();

    copyFileSync(older, file);
    store = await openStore(file, NAME, { ...HOST, copies });
    const found = await store.verify();
    assert.ok(!found.ok && /last-not-found/.test(found.why), JSON.stringify(found));
    const name = join(copies, 'egildo%2Fconsequitur.json');
    const kept = readFileSync(name, 'utf8');
    await rejects(store.copy(), /Nothing was copied/);
    assert.equal(readFileSync(name, 'utf8'), kept);
    store.close();

    // Nothing in the file itself gives it away: only the seal does.
    store = await openStore(file, NAME, { ...HOST, copies: copiesOf() });
    assert.deepStrictEqual(await store.verify(), { ok: true });
    store.close();

    // A database lost whole is found out too, before anybody opens the thread a second time.
    store = await openStore(fresh(), NAME, { ...HOST, copies });
    assert.match(JSON.stringify(await store.verify()), /history-missing/);
    store.close();
  });

  it('verifies when it is one line behind, and holds a thread that can be read without the database', async () => {
    const copies = copiesOf();
    const store = await openStore(fresh(), NAME, { ...HOST, copies });
    await store.copy();
    assert.ok(!existsSync(join(copies, 'egildo%2Fconsequitur.json')));
    await write(store, OPENED, TAGGED);
    await store.copy();
    const { seal, lines, schema: conf } = JSON.parse(readFileSync(join(copies, 'egildo%2Fconsequitur.json'), 'utf8'));
    assert.deepStrictEqual(lines, store.read().lines);
    const { claims } = await verifyThread(lines, { checkpoint: seal, schema: readSchema(conf, BASE_KIT).schema });
    assert.deepStrictEqual([claims.revision, claims.declaration], ['matches', 'agrees']);
    await write(store, BUILT);
    assert.deepStrictEqual(await store.verify(), { ok: true });
    store.close();
  });

  it('made while another process writes waits for it, so that the older of two copies never lands last', async () => {
    const [file, copies] = [fresh(), copiesOf()];
    const store = await openStore(file, NAME, { ...HOST, copies });
    await write(store, OPENED);
    const script = `const db = new (require('node:sqlite').DatabaseSync)(process.argv[1]);
      db.exec("begin immediate; insert into line select thread, 1000, 'later', json_set(line, '$.id', 'later'), code from line where position = 0");
      console.log('writing');
      setTimeout(() => db.exec('commit'), 500);`;
    const other = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', script, file]);
    await once(other.stdout, 'data');
    await store.copy();
    assert.equal(JSON.parse(readFileSync(join(copies, 'egildo%2Fconsequitur.json'), 'utf8')).seal.last, 'later');
    store.close();
  });

  it('whose folder is missing is an error, and not a thread never copied', async () => {
    const store = await openStore(fresh(), NAME, { ...HOST, copies: join(folder, 'nowhere') });
    await rejects(store.verify(), /ENOENT/);
    store.close();
  });
});

describe('damage and haste', () => {
  it('a submit that fails half way leaves nothing behind, and can be sent again', async () => {
    const file = fresh();
    let left = Infinity;
    const store = await openStore(file, NAME, { ...HOST, copies: copiesOf(), step: () => assert.ok(left-- > 0, 'stopped') });
    await write(store, OPENED);
    const before = store.read();
    const shown = await store.preview(TAGGED, NOW);
    assert.ok('ref' in shown);
    left = 3;
    await rejects(store.submit('request', shown.ref, TAGGED.writer, NOW), /stopped/);
    assert.deepStrictEqual(store.read(), before);
    left = Infinity;
    assert.ok('head' in (await store.submit('request', shown.ref, TAGGED.writer, NOW)));
    store.close();
  });

  it('the copy names the code of every run of lines, a return to earlier code included', async () => {
    const [file, copies] = [fresh(), copiesOf()];
    for (const [code, draft] of [['a', OPENED], ['b', TAGGED], ['a', BUILT]] as const) {
      const store = await openStore(file, NAME, { ...HOST, code, copies });
      await write(store, draft);
      await store.copy();
      store.close();
    }
    const { written } = JSON.parse(readFileSync(join(copies, copyName(NAME)), 'utf8'));
    assert.deepStrictEqual(written.map((w: { code: string }) => w.code), ['a', 'b', 'a']);
  });

  it('a copy made by another process while this one verifies is no fault', async () => {
    const [file, copies, newer] = [fresh(), copiesOf(), copiesOf()];
    const store = await openStore(file, NAME, { ...HOST, copies });
    await write(store, OPENED);
    await store.copy();
    const later = fresh();
    copyFileSync(file, later);
    const other = await openStore(later, NAME, { ...HOST, copies: newer });
    await write(other, TAGGED);
    await other.copy();
    other.close();
    // the other's copy lands as soon as the lines have been read
    const all = StatementSync.prototype.all;
    StatementSync.prototype.all = function (this: StatementSync, ...args: unknown[]) {
      const rows = all.apply(this, args as never);
      copyFileSync(join(newer, copyName(NAME)), join(copies, copyName(NAME)));
      return rows;
    } as typeof all;
    try {
      assert.deepStrictEqual(await store.verify(), { ok: true });
    } finally {
      StatementSync.prototype.all = all;
      store.close();
    }
  });

  it('is told by name: a copy that is not JSON, a line that is not, and a thread with no line left', async () => {
    const [file, copies] = [fresh(), copiesOf()];
    const store = await openStore(file, NAME, { ...HOST, copies });
    await write(store, OPENED);
    writeFileSync(join(copies, copyName(NAME)), '{"thread":');
    const told = async () => {
      const found = await store.verify();
      return found.ok ? 'ok' : found.why;
    };
    assert.match(await told(), /second copy .* is damaged/);
    rmSync(join(copies, copyName(NAME)));
    const db = new DatabaseSync(file, { enableForeignKeyConstraints: false });
    db.exec("update line set line = '{' where position = 0");
    assert.match(await told(), /is damaged in .*not JSON/);
    db.exec('delete from line');
    assert.match(await told(), /lost every line/);
    db.close();
    store.close();
  });

  it('asking for the threads of a file that is not there is an error, and makes no file', () => {
    const file = fresh();
    assert.throws(() => threadsIn(file));
    assert.ok(!existsSync(file));
  });
});

describe('the file', () => {
  it('refuses a thread written under another schema, and takes one written by other code', async () => {
    const file = fresh();
    copyFileSync(template, file);
    const db = new DatabaseSync(file);
    db.exec("update line set code = 'consequitur@0.6.1'");
    (await openStore(file, NAME, { ...HOST, copies: folder })).close();

    const conf = JSON.parse(db.prepare('select schema from thread').get()!.schema as string);
    conf.guards.tabularium.values = ['scriptorium'];
    db.prepare('update thread set schema = ?, fingerprint = ?').run(JSON.stringify(conf), await fingerprint(readSchema(conf, BASE_KIT).schema));
    db.close();
    await rejects(openStore(file, NAME, { ...HOST, copies: folder }), /"egildo\/consequitur" was written under the schema schema-v1:.*differ in: guards\.$/);
    (await openStore(file, 'egildo/kdlet', { ...HOST, copies: folder })).close();
  });

  it('keeps apart two threads and the requests of two writers', async () => {
    const file = fresh();
    const [one, two] = [await openStore(file, NAME, { ...HOST, copies: folder }), await openStore(file, 'egildo/kdlet', { ...HOST, copies: folder })];
    const { ref } = (await one.preview(OPENED, NOW)) as { ref: string };
    assert.deepStrictEqual(await two.submit('request', ref, OPENED.writer, NOW), { unknown: true });
    const told = await one.submit('request', ref, OPENED.writer, NOW);
    assert.ok('head' in told);
    // A request belongs to its writer: another writer's client may pick the same name.
    const tagged = (await one.preview(TAGGED, NOW)) as { ref: string };
    assert.ok('head' in (await one.submit('request', tagged.ref, TAGGED.writer, NOW)));
    assert.deepStrictEqual([two.read().lines, await two.submit('request', ref, OPENED.writer, NOW)], [[], { unknown: true }]);
    await write(two, OPENED);
    assert.deepStrictEqual([one, two].map((s) => s.read().lines.some((l) => l.gist === 'tagged')), [true, false]);
    one.close();
    two.close();
  });

  it('refuses at the preview what a law would refuse at the post, and says why', async () => {
    const file = fresh();
    copyFileSync(template, file);
    const store = await openStore(file, NAME, { ...HOST, copies: folder });
    await write(store, PUBLISHED);
    const target = store.read().lines.find((l) => l.gist === 'published')!.id;
    const shown = await store.preview({ gist: 'retracted', writer: 'user::egildo', payload: { target, tag: 'v9.9.9' } }, NOW);
    assert.ok('refused' in shown && shown.refused === 'law', JSON.stringify(shown));
    assert.match(shown.detail, /"v9\.9\.9" in the line and "v0\.8\.0" in its target/);
    store.close();
  });

  it('names its threads, in the order of their names', async () => {
    const file = fresh();
    for (const name of ['egildo/kdlet', NAME]) {
      const store = await openStore(file, name, { ...HOST, copies: folder });
      assert.deepStrictEqual(threadsIn(file).includes(name), false);
      await write(store, OPENED);
      store.close();
    }
    assert.deepStrictEqual(threadsIn(file), [NAME, 'egildo/kdlet']);
  });

  it('judges and verifies under the policy of the host', async () => {
    const file = fresh();
    const { policy, problems } = readPolicy([{ leave: { kind: 'value', key: 'tag' } }], schema);
    assert.deepStrictEqual(problems, []);
    let store = await openStore(file, NAME, { ...HOST, policy, copies: copiesOf() });
    await write(store, OPENED, TAGGED);
    assert.ok(!store.read().lines.some((l) => l.gist === 'value_set'));
    assert.deepStrictEqual(await store.verify(), { ok: true });
    store.close();
    // without it the handles do not agree with the lines, and the next post answers what was left alone
    store = await openStore(file, NAME, { ...HOST, copies: copiesOf() });
    assert.match(JSON.stringify(await store.verify()), /the policy is not the one/);
    await write(store, BUILT);
    assert.strictEqual((store.read().handles.value as Record<string, unknown>).tag, 'v0.8.0');
    store.close();
  });

  it('refuses the line of a process that opened a new thread before another opened it under another schema', async () => {
    const file = fresh();
    // of one name and version, so that the engine alone cannot tell them apart
    const conf = schemaJson(schema);
    const other = readSchema({ ...conf, guards: { ...(conf.guards as object), tabularium: { is: { $writer: 'id' }, values: ['scriptorium'] } } }, BASE_KIT).schema;
    const [one, two] = [await openStore(file, NAME, { ...HOST, copies: copiesOf() }), await openStore(file, NAME, { ...HOST, schema: other, copies: copiesOf() })];
    await write(one, OPENED);
    const shown = await two.preview(TAGGED, NOW);
    assert.ok('ref' in shown);
    await rejects(two.submit('request', shown.ref, TAGGED.writer, NOW), /differ in: guards\./);
    assert.strictEqual(one.read().lines.some((l) => l.gist === 'tagged'), false);
    one.close();
    two.close();
  });
});
