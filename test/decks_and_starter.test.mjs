// JSON flash card decks, createSite and `new --help`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSite } from '../src/starter.mjs';
import { virtualModules } from '../src/virtual.mjs';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..');

test('createSite writes a site with its sample deck as JSON', () => {
  const folder = join(mkdtempSync(join(tmpdir(), 'starter-')), 'site');
  const made = createSite({ folder, name: 'Test Manual', shelves: 'guides:Guides' }, CORE);
  assert.equal(made.title, 'Test Manual');
  assert.ok(existsSync(join(folder, 'src', 'data', 'decks', 'basics.json')));
  assert.throws(() => createSite({ folder, name: 'Again' }, CORE), /already exists/);
  assert.throws(() => createSite({ folder: `${folder}2`, ink: 'blue' }, CORE), /#rrggbb/);
});

test('new sites override the vulnerable css-what range used by svgo and css-select', () => {
  const folder = join(mkdtempSync(join(tmpdir(), 'starter-')), 'site');
  createSite({ folder }, CORE);
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  assert.equal(pkg.overrides?.['css-what@7'], '8.1.0');
});

test('the core joins JSON decks with code decks', () => {
  const folder = join(mkdtempSync(join(tmpdir(), 'decks-')), 'site');
  createSite({ folder, name: 'Deck Manual' }, CORE);
  const plugin = virtualModules({ root: folder, features: { games: true, flashcards: true }, builderPacks: [] }, CORE);
  const code = plugin.load('\0virtual:fieldmanual/data');
  assert.match(code, /import \{ DECKS as CODE_DECKS \}/);
  assert.match(code, /import deck0 from ".*decks\/basics\.json"/);
  assert.match(code, /export const DECKS = \[\.\.\.CODE_DECKS, deck0\]/);
});

test('fieldmanual new --help prints usage and writes nothing', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'help-'));
  const out = execFileSync(process.execPath, [join(CORE, 'bin', 'fieldmanual.mjs'), 'new', '--help'], { cwd, encoding: 'utf8' });
  assert.match(out, /^Usage: fieldmanual new/);
  assert.ok(!existsSync(join(cwd, 'my_field_manual')));
  assert.ok(!existsSync(join(cwd, '--help')));
});
