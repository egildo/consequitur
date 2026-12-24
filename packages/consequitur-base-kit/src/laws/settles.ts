// `settles`: broken when the thread, after the line and the reconciliations it
// causes, would still hold a denunciation: a handle kind's answer did not make its handle equal.

import { type LawBinding, type LawKind, keysAre } from 'consequitur';

export const settles: LawKind = {
  law: 'settles',
  read: (binding) => (keysAre(binding, ['strength']) ? (binding as LawBinding) : 'does not have exactly the keys of a settles law.'),
  judge: (_binding, _before, after) => (after.reading.settled ? [] : [{ detail: 'The thread would not settle.' }]),
};
