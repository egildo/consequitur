import { expect, it } from 'vitest';
import { BASE_KIT } from 'consequitur-base-kit';
import { combineKits } from '../src/index.ts';

it('joins the lists in order, a shared kind once, and two kinds under one name both', () => {
  const other = { ...BASE_KIT.rules[0]! };
  const kit = combineKits(BASE_KIT, { handles: [BASE_KIT.handles[0]!], rules: [other] });
  expect(kit).toEqual({ handles: BASE_KIT.handles, rules: [...BASE_KIT.rules, other], laws: BASE_KIT.laws });
  expect(combineKits()).toEqual({ handles: [], rules: [], laws: [] });
});
