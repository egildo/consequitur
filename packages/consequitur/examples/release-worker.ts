// Work outside the thread (#7), on the release case: the thread expects `published` from system::tabularium, and the
// publication itself happens in a package registry. If the worker stops between the two, the reading still says the
// publication is owed. It cannot say whether it happened: only the registry can. So the worker asks the registry, by
// the tag and what was built, before it publishes and before it records. The last two runs leave the asking out.
//
// node packages/consequitur/examples/release-worker.ts [run]

import { readFileSync } from 'node:fs';
import { consequitur, emptyState, inOrder, post, readSchema, type EventLine, type LineDraft } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';
import { playScenario, readScenarios } from 'consequitur-scenarios';
import type { Authority } from './checks.ts';
import { serialHost } from './serial-host.ts';

const file = (name: string) => readFileSync(new URL(`../../../cases/release/${name}`, import.meta.url), 'utf8');
const { schema } = readSchema(JSON.parse(file('schema.json')), BASE_KIT);
const STEPS = readScenarios(file('scenarios.json')).find((s) => s.id === 'two-releases')!.steps;
const NOW = '2026-10-02T10:00:00.000Z';
const WORKER = 'system::tabularium';

/** The registry took nothing, and said so: the only error that is a failure. Any other leaves the outcome unknown. */
class Refused extends Error {}

/** The world outside: it keeps one artifact for each tag and, as npm does, never takes a tag twice. */
function registry() {
  const out = new Map<string, string>();
  return {
    out,
    /** It does not answer questions. */
    silent: false,
    /** It takes the publication, and its response is lost. */
    dropsReply: false,
    /** It has taken a publication and does not show it yet. */
    slow: false,
    /** It takes nothing, and says why. */
    refuses: false,
    async find(tag: string): Promise<string | undefined> {
      if (this.silent) throw new Error('the registry did not answer');
      return this.slow ? undefined : out.get(tag);
    },
    async publish(tag: string, artifact: string): Promise<void> {
      if (this.refuses) throw new Refused('the registry refused it');
      if (out.has(tag)) throw new Error(`${tag} is already in the registry`);
      out.set(tag, artifact);
      if (this.dropsReply) throw new Error('the registry did not answer');
    },
  };
}
type Registry = ReturnType<typeof registry>;

class Stopped extends Error {}
interface Options {
  /** The worker stops just before, or just after, it publishes. */
  stop?: 'before' | 'after';
  /** Without it, the worker trusts the reading and what `publish` answers. */
  ask?: boolean;
  /** Writes the line first and publishes next. */
  recordFirst?: boolean;
}

/** One pass of the worker, which keeps nothing of its own between passes. Says what it did, and what a person must look at. */
async function work(host: Authority, world: Registry, { stop, ask = true, recordFirst = false }: Options = {}): Promise<string[]> {
  const { lines, handles } = await host.read();
  const ordered = inOrder(lines);
  /** What was approved under the tag: the last build before the approval, since a later one was never approved. */
  const approved = (tag: string): string => {
    const until = ordered.findLastIndex((l) => l.gist === 'approved' && l.payload.tag === tag);
    return JSON.stringify(ordered.slice(0, until).findLast((l) => l.gist === 'built' && l.payload.tag === tag)!.payload.outputs);
  };
  const look = async (tag: string): Promise<'absent' | 'there' | 'another' | 'unknown'> => {
    try {
      const found = await world.find(tag);
      return found === undefined ? 'absent' : found === approved(tag) ? 'there' : 'another';
    } catch {
      return 'unknown';
    }
  };
  const record = async (gist: string, payload: LineDraft['payload']): Promise<string> => {
    const shown = await host.preview({ gist, writer: WORKER, payload }, NOW);
    const reply = 'ref' in shown ? await host.submit(shown.ref, shown.ref, WORKER, NOW) : shown;
    return 'head' in reply ? `recorded ${gist} ${payload.tag}` : `the thread did not take ${gist} ${payload.tag}; the next pass reads it again`;
  };

  const owed = consequitur(lines, handles, schema).denunciations.some((d) => 'kin' in d && d.kin === 'system' && d.sort === 'line' && d.gist === 'published');
  const tags = (gist: string) => new Set(ordered.filter((l) => l.gist === gist).map((l) => l.payload.tag as string));
  const tag = owed ? [...ordered].reverse().find((l) => l.gist === 'approved')!.payload.tag as string : undefined;
  const said: string[] = [];

  // a tag approved, never recorded and no longer owed: the thread went on, and nobody will ask for it again
  const recorded = tags('published');
  for (const past of tags('approved')) {
    if (!ask || past === tag || recorded.has(past)) continue;
    const found = await look(past);
    if (found !== 'absent') said.push(`a person must look: ${past} is ${found === 'unknown' ? 'perhaps ' : ''}in the registry, and the thread went on without recording it`);
  }
  if (tag === undefined) return [...said, 'nothing is owed'];

  if (recordFirst) said.push(await record('published', { tag }));
  let found = ask ? await look(tag) : 'absent';
  let why = '';
  let refused = false;
  if (found === 'absent') {
    if (stop === 'before') throw new Stopped();
    try {
      await world.publish(tag, approved(tag));
      said.push(`published ${tag}`);
      if (!ask) found = 'there';
    } catch (e) {
      why = (e as Error).message;
      refused = e instanceof Refused;
      said.push(`tried to publish ${tag}: ${why}`);
    }
    if (stop === 'after') throw new Stopped();
    // whatever it answered, the registry says what is there; it may not show yet what it took, so only a refusal makes absence a failure
    if (ask) found = await look(tag);
    if (ask && found === 'absent' && !refused) found = 'unknown';
  } else if (found === 'there') said.push(`found ${tag} in the registry, as approved`);

  if (recordFirst) return said;
  if (found === 'there') return [...said, await record('published', { tag })];
  if (found === 'absent') return [...said, await record('publish_failed', { tag, why })];
  return [...said, found === 'unknown' ? `a person must look, or a later pass: whether ${tag} is out is unknown, and nothing is recorded` : `a person must look: the registry has something else under ${tag}, and nothing is recorded`];
}

