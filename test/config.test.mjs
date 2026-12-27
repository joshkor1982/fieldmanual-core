// The config checker: good configs pass with their defaults filled in, and a
// bad one fails with a message that names the key at fault.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { navLinks, resolveConfig } from '../src/config.mjs';

const palette = (names) => Object.fromEntries(['light', 'dark'].map((m) => [m, Object.fromEntries(names.map((n) => [n, '#123456']))]));
const good = () => ({
  site: 'http://localhost:4321',
  title: 'Test Field Manual',
  shortName: 'tfm',
  description: 'A library for tests.',
  logo: { light: '/mark.svg', dark: '/mark_dark.svg', docsLight: './src/assets/mark.svg', docsDark: './src/assets/mark_dark.svg' },
  favicon: '/favicon.svg',
  hero: { light: '/mark.svg', dark: '/mark_dark.svg' },
  themeColor: { light: '#ffffff', dark: '#000000' },
  codeColors: palette(['background', 'ink', 'comment', 'keyword', 'string', 'number', 'name']),
  covers: { brand: 'B', edition: 'E', series: 'S', foot: 'F', palettes: palette(['bg', 'ink', 'soft', 'line', 'rule']) },
  shelves: [{ key: 'guides', title: 'Guides', blurb: 'Every guide.' }],
});

const fails = (change, message) => {
  const config = good();
  change(config);
  assert.throws(() => resolveConfig(config), (error) => error.message.includes(message), `expected an error naming ${message}`);
};

test('a good config passes and gains its defaults', () => {
  const c = resolveConfig(good());
  assert.equal(c.storagePrefix, 'tfm');
  assert.equal(c.port, 4321);
  assert.equal(c.shelves[0].icon, 'book');
  assert.equal(c.shelves[0].unit, 'page');
  assert.equal(c.footer.text, 'Test Field Manual');
  assert.deepEqual(Object.values(c.features), [true, true, true, true, true, true, true, true, true]);
  assert.equal(c.sidebar.bookLabel, 'cover');
  assert.equal(c.home.logo, null);
  assert.deepEqual(c.nav.extra, []);
});

test('a missing or wrong key is named in the error', () => {
  fails((c) => { delete c.title; }, '"title" is missing');
  fails((c) => { c.shelfs = c.shelves; }, '"shelfs" is not a key');
  fails((c) => { c.shelves[0].key = 'Has Spaces'; }, '"shelves[0].key"');
  fails((c) => { c.shelves.push({ ...c.shelves[0] }); }, 'repeats the shelf "guides"');
  fails((c) => { c.codeColors.dark.keyword = 'red'; }, '"codeColors.dark.keyword" must be a color');
  fails((c) => { c.features = { games: 'yes' }; }, '"features.games" must be true or false');
  fails((c) => { c.features = { knowledge: false }; }, '"features.llms" needs features.knowledge');
  fails((c) => { c.home = { ways: [{ shelf: 'labs', label: 'Labs' }] }; }, '"home.ways[0].shelf" names the shelf "labs"');
  fails((c) => { c.logo.light = 'mark.svg'; }, '"logo.light" must be a path under public/');
  fails((c) => { c.topics = { skip: '(' }; }, '"topics.skip" must be a valid regular expression');
});

test('a feature that is off has no nav link', () => {
  const on = navLinks(resolveConfig(good())).map((l) => l.href);
  assert.deepEqual(on, ['/', '/library/', '/onepagers/', '/games/', '/builders/', '/changelog/']);
  const off = navLinks(resolveConfig({ ...good(), features: { onepagers: false, games: false, flashcards: false, builders: false, changelog: false } })).map((l) => l.href);
  assert.deepEqual(off, ['/', '/library/']);
  const decksOnly = navLinks(resolveConfig({ ...good(), features: { games: false } })).map((l) => l.href);
  assert.ok(decksOnly.includes('/games/'), 'flash cards alone keep the games page');
});

const logo = { light: '/logo.svg', dark: '/logo_dark.svg', width: 1218, height: 417, cursor: [85.71, 56.35, 14.04, 9.11] };

test('a home page logo replaces the turning book, so hero is optional', () => {
  const config = good();
  delete config.hero;
  fails((c) => { delete c.hero; }, '"hero" is missing');
  const c = resolveConfig({ ...config, home: { logo } });
  assert.equal(c.hero, null);
  assert.deepEqual(c.home.logo.cursor, logo.cursor);
  fails((c) => { c.home = { logo: { ...logo, width: 'wide' } }; }, '"home.logo.width" must be a whole number');
  fails((c) => { c.home = { logo: { ...logo, cursor: [1, 2, 3] } }; }, '"home.logo.cursor" must be [left, top, width, height]');
  fails((c) => { c.home = { logo: { ...logo, light: 'logo.svg' } }; }, '"home.logo.light" must be a path under public/');
});

test("a site's own links join the header after the link they name", () => {
  const extra = [
    { label: 'Needs Review', href: '/review/', after: 'builders' },
    { label: 'Notes', href: '/notes/' },
  ];
  const c = resolveConfig({ ...good(), nav: { extra } });
  assert.deepEqual(navLinks(c).map((l) => l.href), ['/', '/library/', '/onepagers/', '/games/', '/builders/', '/review/', '/changelog/', '/notes/']);
  // With the link it follows turned off, a site link moves to the end.
  const off = resolveConfig({ ...good(), nav: { extra }, features: { builders: false } });
  assert.deepEqual(navLinks(off).map((l) => l.href), ['/', '/library/', '/onepagers/', '/games/', '/changelog/', '/review/', '/notes/']);
  fails((c) => { c.nav = { extra: [{ label: 'X', href: '/x/', after: 'sidebar' }] }; }, '"nav.extra[0].after" must name a core link');
  fails((c) => { c.nav = { repo: 'github.com/x' }; }, '"nav.repo" must be the full address');
});

test('the sidebar takes extra library links and a book label rule', () => {
  const c = resolveConfig({ ...good(), sidebar: { library: [{ label: 'Needs Review', link: '/review/' }], bookLabel: 'title' } });
  assert.equal(c.sidebar.library.length, 1);
  assert.equal(c.sidebar.bookLabel, 'title');
  fails((c) => { c.sidebar = { bookLabel: 'spine' }; }, '"sidebar.bookLabel" must be "cover" or "title"');
  fails((c) => { c.starlight = { title: 'X' }; }, '"starlight.title" is not a key');
});
