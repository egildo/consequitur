// `keeps-set { set, while? }`: broken when, once the line has settled, the thread expects the set to be empty while
// the condition `while` holds. Both are read on what the thread expects and not on the handles held, so a policy that
// leaves a difference there does not switch the law off.

import { conditionHolds, expectations, conditionProblem, type Condition, type LawBinding, type LawKind, isRecord, keysAre } from 'consequitur';

export const keepsSet: LawKind = {
  law: 'keeps-set',

  read(binding, schema) {
    if (!keysAre(binding, ['set', 'strength'], ['while']) || typeof binding.set !== 'string') return 'does not have exactly the keys and types of a keeps-set law.';
    if (!schema.sets.includes(binding.set)) return `the keeps-set law names the set "${binding.set}", which the schema does not declare.`;
    const problem = 'while' in binding ? conditionProblem(binding.while, schema, false) : undefined;
    return problem === undefined ? (binding as LawBinding) : `while: ${problem}`;
  },

  judge(binding, _before, after, schema) {
    const set = binding.set as string;
    const { handles, read: lines } = expectations(after.lines, schema);
    const sets = isRecord(handles.set) ? handles.set : {};
    if (Array.isArray(sets[set]) && sets[set].length > 0) return [];
    if (binding.while !== undefined && conditionHolds(binding.while as unknown as Condition, { handles, lines, guards: schema.guards }) !== true) return [];
    return [{ set, detail: `The set "${set}" would be empty${binding.while === undefined ? '' : ' while its condition holds'}.` }];
  },
};
