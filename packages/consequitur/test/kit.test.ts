import { expect, it } from 'vitest';
import { BASE_KIT } from 'consequitur-base-kit';
import { combineKits, readSchema } from '../src/index.ts';

it('joins the lists in order, a shared kind once, and two kinds under one name both', () => {
  const other = { ...BASE_KIT.rules[0]! };
  const kit = combineKits(BASE_KIT, { handles: [BASE_KIT.handles[0]!], rules: [other] });
  expect(kit).toEqual({ handles: BASE_KIT.handles, rules: [...BASE_KIT.rules, other], laws: BASE_KIT.laws });
  expect(combineKits()).toEqual({ handles: [], rules: [], laws: [] });
});

it('keeps the order given, of whole kits and partial ones', () => {
  const [value, set] = BASE_KIT.handles;
  const [first, second] = BASE_KIT.rules;
  expect(combineKits({ rules: [second!] }, { handles: [set!] }, { handles: [value!], rules: [first!] })).toEqual({ handles: [set, value], rules: [second, first], laws: [] });
});

it('keeps two kinds under one name, which readSchema refuses, and changes no input', () => {
  const rules = [...BASE_KIT.rules];
  const other = { rules: [{ ...rules[0]! }] };
  const kit = combineKits(BASE_KIT, other);
  expect(readSchema({ opening: 'opened', authority: 'system::app', gists: [] }, kit).problems).toContain(`The kit has the rule kind "${rules[0]!.rule}" more than once: two kinds share the name, or a package is installed twice.`);
  expect(BASE_KIT.rules).toEqual(rules);
  expect(other.rules).toHaveLength(1);
});

it('counts a kind object brought by two kits once, in each list', () => {
  expect(combineKits(BASE_KIT, BASE_KIT)).toEqual(BASE_KIT);
});
