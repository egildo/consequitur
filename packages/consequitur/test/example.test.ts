// The examples (#6, #7, #8) print what their how-to pages say they print.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..', '..');

it.each([
  ['host', 'commit-a-reviewed-decision.md', 'host.ts'],
  ['worker', 'be-the-authority.md', 'release-worker.ts'],
  ['old-thread', 'change-a-kit.md', 'old-thread.ts'],
])('the %s example prints what its how-to page shows', (name, guide, example) => {
  const page = readFileSync(join(root, 'docs', 'how-to', guide), 'utf8');
  const shown = page.split(`<!-- ${name}-example-output -->\n\`\`\`text\n`)[1].split('```')[0];
  const printed = execFileSync(process.execPath, [join(root, 'packages', 'consequitur', 'examples', example)], { encoding: 'utf8' });
  expect(printed.trimEnd()).toBe(shown.trimEnd());
});
