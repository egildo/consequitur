// The release's publish step, with npm and pnpm replaced by scripts: what it does when another run was there first.

import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../scripts/publish.sh', import.meta.url));
const OURS = 'da39a3ee5e6b4b0d3255bfef95601890afd80709'; // an empty file's SHA-1

/** `shown`: what npm view prints, call by call, the last one repeated. `refusal`: what npm publish fails with. */
function publish(shown: string[], refusal = '') {
  const dir = mkdtempSync(join(tmpdir(), 'consequitur-publish-'));
  const script = (name: string, body: string) => (writeFileSync(join(dir, name), `#!/bin/sh\n${body}`), chmodSync(join(dir, name), 0o755));
  writeFileSync(join(dir, 'package.json'), '{"name":"p","version":"1.0.0"}');
  writeFileSync(join(dir, 'shown'), shown.join('\n') + '\n');
  writeFileSync(join(dir, 'refusal'), refusal);
  writeFileSync(join(dir, 'calls'), '');
  script('pnpm', `: > '${dir}/p.tgz'; echo '${dir}/p.tgz'`);
  script('npm', `cd '${dir}'; echo "$1" >> calls
if [ "$1" = publish ]; then cat refusal; [ ! -s refusal ]; exit; fi
n=$(grep -c view calls); line=$(sed -n "\${n}p" shown); [ "$n" -gt "$(wc -l < shown)" ] && line=$(tail -1 shown)
[ -n "$line" ] && echo "$line"`);
  let code = 0;
  let out = '';
  try {
    out = execFileSync('sh', [SCRIPT], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: dir + delimiter + process.env.PATH, RUNNER_TEMP: dir, PUBLISH_WAIT: '0' } });
  } catch (e) {
    ({ status: code, stdout: out } = e as { status: number; stdout: string });
  }
  return { code, out, published: readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter((c) => c === 'publish').length };
}

const TAKEN = 'npm error 409 Conflict - Cannot publish over previously staged version "1.0.0".';

it('publishes a version npm does not have, once', () => {
  expect(publish([''])).toMatchObject({ code: 0, published: 1 });
});

it('leaves a version npm has', () => {
  expect(publish([OURS])).toMatchObject({ code: 0, published: 0 });
});

it('refused because another run published this build, waits until npm shows it and succeeds', () => {
  expect(publish(['', '', '', OURS], TAKEN)).toMatchObject({ code: 0, published: 1, out: expect.stringContaining('is this build') });
});

it('fails when npm has another build', () => {
  expect(publish(['', 'other'], TAKEN)).toMatchObject({ code: 1, out: expect.stringContaining('another build') });
});

it('fails when npm never shows the version it calls taken', () => {
  expect(publish([''], TAKEN)).toMatchObject({ code: 1, out: expect.stringContaining('does not show it') });
});

it('fails at once on any other refusal', () => {
  expect(publish([''], 'npm error 401 Unauthorized')).toMatchObject({ code: 1, published: 1, out: expect.not.stringContaining('waiting') });
});
