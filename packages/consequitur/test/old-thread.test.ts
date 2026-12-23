// An old thread under a changed kit (#8). `old-thread.json` was written once and is not written again: when the original
// kit stops giving what it holds, the engine or the kit has changed what an old thread means.

import { describe, expect, it } from 'vitest';
import { CHANGED_CAP, CHANGED_TALLY, KEPT, early, readApart, rehearseApart, succeed, under } from '../examples/old-thread.ts';
import { COUNTER_KIT } from '../examples/counter-kit.ts';
import { consequitur, fingerprint, post, verifyThread } from '../src/index.ts';
import { checkKit } from 'consequitur-scenarios';

const original = under(COUNTER_KIT);
const tally = under(CHANGED_TALLY);
const cap = under(CHANGED_CAP);

describe('an old thread', () => {
  it('holds a refusal, a revocation and a blank vote, so that each kind of the kit has something to say', () => {
    expect(KEPT.requests.filter(({ answer }) => 'refusal' in answer)).toHaveLength(1);
    expect(consequitur(KEPT.lines, KEPT.handles, original).revoked).toHaveLength(1);
    expect(KEPT.lines.filter((l) => l.gist === 'vote' && !('choice' in l.payload))).toHaveLength(1);
  });

  it('under its own kit gives the handles and the answers kept, down to the ids', async () => {
    const reading = consequitur(KEPT.lines, KEPT.handles, original);
    expect(reading.expected).toEqual(KEPT.handles);
    expect(reading.settled).toBe(true);
    expect(await rehearseApart(KEPT, original)).toBeUndefined();
  });

  it('carries nothing that tells one kit from another', async () => {
    for (const changed of [tally, cap]) {
      expect(await fingerprint(changed)).toBe(await fingerprint(original));
      expect((await verifyThread(KEPT.lines, { schema: changed })).claims).toMatchObject({ consistent: true, declaration: 'agrees' });
    }
  });

  it('under a changed rule reads otherwise from the first line the change touches', async () => {
    const apart = readApart(KEPT.lines, original, tally)!;
    expect([apart.at, apart.line.gist, apart.line.writer]).toEqual([5, 'vote', 'user::bgalli']);
    // which lines stand does not depend on the kit: the expectation does, and the discrepancy with what is held
    expect(apart.parts).toEqual(['expected', 'denunciations', 'settled']);
    expect(apart.is.denunciations).toEqual([{ sort: 'handle', kind: 'counter', key: 'votes', expected: 1, found: 2 }]);
    expect(await rehearseApart(KEPT, tally)).toMatchObject({ at: 3, added: [{ gist: 'vote' }] });
  });

  it('under a changed law reads the same, and a request is answered otherwise', async () => {
    expect(readApart(KEPT.lines, original, cap)).toBeUndefined();
    expect(await rehearseApart(KEPT, cap)).toMatchObject({ at: 4, is: { refusal: { code: 'law', verdicts: [{ law: 'cap' }] } } });
  });

  it('that never came near the limit agrees on all, and the next request still parts the two', async () => {
    expect(readApart(early(3).lines, original, cap)).toBeUndefined();
    expect(await rehearseApart(early(3), cap)).toBeUndefined();
    expect((await rehearseApart(early(4), cap))?.at).toBe(4);
  });

  it('gives way to a new one that names it, and neither is read as the other', async () => {
    const { schema, seal, opened } = await succeed();
    expect(opened.refusal).toBeUndefined();
    expect(opened.added[0].thread).toMatchObject({ schema: 'poll', version: 2, from: [seal] });
    expect((await verifyThread(KEPT.lines, { schema: original, checkpoint: seal })).claims).toMatchObject({ revision: 'matches', declaration: 'agrees' });
    expect(() => consequitur(KEPT.lines, KEPT.handles, schema)).toThrow(/version/);
    expect(() => consequitur(opened.state.lines, opened.state.handles, original)).toThrow(/version/);
    // what carries over is the value the opening states: the seal brings no vote, and the new count starts from none
    expect(opened.state.handles).toEqual({ value: { title: 'Which colour?', carried: 2 }, set: {}, counter: {} });
    const blank = await post(opened.state, { gist: 'vote', writer: 'user::bgalli', payload: {} }, schema, '2026-12-01T09:01:00.000Z');
    expect(blank.state.handles.counter).toEqual({});
  });

  it('is read by a kit that owes the engine nothing', async () => {
    const steps = early(4).requests.map(({ draft }) => draft);
    for (const schema of [original, tally, cap]) expect(await checkKit(schema, steps.slice(0, 3), '2026-10-01T09:00:00.000Z')).toEqual([]);
  });
});
