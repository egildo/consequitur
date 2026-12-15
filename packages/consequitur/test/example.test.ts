// The host example (#6) prints what its how-to page says it prints.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..', '..');

it('the host example prints what its how-to page shows', () => {
  const page = readFileSync(join(root, 'docs', 'how-to', 'commit-a-reviewed-decision.md'), 'utf8');
  const shown = page.split('<!-- host-example-output -->\n```text\n')[1].split('```')[0];
  const printed = execFileSync(process.execPath, [join(root, 'packages', 'consequitur', 'examples', 'host.ts')], { encoding: 'utf8' });
  expect(printed.trimEnd()).toBe(shown.trimEnd());
});
