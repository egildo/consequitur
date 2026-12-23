// A kit written by hand on the core alone: its two handles and one small rule. `own-kit.test.ts` runs it, and so does
// `scripts/consumer.mjs`, against the packed core with no other package installed. It imports nothing but the core.

import { combineKits, post, emptyState, readSchema, setHandle, valueHandle, type RuleKind, type ValueAcc } from '../src/index.ts';

/** A payload key's value, stated under a key of the value handle. */
const noteRule: RuleKind = {
  rule: 'note',
  handles: ['value'],
  read: (binding) => (typeof binding.key === 'string' && typeof binding.from === 'string' ? { ...binding, rule: 'note' } : 'a note binding has a key and a from.'),
  admit: (binding, payload) => (typeof payload[binding.from as string] === 'string' ? undefined : `The key "${binding.from}" must hold a string`),
  expect(binding, line, acc) {
    (acc('value') as ValueAcc).set(binding.key as string, { value: line.payload[binding.from as string]!, line: line.id, collected: false });
  },
};

const record = (gist: string) => ({ gist, writers: ['system'], rules: [] });

const json = {
  opening: 'opened',
  authority: 'system::app',
  sets: [],
  records: { value: 'metadata_set', join: 'assigned', leave: 'unassigned' },
  gists: [{ gist: 'opened', writers: ['user'], rules: [{ rule: 'note', key: 'title', from: 'title' }] }, record('metadata_set'), record('assigned'), record('unassigned')],
};

export async function ownKit() {
  const { schema, problems } = readSchema(json, combineKits({ handles: [valueHandle, setHandle], rules: [noteRule] }));
  const { state, reading, refusal } = await post(emptyState(schema), { writer: 'user::ada', gist: 'opened', payload: { title: 'Minutes' } }, schema, '2026-12-23T10:00:00.000Z');
  return { problems, refusal: refusal?.detail ?? null, gists: state.lines.map((l) => l.gist), handles: state.handles, settled: reading.settled };
}
