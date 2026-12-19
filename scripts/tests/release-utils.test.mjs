// Test cho scripts/lib/release-utils.mjs (node --test).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { resolveNpmCli } from '../lib/release-utils.mjs';

const tmpDirs = [];
function makeTmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-utils-'));
  tmpDirs.push(dir);
  return dir;
}
after(() => {
  for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe('resolveNpmCli', () => {
  it('prefers npm_execpath when it points at an existing file', () => {
    const tmp = makeTmp();
    const npmCli = path.join(tmp, 'npm-cli.js');
    fs.writeFileSync(npmCli, '// npm');
    assert.equal(resolveNpmCli({ env: { npm_execpath: npmCli }, execPath: path.join(tmp, 'bin', 'node') }), npmCli);
  });

  it('ignores a stale npm_execpath and finds npm next to node (Windows layout)', () => {
    const tmp = makeTmp();
    const nodeDir = path.join(tmp, 'node');
    const npmCli = path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js');
    fs.mkdirSync(path.dirname(npmCli), { recursive: true });
    fs.writeFileSync(npmCli, '// npm');
    const found = resolveNpmCli({
      env: { npm_execpath: path.join(tmp, 'khong-ton-tai.js') },
      execPath: path.join(nodeDir, 'node.exe'),
    });
    assert.equal(found, npmCli);
  });

  it('finds npm in the Unix <prefix>/lib/node_modules layout (nvm/system)', () => {
    const tmp = makeTmp();
    const nodeDir = path.join(tmp, 'bin');
    const npmCli = path.join(tmp, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js');
    fs.mkdirSync(path.dirname(npmCli), { recursive: true });
    fs.writeFileSync(npmCli, '// npm');
    const found = resolveNpmCli({ env: {}, execPath: path.join(nodeDir, 'node') });
    assert.equal(found, npmCli);
  });

  it('returns null when no candidate exists', () => {
    const tmp = makeTmp();
    assert.equal(resolveNpmCli({ env: {}, execPath: path.join(tmp, 'bin', 'node') }), null);
  });
});
