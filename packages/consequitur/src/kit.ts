// Kits put together. A module exports a kit, whole or partial, and a host joins the ones it needs.

import type { Kit } from './types.ts';

/** The three lists of the kits, joined in the order given. The same kind object in two kits counts once; two kinds under one name both stay, and `readSchema` refuses the kit. */
export const combineKits = (...kits: Partial<Kit>[]): Kit => ({
  handles: [...new Set(kits.flatMap((k) => k.handles ?? []))],
  rules: [...new Set(kits.flatMap((k) => k.rules ?? []))],
  laws: [...new Set(kits.flatMap((k) => k.laws ?? []))],
});
