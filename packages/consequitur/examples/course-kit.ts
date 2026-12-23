// A kit with one rule the library does not have: `sum` adds up what the lines in force state, where the base kit's
// `collect` keeps distinct values and would count two sessions of 30 minutes once. It imports nothing but the package,
// as your own kit would.
//
// `cases/course-credit/` is the domain that uses it: a course that grants a certificate after enough minutes of practice.

import { combineKits, keysAre, type Kit, type RuleKind, type ValueAcc } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

/** What a session may add. */
const counts = (amount: unknown): amount is number => Number.isSafeInteger(amount) && (amount as number) > 0;

/**
 * The `sum` rule: each line in force adds the whole number under `from` to the value held under `key`.
 *
 * It needs `key` to itself: no other binding of the schema may write it, or the total is lost. Totals past
 * `Number.MAX_SAFE_INTEGER` are out of scope: they are no longer exact, and nothing here says so.
 */
export const sumRule: RuleKind = {
  rule: 'sum',
  handles: ['value'],
  read: (binding) =>
    keysAre(binding, ['key', 'from']) && typeof binding.key === 'string' && typeof binding.from === 'string'
      ? { rule: 'sum', key: binding.key, from: binding.from }
      : 'a sum binding has exactly a key and a from.',
  // judged as it was written: a reference is read again as the thread goes on, so it could change what was counted
  admit(binding, _payload, written) {
    return counts(written[binding.from as string]) ? undefined : `The key "${binding.from}" must hold a positive whole number, not a reference`;
  },
  expect(binding, line, acc) {
    // a line written under another kit was never admitted by this one: what it lacks it does not state
    const amount = line.payload[binding.from as string];
    if (!counts(amount)) return;
    const stated = acc('value') as ValueAcc;
    const key = binding.key as string;
    const total = (stated.get(key)?.value ?? 0) as number;
    stated.set(key, { value: total + amount, line: line.id, collected: false });
  },
};

export const COURSE_KIT: Kit = combineKits(BASE_KIT, { rules: [sumRule] });
