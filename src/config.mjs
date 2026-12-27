// The site's config file, fieldmanual.config.mjs, holds every fact that differs
// between sites. This module fills in the defaults and checks the result, so a
// mistake stops the build with a message that names the key at fault.
//
// Nothing here imports a package: Astro loads this file while it reads the
// site's astro.config.mjs, before any package resolution is set up.

export const FEATURES = ['games', 'flashcards', 'onepagers', 'builders', 'knowledge', 'llms', 'changelog', 'complete', 'search'];

const COLOR = /^#[0-9a-fA-F]{6}$/;
const KEY = /^[a-z0-9][a-z0-9_-]*$/;
const CODE_COLORS = ['background', 'ink', 'comment', 'keyword', 'string', 'number', 'name'];
const COVER_COLORS = ['bg', 'ink', 'soft', 'line', 'rule'];

// The top-level keys a config may set. Anything else is a typo.
const TOP = [
  'site', 'port', 'title', 'shortName', 'description', 'storagePrefix', 'wordmark', 'home', 'descriptions',
  'logo', 'favicon', 'hero', 'themeColor', 'theme', 'codeColors', 'covers', 'shelves', 'topics', 'flashcards',
  'subjectLogos', 'commandWords', 'nav', 'sidebar', 'footer', 'features', 'deploy', 'starlight',
];

