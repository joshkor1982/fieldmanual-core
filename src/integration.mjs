// fieldManual(config, { starlight }) returns the Astro integrations for one
// site: Starlight, configured from the site's config, and the core's own
// integration, which adds the library pages, the virtual modules and the
// build settings every field manual shares.
//
// The site passes Starlight in rather than the core importing it. Astro loads
// astro.config.mjs before it sets up package resolution, and a core linked
// with `file:` has no node_modules of its own, so an import of a package from
// here would fail. Everything below uses Node built-ins and the core's own
// files only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { navLinks, resolveConfig } from './config.mjs';
import { readLibrary } from './lib/shelves.mjs';
import { codeThemes } from './lib/code_themes.mjs';
import { virtualModules } from './virtual.mjs';

const PKG = 'fieldmanual-core';
// The packages the core imports, all peer dependencies the site installs.
const PEERS = ['astro', '@astrojs/starlight', 'github-slugger', 'three'];
// The core's own folder, wherever the site's node_modules points.
const CORE_DIR = fileURLToPath(new URL('..', import.meta.url));

// The color custom properties the core's stylesheet reads. A site's theme
// file sets each one for the light theme (and for the dark one where it
// differs). The README groups them by what they color.
export const THEME_PROPERTIES = [
  '--bg-page', '--bg-surface', '--bg-raised', '--bg-hover', '--fg-body', '--fg-strong', '--fg-muted', '--line-color', '--line-soft',
  '--accent', '--hard', '--rule-gold', '--brand-gold', '--on-accent', '--danger', '--danger-bg', '--danger-edge', '--aside-tone', '--tag-bg', '--tag-ink',
  '--c-glow', '--glow', '--key-glow',
  '--key-top', '--key-ink', '--key-text', '--lit', '--lit-glow', '--lit-hot', '--cover-edge', '--cover-shadow', '--card-shadow',
  '--paper-ink-body', '--paper-ink-strong', '--paper-ink-muted', '--paper-ink-accent', '--paper-rule', '--paper-on-accent',
  '--action-top', '--action-skirt', '--action-edge', '--action-glow', '--action-ink',
  '--book-cover', '--book-worn', '--book-page', '--book-line', '--book-shadow', '--book-shadow-alpha',
  '--doc-code-bg', '--doc-code-edge',
  '--sl-color-accent-low', '--sl-color-accent', '--sl-color-accent-high', '--sl-color-white', '--sl-color-gray-1', '--sl-color-gray-2',
  '--sl-color-gray-3', '--sl-color-gray-4', '--sl-color-gray-5', '--sl-color-gray-6', '--sl-color-black', '--sl-color-hairline', '--sl-color-bg-nav',
];

// Every page the core can add, the feature that turns it on, and its file.
const ROUTES = [
  { pattern: '/', file: 'home.astro' },
  { pattern: '/library', file: 'library.astro' },
  { pattern: '/manuals', file: 'manuals.astro' },
  { pattern: '/category/[cat]', file: 'shelf.astro' },
  { pattern: '/docs/complete', file: 'complete.astro', feature: 'complete' },
  { pattern: '/changelog', file: 'changelog.astro', feature: 'changelog' },
  { pattern: '/changelog.xml', file: 'changelog_feed.ts', feature: 'changelog' },
  { pattern: '/games', file: 'games.astro', feature: ['games', 'flashcards'] },
  { pattern: '/games/[game]', file: 'game.astro', feature: 'games' },
  { pattern: '/flashcards', file: 'flashcards.astro', feature: 'flashcards' },
  { pattern: '/flashcards/[deck]', file: 'deck.astro', feature: 'flashcards' },
  { pattern: '/builders', file: 'builders.astro', feature: 'builders' },
  { pattern: '/builders/[pack]', file: 'builder.astro', feature: 'builders' },
  { pattern: '/onepagers', file: 'onepagers.astro', feature: 'onepagers' },
  { pattern: '/onepagers/all', file: 'onepagers_all.astro', feature: 'onepagers' },
  { pattern: '/onepagers/[sheet]', file: 'onepager.astro', feature: 'onepagers' },
  { pattern: '/onepagers/category/[cat]', file: 'onepagers_shelf.astro', feature: 'onepagers' },
  { pattern: '/knowledge/[...slug].md', file: 'knowledge.ts', feature: 'knowledge' },
  { pattern: '/llms.txt', file: 'llms.ts', feature: 'llms' },
];

