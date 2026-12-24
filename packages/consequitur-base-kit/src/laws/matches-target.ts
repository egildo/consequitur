// `matches-target { from }`: broken when the line revokes another and states the payload key `from`, and the line it
// revokes, its target, does not state the same. The target is the one the gist's own `revoke` binding names. Both
// payloads are read as they stood just before the line, whose own effect is not yet there to agree with: in the second
// edition with the values a payload reads, in the first with the expected ones, which a reference may have stated.

import { expectations, holesOf, resolvePayload, canonical, revokeOf, type EventLine, type Json, type LawBinding, type LawKind, type Payload, has, isRecord, keysAre } from 'consequitur';

export const matchesTarget: LawKind = {
  law: 'matches-target',

  read: (binding) => (keysAre(binding, ['from', 'strength']) && typeof binding.from === 'string' ? (binding as LawBinding) : 'does not have exactly the keys and types of a matches-target law.'),

  judge(binding, before, after, schema) {
    const from = binding.from as string;
    const { value } = before.reading.expected;
    const second = schema.edition === 2;
    const values = second ? expectations(before.lines, schema).values : isRecord(value) ? (value as Payload) : {};
    const stated = (line: EventLine): Json | undefined => {
      if (second && has(line.payload, from) && holesOf(line.payload[from], values).length > 0) return undefined;
      const payload = resolvePayload(line.payload, values);
      return has(payload, from) ? payload[from] : undefined;
    };
    const says = (what: Json | undefined) => (what === undefined ? 'not stated' : canonical(what));
    const old = new Set(before.lines.map((l) => l.id));
    const out: ReturnType<LawKind['judge']> = [];
    for (const line of after.lines) {
      if (old.has(line.id) || !has(line.payload, from)) continue;
      const revoke = revokeOf(schema.gists.find((g) => g.gist === line.gist));
      const target = revoke && after.lines.find((l) => l.id === line.payload[revoke.from]);
      if (!target) continue;
      const [mine, its] = [stated(line), stated(target)];
      // a reference to a value the thread does not hold states nothing, and agrees with nothing
      if (mine === undefined || its === undefined || canonical(mine) !== canonical(its)) {
        out.push({ detail: `The key "${from}" is ${says(mine)} in the line and ${says(its)} in its target, the "${target.gist}" line "${target.id}".` });
      }
    }
    return out;
  },
};
