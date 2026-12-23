// The base kit: the core's two handle kinds with the rules and laws most schemas
// start from. A host adds its own with `combineKits`.

import { setHandle, valueHandle, type Kit } from 'consequitur';
import { keepsGoals } from './laws/keeps-goals.ts';
import { keepsSet } from './laws/keeps-set.ts';
import { matchesTarget } from './laws/matches-target.ts';
import { settles } from './laws/settles.ts';
import { collectWriterRule } from './rules/collect-writer.ts';
import { joinRule } from './rules/join.ts';
import { leaveRule } from './rules/leave.ts';
import { valueRule } from './rules/value.ts';

/** Handles `value` and `set`; rules `value`, `collect-writer`, `join`, `leave`; laws `keeps-set`, `keeps-goals`, `matches-target`, `settles`. The order of the handles is the order of denunciations. */
export const BASE_KIT: Kit = {
  handles: [valueHandle, setHandle],
  rules: [valueRule, collectWriterRule, joinRule, leaveRule],
  laws: [keepsSet, keepsGoals, matchesTarget, settles],
};
