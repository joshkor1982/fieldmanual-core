// The deploy command's files: each target reads the config's deploy section
// and writes only what that target needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartValues, deployFiles, TARGETS } from '../src/deploy.mjs';
import { resolveConfig } from '../src/config.mjs';

const palette = (names) => Object.fromEntries(['light', 'dark'].map((m) => [m, Object.fromEntries(names.map((n) => [n, '#123456']))]));
const base = {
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
};

const config = (deploy) => resolveConfig({ ...base, deploy });
const fails = (deploy, key) => assert.throws(() => config(deploy), (e) => e.message.includes(`"${key}"`), key);

test('a site with no deploy section gets safe defaults', () => {
  const d = config(undefined).deploy;
  assert.equal(d.expose, 'none');
  assert.equal(d.replicas, 2);
  assert.equal(d.namespace, d.name);
  assert.equal(d.uds.login, false);
  assert.deepEqual(d.podman, { address: '127.0.0.1', port: 8080 });
});

test('an underscore in the short name becomes a hyphen in the cluster name', () => {
  assert.equal(resolveConfig({ ...base, shortName: 'my_fm' }).deploy.name, 'my-fm');
});

test('helm values expose nothing unless the config asks', () => {
  const values = chartValues(config({ name: 'site', image: 'registry.example.test/team/site' }).deploy, '1.0.0');
  assert.match(values, /repository: registry\.example\.test\/team\/site/);
  assert.match(values, /tag: "1\.0\.0"/);
  assert.doesNotMatch(values, /expose:/);
});

test('helm values carry a Gateway API route when expose is gateway', () => {
  const d = config({ expose: 'gateway', gateway: { hostname: 'manual.example.test', parentRef: { name: 'gw', namespace: 'gateways' } } }).deploy;
  const values = chartValues(d, '1.0.0');
  assert.match(values, /httpRoute:\n    enabled: true\n    hostname: manual\.example\.test/);
  assert.doesNotMatch(values, /udsPackage/);
});

test('the uds target always turns the UDS Package on, with the login and groups from the config', () => {
  const c = config({ name: 'site', uds: { host: 'manual', login: true, groups: ['/Readers'] } });
  const { files } = deployFiles('uds', c, '1.0.0', '../../chart');
  assert.match(files['values.yaml'], /udsPackage:\n    enabled: true\n    gateway: tenant\n    host: manual/);
  assert.match(files['values.yaml'], /login:\n      enabled: true\n      groups:\n        - "\/Readers"/);
  assert.match(files['zarf.yaml'], /kind: ZarfPackageConfig/);
  assert.match(files['zarf.yaml'], /localPath: \.\.\/\.\.\/chart/);
  assert.match(files['zarf.yaml'], /- site:1\.0\.0/);
});

test('the podman target writes one systemd unit, locked down, for a local image', () => {
  const c = config({ name: 'site', podman: { port: 9000 } });
  const { files } = deployFiles('podman', c, '1.0.0', '');
  assert.deepEqual(Object.keys(files), ['site.container']);
  const unit = files['site.container'];
  assert.match(unit, /Image=localhost\/site:1\.0\.0/);
  assert.match(unit, /PublishPort=127\.0\.0\.1:9000:8080/);
  for (const line of ['ReadOnly=true', 'NoNewPrivileges=true', 'DropCapability=ALL']) assert.ok(unit.includes(line), line);
});

test('the podman target keeps a registry image name as it is', () => {
  const { files } = deployFiles('podman', config({ name: 'site', image: 'registry.example.test/team/site' }), '1.0.0', '');
  assert.match(files['site.container'], /Image=registry\.example\.test\/team\/site:1\.0\.0/);
});

test('every target names its next steps and none of them runs anything', () => {
  for (const target of TARGETS) {
    const { next } = deployFiles(target, config({ name: 'site' }), '1.0.0', 'chart');
    assert.ok(next.length >= 3, target);
  }
  assert.throws(() => deployFiles('ssh', config({}), '1.0.0', 'chart'), /no deploy target/);
});

test('a wrong deploy value stops the build and names the key', () => {
  fails({ expose: 'ingress' }, 'deploy.expose');
  fails({ name: 'Bad_Name' }, 'deploy.name');
  fails({ replicas: 0 }, 'deploy.replicas');
  fails({ expose: 'gateway' }, 'deploy.gateway.hostname');
  fails({ uds: { groups: ['/Readers'] } }, 'deploy.uds.groups');
  fails({ uds: { gateway: 'public' } }, 'deploy.uds.gateway');
  fails({ podman: { port: 70000 } }, 'deploy.podman.port');
  fails({ registry: 'x' }, 'deploy.registry');
});

test('the static target needs no container and offers a GitHub Pages workflow', () => {
  const { files, next } = deployFiles('static', config({}), '1.0.0', '');
  assert.deepEqual(Object.keys(files), ['github_pages.yml']);
  assert.match(files['github_pages.yml'], /actions\/deploy-pages@[0-9a-f]{40}/);
  assert.match(files['github_pages.yml'], /url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
  assert.ok(next.every(([, command]) => !/docker|podman|helm|zarf/.test(command)));
});
