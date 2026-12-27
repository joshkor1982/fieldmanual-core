// The pages the core adds: a feature that is off adds none, and a page the
// site has in src/pages/ replaces the core's page for the same route.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FEATURES } from '../src/config.mjs';
import { builderPacks, routesFor, sitePageFor } from '../src/integration.mjs';

const all = Object.fromEntries(FEATURES.map((f) => [f, true]));
const none = Object.fromEntries(FEATURES.map((f) => [f, false]));

test('every feature on adds every page', () => {
  assert.equal(routesFor(all).length, 19);
});

test('every feature off leaves the four library pages', () => {
  assert.deepEqual(routesFor(none).map((r) => r.pattern), ['/', '/library', '/manuals', '/category/[cat]']);
});

test('flash cards alone keep the games page and the decks, not the games', () => {
  const patterns = routesFor({ ...none, flashcards: true }).map((r) => r.pattern);
  assert.ok(patterns.includes('/games'));
  assert.ok(patterns.includes('/flashcards/[deck]'));
  assert.ok(!patterns.includes('/games/[game]'));
});

test('a site page at a core route is found, in every shape', () => {
  const root = mkdtempSync(join(tmpdir(), 'fieldmanual-routes-'));
  try {
    const page = (rel) => { mkdirSync(join(root, 'src', 'pages', rel, '..'), { recursive: true }); writeFileSync(join(root, 'src', 'pages', rel), ''); };
    assert.equal(sitePageFor(root, '/library'), null);
    page('library.astro');
    page('games/index.astro');
    page('index.md');
    page('category/[cat].astro');
    page('llms.txt.ts');
    assert.ok(sitePageFor(root, '/library').endsWith('library.astro'));
    assert.ok(sitePageFor(root, '/games').endsWith('games/index.astro'));
    assert.ok(sitePageFor(root, '/').endsWith('index.md'));
    assert.ok(sitePageFor(root, '/category/[cat]').endsWith('[cat].astro'));
    assert.ok(sitePageFor(root, '/llms.txt').endsWith('llms.txt.ts'));
    assert.equal(sitePageFor(root, '/manuals'), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the changelog adds its feed, and builders add their two pages', () => {
  const patterns = routesFor({ ...none, changelog: true, builders: true }).map((r) => r.pattern);
  assert.ok(patterns.includes('/changelog.xml'));
  assert.ok(patterns.includes('/builders'));
  assert.ok(patterns.includes('/builders/[pack]'));
});

test('builder packs are the .mjs files in src/data/builders, and none means none', () => {
  const root = mkdtempSync(join(tmpdir(), 'fieldmanual-builders-'));
  try {
    assert.deepEqual(builderPacks(root), []);
    mkdirSync(join(root, 'src', 'data', 'builders'), { recursive: true });
    writeFileSync(join(root, 'src', 'data', 'builders', 'web.mjs'), '');
    writeFileSync(join(root, 'src', 'data', 'builders', 'README.md'), '');
    assert.deepEqual(builderPacks(root), ['web.mjs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a site's own page at a route the core does not use replaces nothing", () => {
  const root = mkdtempSync(join(tmpdir(), 'fieldmanual-own-'));
  try {
    mkdirSync(join(root, 'src', 'pages'), { recursive: true });
    writeFileSync(join(root, 'src', 'pages', 'review.astro'), '');
    for (const r of routesFor(all)) assert.equal(sitePageFor(root, r.pattern), null, r.pattern);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
