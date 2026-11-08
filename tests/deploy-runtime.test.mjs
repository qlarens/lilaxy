import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const posix = value => value.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);

function preflight(t, { installed = true, major = 24 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lilaxy-runtime-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const nativeBin = join(dir, 'runtime', 'current', 'bin');
  const bin = posix(nativeBin);
  mkdirSync(nativeBin, { recursive: true });
  if (installed) {
    // Execute the real version guard while simulating an older private Node.
    writeFileSync(join(nativeBin, 'node'), `#!/usr/bin/env bash\nexec "$LILAXY_TEST_NODE" -e 'Object.defineProperty(process.versions, "node", {value: "${major}.0.0"}); eval(process.argv[1])' "$2"\n`, { mode: 0o755 });
    writeFileSync(join(nativeBin, 'pnpm'), '#!/usr/bin/env bash\nset -eu\nnode -e \'console.log("private-node-selected")\'\nprintf "private-pnpm-selected\\n"\n', { mode: 0o755 });
  }
  const source = readFileSync(new URL('../deploy/release.sh', import.meta.url), 'utf8');
  const boundary = source.indexOf('\nbase=');
  assert.ok(boundary > 0, 'preflight must precede release filesystem operations');
  const script = join(dir, 'preflight.sh');
  writeFileSync(script, source.slice(0, boundary).replace('runtime_bin=/srv/lilaxy/runtime/current/bin', `runtime_bin='${bin}'`) + '\n');
  const result = spawnSync(bash, [posix(script), 'a'.repeat(40)], {
    encoding: 'utf8',
    env: { ...process.env, LILAXY_TEST_NODE: posix(process.execPath) },
  });
  assert.ifError(result.error);
  return result;
}

test('deploy uses private Node and pnpm without loading a user profile', t => {
  const result = preflight(t);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /private-node-selected/);
  assert.match(result.stdout, /private-pnpm-selected/);
});

test('missing private runtime fails rather than using the system runtime', t => {
  const result = preflight(t, { installed: false });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Lilaxy runtime missing/);
  assert.equal(result.stdout, '');
});

test('old private Node is rejected before invoking pnpm', t => {
  const result = preflight(t, { major: 18 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Lilaxy requires Node.js 24/);
  assert.doesNotMatch(result.stdout, /private-pnpm-selected/);
});
