// The loaders read the folder they run in when they are first imported. These
// tests build a small library in a temporary folder and load each loader in a
// separate Node process started in that folder, to prove what a loader does
// with a broken manual, an empty folder, or a one-pager with no shelf. A
// separate process gives each case a loader of its own, read from its own
// folder; Node counts the code those processes run in the coverage figure.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

const made = [];

// A folder holding the files given, as { 'relative/path': 'text' }.
function library(files) {
  const dir = mkdtempSync(join(tmpdir(), 'ufm-unit-'));
  made.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

// Load a loader in `dir` and return what `use` (the source of a function that
// takes the module) gives back, or the error the load raised.
function loadIn(dir, module, use = '(m) => m') {
  const url = new URL(`../../src/lib/${module}`, import.meta.url).href;
  const script = `const m = await import(${JSON.stringify(url)});\nprocess.stdout.write(JSON.stringify(await (${use})(m)));`;
  const env = { ...process.env };
  // The child is a plain script, not a test file reporting to this runner.
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: dir, env, encoding: 'utf8' });
  if (run.status !== 0) return { error: run.stderr };
  return { value: JSON.parse(run.stdout) };
}

function assertFails(result, pattern) {
  assert.ok(result.error, 'the loader accepted a broken library');
  assert.match(result.error, pattern);
}

after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

const page = (front, body = '') => `---\n${front}\n---\n${body}`;
const DOCS = 'src/content/docs/docs';

test('a book folder with no index page stops the build and names the folder', () => {
  const dir = library({ [`${DOCS}/broken_book/chapter_01.md`]: page('title: One') });
  assertFails(loadIn(dir, 'categories.mjs'), /docs\/broken_book\/ is a book folder with no index\.md/);
});

test('a manual with no category stops the build and names the manual', () => {
  const dir = library({ [`${DOCS}/stray.md`]: page('title: Stray') });
  assertFails(loadIn(dir, 'categories.mjs'), /stray has no "category" in its front matter/);
});

test('a manual on a shelf that does not exist stops the build and names the shelf', () => {
  const dir = library({ [`${DOCS}/lost.md`]: page('title: Lost\ncategory: attic') });
  assertFails(loadIn(dir, 'categories.mjs'), /lost names the shelf "attic", which categories\.mjs does not define/);
});

test('a page with no front matter has no category', () => {
  const dir = library({ [`${DOCS}/bare.md`]: '# Bare\n' });
  assertFails(loadIn(dir, 'categories.mjs'), /bare has no "category"/);
});

test('shelves load from front matter: unordered manuals go last, empty shelves drop out, other files are ignored', () => {
  const dir = library({
    [`${DOCS}/index.md`]: page('title: Overview'),
    [`${DOCS}/notes.txt`]: 'not a manual',
    [`${DOCS}/zeta.md`]: page('title: Zeta\ncategory: books'),
    [`${DOCS}/alpha.md`]: page('title: Alpha\ncategory: "books"\nsidebar:\n  order: 5'),
    [`${DOCS}/lab.md`]: page("title: Lab\ncategory: 'uds_lab_guide'\nsidebar:\n  order: 1"),
    [`${DOCS}/guide/index.md`]: page('title: "The Guide: A Subtitle"\ncategory: books\nsidebar:\n  order: 5'),
    [`${DOCS}/guide/b_second.md`]: page('title: Second\nsidebar:\n  order: 2\npart: "Part One"'),
    [`${DOCS}/guide/a_first.md`]: page('title: First\nsidebar:\n  order: 1\npart: "Part One"'),
    [`${DOCS}/guide/c_loose.md`]: page('title: Loose\nsidebar:\n  order: 3'),
    [`${DOCS}/guide/d_two.md`]: page('title: Two\nsidebar:\n  order: 4\npart: "Part Two"'),
    [`${DOCS}/guide/e_unordered.md`]: page('title: Unordered'),
    [`${DOCS}/guide/figure.png`]: 'not a chapter',
    [`${DOCS}/covered/index.md`]: page('title: Long Title\ncover_title: "Short"\ncategory: books\nsidebar:\n  order: 7'),
    [`${DOCS}/untitled/index.md`]: page('category: books\nsidebar:\n  order: 8'),
  });
  const { value } = loadIn(dir, 'categories.mjs', `(m) => ({
    manuals: m.MANUALS.map((x) => [x.slug, x.kind, x.order]),
    shelves: m.CATEGORIES.map((c) => [c.key, c.slugs]),
    sidebar: Object.fromEntries(m.MANUALS.map((x) => [x.slug, m.sidebarEntry(x)])),
  })`);
  assert.ok(value, 'the loader read the library');
  assert.deepEqual(value.manuals, [
    ['lab', 'page', 1], ['alpha', 'page', 5], ['guide', 'book', 5], ['covered', 'book', 7], ['untitled', 'book', 8], ['zeta', 'page', 1000],
  ]);
  assert.deepEqual(value.shelves, [
    ['books', ['alpha', 'guide', 'covered', 'untitled', 'zeta']],
    ['uds_lab_guide', ['lab']],
  ]);
  assert.deepEqual(value.sidebar.guide, {
    label: 'The Guide',
    collapsed: true,
    items: [
      { slug: 'docs/guide' },
      { label: 'Part One', items: [{ slug: 'docs/guide/a_first' }, { slug: 'docs/guide/b_second' }] },
      { slug: 'docs/guide/c_loose' },
      { label: 'Part Two', items: [{ slug: 'docs/guide/d_two' }] },
      { slug: 'docs/guide/e_unordered' },
    ],
  });
  assert.equal(value.sidebar.covered.label, 'Short');
  assert.equal(value.sidebar.untitled.label, 'untitled');
  assert.deepEqual(value.sidebar.zeta, { slug: 'docs/zeta' });
});

