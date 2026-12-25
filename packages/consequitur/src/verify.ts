// What a host can claim of a thread it stored, and the evidence: #6, §2. Lines come from storage, so they are
// taken as unknown and never make it throw. Each claim needs the ones before it: a thread whose lines are not
// one chain of valid hashes says nothing about its revision, its declaration or its handles.
//
// The claims are those of a log with a trusted head, as Certificate Transparency's (RFC 6962): the lines alone
// show they are internally consistent; a checkpoint the host keeps apart from them shows whether they are the
// revision it expects, or extend it; and a reading shows whether the handles agree with what the lines imply.

import { chainOf, declares, verify, type ChainBreak } from './line.ts';
import { consequitur } from './reading.ts';
import { answer } from './settle.ts';
import type { Denunciation, EventLine, Handles, LineId, Policy, Schema, Seal } from './types.ts';
import { isJson, isObject, MAX_STORED_DEPTH, tooDeep } from './util.ts';

/** One piece of evidence against a claim. */
export type Finding =
  /** The entry at `index` of the lines given is not a line: `why` says what is wrong with it. */
  | { at: 'envelope'; index: number; why: string }
  | { at: 'chain'; broken: ChainBreak }
  /** The line's id is not its hash: its content changed, or the id was written by hand. */
  | { at: 'hash'; line: LineId }
  /** What the first line declares, and the schema that reads the thread. */
  | { at: 'declaration'; declared: { schema?: unknown; version?: unknown }; schema: { name?: string; version?: number } }
  /** The checkpoint's first line is not the thread's, its last is not on the chain, or the thread has no lines at all. */
  | { at: 'checkpoint'; why: 'first-differs' | 'last-not-found' | 'history-missing' }
  /** A difference between the reading and the handles that no policy leaves, or the opening rule broken. */
  | { at: 'projection'; denunciation: Denunciation };

export interface Verification {
  claims: {
    /** Every entry is a line, every id its hash, and the lines are one chain. */
    consistent: boolean;
    /** Against the checkpoint: its first and last are the chain's (`matches`), its last is on the chain before the end (`extends`), or neither (`differs`). `unknown` without a checkpoint, or when the lines are not consistent. */
    revision: 'matches' | 'extends' | 'differs' | 'unknown';
    /** The first line declares the schema given. */
    declaration: 'agrees' | 'differs' | 'not-checked';
    /** The handles are what the reading under the schema expects, but for what the policy leaves. */
    projection: 'agrees' | 'differs' | 'not-checked';
  };
  findings: Finding[];
  /** The lines still owed, by the engine or by a kin, once the projection is read: work outstanding, not a fault. */
  owed: Denunciation[];
}

const ENVELOPE = ['id', 'previous', 'gist', 'writer', 'timestamp', 'payload', 'thread'];

/** What is wrong with an entry as a stored line, or undefined. Keys past the envelope's are wrong too: the hash does not cover them. */
function envelopeProblem(entry: unknown): string | undefined {
  if (!isObject(entry)) return 'it is not an object';
  if (tooDeep(entry, MAX_STORED_DEPTH)) return `it is nested more than ${MAX_STORED_DEPTH} deep`;
  const extra = Object.keys(entry).filter((key) => !ENVELOPE.includes(key));
  if (extra.length > 0) return `it holds ${extra.map((k) => JSON.stringify(k)).join(', ')}, which the hash does not cover`;
  if (typeof entry.id !== 'string') return 'its id is not a string';
  if (entry.previous !== null && typeof entry.previous !== 'string') return 'its previous is neither an id nor null';
  if (typeof entry.gist !== 'string') return 'its gist is not a string';
  if (typeof entry.writer !== 'string' || !entry.writer.includes('::')) return 'its writer is not kin::id';
  if (typeof entry.timestamp !== 'string' || Number.isNaN(Date.parse(entry.timestamp)) || new Date(entry.timestamp).toISOString() !== entry.timestamp) return 'its timestamp is not an ISO instant';
  if (!('payload' in entry) || !isJson(entry.payload)) return 'its payload is not JSON';
  if ('thread' in entry) {
    if (entry.previous !== null) return 'it declares the thread, and is not the first line';
    const t = entry.thread;
    if (!isObject(t) || typeof t.nonce !== 'string') return 'its declaration has no nonce';
    if ('schema' in t && typeof t.schema !== 'string') return "its declaration's schema is not a string";
    if ('version' in t && typeof t.version !== 'number') return "its declaration's version is not a number";
    if ('from' in t && !(Array.isArray(t.from) && t.from.every((seal) => isObject(seal) && typeof seal.first === 'string' && typeof seal.last === 'string'))) {
      return "its declaration's from is not a list of seals";
    }
  }
  return undefined;
}

