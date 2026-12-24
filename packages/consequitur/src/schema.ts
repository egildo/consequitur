// The readers for schemas, and for the policy passed with one. Both are conf, so
// they come from outside and are checked once, here; `admit`, `consequitur` and
// `settle` then take them as given.
//
// Payloads are free and schemas are not: an unknown key in a schema or a binding
// is a problem, because a mistyped word there would silently change what a gist
// does. The reader never throws and names every problem it finds, and a schema
// with any problem is read as the empty schema: a gist or a law left out would
// change what the rest does, since the next post would answer as though what
// only that gist stated had never been said. `readGists` and `readLaws` read
// their lists alone, and there one bad element does not stop the others.

import { referencesOf } from './check.ts';
import { checksProblem, conditionProblem, guardsProblems } from './condition.ts';
import type { Condition, Contract, GistSchema, Json, Kit, LawBinding, Policy, Schema, SchemaHead, Writer } from './types.ts';
import { idOf, isJson, isObject, isStrings, keysAre, kinOf } from './util.ts';
import { asStored, canonical, digestOf } from './line.ts';

const GIST_NAME = /^[a-z][a-z0-9_]{0,31}$/;

export const SCHEMA_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** The rules the engine itself reads: they are mechanics, not kinds. */
const MECHANICS = ['revoke', 'goal'];

/** A schema that reads nothing: the answer when anything fails. */
const emptySchema = (kit: Kit): Schema => ({ opening: '', authority: '::', sets: [], records: {}, judged: [], guards: {}, gists: [], laws: [], kit });

/** Whether a kit has a handle kind. */
export const hasHandle = (kit: Kit, kind: string): boolean => kit.handles.some((h) => h.kind === kind);

/** The first thing wrong with one binding of a gist, in English, or undefined. */
function bindingProblem(binding: unknown, kit: Kit, head: SchemaHead): string | undefined {
  if (!isObject(binding)) return 'it is not an object.';
  if (typeof binding.rule !== 'string' || !(MECHANICS.includes(binding.rule) || kit.rules.some((r) => r.rule === binding.rule))) {
    return `it names the rule ${JSON.stringify(binding.rule) ?? 'nothing'}, which the kit does not have.`;
  }
  if (binding.rule === 'revoke') {
    const fits = keysAre(binding, ['from', 'gists']) && typeof binding.from === 'string' && isStrings(binding.gists) && binding.gists.length > 0;
    return fits ? undefined : 'it does not have exactly the keys and types of a revoke binding.';
  }
  if (binding.rule === 'goal') return keysAre(binding, []) ? undefined : 'it does not have exactly the keys of a goal binding.';
  const kind = kit.rules.find((r) => r.rule === binding.rule)!;
  const lacking = kind.handles.find((h) => !hasHandle(kit, h));
  if (lacking !== undefined) return `the rule ${kind.rule} states into the handle kind ${lacking}, which the kit does not have.`;
  const read = kind.read(binding, head);
  return typeof read === 'string' ? read : undefined;
}

/**
 * The first thing wrong with a gist's `expect`, or undefined. Its condition is a goal's: it reads no writer, draft
 * or instant, through a guard either. Whether the gist is a record or the opening is the head's to say.
 */
function expectProblem(value: unknown, writers: string[], head: SchemaHead): string | undefined {
  if (!isObject(value) || Object.keys(value).length !== 2 || !('kin' in value) || !('while' in value)) return 'it must have exactly the keys kin and while.';
  if (value.kin === 'goal') return 'the kin goal cannot be expected: the engine writes a goal\'s lines.';
  if (typeof value.kin !== 'string' || !writers.includes(value.kin)) return `the kin ${JSON.stringify(value.kin) ?? 'nothing'} is not among the gist's writers.`;
  const problem = conditionProblem(value.while, head, false);
  return problem === undefined ? undefined : `while: ${problem}`;
}

