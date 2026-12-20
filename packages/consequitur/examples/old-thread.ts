// An old thread read under a changed kit (#8). The record is a poll that closed: its schema, every request the authority
// received with what it answered, the lines and the handles, in `old-thread.json`. The kit is code, so nothing in the
// record says whether the kit at hand is the one that wrote it. Two checks say where they part:
//
//   read      the lines as they are stored, under the old kit and the new, revision by revision
//   rehearse  the requests as they were sent, posted again to an empty thread, each answer beside the one kept
// The last run opens a new thread in the old one's place, under the changed kit.
//
// node packages/consequitur/examples/old-thread.ts [run]

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { canonical, consequitur, emptyState, post, readSchema, verifyThread, type EventLine, type Handles, type Json, type Kit, type LawKind, type LineDraft, type LineId, type Refusal, type RuleKind, type Schema, type Seal } from 'consequitur';
import { COUNTER_KIT, capLaw, tallyRule, type CounterAcc } from './counter-kit.ts';

/** What the authority kept. A refused request leaves no line, so its answer is kept here or nowhere. */
export interface Kept {
  schema: unknown;
  requests: Array<{ now: string; draft: LineDraft; answer: { added: LineId[] } | { refusal: Refusal } }>;
  lines: EventLine[];
  handles: Handles;
}
export const KEPT = JSON.parse(readFileSync(new URL('old-thread.json', import.meta.url), 'utf8')) as Kept;

/** The same name, and a blank vote no longer counts. */
const tallyNoBlanks: RuleKind = {
  ...tallyRule,
  expect(binding, line, acc, ...rest) {
    if ('choice' in line.payload) tallyRule.expect(binding, line, acc, ...rest);
  },
};
export const CHANGED_TALLY: Kit = { ...COUNTER_KIT, rules: COUNTER_KIT.rules.map((r) => (r.rule === 'tally' ? tallyNoBlanks : r)) };

/** The same name, and the counter may no longer reach the limit. */
const capBelow: LawKind = {
  ...capLaw,
  judge: (binding, ...rest) => capLaw.judge({ ...binding, limit: (binding.limit as number) - 1 }, ...rest),
};
export const CHANGED_CAP: Kit = { ...COUNTER_KIT, laws: COUNTER_KIT.laws.map((l) => (l.law === 'cap' ? capBelow : l)) };

export function under(kit: Kit, json: unknown = KEPT.schema): Schema {
  const { schema, problems } = readSchema(json, kit);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return schema;
}

const same = (a: unknown, b: unknown): boolean => canonical(a as Json) === canonical(b as Json);

/** The first revision the two schemas read differently, and the parts of the reading that differ; nothing when they agree on all. */
export function readApart(lines: EventLine[], old: Schema, now: Schema) {
  for (let at = 1; at <= lines.length; at++) {
    const revision = lines.slice(0, at);
    // the handles as the old kit left them, so that what the new one denounces is what it would change
    const held = consequitur(revision, emptyState(old).handles, old).expected;
    const [was, is] = [old, now].map((schema) => consequitur(revision, held, schema));
    const parts = (Object.keys(was) as Array<keyof typeof was>).filter((part) => !same(was[part], is[part]));
    if (parts.length > 0) return { at, line: lines[at - 1], parts, was, is };
  }
  return undefined;
}

/** The first request answered otherwise than it was, with both answers; nothing when every answer is the one kept. */
export async function rehearseApart({ requests, lines }: Pick<Kept, 'requests' | 'lines'>, schema: Schema) {
  // the opening's nonce was drawn once: with it, and each request's own instant, the same answers give the same ids
  const nonce = lines[0].thread?.nonce;
  let state = emptyState(schema);
  for (const [index, { now, draft, answer }] of requests.entries()) {
    const out = await post(state, draft, schema, now, { nonce });
    const is = out.refusal ? { refusal: out.refusal } : { added: out.added.map((l) => l.id) };
    // past the first difference the threads are two, and comparing them would say nothing
    if (!same(is, answer)) return { at: index + 1, draft, was: answer, is, added: out.added };
    state = out.state;
  }
  return undefined;
}

const say = (what: string, text: string) => console.log(`  ${what.padEnd(9)} ${text}`);
const votes = (handles: Handles) => (handles.counter as Record<string, number>).votes;