/**
 * Says what the lines show, given what the host trusts apart from them: a `checkpoint`, the schema that reads
 * the thread, its stored `handles` and the `policy` its authority applies. Bad lines are findings, never exceptions. What a custom kind throws propagates.
 */
export async function verifyThread(
  lines: unknown[],
  options: { checkpoint?: Seal; schema?: Schema; handles?: Handles; policy?: Policy } = {},
): Promise<Verification> {
  const { checkpoint, schema, handles, policy } = options;
  const findings: Finding[] = [];
  const done = (claims: Partial<Verification['claims']> = {}, owed: Denunciation[] = []): Verification => ({
    claims: { consistent: false, revision: 'unknown', declaration: 'not-checked', projection: 'not-checked', ...claims },
    findings,
    owed,
  });

  // a copy by iteration, so that an empty slot, which forEach skips, is an entry like any other
  [...lines].forEach((entry, index) => {
    const why = envelopeProblem(entry);
    if (why !== undefined) findings.push({ at: 'envelope', index, why });
  });
  if (findings.length > 0) return done();
  const typed = lines as EventLine[];
  for (const line of typed) if (!(await verify(line))) findings.push({ at: 'hash', line: line.id });
  const chain = chainOf(typed);
  if ('broken' in chain) findings.push({ at: 'chain', broken: chain.broken });
  if (findings.length > 0 || 'broken' in chain) return done();
  const { ordered } = chain;

  let revision: Verification['claims']['revision'] = 'unknown';
  if (checkpoint !== undefined) {
    const at = ordered.findIndex((line) => line.id === checkpoint.last);
    const why = ordered.length === 0 ? 'history-missing' : ordered[0].id !== checkpoint.first ? 'first-differs' : at < 0 ? 'last-not-found' : undefined;
    if (why !== undefined) findings.push({ at: 'checkpoint', why });
    revision = why !== undefined ? 'differs' : at === ordered.length - 1 ? 'matches' : 'extends';
  }
  if (schema === undefined || ordered.length === 0) return done({ consistent: true, revision });
  if (!declares(ordered[0], schema)) {
    const { schema: name, version } = (ordered[0].thread ?? {}) as { schema?: unknown; version?: unknown };
    findings.push({ at: 'declaration', declared: { schema: name, version }, schema: { name: schema.name, version: schema.version } });
    return done({ consistent: true, revision, declaration: 'differs' });
  }
  if (handles === undefined) return done({ consistent: true, revision, declaration: 'agrees' });

  const reading = consequitur(ordered, handles, schema);
  const answered = answer(reading, handles, policy);
  const faults = [...reading.denunciations.filter((d) => d.sort === 'thread'), ...answered.filter((d) => d.sort === 'handle')];
  for (const denunciation of faults) findings.push({ at: 'projection', denunciation });
  const owed = [...answered.filter((d) => d.sort === 'line'), ...reading.denunciations.filter((d) => 'kin' in d)];
  return done({ consistent: true, revision, declaration: 'agrees', projection: faults.length > 0 ? 'differs' : 'agrees' }, owed);
}
