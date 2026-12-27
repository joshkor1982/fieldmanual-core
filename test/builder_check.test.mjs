// The Builder pack checker: a sound pack has no problems, and each way of
// breaking one is named. Every case starts from a fresh copy of the fixture
// pack and breaks one thing in it.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { checkPack, checkPacks, checkSiteBuilders } from '../src/lib/builder_check.mjs';
import { webPack } from './builder_fixture.mjs';

const docs = (path) => path === 'web_servers';
const OPTIONS = { file: 'web_basics.mjs', docExists: docs };
// The problems of the fixture after `change` breaks it.
const broken = (change, options = OPTIONS) => { const pack = webPack(); change(pack); return checkPack(pack, options); };
const scen = (pack, key) => pack.scenarios.find((s) => s.key === key);
// One problem that matches the pattern.
const has = (problems, pattern) => assert.ok(problems.some((p) => pattern.test(p)), `no problem matches ${pattern}:\n${problems.join('\n')}`);

test('a sound pack has no problems', () => {
  assert.deepEqual(checkPack(webPack(), OPTIONS), []);
  assert.deepEqual(checkPack(webPack()), []);
});

test('a problem names the file and the scenario it is in', () => {
  const problems = broken((p) => { scen(p, 'reach').solution['client.port'] = '8080'; });
  has(problems, /^web_basics\.mjs: reach: with the solution, connection l_http is bad/);
});

test('a wrong solution, a rule that never fails and a decoy blank are named', () => {
  has(broken((p) => { scen(p, 'folder').solution['files.path'] = '/tmp'; }), /folder: with the solution, connection l_root is bad/);
  has(broken((p) => { scen(p, 'dns').links[1].rules[0].test = () => true; }), /dns: connection l_addr rule 0 never fails on its own/);
  has(broken((p) => {
    const s = scen(p, 'reach');
    s.parts[1].yaml += '\nworkers: {{workers}}';
    s.parts[1].options.workers = ['1', '2'];
    s.solution['server.workers'] = '2';
  }), /reach: server\.workers matters to no rule, so it is a decoy/);
});

test('a reference to a part, a field or a connection the scenario lacks is named, and the check still finishes', () => {
  has(broken((p) => { scen(p, 'reach').links[0].to = 'ghost'; }), /reach: connection l_http names part ghost/);
  has(broken((p) => { scen(p, 'reach').links[0].rules[0].uses = ['client.nothing']; }), /uses client\.nothing, which is no blank/);
  has(broken((p) => { scen(p, 'reach').route.push('l_none'); }), /the route names connection l_none/);
  has(broken((p) => { delete scen(p, 'reach').solution['server.port']; }), /the solution gives no value for server\.port/);
});

test('a blank needs two choices that include the answer', () => {
  has(broken((p) => { scen(p, 'reach').parts[1].options.port = ['80']; }), /server\.port needs at least two choices/);
  has(broken((p) => { scen(p, 'reach').parts[1].options.port = ['443', '8443']; }), /the choices for server\.port lack the answer 80/);
  has(broken((p) => { scen(p, 'reach').parts[1].options.port = ['80', '80']; }), /server\.port repeats a choice/);
});

test('a part the player places must join a connection, and a scenario must give the player one', () => {
  has(broken((p) => { scen(p, 'reach').parts[1].fixed = true; }), /reach: the scenario has no part for the player to place/);
  has(broken((p) => {
    const s = scen(p, 'reach');
    s.parts.push({ id: 'spare', kind: 'Server', name: 'spare1', x: 3, y: 1, yaml: 'idle: yes', options: {} });
  }), /part spare joins no connection/);
});

test('the board: one place per part, inside the grid, and an icon for each', () => {
  has(broken((p) => { scen(p, 'reach').parts[1].x = 1; }), /two parts share a place on the board/);
  has(broken((p) => { scen(p, 'reach').parts[1].y = 4; }), /the board is 5 columns \(x 1 to 5\) by 3 rows/);
  has(broken((p) => { scen(p, 'reach').parts[1].kind = 'Mystery'; }), /names no icon the page can draw \(mystery\)/);
  // A part of an unknown kind may name a drawing with `icon`.
  assert.deepEqual(broken((p) => { scen(p, 'reach').parts[1].icon = 'server'; scen(p, 'reach').parts[1].kind = 'Mystery'; }).filter((x) => /icon/.test(x)), []);
});

test('the words: Title Case, no questions, no long dashes, no real domains', () => {
  has(broken((p) => { scen(p, 'reach').title = 'Reach the web Server'; }), /the title is not in Title Case: web/);
  has(broken((p) => { scen(p, 'reach').title = 'Can You Reach the Server?'; }), /the title asks a question/);
  has(broken((p) => { scen(p, 'reach').links[0].rules[0].why = 'No host answers \u2014 try again.'; }), /rule 0: the why uses a long dash/);
  has(broken((p) => { p.blurb = 'Too short.'; }), /the blurb is not between 21 and 110 characters/);
  const source = 'export const PACK = { story: "Visit shop.realcompany.com today" };';
  has(checkPack(webPack(), { ...OPTIONS, source }), /names a real domain, shop\.realcompany\.com/);
  assert.deepEqual(checkPack(webPack(), { ...OPTIONS, source, allowDomains: /(^|\.)realcompany\.com$/ }), []);
  assert.deepEqual(checkPack(webPack(), { ...OPTIONS, source: 'name: www.example.com and mail.example.org' }), []);
});