/** The first thing wrong with one element, as an English sentence, or undefined when it passes. */
function gistProblem(element: unknown, names: Array<string | undefined>, at: number, kit: Kit, head: SchemaHead): string | undefined {
  const label = typeof names[at] === 'string' ? `gist "${names[at]}"` : `element ${at}`;
  if (!isObject(element)) return `${label}: not an object.`;
  const keys = Object.keys(element);
  if (!['gist', 'writers', 'rules'].every((k) => keys.includes(k)) || keys.some((k) => !['gist', 'writers', 'rules', 'when', 'expect'].includes(k))) {
    return `${label}: must have the keys gist, writers and rules, and may have when and expect, and no other.`;
  }
  if (typeof element.gist !== 'string' || !GIST_NAME.test(element.gist)) {
    return `${label}: the gist name must be lower snake case, at most 32 characters, starting with a letter.`;
  }
  if (names.indexOf(element.gist) < at) return `${label}: the gist already has a schema earlier in the list.`;
  if (!isStrings(element.writers) || element.writers.length === 0) return `${label}: writers must be a non-empty list of strings.`;
  if (!Array.isArray(element.rules)) return `${label}: rules must be a list.`;
  if ('when' in element) {
    const problem = conditionProblem(element.when, head, true);
    if (problem !== undefined) return `${label}: when: ${problem}`;
  }
  if ('expect' in element) {
    const problem = expectProblem(element.expect, element.writers, head);
    if (problem !== undefined) return `${label}: expect: ${problem}`;
  }

  for (const [i, binding] of element.rules.entries()) {
    const problem = bindingProblem(binding, kit, head);
    if (problem !== undefined) return `binding ${i} of ${label}: ${problem}`;
  }
  const words = (element.rules as Array<{ rule: string }>).map((b) => b.rule);
  if (words.filter((w) => w === 'revoke').length > 1) return `${label}: at most one revoke binding.`;
  if (words.filter((w) => w === 'goal').length > 1) return `${label}: at most one goal binding.`;

  for (const binding of element.rules as Array<Record<string, unknown>>) {
    if (binding.rule !== 'revoke') continue;
    for (const listed of binding.gists as string[]) {
      if (!names.includes(listed)) return `${label}: the revoke binding lists "${listed}", which has no schema in the list.`;
    }
  }
  return undefined;
}

/**
 * The gist schemas a value holds. An element that fails is left out and named in
 * `problems`; the others are kept. A gist that appears twice keeps its first
 * schema, whether or not that one passed, so a mistake cannot hand a gist to a
 * later schema unnoticed.
 */
export function readGists(value: unknown, kit: Kit, head: SchemaHead): { gists: GistSchema[]; problems: string[] } {
  if (!Array.isArray(value)) return { gists: [], problems: ['The gist schemas must be an array.'] };
  const names = value.map((e) => (isObject(e) && typeof e.gist === 'string' ? e.gist : undefined));
  const gists: GistSchema[] = [];
  const problems: string[] = [];
  value.forEach((element, at) => {
    const problem = gistProblem(element, names, at, kit, head);
    if (problem === undefined) gists.push(element as GistSchema);
    else problems.push(problem);
  });
  return { gists, problems };
}

/** The first thing wrong with one law, as an English sentence, or undefined when it passes. */
function lawProblem(element: unknown, label: string, kit: Kit, head: SchemaHead): string | undefined {
  if (!isObject(element)) return `${label}: not an object.`;
  if (element.strength !== 'refuse' && element.strength !== 'confirm') return `${label}: strength must be "refuse" or "confirm".`;
  const kind = kit.laws.find((l) => l.law === element.law);
  if (!kind) return `${label}: the kit does not have this law.`;
  const read = kind.read(element, head);
  return typeof read === 'string' ? `${label}: ${read}` : undefined;
}

/**
 * The laws a value holds. An element that fails is left out and named in
 * `problems`. The same law with the same keys twice keeps its first element,
 * whether or not that one passed, as with gist schemas; one law may appear again
 * with other keys, as `keeps-set` does for each set.
 */
