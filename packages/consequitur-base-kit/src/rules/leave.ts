// The `leave` rule: somebody stops being expected in a set, until a later line asks
// again. Without `from` it is the line's writer. With it, it is the names under that
// payload key (a name, or a list of names), and the writer only if named there.

import { type SetAcc, type RuleBinding, type RuleKind, idOf, keysAre, optionalFlag } from 'consequitur';
import { namesOf, namesProblem } from './names.ts';

export const leaveRule: RuleKind = {
  rule: 'leave',
  handles: ['set'],

  read(binding, schema) {
    // `required` only makes sense beside a key read from the payload, which a writer who leaves does not need
    const fits = 'from' in binding ? keysAre(binding, ['set', 'from'], ['required']) && typeof binding.from === 'string' && optionalFlag(binding) : keysAre(binding, ['set']);
    if (!fits || typeof binding.set !== 'string') return 'does not have exactly the keys and types of a leave binding.';
    if (!schema.sets.includes(binding.set)) return `the leave binding names the set "${binding.set}", which the schema does not declare.`;
    return binding as RuleBinding;
  },

  admit: (binding, payload) => ('from' in binding ? namesProblem(binding, payload) : undefined),

  expect(binding, line, acc) {
    const set = (acc('set') as SetAcc | undefined)?.get(binding.set as string);
    if (!set) return;
    // a `from` that yields no name removes nobody: falling back to the writer would take out whoever reported the answer
    if ('from' in binding) {
      for (const name of namesOf(binding, line.payload)) set.delete(name);
      return;
    }
    const id = idOf(line.writer);
    if (id !== undefined) set.delete(id);
  },
};