async function compare(kit: Kit, kept: Kept = KEPT) {
  const [old, now] = [under(COUNTER_KIT), under(kit)];
  const { claims } = await verifyThread(kept.lines, { schema: now, handles: kept.handles });
  say('verify', `chain ${claims.consistent ? 'consistent' : 'broken'}, declaration ${claims.declaration}, handles ${claims.projection === 'agrees' ? 'agree' : 'differ'}`);

  const read = readApart(kept.lines, old, now);
  if (read === undefined) say('read', `the same at each of the ${kept.lines.length} lines`);
  else say('read', `differs from line ${read.at}, ${read.line.gist} by ${read.line.writer}: ${votes(read.was.expected)} votes then, ${votes(read.is.expected)} now`);

  const gist = (id: LineId) => kept.lines.find((l) => l.id === id)!.gist;
  const told = (answer: { added: LineId[] } | { refusal: Refusal }, name: (id: LineId) => string) =>
    'refusal' in answer ? `refused, ${answer.refusal.code}` : answer.added.map(name).join(', ');
  const played = await rehearseApart(kept, now);
  if (played === undefined) say('rehearse', `the same answer to each of the ${kept.requests.length} requests`);
  else {
    say('rehearse', `differs from request ${played.at}, ${played.draft.gist} by ${played.draft.writer}`);
    say('', `then: ${told(played.was, gist)}`);
    say('', `now:  ${told(played.is, (id) => played.added.find((l) => l.id === id)!.gist)}`);
  }
}

/** The record as it stood after its first requests. */
export function early(count: number): Kept {
  const requests = KEPT.requests.slice(0, count);
  const ids = requests.flatMap(({ answer }) => ('added' in answer ? answer.added : []));
  const lines = KEPT.lines.filter((l) => ids.includes(l.id));
  return { ...KEPT, requests, lines, handles: consequitur(lines, emptyState(under(COUNTER_KIT)).handles, under(COUNTER_KIT)).expected };
}

/**
 * The schema of the poll that takes the old one's place. Only its version must change: the declaration then tells the
 * two kits apart, which under one version it cannot. Its opening also states how many votes carry over.
 */
const { gists, ...head } = KEPT.schema as { gists: Array<{ gist: string; rules: object[] }> };
export const SUCCESSOR = {
  ...head,
  version: 2,
  gists: gists.map((g) => (g.gist === 'open' ? { ...g, rules: [...g.rules, { rule: 'value', key: 'carried', from: 'carried', required: true }] } : g)),
};

/** Opens the new poll: its first line names the old one by its first and last line, and states what carries over. */
export async function succeed() {
  const schema = under(CHANGED_TALLY, SUCCESSOR);
  const seal: Seal = { first: KEPT.lines[0].id, last: KEPT.lines.at(-1)!.id };
  // the two votes in force that are not blank: the domain says so, and nothing in the seal does
  const draft: LineDraft = { gist: 'open', writer: 'user::mrossi', payload: { title: 'Which colour?', carried: 2 } };
  return { schema, seal, opened: await post(emptyState(schema), draft, schema, '2026-12-01T09:00:00.000Z', { from: [seal] }) };
}

const RUNS: Record<string, { title: string; run(): Promise<void> }> = {
  original: {
    title: 'The kit that wrote the thread',
    async run() {
      await compare(COUNTER_KIT);
      say('why', 'this is what keeping the kit gives: the same reading, and the same answers down to the ids');
    },
  },
  tally: {
    title: 'A changed rule: tally no longer counts a blank vote',
    async run() {
      await compare(CHANGED_TALLY);
      say('why', 'the schema is the same to the byte, and the chain still verifies: neither says that the rule changed');
    },
  },
  cap: {
    title: 'A changed law: cap refuses the vote that reaches the limit, not the one that passes it',
    async run() {
      await compare(CHANGED_CAP);
      say('why', 'a law judges a post and leaves nothing to read, so only the rehearsal can meet it');
    },
  },
  early: {
    title: 'The same changed law, on the thread as it stood after three requests',
    async run() {
      await compare(CHANGED_CAP, early(3));
      say('why', 'no request had come near the limit: agreement covers what was asked, and no more');
    },
  },
  succeed: {
    title: 'A new thread in the old one\'s place, under the changed rule and version 2 of the schema',
    async run() {
      const { schema, opened } = await succeed();
      const { declaration } = (await verifyThread(KEPT.lines, { schema })).claims;
      say('old', `its declaration ${declaration === 'agrees' ? 'agrees' : 'differs'}: version 2 does not read it`);
      const [line] = opened.added;
      say('new', `${line.gist} by ${line.writer}, version ${line.thread!.version}, carrying over ${line.payload.carried} votes`);
      const { claims } = await verifyThread(KEPT.lines, { schema: under(COUNTER_KIT), handles: KEPT.handles, checkpoint: line.thread!.from![0] });
      say('seal', `the old thread ${claims.revision} it, and still reads under its own kit: handles ${claims.projection === 'agrees' ? 'agree' : 'differ'}`);
      say('why', 'the seal says which thread came before; what survives of it is what the opening states');
    },
  },
};

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv[2];
  if (only !== undefined && !(only in RUNS)) throw new Error(`No run is named "${only}". The runs: ${Object.keys(RUNS).join(', ')}.`);
  for (const [name, { title, run }] of Object.entries(RUNS)) {
    if (only !== undefined && name !== only) continue;
    console.log(`${name}: ${title}`);
    await run();
    console.log();
  }
}