export function readLaws(value: unknown, kit: Kit, head: SchemaHead): { laws: LawBinding[]; problems: string[] } {
  if (!Array.isArray(value)) return { laws: [], problems: ['The laws must be an array.'] };
  const identity = (e: unknown): string | undefined => {
    if (!isObject(e) || typeof e.law !== 'string') return undefined;
    const { strength: _strength, ...rest } = e;
    return isJson(rest) ? canonical(rest) : undefined;
  };
  const identities = value.map(identity);
  const laws: LawBinding[] = [];
  const problems: string[] = [];
  value.forEach((element, at) => {
    const label = isObject(element) && typeof element.law === 'string' ? `law "${element.law}"` : `element ${at}`;
    const earlier = identities[at] !== undefined && identities.indexOf(identities[at]) < at;
    const problem = earlier ? `${label}: the law already appears earlier in the list.` : lawProblem(element, label, kit, head);
    if (problem === undefined) laws.push(element as LawBinding);
    else problems.push(problem);
  });
  return { laws, problems };
}

/**
 * What makes a kit ambiguous: two kinds of one category under one name, where only the first would be asked, and a name
 * the engine keeps for itself. A handle and a rule may share a name, as `value` does.
 */
function kitProblems(kit: Kit): string[] {
  const problems: string[] = [];
  const named: Array<[string, string[]]> = [
    ['handle', kit.handles.map((h) => h.kind)],
    ['rule', kit.rules.map((r) => r.rule)],
    ['law', kit.laws.map((l) => l.law)],
  ];
  for (const [category, names] of named) {
    for (const name of new Set(names.filter((n, at) => names.indexOf(n) < at))) problems.push(`The kit has the ${category} kind "${name}" more than once: two kinds share the name, or a package is installed twice.`);
  }
  for (const name of MECHANICS) if (kit.rules.some((r) => r.rule === name)) problems.push(`The kit has a rule kind "${name}", which is a mechanic of the engine.`);
  for (const h of kit.handles) if (h.roles.includes('warning')) problems.push(`The handle kind "${h.kind}" answers with the role "warning", which is the engine's.`);
  return problems;
}

/**
 * The references to a value that a schema makes under a kit that holds none. Without this, "no handle to read it from"
 * would read as "nobody stated it".
 */
function valueProblems(head: SchemaHead, gists: GistSchema[], laws: LawBinding[]): string[] {
  const parts: Array<[string, unknown]> = [
    ...Object.entries(head.guards).map(([name, body]): [string, unknown] => [`guard "${name}"`, body]),
    ...gists.flatMap((g): Array<[string, unknown]> => [[`gist "${g.gist}": when`, g.when], [`gist "${g.gist}": expect`, g.expect]]),
    ...laws.map((l): [string, unknown] => [`law "${l.law}"`, l]),
  ];
  return parts.flatMap(([label, part]) => [...new Set(referencesOf(part as Json))].map((key) => `${label}: it reads the value "${key}", and the kit has no handle kind value.`));
}

