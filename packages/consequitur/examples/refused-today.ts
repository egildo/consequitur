// The stored lines a stricter admission would refuse. Closing a door does not disarm what is inside: such a line stays,
// and a later one can still make it act. A host runs this over its threads before it takes more posts.

import { admit, inOrder, kinOf, type EventLine, type LineId, type Refusal, type Schema } from 'consequitur';

/**
 * Each submitted line of a thread put to admission again, on the lines before it and at its own instant. The lines the
 * engine wrote are not asked, since nobody submitted them: a goal's own line is, and with it the outcome it will write.
 */
export function refusedToday(stored: EventLine[], schema: Schema): Array<{ line: LineId; refusal: Refusal }> {
  const records = new Set(Object.values(schema.records));
  const lines = inOrder(stored);
  return lines.flatMap((line, at) => {
    if (records.has(line.gist) || kinOf(line.writer) === 'goal') return [];
    const refusal = admit(lines.slice(0, at), { gist: line.gist, writer: line.writer, payload: line.payload }, schema, line.timestamp);
    return refusal === undefined ? [] : [{ line: line.id, refusal }];
  });
}
