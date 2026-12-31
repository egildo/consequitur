// The `join` rule: the names under a payload key (a name, or a list of names)
// are expected in a set. Whoever asked first keeps the line that asked.

import { type SetAcc, type RuleBinding, type RuleKind, keysAre, optionalFlag } from 'consequitur';
import { namesOf, namesProblem } from './names.ts';

export const joinRule: RuleKind = {
  rule: 'join',
  handles: ['set'],

  read(binding, schema) {
    if (!keysAre(binding, ['set', 'from'], ['required']) || typeof binding.set !== 'string' || typeof binding.from !== 'string' || !optionalFlag(binding)) {
      return 'does not have exactly the keys and types of a join binding.';
    }
    if (!schema.sets.includes(binding.set)) return `the join binding names the set "${binding.set}", which the schema does not declare.`;
    return binding as RuleBinding;
  },

  admit: (binding, payload) => namesProblem(binding, payload),

  expect(binding, line, acc) {
    const sets = acc('set') as SetAcc | undefined;
    if (!sets) return;
    const set = sets.get(binding.set as string) ?? new Map<string, string>();
    sets.set(binding.set as string, set);
    for (const name of namesOf(binding, line.payload)) if (!set.has(name)) set.set(name, line.id);
  },
};