test('with no manuals folder, nothing links anywhere', () => {
  const { value } = loadIn(library({}), 'manual_refs.mjs', `(m) => [
    m.manualRef(['zarf package deploy'], 'deploy a package'),
    m.gameRef('sort', ['Deploy a package offline', 'Zarf', 'Zarf deploys packages.']),
  ]`);
  assert.deepEqual(value, ['', '']);
});

test('a reference skips interview pages and code fences, and reaches book chapters', () => {
  const dir = library({
    [`${DOCS}/interview_questions.md`]: page('title: Q', '## Zarf Package Deploy Answers\n\nzarf package deploy zarf package deploy\n'),
    [`${DOCS}/tools.md`]: page('title: Tools', [
      '## Unrelated Section', '', 'Nothing about packages here.', '',
      '```sh', '## zarf package deploy inside a fence', '```', '',
      '## Install a Package', '', 'Run `zarf package deploy` to install the package on the far side of the gap.', '',
    ].join('\n')),
    [`${DOCS}/book/index.md`]: page('title: Book'),
    [`${DOCS}/book/chapter_one.md`]: page('title: One', '## Keycloak `Realm` Settings\n\nA realm holds users, clients and the login flows of one tenant.\n'),
  });
  const { value } = loadIn(dir, 'manual_refs.mjs', `(m) => [
    m.manualRef(['zarf package deploy'], 'install a package offline'),
    m.manualRef(['realm'], 'users clients login flows tenant'),
    m.cardRef('keycloak', { name: 'realm', answer: 'Holds the users, clients and login flows of one tenant' }),
  ]`);
  assert.deepEqual(value, [
    '/docs/tools/#install-a-package',
    '/docs/book/chapter_one/#keycloak-realm-settings',
    '/docs/book/chapter_one/#keycloak-realm-settings',
  ]);
});

test('with no one-pagers folder there are no sheets and no sections', () => {
  const { value } = loadIn(library({ [`${DOCS}/.keep`]: '' }), 'onepagers.mjs', '(m) => [m.SHEETS, m.SECTIONS]');
  assert.deepEqual(value, [[], []]);
});

test('a one-pager with no shelf goes under More, and a renamed logo is found by its file name', () => {
  const sheet = (title) => JSON.stringify({ title, one_line: `${title} in one line.` });
  const dir = library({
    [`${DOCS}/.keep`]: '',
    'src/data/onepagers/argocd.json': sheet('Argo CD'),
    'src/data/onepagers/cri_o.json': sheet('CRI-O'),
    'src/data/onepagers/no_logo.json': sheet('No Logo'),
    'src/data/onepagers/readme.txt': 'not a sheet',
    'public/cncf-logos/argo.svg': '<svg/>',
    'public/cncf-logos/crio.svg': '<svg/>',
  });
  const { value } = loadIn(dir, 'onepagers.mjs', '(m) => [m.SHEETS.map((s) => [s.key, s.section, s.icon, s.logo, s.title]), m.SECTIONS]');
  assert.deepEqual(value, [[
    ['argocd', 'More', '', 'argo', 'Argo CD'],
    ['cri_o', 'More', '', 'crio', 'CRI-O'],
    ['no_logo', 'More', '', '', 'No Logo'],
  ], ['More']]);
});
