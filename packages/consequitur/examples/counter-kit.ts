// A kit with one kind of each sort that the library does not have: a `counter` handle, a `tally` rule that adds to it,
// and a `cap` law that limits it. It imports nothing but the package, as your own kit would.
//
// `old-thread.ts` reads a thread written under this kit with a changed copy of it.

import { combineKits, compare, keysAre, type HandleDenunciation, type HandleKind, type Json, type Kit, type LawKind, type LineId, type RuleKind } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

/** What `tally` states: how many lines in force tally a counter, and the last of them. */
export type CounterAcc = Map<string, { n: number; line: LineId }>;

const recordOf = (handle: Json | undefined): { [key: string]: Json } => (typeof handle === 'object' && handle !== null && !Array.isArray(handle) ? handle : {});

/** The `counter` handle: a number under each name. A name nobody tallies is expected to be 0. */
export const counterHandle: HandleKind = {
  kind: 'counter',
  roles: ['count'],
  empty: () => ({}),
  start: (): CounterAcc => new Map(),
  expected: (acc) => Object.fromEntries([...(acc as CounterAcc)].sort(([a], [b]) => compare(a, b)).map(([name, tally]) => [name, tally.n])),
  compare(acc, found) {
    const tallies = acc as CounterAcc;
    const held = recordOf(found);
    const out: HandleDenunciation[] = [];
    for (const key of [...new Set([...tallies.keys(), ...Object.keys(held)])].sort(compare)) {
      const expected = tallies.get(key)?.n ?? 0;
      const found = typeof held[key] === 'number' ? held[key] : 0;
      if (expected !== found) out.push({ sort: 'handle', kind: 'counter', key, expected, found });
    }
    return out;
  },
  answer: (d, found) => ({ handle: { ...recordOf(found), [d.key]: d.expected as number }, role: 'count', payload: { key: d.key, count: d.expected as number } }),
  diff(before, after) {
    const was = recordOf(before);
    const is = recordOf(after);
    return [...new Set([...Object.keys(was), ...Object.keys(is)])]
      .sort(compare)
      .filter((key) => was[key] !== is[key])
      .map((key) => ({ kind: 'counter', key, before: was[key], after: is[key] }));
  },
};

/** The `tally` rule: each line in force adds one to a named counter. */
export const tallyRule: RuleKind = {
  rule: 'tally',
  handles: ['counter'],
  read: (binding) => (keysAre(binding, ['counter']) && typeof binding.counter === 'string' ? { rule: 'tally', counter: binding.counter } : 'a tally binding names a counter.'),
  admit: () => undefined,
  expect(binding, line, acc) {
    const tallies = acc('counter') as CounterAcc;
    const name = binding.counter as string;
    tallies.set(name, { n: (tallies.get(name)?.n ?? 0) + 1, line: line.id });
  },
};

/** The `cap` law: a counter may not pass a limit. */
export const capLaw: LawKind = {
  law: 'cap',
  read: (binding) =>
    keysAre(binding, ['counter', 'limit', 'strength']) && typeof binding.counter === 'string' && typeof binding.limit === 'number'
      ? { law: 'cap', counter: binding.counter, limit: binding.limit, strength: binding.strength === 'confirm' ? 'confirm' : 'refuse' }
      : 'a cap law names a counter and a limit.',
  judge: (binding, _before, after) => {
    const count = recordOf(after.handles.counter)[binding.counter as string];
    return typeof count === 'number' && count > (binding.limit as number) ? [{ detail: `The counter "${binding.counter}" would pass ${binding.limit}.` }] : [];
  },
};

export const COUNTER_KIT: Kit = combineKits(BASE_KIT, {
  handles: [counterHandle],
  rules: [tallyRule],
  laws: [capLaw],
});
