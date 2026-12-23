// The kit each case is read with: the base kit, unless its domain has a kind of its own. Tests and the packed
// consumer ask here; the engine never does.

import { COURSE_KIT } from '../packages/consequitur/examples/course-kit.ts';
import { BASE_KIT } from '../packages/consequitur-base-kit/src/index.ts';
import type { Kit } from '../packages/consequitur/src/index.ts';

export const kitOf = (name: string): Kit => (name === 'course-credit' ? COURSE_KIT : BASE_KIT);
