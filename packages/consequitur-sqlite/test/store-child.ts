// One process of a host: it opens the store and does what the test asks over the channel. It can be told to kill itself
// between two writes, and to run a store.ts with a guarantee taken away.

import { registerHooks } from 'node:module';
import type { LineDraft, Writer } from 'consequitur';
import { schema } from './release.ts';

/** What each broken store has instead of the text of store.ts. */
const VARIANTS: Record<string, [string, string][]> = {
  sound: [],
  'no transaction': [
    ["db.exec('begin immediate')", ''],
    ["db.exec('commit')", ''],
  ],
  // The tables refuse a second line in one place: here they are all that is left.
  'no check on the last line': [['last() !== from.lines.at(-1)?.id', 'false']],
  // And here they are gone too: the foreign keys go in place of a pragma that no check depends on.
  'no check at all': [
    ['last() !== from.lines.at(-1)?.id', 'false'],
    ['insert into line', 'insert or replace into line'],
    ["db.exec('pragma synchronous = full')", "db.exec('pragma foreign_keys = off')"],
  ],
};

const [file, thread, copies, variant] = process.argv.slice(2);
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.endsWith('/src/store.ts')) return loaded;
    let source = String(loaded.source);
    for (const [from, to] of VARIANTS[variant]) {
      if (!source.includes(from)) throw new Error(`store.ts no longer has ${from}`);
      source = source.replace(from, to);
    }
    return { ...loaded, source };
  },
});
const { openStore } = await import('../src/store.ts');

let stop = Infinity;
let steps = 0;
const store = await openStore(file, thread, {
  schema,
  code: 'test',
  copies,
  step() {
    // Read, judged and not yet written: a pause here makes two requests sent together overlap every time.
    if (steps === 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    if (steps++ === stop) process.kill(process.pid, 'SIGKILL');
  },
});

const does = {
  read: () => store.read(),
  preview: (draft: LineDraft, now: string) => store.preview(draft, now),
  submit(request: string, ref: string, writer: Writer, now: string) {
    steps = 0;
    return store.submit(request, ref, writer, now);
  },
  stopAfter: (writes: number) => void (stop = writes),
};
export type Does = typeof does;

process.on('message', async ({ id, name, args }: { id: number; name: keyof Does; args: never[] }) => {
  try {
    process.send!({ id, value: await (does[name] as (...args: never[]) => unknown)(...args) });
  } catch (e) {
    process.send!({ id, error: (e as Error).message });
  }
});
process.send!('open');