/** The head's own faults: what it states, before it is set beside the gists. */
function headProblems(json: Record<string, unknown>, kit: Kit): string[] {
  const problems: string[] = kitProblems(kit);
  const known = ['name', 'version', 'edition', 'opening', 'authority', 'sets', 'records', 'judged', 'guards', 'gists', 'laws'];
  for (const key of Object.keys(json)) if (!known.includes(key)) problems.push(`The schema has the key "${key}", which it may not.`);
  if ('name' in json !== 'version' in json) problems.push('name and version go together: the schema has one without the other.');
  if ('name' in json && !(typeof json.name === 'string' && SCHEMA_NAME.test(json.name))) problems.push('name must be in lower kebab case.');
  if ('version' in json && !(Number.isInteger(json.version) && (json.version as number) >= 1)) problems.push('version must be a whole number from 1.');
  if ('edition' in json && json.edition !== 2) problems.push('edition must be 2, or left out for the first edition.');
  if ('edition' in json && !('version' in json)) problems.push('edition goes with name and version: a thread declares those two, and nothing else on it says which edition reads it.');
  if (typeof json.opening !== 'string' || !GIST_NAME.test(json.opening)) problems.push('opening must name a gist, in lower snake case.');
  if (!kinOf(json.authority) || !idOf(json.authority)) problems.push('authority must be a writer, as KIN::ID.');
  if ('sets' in json && !(isStrings(json.sets) && json.sets.every((s) => s !== '') && new Set(json.sets).size === json.sets.length)) {
    problems.push('sets must be a list of distinct, non-empty names.');
  } else if (isStrings(json.sets) && json.sets.length > 0 && !hasHandle(kit, 'set')) {
    problems.push('The schema declares sets, and the kit has no handle kind set.');
  }
  if ('judged' in json && !(isStrings(json.judged) && json.judged.every((k) => k !== ''))) problems.push('judged must be a list of kins.');
  if ('guards' in json) problems.push(...guardsProblems(json.guards, isStrings(json.sets) ? json.sets : []));

  const roles = kit.handles.flatMap((h) => h.roles);
  if (!isObject(json.records) || !Object.values(json.records).every((g) => typeof g === 'string')) {
    problems.push('records must be an object that names a gist for each role.');
  } else {
    for (const role of Object.keys(json.records)) {
      if (role !== 'warning' && !roles.includes(role)) problems.push(`records names the role "${role}", which no handle kind of the kit answers with.`);
    }
    for (const role of roles) if (!(role in json.records)) problems.push(`records lacks the role "${role}".`);
  }
  if (!Array.isArray(json.gists)) problems.push('The gist schemas must be an array.');
  return problems;
}

/**
 * How the head sits beside the gists that were read: the gists it names must be there, writable
 * by whom it says, and a record gist has no rules: a record states nothing, or it could never settle.
 */
function fitProblems(head: SchemaHead, gists: GistSchema[]): string[] {
  const problems: string[] = [];
  if (!gists.some((g) => g.gist === head.opening)) problems.push(`The opening gist "${head.opening}" has no schema.`);
  const kin = kinOf(head.authority) ?? '';
  for (const [role, name] of Object.entries(head.records)) {
    const gist = gists.find((g) => g.gist === name);
    if (!gist) problems.push(`The record "${role}" is the gist "${name}", which has no schema.`);
    else if (gist.rules.length > 0) problems.push(`The record "${role}" is the gist "${name}", which has rules: a record states nothing.`);
    else if (role === 'warning' ? !gist.writers.includes('goal') : !gist.writers.includes(kin)) {
      problems.push(`The record "${role}" is the gist "${name}", which does not list the kin ${role === 'warning' ? 'goal' : kin} among its writers.`);
    }
    if (gist?.expect !== undefined) problems.push(`The record "${role}" is the gist "${name}", which has an expect: the engine writes a record.`);
  }
  const opening = gists.find((g) => g.gist === head.opening);
  if (opening?.expect !== undefined) problems.push(`The opening gist "${head.opening}" has an expect: a second opening line is refused.`);
  // no post could ever open a thread under one of these
  if (Object.values(head.records).includes(head.opening)) problems.push(`The opening gist "${head.opening}" is a record, which only the engine writes: nobody could open a thread.`);
  else if (opening?.writers.every((w) => w === 'goal')) problems.push(`The opening gist "${head.opening}" is written by goals only: nobody could open a thread.`);
  if (opening?.rules.some((r) => r.rule === 'revoke')) problems.push(`The opening gist "${head.opening}" revokes, and an empty thread has no line to revoke: nobody could open a thread.`);
  return problems;
}

/**
 * The checks of a schema that nobody could have meant. Asked in the second edition only: a schema of the first may
 * hold one, and refusing it would leave its threads with no schema to read them.
 */
