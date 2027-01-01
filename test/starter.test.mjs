import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('new sites carry the css-select 6 domutils override', () => {
  const folder = mkdtempSync(join(tmpdir(), 'fieldmanual-starter-'));
  try {
    const cli = join(import.meta.dirname, '..', 'bin', 'fieldmanual.mjs');
    execFileSync(process.execPath, [cli, 'new', folder, '--yes']);
    const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    assert.equal(pkg.overrides?.['css-select@6']?.domutils, '^4.1.0');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