/** The thread up to a step of the scenario, on a host of its own. */
async function until(label: string): Promise<Authority> {
  let state = emptyState(schema);
  await playScenario(STEPS.slice(0, STEPS.findIndex((s) => s.label === label) + 1), {
    lines: () => state.lines,
    async send(draft) {
      const result = await post(state, draft, schema, NOW);
      state = result.state;
      return result.refusal;
    },
  });
  return serialHost(schema, state);
}

const say = (label: string, text: string) => console.log(`  ${label.padEnd(9)} ${text}`);
const list = (items: Iterable<unknown>) => [...items].join(', ') || 'nothing';

async function pass(host: Authority, world: Registry, options?: Options) {
  const said = await work(host, world, options).catch((e: unknown) => {
    if (!(e instanceof Stopped)) throw e;
    return [`the worker stops just ${options?.stop} publishing`];
  });
  for (const line of said) say('worker', line);
  const { lines, handles } = await host.read();
  const recorded = inOrder(lines).filter((l: EventLine) => l.gist === 'published' || l.gist === 'publish_failed').map((l) => `${l.gist} ${l.payload.tag}`);
  const owed = consequitur(lines, handles, schema).denunciations.length > 0;
  say('then', `the registry has ${list(world.out.keys())}; the thread has ${list(recorded)}; ${owed ? 'the publication is owed' : 'nothing is owed'}`);
}
async function write(host: Authority, draft: LineDraft) {
  const shown = await host.preview(draft, NOW);
  if (!('ref' in shown) || !('head' in (await host.submit(shown.ref, shown.ref, draft.writer, NOW)))) throw new Error(`"${draft.gist}" was refused.`);
}

const RUNS: Record<string, { title: string; run(): Promise<void> }> = {
  quiet: {
    title: 'Nothing happens: the worker publishes, and records it',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world);
      await pass(host, world);
    },
  },
  before: {
    title: 'Owed: the worker stops before it publishes',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'before' });
      await pass(host, world);
      say('why', 'the registry does not have it, so the work is still to do');
    },
  },
  after: {
    title: 'Known: the worker publishes, and stops before it records',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'after' });
      await pass(host, world);
      say('why', 'the thread reads as it did in the run before; the registry is what tells the two apart');
    },
  },
  'lost-reply': {
    title: 'Known: the registry takes the publication, and its response is lost',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      world.dropsReply = true;
      await pass(host, world);
      say('why', 'an error from the registry is not a failure: asked again, it has the tag');
    },
  },
  slow: {
    title: 'Unknown: the registry takes the publication, its response is lost, and it does not show the tag yet; later it does',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      Object.assign(world, { dropsReply: true, slow: true });
      await pass(host, world);
      await pass(host, world);
      world.slow = false;
      await pass(host, world);
      say('why', 'a tag not shown is not a tag refused, so no failure is recorded for work that was done');
    },
  },
  refused: {
    title: 'Failed: the registry refuses the publication, and does not have it',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      world.refuses = true;
      await pass(host, world);
      say('why', 'it took nothing at this attempt and said so; the publication is still owed, so a later pass that finds the tag records it');
    },
  },
  unknown: {
    title: 'Unknown: after the stop, the registry does not answer; later it does',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'after' });
      world.silent = true;
      await pass(host, world);
      world.silent = false;
      await pass(host, world);
      say('why', 'no answer is neither a success nor a failure, so neither line is written');
    },
  },
  another: {
    title: 'Not ours: what is in the registry is a later build, which nobody approved',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      const outputs = { 'consequitur-1.0.0.tgz': 'sha256:77aa10' };
      await write(host, { gist: 'built', writer: 'system::mac', payload: { tag: 'R1.0', outputs } });
      world.out.set('R1.0', JSON.stringify(outputs));
      await pass(host, world);
      say('why', 'a tag in the registry is this publication only if it holds what was approved');
    },
  },
  overtaken: {
    title: 'The thread goes on: R1.0 is published and not recorded, and R2.0 is approved meanwhile',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'after' });
      for (const label of ['tag-r2', 'build-r2', 'approve-r2']) await write(host, STEPS.find((s) => s.label === label)! as LineDraft);
      await pass(host, world);
      say('why', 'this schema expects the last tag approved and no other, so R1.0 can no longer be recorded; only the approval left without an answer gives it away');
    },
  },
  'no-question': {
    title: 'Without asking: the worker trusts the reading, and stops after it publishes',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'after', ask: false });
      await pass(host, world, { ask: false });
      say('why', 'the thread says the publication failed, and it is out; a registry that took a tag twice would have it twice');
    },
  },
  'record-first': {
    title: 'Recording first: the worker writes the line, and stops before it publishes',
    async run() {
      const [host, world] = [await until('approve-r1'), registry()];
      await pass(host, world, { stop: 'before', recordFirst: true });
      await pass(host, world);
      say('why', 'a thread that owes nothing says the line was written, not that the work was done');
    },
  },
};

const only = process.argv[2];
if (only !== undefined && !(only in RUNS)) throw new Error(`No run is named "${only}". The runs: ${Object.keys(RUNS).join(', ')}.`);
for (const [name, { title, run }] of Object.entries(RUNS)) {
  if (only !== undefined && name !== only) continue;
  console.log(`${name}: ${title}`);
  await run();
  console.log();
}