class ConfigError extends Error {
  constructor(key, problem) {
    super(`fieldmanual.config.mjs: "${key}" ${problem}`);
    this.name = 'FieldManualConfigError';
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function need(cond, key, problem) {
  if (!cond) throw new ConfigError(key, problem);
}

function text(value, key, { optional = false } = {}) {
  if (optional && value === undefined) return;
  need(typeof value === 'string' && value.trim() !== '', key, value === undefined ? 'is missing' : 'must be a non-empty string');
}

function only(obj, allowed, prefix) {
  for (const k of Object.keys(obj)) need(allowed.includes(k), `${prefix}${k}`, `is not a key this config knows (known: ${allowed.join(', ')})`);
}

function palette(value, key, names) {
  need(isObject(value), key, 'must be an object with light and dark colors');
  only(value, ['light', 'dark'], `${key}.`);
  for (const mode of ['light', 'dark']) {
    const set = value[mode];
    need(isObject(set), `${key}.${mode}`, 'is missing');
    only(set, names, `${key}.${mode}.`);
    for (const n of names) need(COLOR.test(set[n] ?? ''), `${key}.${mode}.${n}`, set[n] === undefined ? 'is missing' : 'must be a color written as #rrggbb');
  }
}

function links(value, key) {
  need(Array.isArray(value), key, 'must be a list of { label, href }');
  value.forEach((l, i) => {
    need(isObject(l), `${key}[${i}]`, 'must be an object with label and href');
    text(l.label, `${key}[${i}].label`);
    text(l.href, `${key}[${i}].href`);
  });
}

// The header links the core owns, in order. nav.<key> sets each label.
const NAV_KEYS = ['home', 'library', 'onepagers', 'games', 'builders', 'changelog'];

// The home page logo: the site's mark with its name, shown large. `cursor` is
// the box, in percent of the picture ([left, top, width, height]), of an
// underscore cursor drawn in the picture; when it is set the cursor blinks.
function resolveHomeLogo(logo) {
  if (logo === undefined) return null;
  need(isObject(logo), 'home.logo', 'must be an object with light, dark, width and height');
  only(logo, ['light', 'dark', 'width', 'height', 'label', 'cursor'], 'home.logo.');
  for (const k of ['light', 'dark']) {
    text(logo[k], `home.logo.${k}`);
    need(logo[k].startsWith('/'), `home.logo.${k}`, 'must be a path under public/, starting with "/"');
  }
  for (const k of ['width', 'height']) need(Number.isInteger(logo[k]) && logo[k] > 0, `home.logo.${k}`, 'must be a whole number of pixels');
  text(logo.label, 'home.logo.label', { optional: true });
  if (logo.cursor !== undefined) {
    need(Array.isArray(logo.cursor) && logo.cursor.length === 4 && logo.cursor.every((n) => typeof n === 'number' && n >= 0 && n <= 100),
      'home.logo.cursor', 'must be [left, top, width, height] in percent of the logo');
  }
  return { label: '', cursor: null, ...logo };
}

// How the site runs as a container on a cluster. Every key has a default, so a
// site that never deploys leaves `deploy` out. `expose` picks one way in:
// "none" (reach it inside the cluster only), "gateway" (a Gateway API route)
// or "uds" (a UDS Package, for a cluster that runs UDS Core).
const DNS_LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

function resolveDeploy(user, shortName) {
  const d = user ?? {};
  need(isObject(d), 'deploy', 'must be an object');
  only(d, ['name', 'namespace', 'image', 'replicas', 'expose', 'gateway', 'uds', 'podman'], 'deploy.');
  const name = d.name ?? shortName.replace(/_/g, '-');
  need(typeof name === 'string' && DNS_LABEL.test(name), 'deploy.name', 'must be lowercase letters, digits and hyphens, such as "myfm"');
  const namespace = d.namespace ?? name;
  need(typeof namespace === 'string' && DNS_LABEL.test(namespace), 'deploy.namespace', 'must be lowercase letters, digits and hyphens');
  const image = d.image ?? name;
  need(typeof image === 'string' && /^[a-z0-9][a-z0-9._\/:-]*$/.test(image), 'deploy.image', 'must be an image name without a tag, such as "registry.example.test/team/site"');
  const replicas = d.replicas ?? 2;
  need(Number.isInteger(replicas) && replicas > 0, 'deploy.replicas', 'must be a whole number, 1 or more');
  const expose = d.expose ?? 'none';
  need(['none', 'gateway', 'uds'].includes(expose), 'deploy.expose', 'must be "none", "gateway" or "uds"');

  const g = d.gateway ?? {};
  need(isObject(g), 'deploy.gateway', 'must be an object');
  only(g, ['hostname', 'parentRef'], 'deploy.gateway.');
  const parentRef = g.parentRef ?? {};
  need(isObject(parentRef), 'deploy.gateway.parentRef', 'must be an object');
  only(parentRef, ['name', 'namespace'], 'deploy.gateway.parentRef.');
  if (expose === 'gateway') {
    need(typeof g.hostname === 'string' && HOSTNAME.test(g.hostname), 'deploy.gateway.hostname', 'must be the full host name the site answers on, such as "manual.example.test"');
    need(typeof parentRef.name === 'string' && DNS_LABEL.test(parentRef.name), 'deploy.gateway.parentRef.name', 'must name the Gateway that carries the route');
    need(typeof parentRef.namespace === 'string' && DNS_LABEL.test(parentRef.namespace), 'deploy.gateway.parentRef.namespace', 'must name the namespace of that Gateway');
  }

  const u = d.uds ?? {};
  need(isObject(u), 'deploy.uds', 'must be an object');
  only(u, ['gateway', 'host', 'domain', 'login', 'groups'], 'deploy.uds.');
  const uds = { gateway: u.gateway ?? 'tenant', host: u.host ?? name, domain: u.domain ?? 'uds.dev', login: u.login ?? false, groups: u.groups ?? [] };
  need(['tenant', 'admin'].includes(uds.gateway), 'deploy.uds.gateway', 'must be "tenant" or "admin"');
  need(typeof uds.host === 'string' && DNS_LABEL.test(uds.host), 'deploy.uds.host', 'must be the first label of the host name, such as "manual"');
  need(typeof uds.domain === 'string' && HOSTNAME.test(uds.domain), 'deploy.uds.domain', 'must be the cluster domain, such as "uds.dev"');
  need(typeof uds.login === 'boolean', 'deploy.uds.login', 'must be true or false');
  need(Array.isArray(uds.groups) && uds.groups.every((x) => typeof x === 'string' && x.startsWith('/')), 'deploy.uds.groups', 'must be a list of group paths, each starting with "/"');
  need(uds.groups.length === 0 || uds.login, 'deploy.uds.groups', 'needs deploy.uds.login set to true');

  // One host, no cluster: Podman runs the container as a systemd service.
  const pm = d.podman ?? {};
  need(isObject(pm), 'deploy.podman', 'must be an object');
  only(pm, ['address', 'port'], 'deploy.podman.');
  const podman = { address: pm.address ?? '127.0.0.1', port: pm.port ?? 8080 };
  need(typeof podman.address === 'string' && /^[0-9a-fA-F:.]+$/.test(podman.address), 'deploy.podman.address', 'must be the address to listen on, such as "127.0.0.1"');
  need(Number.isInteger(podman.port) && podman.port > 0 && podman.port < 65536, 'deploy.podman.port', 'must be a whole number from 1 to 65535');

  return {
    name, namespace, image, replicas, expose, podman,
    gateway: { hostname: g.hostname ?? '', parentRef: { name: parentRef.name ?? '', namespace: parentRef.namespace ?? '' } },
    uds,
  };
}

// Fill in the defaults, then check every key. Returns a plain object that can
// be written into a virtual module as JSON.
export function resolveConfig(user) {
  need(isObject(user), 'default export', 'must be an object; write `export default { ... }`');
  only(user, TOP, '');

  text(user.title, 'title');
  text(user.shortName, 'shortName');
  need(KEY.test(user.shortName), 'shortName', 'must be lowercase letters, digits, hyphens or underscores, such as "myfm"');
  text(user.description, 'description');
  text(user.site, 'site');
  need(/^https?:\/\//.test(user.site), 'site', 'must be a full address such as "http://localhost:4321"');
  if (user.port !== undefined) need(Number.isInteger(user.port) && user.port > 0 && user.port < 65536, 'port', 'must be a whole number from 1 to 65535');

  const features = { ...Object.fromEntries(FEATURES.map((f) => [f, true])), ...(user.features ?? {}) };
  need(isObject(user.features ?? {}), 'features', 'must be an object of true or false values');
  only(features, FEATURES, 'features.');
  for (const f of FEATURES) need(typeof features[f] === 'boolean', `features.${f}`, 'must be true or false');
  need(!features.llms || features.knowledge, 'features.llms', 'needs features.knowledge, because llms.txt links to the knowledge pages');

  need(isObject(user.logo), 'logo', 'is missing; it names the light and dark marks');
  only(user.logo, ['light', 'dark', 'docsLight', 'docsDark', 'alt', 'wordless', 'width', 'height'], 'logo.');
  if (user.logo.wordless !== undefined) need(typeof user.logo.wordless === 'boolean', 'logo.wordless', 'must be true or false');
  for (const k of ['width', 'height']) if (user.logo[k] !== undefined) need(Number.isInteger(user.logo[k]) && user.logo[k] > 0, `logo.${k}`, 'must be a whole number of pixels');
  text(user.logo.light, 'logo.light');
  text(user.logo.dark, 'logo.dark');
  text(user.logo.docsLight, 'logo.docsLight');
  text(user.logo.docsDark, 'logo.docsDark');
  for (const k of ['light', 'dark']) need(user.logo[k].startsWith('/'), `logo.${k}`, 'must be a path under public/, starting with "/"');
  for (const k of ['docsLight', 'docsDark']) need(user.logo[k].startsWith('./'), `logo.${k}`, 'must be a path from the site root, starting with "./"');
  text(user.favicon, 'favicon');

  // The home page shows either the turning book (`hero`, its still images) or
  // the site's logo, large, with stars around it (`home.logo`).
  const homeLogo = resolveHomeLogo(user.home?.logo);
  if (!homeLogo || user.hero !== undefined) {
    need(isObject(user.hero), 'hero', 'is missing; it names the still images of the turning book on the home page (or set home.logo)');
    only(user.hero, ['light', 'dark'], 'hero.');
    text(user.hero.light, 'hero.light');
    text(user.hero.dark, 'hero.dark');
  }

  need(isObject(user.themeColor), 'themeColor', 'is missing; it sets the browser bar color for light and dark');
  only(user.themeColor, ['light', 'dark'], 'themeColor.');
  for (const m of ['light', 'dark']) need(COLOR.test(user.themeColor[m] ?? ''), `themeColor.${m}`, 'must be a color written as #rrggbb');

  palette(user.codeColors, 'codeColors', CODE_COLORS);

  need(isObject(user.covers), 'covers', 'is missing; it holds the cover lettering and colors');
  only(user.covers, ['brand', 'edition', 'series', 'foot', 'palettes'], 'covers.');
  for (const k of ['brand', 'edition', 'series', 'foot']) text(user.covers[k], `covers.${k}`);
  palette(user.covers.palettes, 'covers.palettes', COVER_COLORS);

  need(Array.isArray(user.shelves) && user.shelves.length > 0, 'shelves', 'must list at least one shelf');
  const seen = new Set();
  user.shelves.forEach((s, i) => {
    const at = `shelves[${i}]`;
    need(isObject(s), at, 'must be an object');
    only(s, ['key', 'icon', 'title', 'blurb', 'featured', 'unit'], `${at}.`);
    text(s.key, `${at}.key`);
    need(KEY.test(s.key), `${at}.key`, 'must be lowercase letters, digits, hyphens or underscores');
    need(!seen.has(s.key), `${at}.key`, `repeats the shelf "${s.key}"`);
    seen.add(s.key);
    text(s.title, `${at}.title`);
    text(s.blurb, `${at}.blurb`);
    text(s.icon, `${at}.icon`, { optional: true });
    text(s.unit, `${at}.unit`, { optional: true });
    if (s.featured !== undefined) need(typeof s.featured === 'boolean', `${at}.featured`, 'must be true or false');
  });

  const home = user.home ?? {};
  need(isObject(home), 'home', 'must be an object');
  only(home, ['headline', 'what', 'ways', 'links', 'libraryLabel', 'logo'], 'home.');
  text(home.headline, 'home.headline', { optional: true });
  text(home.what, 'home.what', { optional: true });
  links(home.links ?? [], 'home.links');
  (home.ways ?? []).forEach((w, i) => {
    need(isObject(w), `home.ways[${i}]`, 'must be an object with shelf and label');
    text(w.shelf, `home.ways[${i}].shelf`);
    text(w.label, `home.ways[${i}].label`);
    need(seen.has(w.shelf), `home.ways[${i}].shelf`, `names the shelf "${w.shelf}", which "shelves" does not define`);
  });

  const wordmark = user.wordmark ?? { lead: user.title, accent: '' };
  need(isObject(wordmark), 'wordmark', 'must be an object with lead and accent');
  only(wordmark, ['lead', 'accent'], 'wordmark.');
  text(wordmark.lead, 'wordmark.lead');

  const topics = user.topics ?? {};
  need(isObject(topics), 'topics', 'must be an object');
  only(topics, ['skip', 'decks'], 'topics.');
  if (topics.skip !== undefined) {
    text(topics.skip, 'topics.skip');
    try { new RegExp(topics.skip); } catch { need(false, 'topics.skip', 'must be a valid regular expression, written as a string'); }
  }
  for (const [deck, list] of Object.entries(topics.decks ?? {})) {
    need(Array.isArray(list) && list.every((x) => typeof x === 'string'), `topics.decks.${deck}`, 'must be a list of manual names');
  }

  const flashcards = user.flashcards ?? {};
  only(flashcards, ['fixedPrompt'], 'flashcards.');
  need(Array.isArray(flashcards.fixedPrompt ?? []), 'flashcards.fixedPrompt', 'must be a list of deck keys');

  const commandWords = user.commandWords ?? ['kubectl', 'helm', 'docker', 'git', 'npx'];
  need(Array.isArray(commandWords) && commandWords.every((w) => /^[\w.-]+$/.test(w)), 'commandWords', 'must be a list of command names such as "kubectl"');

  const subjectLogos = user.subjectLogos ?? { dir: '/subject-logos', aliases: {} };
  need(isObject(subjectLogos), 'subjectLogos', 'must be an object with dir and aliases');
  only(subjectLogos, ['dir', 'aliases'], 'subjectLogos.');
  text(subjectLogos.dir, 'subjectLogos.dir');
  need(subjectLogos.dir.startsWith('/'), 'subjectLogos.dir', 'must be a path under public/, starting with "/"');

  const nav = {
    home: 'Home', library: 'Library', onepagers: 'One-Pagers', games: 'Games', builders: 'Builder Labs', changelog: 'Changelog',
    side: null, extra: [], repo: null,
    ...(user.nav ?? {}),
  };
  only(nav, [...NAV_KEYS, 'side', 'extra', 'repo'], 'nav.');
  for (const k of NAV_KEYS) text(nav[k], `nav.${k}`);
  if (nav.side !== null) links([nav.side], 'nav.side');
  // A site's own pages join the header: each { label, href, after }, placed
  // after the core link `after` names, or at the end of the links.
  links(nav.extra, 'nav.extra');
  nav.extra.forEach((l, i) => {
    only(l, ['label', 'href', 'after'], `nav.extra[${i}].`);
    if (l.after !== undefined) need(NAV_KEYS.includes(l.after), `nav.extra[${i}].after`, `must name a core link: ${NAV_KEYS.join(', ')}`);
  });
  if (nav.repo !== null) need(typeof nav.repo === 'string' && /^https?:\/\//.test(nav.repo), 'nav.repo', 'must be the full address of the source repository');

  const sidebar = { label: 'The Library', overview: 'Overview', complete: 'Every Manual in Reading Order', library: [], after: [], bookLabel: 'cover', ...(user.sidebar ?? {}) };
  only(sidebar, ['label', 'overview', 'complete', 'library', 'after', 'bookLabel'], 'sidebar.');
  for (const k of ['label', 'overview', 'complete']) text(sidebar[k], `sidebar.${k}`);
  need(Array.isArray(sidebar.library), 'sidebar.library', 'must be a list of Starlight sidebar entries');
  need(Array.isArray(sidebar.after), 'sidebar.after', 'must be a list of Starlight sidebar entries');
  // A book's sidebar group is named for its cover title (`cover_title`, else the
  // title up to a colon), or for its full title.
  need(['cover', 'title'].includes(sidebar.bookLabel), 'sidebar.bookLabel', 'must be "cover" or "title"');

  // Starlight settings a site may pass through: the edit link and the social links of the manual pages.
  const starlight = user.starlight ?? {};
  need(isObject(starlight), 'starlight', 'must be an object');
  only(starlight, ['editLink', 'social'], 'starlight.');

  const footer = { text: user.title, links: [], ...(user.footer ?? {}) };
  only(footer, ['text', 'links'], 'footer.');
  text(footer.text, 'footer.text');
  links(footer.links, 'footer.links');

  const descriptions = {
    library: 'Every shelf in the library.',
    manuals: 'Every manual in the library, A to Z.',
    complete: 'Every manual in the library in reading order, shelf by shelf.',
    changelog: `Every edition of the ${user.title}, newest first.`,
    games: 'Practice games and flash cards drawn from the manuals.',
    onepagers: 'Every field manual briefed on a single page: numbered panels with a small diagram each, the essential commands where the subject has them, and the facts to know cold.',
    onepagersAll: 'Every field manual briefed on a single page, A to Z.',
    llms: user.description,
    ...(user.descriptions ?? {}),
  };
  only(descriptions, ['library', 'manuals', 'complete', 'changelog', 'games', 'onepagers', 'onepagersAll', 'llms'], 'descriptions.');
  for (const [k, v] of Object.entries(descriptions)) text(v, `descriptions.${k}`);

  const theme = user.theme ?? './src/theme.css';
  text(theme, 'theme');
  need(theme.startsWith('./'), 'theme', 'must be a path from the site root, starting with "./"');

  const storagePrefix = user.storagePrefix ?? user.shortName;
  text(storagePrefix, 'storagePrefix');
  need(KEY.test(storagePrefix), 'storagePrefix', 'must be lowercase letters, digits, hyphens or underscores');

  return {
    site: user.site,
    port: user.port ?? 4321,
    title: user.title,
    shortName: user.shortName,
    description: user.description,
    storagePrefix,
    deploy: resolveDeploy(user.deploy, user.shortName),
    wordmark: { lead: wordmark.lead, accent: wordmark.accent ?? '' },
    home: { headline: home.headline ?? user.description, what: home.what ?? '', ways: home.ways ?? [], links: home.links ?? [], libraryLabel: home.libraryLabel ?? 'Open the Library', logo: homeLogo },
    descriptions,
    logo: { alt: '', wordless: false, width: null, height: null, ...user.logo },
    favicon: user.favicon,
    hero: user.hero ?? null,
    themeColor: user.themeColor,
    theme,
    codeColors: user.codeColors,
    covers: user.covers,
    shelves: user.shelves.map((s) => ({ icon: 'book', featured: false, unit: 'page', ...s })),
    topics: { skip: topics.skip ?? '^index$', decks: topics.decks ?? {} },
    flashcards: { fixedPrompt: flashcards.fixedPrompt ?? [] },
    commandWords,
    subjectLogos: { dir: subjectLogos.dir.replace(/\/$/, ''), aliases: subjectLogos.aliases ?? {} },
    nav,
    sidebar,
    footer,
    features,
    starlight,
  };
}

// The address of a page, used for nav links and checks. A feature that is off
// has no page, so it has no link either.
export function navLinks(config) {
  const f = config.features;
  const core = [
    { key: 'home', href: '/', label: config.nav.home },
    { key: 'library', href: '/library/', label: config.nav.library },
    f.onepagers && { key: 'onepagers', href: '/onepagers/', label: config.nav.onepagers },
    (f.games || f.flashcards) && { key: 'games', href: '/games/', label: config.nav.games },
    f.builders && { key: 'builders', href: '/builders/', label: config.nav.builders },
    f.changelog && { key: 'changelog', href: '/changelog/', label: config.nav.changelog },
  ].filter(Boolean);
  // A site's own links go after the core link they name; a link whose core
  // link is off, or that names none, goes at the end.
  const out = [];
  for (const l of core) {
    out.push({ href: l.href, label: l.label });
    for (const e of config.nav.extra) if (e.after === l.key) out.push({ href: e.href, label: e.label });
  }
  for (const e of config.nav.extra) if (!e.after || !core.some((l) => l.key === e.after)) out.push({ href: e.href, label: e.label });
  return out;
}