export const routesFor = (features) => ROUTES.filter((r) => {
  if (!r.feature) return true;
  return [r.feature].flat().some((f) => features[f]);
});

// A site replaces a core page by adding its own page at the same route in
// src/pages/. The core then leaves that route alone, so Astro never sees two
// pages for one route (a collision Astro warns about now and plans to refuse).
const PAGE_EXTENSIONS = ['.astro', '.md', '.mdx', '.ts', '.js', '.html'];
export function sitePageFor(root, pattern) {
  const base = join(root, 'src', 'pages', ...pattern.split('/').filter(Boolean));
  const candidates = pattern === '/' ? [join(root, 'src', 'pages', 'index')] : [base, join(base, 'index')];
  for (const c of candidates) {
    for (const ext of PAGE_EXTENSIONS) if (existsSync(c + ext)) return c + ext;
    // An endpoint such as /llms.txt is written as llms.txt.ts.
    if (/\.\w+$/.test(c) && ['.ts', '.js'].some((ext) => existsSync(c + ext))) return c + (existsSync(`${c}.ts`) ? '.ts' : '.js');
  }
  return null;
}

// The site's replacement for a core component, if it has one in
// src/overrides/, else the core's own.
const componentPath = (root, name) => (existsSync(join(root, 'src', 'overrides', name)) ? `./src/overrides/${name}` : `${PKG}/components/${name}`);

// The site's builder packs: one module per pack in src/data/builders/. A site
// with none has no Builder Labs pages and no link to them.
export function builderPacks(root) {
  const dir = join(root, 'src', 'data', 'builders');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort();
}

