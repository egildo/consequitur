// The names a line holds under the payload key a binding calls `from`: a name, or
// a flat list of names. `join` asks for them and `leave` lets them go, by the same checks.

import { isValueReference, type Json, type Payload, type RuleBinding, has } from 'consequitur';

// a reference no line states yet is a name to come: it is not checked
const isName = (value: Json): boolean => typeof value === 'string' || isValueReference(value);
const holdsNames = (value: Json): boolean => isName(value) || (Array.isArray(value) && value.every(isName));

/** Why the payload of a draft does not hold names where the binding reads them, or undefined. */
export function namesProblem(binding: RuleBinding, payload: Payload): string | undefined {
  const from = binding.from as string;
  if (!has(payload, from)) return binding.required ? `The key "${from}" is required` : undefined;
  return holdsNames(payload[from]) ? undefined : `The key "${from}" must hold a string or a list of strings`;
}

/** The names a line in force holds there; an absent key, or a stored value admission would refuse, holds none. */
export function namesOf(binding: RuleBinding, payload: Payload): string[] {
  const from = binding.from as string;
  const held = has(payload, from) ? payload[from] : undefined;
  if (typeof held === 'string') return [held];
  return Array.isArray(held) && held.every((name) => typeof name === 'string') ? (held as string[]) : [];
}
