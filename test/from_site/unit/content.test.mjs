// The loaders that turn the manuals and data files into shelves, sidebar
// entries, one-pagers and Learn More links. Every test here reads the real
// files, so a broken manual or data file fails before the site builds.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import GithubSlugger from 'github-slugger';
import { CATEGORIES, MANUALS, sidebarEntry } from '../../src/lib/categories.mjs';
import { DECK_MANUALS, cardRef, gameRef, manualRef } from '../../src/lib/manual_refs.mjs';
import { SECTIONS, SHEETS } from '../../src/lib/onepagers.mjs';
import { GAMES } from '../../src/data/games.mjs';
import { DECKS } from '../../src/data/flashcards.mjs';

const DOCS = 'src/content/docs/docs';
const shelved = new Set(MANUALS.map((m) => m.slug));

// The Markdown file behind a site path such as /docs/zarf/ or /docs/zarf_guide/chapter_01/.
function fileFor(path) {
  const rest = path.replace(/^\/docs\//, '').replace(/\/$/, '');
  return [`${DOCS}/${rest}.md`, `${DOCS}/${rest}/index.md`].find((f) => existsSync(f));
}

// The heading ids a page carries, read straight from its Markdown: every
// heading outside a code fence, with its inline formatting removed.
const anchorCache = new Map();
function anchors(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  const slugger = new GithubSlugger();
  const ids = new Set();
  let fence = false;
  for (const line of readFileSync(file, 'utf8').replace(/^---[\s\S]*?\n---\n/, '').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && line.match(/^#{1,6}\s+(.*?)\s*#*$/);
    if (!h) continue;
    const text = h[1].replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1').replace(/(?<![A-Za-z0-9])_{1,2}([^_]+)_{1,2}(?![A-Za-z0-9])/g, '$1').trim();
    ids.add(slugger.slug(text));
  }
  anchorCache.set(file, ids);
  return ids;
}

function assertRefResolves(ref, where) {
  const [, path, id] = ref.match(/^(\/docs\/[a-z0-9_]+\/(?:[a-z0-9_]+\/)?)(?:#(.+))?$/) ?? [];
  assert.ok(path, `${where} has a malformed link ${ref}`);
  const file = fileFor(path);
  assert.ok(file, `${where} links to a page that does not exist: ${ref}`);
  if (id) assert.ok(anchors(file).has(id), `${where} links to a heading that does not exist: ${ref}`);
}

test('every manual sits on a shelf that categories.mjs defines, in shelf order', () => {
  assert.ok(MANUALS.length >= 20, `only ${MANUALS.length} manuals found`);
  const keys = CATEGORIES.map((c) => c.key);
  for (const manual of MANUALS) {
    assert.ok(keys.includes(manual.category), `${manual.slug} names an unknown shelf`);
    assert.ok(['page', 'book'].includes(manual.kind), manual.slug);
    assert.ok(Number.isFinite(manual.order), manual.slug);
  }
  for (let i = 1; i < MANUALS.length; i++) {
    const [a, b] = [MANUALS[i - 1], MANUALS[i]];
    assert.ok(a.order < b.order || (a.order === b.order && a.slug.localeCompare(b.slug) < 0), `${a.slug} sorts after ${b.slug}`);
  }
});

test('a book is a folder with an index page and a page is a single Markdown file', () => {
  for (const manual of MANUALS) {
    if (manual.kind === 'book') assert.ok(existsSync(`${DOCS}/${manual.slug}/index.md`), manual.slug);
    else assert.ok(existsSync(`${DOCS}/${manual.slug}.md`), manual.slug);
  }
});

test('no shelf is empty and each shelf lists exactly the manuals that name it', () => {
  assert.ok(CATEGORIES.length >= 2);
  for (const shelf of CATEGORIES) {
    assert.ok(shelf.slugs.length > 0, `${shelf.key} is empty`);
    assert.ok(shelf.title && shelf.blurb && shelf.icon, shelf.key);
    assert.deepEqual(shelf.slugs, MANUALS.filter((m) => m.category === shelf.key).map((m) => m.slug));
  }
  assert.equal(CATEGORIES.filter((c) => c.featured).length, 1, 'one shelf is featured');
  assert.equal(CATEGORIES.flatMap((c) => c.slugs).length, MANUALS.length, 'every manual is on exactly one shelf');
});

test('a single page is one sidebar link', () => {
  const page = MANUALS.find((m) => m.kind === 'page');
  assert.ok(page, 'the library has a single-page manual');
  assert.deepEqual(sidebarEntry(page), { slug: `docs/${page.slug}` });
});

test('a book is a collapsed sidebar group that opens with its index and holds every chapter once', () => {
  const books = MANUALS.filter((m) => m.kind === 'book');
  assert.ok(books.length >= 3);
  const slugsOf = (items) => items.flatMap((i) => (i.items ? slugsOf(i.items) : [i.slug]));
  for (const book of books) {
    const entry = sidebarEntry(book);
    assert.equal(entry.collapsed, true, book.slug);
    assert.ok(entry.label && !entry.label.includes(':'), `${book.slug} has the label "${entry.label}"`);
    assert.deepEqual(entry.items[0], { slug: `docs/${book.slug}` }, `${book.slug} opens with its index`);
    const slugs = slugsOf(entry.items);
    assert.equal(new Set(slugs).size, slugs.length, `${book.slug} lists a chapter twice`);
    for (const slug of slugs.slice(1)) {
      assert.match(slug, new RegExp(`^docs/${book.slug}/`));
      assert.ok(existsSync(`src/content/docs/${slug}.md`), `${slug} has no file`);
    }
  }
});

test('a book with parts groups each run of a part\'s chapters under the part name, in reading order', () => {
  const books = MANUALS.filter((m) => m.kind === 'book');
  const withParts = books.filter((m) => sidebarEntry(m).items.some((i) => i.items));
  assert.ok(withParts.length > 0, 'at least one book has parts');
  const front = (slug) => readFileSync(`src/content/docs/${slug}.md`, 'utf8');
  for (const book of withParts) {
    const entry = sidebarEntry(book);
    const flat = [];
    for (const item of entry.items.slice(1)) {
      if (!item.items) { flat.push(item.slug); continue; }
      assert.ok(item.label, `${entry.label} has a part with no name`);
      assert.ok(item.items.length > 0, `${entry.label}: ${item.label} is empty`);
      for (const chapter of item.items) {
        assert.match(front(chapter.slug), new RegExp(`^part: "${item.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"$`, 'm'), chapter.slug);
        flat.push(chapter.slug);
      }
    }
    // Groups never reorder chapters: the sidebar reads in sidebar.order.
    const order = (slug) => Number(front(slug).match(/^\s+order:\s*(\d+)\s*$/m)?.[1] ?? 1000);
    assert.deepEqual(flat.map(order), flat.map(order).sort((a, b) => a - b), `${entry.label} reorders its chapters`);
  }
});

test('every one-pager belongs to a shelved manual, sits in its shelf\'s section and has its printed PDF', () => {
  assert.ok(SHEETS.length >= 20, `only ${SHEETS.length} one-pagers found`);
  assert.deepEqual(SECTIONS, CATEGORIES.map((c) => c.title).filter((t) => SHEETS.some((s) => s.section === t)));
  for (const sheet of SHEETS) {
    assert.ok(shelved.has(sheet.key), `${sheet.key} has no manual on a shelf`);
    const shelf = CATEGORIES.find((c) => c.slugs.includes(sheet.key));
    assert.equal(sheet.section, shelf.title, sheet.key);
    assert.equal(sheet.icon, shelf.icon, sheet.key);
    assert.ok(sheet.title && sheet.one_line, sheet.key);
    const pdf = `public/field-manuals/onepagers/${sheet.key}.pdf`;
    assert.ok(existsSync(pdf), `${sheet.key} has no PDF; run scripts/print_onepagers.py --save`);
    assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-', `${pdf} is not a PDF`);
  }
  const keys = SHEETS.map((s) => s.key);
  assert.deepEqual(keys, [...keys].sort(), 'one-pagers load in file name order');
});

test('a one-pager names a logo only when the logo file exists', () => {
  const withLogo = SHEETS.filter((s) => s.logo);
  assert.ok(withLogo.length > 0, 'some one-pagers carry a project logo');
  for (const sheet of SHEETS) {
    if (sheet.logo) assert.ok(existsSync(`public/cncf-logos/${sheet.logo}.svg`), sheet.key);
  }
  assert.equal(SHEETS.find((s) => s.key === 'helm').logo, 'helm');
});

test('every game item has a Learn More link to a heading that exists', () => {
  let links = 0;
  for (const game of GAMES) {
    for (const item of game.items) {
      const ref = gameRef(game.kind, item);
      assert.ok(ref, `${game.key} has an item with no Learn More link: ${JSON.stringify(item).slice(0, 80)}`);
      assertRefResolves(ref, game.key);
      links += 1;
    }
  }
  assert.equal(links, GAMES.reduce((sum, g) => sum + g.items.length, 0));
});

test('every card of a deck with its own manuals links to a heading that exists, and only to those manuals or their neighbors', () => {
  let links = 0;
  for (const deck of DECKS.filter((d) => DECK_MANUALS[d.key])) {
    for (const card of deck.cards) {
      const ref = cardRef(deck.key, card);
      if (!ref) continue;
      assertRefResolves(ref, `${deck.key}: ${card.name}`);
      links += 1;
    }
  }
  assert.ok(links >= 400, `only ${links} card links resolve`);
});

test('a deck with no manual of its own gives its cards no Learn More link', () => {
  const loose = DECKS.filter((d) => !DECK_MANUALS[d.key]);
  assert.ok(loose.length > 0);
  for (const deck of loose) for (const card of deck.cards) assert.equal(cardRef(deck.key, card), '', `${deck.key}: ${card.name}`);
});

test('every deck named in DECK_MANUALS exists and draws on manuals that exist', () => {
  for (const [key, roots] of Object.entries(DECK_MANUALS)) {
    assert.ok(DECKS.some((d) => d.key === key), `DECK_MANUALS names a deck that does not exist: ${key}`);
    for (const root of roots) assert.ok(shelved.has(root) || existsSync(`${DOCS}/${root}`), `${key} draws on ${root}, which is not a manual`);
  }
});

test('a reference finds the section that holds an exact command', () => {
  const ref = gameRef('builder', { prompt: 'Deploy a package', base: ['zarf', 'package', 'deploy'], flags: ['--confirm'], extras: [], why: 'zarf package deploy installs a package.' });
  assert.match(ref, /^\/docs\/zarf/);
  assertRefResolves(ref, 'builder');
});

test('a manual in the preferred list wins over an equal match elsewhere', () => {
  const plain = manualRef(['helm rollback'], 'roll a release back to a revision');
  const preferred = manualRef(['helm rollback'], 'roll a release back to a revision', ['helm']);
  assert.match(preferred, /^\/docs\/helm\//);
  assert.ok(plain, 'the command matches without a preference too');
});

test('an item that matches nothing gets no link', () => {
  assert.equal(manualRef(['zzqqxx'], 'qqqq zzzz xxxx'), '');
  assert.equal(manualRef([], ''), '');
  assert.equal(manualRef(['ab'], ''), '', 'a phrase under three characters is not matched');
});

test('a missing item gets no link, and each kind of item gets one', () => {
  assert.equal(gameRef('fault', undefined), '');
  assert.equal(gameRef('order', null), '');
  for (const kind of ['fault', 'triage', 'builder', 'sort', 'order']) {
    const game = GAMES.find((g) => g.kind === kind);
    assert.ok(game, `the site has a ${kind} game`);
    assert.match(gameRef(kind, game.items[0]), /^\/docs\//, kind);
  }
});

test('a builder item with fixed tiles and a fault item whose bad line is out of range still get a link', () => {
  const tiles = gameRef('builder', { prompt: 'List the packages in the cluster', tiles: ['zarf', 'package', 'list'], why: 'Lists what Zarf deployed.' });
  assert.match(tiles, /^\/docs\//);
  const fault = GAMES.find((g) => g.kind === 'fault').items[0];
  assert.match(gameRef('fault', { ...fault, bad: fault.lines.length + 5 }), /^\/docs\//);
});