function siteVersion(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

// Files the config names must exist, so a wrong path stops the build here
// with the key that holds it, not later inside a page.
function checkFiles(config, root) {
  const missing = [];
  const pub = (key, path) => { if (!existsSync(join(root, 'public', path))) missing.push(`"${key}" names public${path}`); };
  const file = (key, path) => { if (!existsSync(resolve(root, path))) missing.push(`"${key}" names ${path}`); };
  pub('logo.light', config.logo.light);
  pub('logo.dark', config.logo.dark);
  pub('favicon', config.favicon);
  if (config.hero) {
    pub('hero.light', config.hero.light);
    pub('hero.dark', config.hero.dark);
  }
  if (config.home.logo) {
    pub('home.logo.light', config.home.logo.light);
    pub('home.logo.dark', config.home.logo.dark);
  }
  file('logo.docsLight', config.logo.docsLight);
  file('logo.docsDark', config.logo.docsDark);
  file('theme', config.theme);
  if (config.features.changelog) file('features.changelog', './CHANGELOG.md');
  if (config.features.games) file('features.games', './src/data/games.mjs');
  if (config.features.flashcards) file('features.flashcards', './src/data/flashcards.mjs');
  if (missing.length) {
    throw new Error(`fieldmanual.config.mjs: these files do not exist:\n  ${missing.join('\n  ')}\nCreate them, fix the path, or turn the feature off.`);
  }
  // The theme must set every color property the core's stylesheet reads.
  const theme = readFileSync(resolve(root, config.theme), 'utf8');
  const unset = THEME_PROPERTIES.filter((p) => !new RegExp(`${p}\\s*:`).test(theme));
  if (unset.length) {
    throw new Error(`${config.theme}: the theme does not set these custom properties: ${unset.join(', ')}. The core's README lists what each one colors.`);
  }
}

export function fieldManual(userConfig, { starlight } = {}) {
  if (typeof starlight !== 'function') {
    throw new Error('fieldManual(config, { starlight }): pass the Starlight integration, as in `import starlight from \'@astrojs/starlight\'`.');
  }
  const root = process.cwd();
  const config = { ...resolveConfig(userConfig), root, version: siteVersion(root) };
  // Builders need packs: with none, the feature is off and adds nothing.
  config.builderPacks = config.features.builders ? builderPacks(root) : [];
  if (config.builderPacks.length === 0) config.features = { ...config.features, builders: false };
  config.navLinks = navLinks(config);
  checkFiles(config, root);
  const { CATEGORIES, sidebarEntry } = readLibrary(root, config.shelves, config.sidebar);

  const docs = starlight({
    title: config.title,
    description: config.description,
    lastUpdated: true,
    pagination: true,
    ...config.starlight,
    // A wordless logo carries the name, so it replaces the title text.
    logo: config.logo.wordless
      ? { light: config.logo.docsLight, dark: config.logo.docsDark, alt: config.logo.alt || config.title, replacesTitle: true }
      : { light: config.logo.docsLight, dark: config.logo.docsDark, alt: config.logo.alt },
    favicon: config.favicon,
    components: {
      ThemeSelect: componentPath(root, 'DocsThemeSelect.astro'),
      SocialIcons: componentPath(root, 'DocsSocialIcons.astro'),
    },
    customCss: [`${PKG}/styles/fonts.css`, config.theme, `${PKG}/styles/pro.css`],
    expressiveCode: {
      themes: codeThemes(config),
      useStarlightUiThemeColors: true,
      styleOverrides: {
        borderRadius: '4px',
        borderColor: 'var(--doc-code-edge)',
        codeBackground: 'var(--doc-code-bg)',
        codeFontFamily: "'IBM Plex Mono', ui-monospace, monospace",
        uiFontFamily: "'Saira', sans-serif",
        frames: { shadowColor: 'transparent' },
      },
    },
    sidebar: [
      {
        label: config.sidebar.label,
        items: [
          { label: config.sidebar.overview, slug: 'docs' },
          ...(config.features.complete ? [{ label: config.sidebar.complete, link: '/docs/complete/' }] : []),
          ...config.sidebar.library,
        ],
      },
      ...CATEGORIES.map((c) => ({ label: c.title, collapsed: !c.featured, items: c.manuals.map(sidebarEntry) })),
      ...config.sidebar.after,
    ],
  });

  const core = {
    name: PKG,
    hooks: {
      'astro:config:setup': ({ config: astro, updateConfig, injectRoute, logger }) => {
        const astroRoot = fileURLToPath(astro.root).replace(/\/$/, '');
        if (resolve(astroRoot) !== resolve(root)) {
          throw new Error(`fieldmanual: run Astro from the site folder (${astroRoot}); it was started from ${root}.`);
        }
        updateConfig({
          // Typographic replacement would turn `--` in prose into dashes and
          // alter quotes the manuals reproduce verbatim.
          markdown: { smartypants: false },
          // Nothing leaves the machine: no dev toolbar.
          devToolbar: { enabled: false },
          // The config's port is the default. A --port flag on the command
          // line wins, so a test run can use a port of its own.
          ...(process.argv.some((a) => a === '--port' || a.startsWith('--port=')) ? {} : { server: { port: config.port } }),
          vite: {
            plugins: [virtualModules(config, CORE_DIR)],
            // A core linked with `file:` is a folder outside the site with no
            // node_modules of its own. Resolving these packages from the site
            // root gives the core the site's copies, so there is one Astro and
            // one Starlight however the core was installed.
            resolve: { dedupe: PEERS },
            ssr: { noExternal: [PKG] },
            // The dev server may serve the core's files from outside the site.
            server: { fs: { allow: [root, CORE_DIR] } },
          },
        });
        for (const r of routesFor(config.features)) {
          const own = sitePageFor(root, r.pattern);
          if (own) {
            logger.info(`${own.slice(root.length + 1)} replaces the core page for ${r.pattern}`);
            continue;
          }
          injectRoute({ pattern: r.pattern, entrypoint: `${PKG}/pages/${r.file}`, prerender: true });
        }
      },
    },
  };

  return [docs, core];
}