function checkProblems(head: SchemaHead, gists: GistSchema[], laws: LawBinding[], names: string[]): string[] {
  const parts: Array<[string, unknown]> = [
    ...Object.entries(head.guards).map(([name, body]): [string, unknown] => [`guard "${name}"`, body]),
    ...gists.flatMap((g): Array<[string, unknown]> => [[`gist "${g.gist}": when`, g.when], [`gist "${g.gist}": expect: while`, g.expect?.while]]),
    // what a law's other keys mean is its kind's to say; a `while` that reads as a condition is one
    ...laws.map((l): [string, unknown] => [`law "${l.law}": while`, conditionProblem(l.while, head, true) === undefined ? l.while : undefined]),
  ];
  return parts.flatMap(([label, part]) => {
    const problem = part === undefined ? undefined : checksProblem(part as Condition, names);
    return problem === undefined ? [] : [`${label}: ${problem}`];
  });
}

/**
 * Reads a schema from JSON against a kit: the head (`name` and `version`, both or
 * neither, `edition`, `opening`, `authority`, `sets`, `records`, `judged`, `guards`), the gist schemas and the laws. Never throws. A
 * schema with any problem is empty, and its problems say why: a head that fails,
 * a gist schema or a law that fails, or a head that names a gist that is not
 * there or does not fit. A rule or a law that names a kind the kit lacks is a
 * problem.
 */
/**
 * The schema with payload contracts attached, by gist, beside any it had. A contract for a gist the schema lacks, for a
 * record, which the engine writes, or that is not a Standard Schema is the caller's mistake: a `TypeError` is thrown,
 * so a misspelt name cannot leave a gist unguarded.
 */
export function withContracts(schema: Schema, contracts: Record<string, Contract>): Schema {
  const records = Object.values(schema.records);
  for (const [gist, contract] of Object.entries(contracts)) {
    if (!schema.gists.some((g) => g.gist === gist)) throw new TypeError(`The gist "${gist}" has no schema, so it takes no contract.`);
    if (records.includes(gist)) throw new TypeError(`The gist "${gist}" is a record, which the engine writes: it takes no contract.`);
    if (typeof contract?.['~standard']?.validate !== 'function') throw new TypeError(`The contract for "${gist}" is not a Standard Schema.`);
  }
  return { ...schema, contracts: { ...schema.contracts, ...contracts } };
}

export function readSchema(json: unknown, kit: Kit): { schema: Schema; problems: string[] } {
  if (!isObject(json)) return { schema: emptySchema(kit), problems: ['The schema must be an object.'] };
  const faults = headProblems(json, kit);
  if (faults.length > 0) return { schema: emptySchema(kit), problems: faults };

  const head: SchemaHead = {
    ...('name' in json ? { name: json.name as string, version: json.version as number } : {}),
    ...(json.edition === 2 ? { edition: 2 as const } : {}),
    opening: json.opening as string,
    authority: json.authority as Writer,
    sets: (json.sets as string[] | undefined) ?? [],
    records: json.records as Record<string, string>,
    judged: (json.judged as string[] | undefined) ?? [],
    guards: (json.guards as Record<string, Condition> | undefined) ?? {},
  };
  const { gists, problems } = readGists(json.gists, kit, head);
  const { laws, problems: lawProblems } = 'laws' in json ? readLaws(json.laws, kit, head) : { laws: [], problems: [] };
  problems.push(...lawProblems, ...(hasHandle(kit, 'value') ? [] : valueProblems(head, gists, laws)));
  // every gist written, one that did not read included: its own problem is already named
  const names = (json.gists as unknown[]).flatMap((g) => (isObject(g) && typeof g.gist === 'string' ? [g.gist] : []));
  if (head.edition === 2) problems.push(...checkProblems(head, gists, laws, names));
  const all = [...fitProblems(head, gists), ...problems];
  if (all.length > 0) return { schema: emptySchema(kit), problems: all };
  return { schema: { ...head, gists, laws, kit }, problems: [] };
}

/**
 * The inverse of `readSchema`, the form a host keeps: the schema as the case files
 * write it, without its kit, since the kit is code and not data.
 */