test('the pack: its key names its file, and it holds 4 to 10 scenarios', () => {
  has(checkPack(webPack(), { ...OPTIONS, file: 'web.mjs' }), /the file is not named after the pack key \(web_basics\.mjs\)/);
  has(broken((p) => { p.key = 'Web-Basics'; }, {}), /the key is not lowercase letters/);
  has(broken((p) => { p.scenarios.pop(); }), /the pack has 3 scenarios; the picker holds 4 to 10/);
  has(broken((p) => { p.scenarios[1].key = 'reach'; }), /two scenarios share a key/);
  has(broken((p) => { delete p.order; }), /order is not a whole number/);
});

test('every topic and Learn More link names a manual when the site can say which exist', () => {
  has(broken((p) => { p.topics = ['missing_manual']; }), /the topic missing_manual names no manual/);
  has(broken((p) => { scen(p, 'reach').learn = [{ label: 'Elsewhere', href: 'https://example.com/' }]; }), /does not point at a manual/);
  has(broken((p) => { scen(p, 'reach').learn = [{ label: 'Gone', href: '/docs/gone/' }]; }), /the Learn More link \/docs\/gone\/ names no manual/);
  // Without docExists, a well-formed link passes; a book chapter and an anchor are well formed.
  assert.deepEqual(broken((p) => { scen(p, 'reach').learn = [{ label: 'A Chapter', href: '/docs/web_servers/tls/#ports' }]; }, {}), []);
});

test('the terminal: a command names real blanks, and the prompt types only what the pack holds', () => {
  has(broken((p) => { scen(p, 'reach').command = 'curl http://{{client.nothing}}/'; }), /\{\{client\.nothing\}\} in the command names no blank/);
  has(broken((p) => { scen(p, 'reach').command = '# a note'; }), /is a comment, not a command/);
  assert.deepEqual(broken((p) => { scen(p, 'reach').command = 'curl http://{{client.host}}:{{client.port}}/'; }), []);
  has(broken((p) => { scen(p, 'reach').stdout = 'HTTP/1.1 200 OK'; }), /stdout is not a list of strings/);
  has(broken((p) => { scen(p, 'reach').links[0].rules[1].err = []; }), /err is not a string or a list of strings/);
});

test('a part name that only repeats its kind is named', () => {
  has(broken((p) => { scen(p, 'reach').parts[1].name = 'server'; }), /only repeats its kind "Server"/);
  has(broken((p) => { scen(p, 'reach').parts[1].display = 'web-one-and-only-name'; }), /display is not a short name/);
});

test('a malformed pack is reported, never thrown', () => {
  assert.deepEqual(checkPack(undefined), ['a pack: the file exports no PACK object.']);
  has(broken((p) => { p.scenarios = 'none'; }), /scenarios is not a list/);
  has(broken((p) => { delete scen(p, 'reach').parts; }), /reach: parts is not a list of parts/);
  has(broken((p) => { scen(p, 'reach').links[0].rules[0].test = 'yes'; }), /rule 0 has no test function/);
  has(broken((p) => { scen(p, 'reach').links[0].rules[0].test = () => { throw new Error('boom'); }; }), /reach: the check could not run \(boom\)/);
});

test('a growing pack keeps each part in one place', () => {
  const growing = (change) => broken((p) => { p.grows = true; change(p); });
  // The fixture's parts already keep their places, apart from the server that moves from x 2 to x 3.
  has(growing(() => {}), /server is .* here and .* in reach/);
  has(broken((p) => { scen(p, 'folder').parts[2].as = 'disk'; }), /names a shared part \(as\), and only a growing pack shares parts/);
  has(broken((p) => { p.grows = 'yes'; }), /grows is not true or false/);
});

test('a site\'s packs together: no two share a key or an order', () => {
  const one = webPack(), two = webPack();
  assert.deepEqual(checkPacks([{ pack: one, file: 'web_basics.mjs' }]), []);
  const problems = checkPacks([{ pack: one, file: 'web_basics.mjs' }, { pack: two, file: 'web_basics.mjs' }]);
  assert.ok(problems.includes('two packs share the key web_basics.'));
  assert.ok(problems.includes('two packs share the order 1.'));
});

test('a site\'s packs load from its folder, a broken file is reported, and manuals are found on disk', async () => {
  const root = mkdtempSync(join(tmpdir(), 'fieldmanual-builders-'));
  try {
    const dir = join(root, 'src', 'data', 'builders');
    mkdirSync(dir, { recursive: true });
    const fixture = pathToFileURL(join(import.meta.dirname, 'builder_fixture.mjs')).href;
    writeFileSync(join(dir, 'web_basics.mjs'), `import { webPack } from ${JSON.stringify(fixture)};\nexport const PACK = webPack();\n`);
    // Before the manual exists, its topic and links name no manual.
    let result = await checkSiteBuilders(root);
    assert.deepEqual(result.files, ['web_basics.mjs']);
    has(result.problems, /the topic web_servers names no manual/);
    mkdirSync(join(root, 'src', 'content', 'docs', 'docs', 'web_servers'), { recursive: true });
    writeFileSync(join(root, 'src', 'content', 'docs', 'docs', 'web_servers', 'index.md'), '# Web Servers\n');
    result = await checkSiteBuilders(root);
    assert.deepEqual(result.problems, []);
    writeFileSync(join(dir, 'half_written.mjs'), 'export const PACK = {');
    result = await checkSiteBuilders(root);
    has(result.problems, /^half_written\.mjs: the file did not load/);
    // A site with no builders folder has nothing to check.
    assert.deepEqual(await checkSiteBuilders(join(root, 'nowhere')), { files: [], problems: [] });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
