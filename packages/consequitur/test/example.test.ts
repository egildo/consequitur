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

// the quickstart is in two READMEs: `scripts/consumer.mjs` runs the first against the packed packages
it('the quickstart lets no user set a goal, and the package README shows the same one', () => {
  const [code, copy] = ['README.md', 'packages/consequitur/README.md'].map((f) => /```js\n([\s\S]*?)```/.exec(readFileSync(join(root, f), 'utf8'))![1]!);
  expect(copy).toBe(code);
  const run = (text: string) => execFileSync(process.execPath, ['--input-type=module', '-e', text], { cwd: join(root, 'packages', 'consequitur'), encoding: 'utf8', stdio: 'pipe' });
  expect(run(code!)).toBe('approve → ready → value_set\nin_review\nready\n');
  const byUser = code!.replace("writer: 'system::review', payload: goal", "writer: 'user::mallory', payload: goal");
  expect(byUser).not.toBe(code);
  expect(() => run(byUser)).toThrow(/user/);
});