export function schemaJson(schema: Schema): { [key: string]: Json } {
  const { kit: _kit, name, version, edition, opening, authority, sets, records, judged, guards, gists, laws } = schema;
  const json = {
    ...(name === undefined ? {} : { name, version }),
    // left out for the first edition, so its fingerprints are those of 0.6
    ...(edition === undefined ? {} : { edition }),
    opening,
    authority,
    sets,
    records,
    judged,
    guards,
    gists,
    laws,
  };
  // Conditions are data but not assignable to Json, so the cast is the one place that says so.
  return json as unknown as { [key: string]: Json };
}

/**
 * Names the conf of a schema: equal for two schemas that `schemaJson` writes alike, whatever the order of their keys
 * and whether they came from KDL or JSON. It begins with the name of its recipe, as a line's id does: `schema-v1` is
 * `schemaJson`, in canonical form, as UTF-8, by SHA-256, in hex. A change to any of these, the defaults `readSchema`
 * fills in included, is another recipe under another name.
 *
 * The kit and the contracts are code and are not in it: one fingerprint may be read two ways. A key of a binding is
 * the kind's own, so `required: false` and no `required` are two fingerprints, though the base kinds read them alike.
 *
 * Throws for a schema that did not read, since every one of those is the same empty schema.
 */
export async function fingerprint(schema: Schema): Promise<string> {
  if (schema.opening === '') throw new TypeError('A schema that did not read has no fingerprint.');
  return `schema-v1:${await digestOf(asStored(schemaJson(schema)) as Json)}`;
}

/** Whether an object holds only the keys given. */
const only = (value: Record<string, unknown>, keys: string[]): boolean => Object.keys(value).every((k) => keys.includes(k));

/** The first thing wrong with one entry of a policy, as an English sentence, or undefined when it passes. */
function entryProblem(entry: unknown, label: string, schema: Schema): string | undefined {
  if (!isObject(entry) || !('leave' in entry) || !only(entry, ['leave', 'while'])) return `${label}: must have the key leave, and may have while, and no other.`;
  const { leave } = entry;
  if (!isObject(leave) || !only(leave, ['sort', 'kind', 'key', 'member', 'gist'])) return `${label}: leave must be an object with only sort, kind, key, member and gist.`;
  if ('sort' in leave && leave.sort !== 'handle' && leave.sort !== 'line') return `${label}: leave.sort must be "handle" or "line".`;
  if ('kind' in leave && !schema.kit.handles.some((h) => h.kind === leave.kind)) return `${label}: leave.kind must name a handle kind of the kit.`;
  if ('key' in leave && typeof leave.key !== 'string') return `${label}: leave.key must be a string.`;
  if ('member' in leave && typeof leave.member !== 'string') return `${label}: leave.member must be a string.`;
  if ('gist' in leave && !schema.gists.some((g) => g.gist === leave.gist)) return `${label}: leave.gist must name a gist of the schema.`;
  if (!('while' in entry)) return undefined;
  const { while: condition } = entry;
  if (!hasHandle(schema.kit, 'value')) return `${label}: while reads values, and the kit has no handle kind value.`;
  const fits = isObject(condition) && only(condition, ['values']) && isObject(condition.values) && Object.keys(condition.values).length > 0 && isJson(condition.values);
  return fits ? undefined : `${label}: while must be an object with only values, an object with at least one key.`;
}

/**
 * Reads a policy from JSON against the schema it will be passed with. Never throws.
 * A policy is conf as a schema is, so every key is checked at every level: a
 * mistyped word would silently change what the authority answers. A policy with
 * any problem is the empty policy, and its problems say why.
 */
export function readPolicy(json: unknown, schema: Schema): { policy: Policy; problems: string[] } {
  if (!Array.isArray(json)) return { policy: [], problems: ['The policy must be a list.'] };
  const problems = json.flatMap((entry, at) => entryProblem(entry, `entry ${at}`, schema) ?? []);
  return { policy: problems.length > 0 ? [] : (json as Policy), problems };
}
