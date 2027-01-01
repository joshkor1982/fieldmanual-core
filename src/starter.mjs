// `fieldmanual new`: write a new site from the starter template. The new site
// is an overlay: a config file, a theme, one sample manual with a one-pager,
// a game and a flash card deck, and marks drawn in the chosen colors. It
// depends on this core and builds as soon as its packages are installed.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const COLOR = /^#[0-9a-fA-F]{6}$/;
const ICONS = ['books', 'lab', 'interview', 'book'];

const DEFAULTS = {
  name: 'My Field Manual',
  description: 'A field manual library: books, guides and practice, in one place.',
  ink: '#1b2a41',
  accent: '#c0392b',
  highlight: '#4fc3f7',
  shelves: 'guides:Guides,labs:Labs',
  port: '4321',
};

// The values the studio's form starts from.
export const STARTER_DEFAULTS = Object.freeze({ ...DEFAULTS });

function parseArgs(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--yes' || a === '-y') out.yes = true;
    else if (a.startsWith('--')) {
      const [key, inline] = a.slice(2).split('=', 2);
      out[key] = inline ?? args[++i];
    } else out._.push(a);
  }
  return out;
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
// `weight` of a, the rest of b, mixed in sRGB as CSS color-mix does.
const mix = (a, b, weight) => {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v * weight + y[i] * (1 - weight)));
};

const initials = (name) => name.split(/\s+/).map((w) => w[0] ?? '').join('').toLowerCase().replace(/[^a-z0-9]/g, '') || 'fm';

function wordmark(name) {
  const words = name.trim().split(/\s+/);
  if (words.length >= 3) return { lead: words.slice(0, -2).join(' '), accent: words.slice(-2).join(' ') };
  if (words.length === 2) return { lead: words[0], accent: words[1] };
  return { lead: words[0], accent: '' };
}

function parseShelves(text) {
  return text.split(',').map((part, i) => {
    const [rawKey, ...rest] = part.split(':');
    const key = rawKey.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    const title = (rest.join(':').trim() || rawKey.trim()).replace(/^\w/, (c) => c.toUpperCase());
    if (!key) throw new Error(`fieldmanual new: shelf ${i + 1} in --shelves has no key; write "key:Title"`);
    return { key, icon: ICONS[i % ICONS.length], title, blurb: `Every manual on the ${title} shelf.`, ...(i === 0 ? { featured: true } : {}) };
  });
}

async function ask(opts) {
  const questions = [
    ['name', 'Site name'],
    ['short-name', 'Short name (lowercase, used for storage keys)'],
    ['description', 'One-sentence description'],
    ['ink', 'Ink color, for text and the dark theme (#rrggbb)'],
    ['accent', 'Accent color, for rules, shadows and tags (#rrggbb)'],
    ['highlight', 'Highlight color, for glows and dark-theme links (#rrggbb)'],
    ['shelves', 'Shelves, as key:Title separated by commas'],
  ];
  if (opts.yes || !process.stdin.isTTY) return;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (const [key, label] of questions) {
      if (opts[key] !== undefined) continue;
      const fallback = key === 'short-name' ? initials(opts.name ?? DEFAULTS.name) : DEFAULTS[key];
      const answer = (await rl.question(`${label} [${fallback}]: `)).trim();
      opts[key] = answer || fallback;
    }
  } finally {
    rl.close();
  }
}

function values(opts, folder, core) {
  const name = opts.name ?? DEFAULTS.name;
  const shortName = opts['short-name'] ?? initials(name);
  const ink = opts.ink ?? DEFAULTS.ink, accent = opts.accent ?? DEFAULTS.accent, highlight = opts.highlight ?? DEFAULTS.highlight;
  for (const [flag, value] of [['--ink', ink], ['--accent', accent], ['--highlight', highlight]]) {
    if (!COLOR.test(value)) throw new Error(`fieldmanual new: ${flag} must be a color written as #rrggbb, not "${value}"`);
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(shortName)) throw new Error(`fieldmanual new: --short-name must be lowercase letters, digits, hyphens or underscores, not "${shortName}"`);
  const port = Number(opts.port ?? DEFAULTS.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('fieldmanual new: --port must be a whole number from 1 to 65535');
  const shelves = parseShelves(opts.shelves ?? DEFAULTS.shelves);
  const mark = wordmark(name);
  const rgb = (hex) => hexToRgb(hex).join(' ');
  const pageDark = mix(ink, '#000000', 0.55);
  const coreSpec = opts.core ?? `file:${relative(folder, core) || '.'}`;
  return {
    TITLE: name,
    TITLE_JS: JSON.stringify(name),
    TITLE_UPPER_JS: JSON.stringify(name.toUpperCase()),
    SHORT_NAME: shortName,
    DESCRIPTION: opts.description ?? DEFAULTS.description,
    DESCRIPTION_JS: JSON.stringify(opts.description ?? DEFAULTS.description),
    WORDMARK_LEAD_JS: JSON.stringify(mark.lead),
    WORDMARK_ACCENT_JS: JSON.stringify(mark.accent),
    PORT: String(port),
    SITE_URL: `http://localhost:${port}`,
    CORE_SPEC_JS: JSON.stringify(coreSpec),
    PACKAGE_NAME: basename(folder).toLowerCase().replace(/[^a-z0-9._-]+/g, '-'),
    SHELVES_JS: JSON.stringify(shelves, null, 2).replace(/\n/g, '\n  '),
    FIRST_SHELF: shelves[0].key,
    FIRST_SHELF_JS: JSON.stringify(shelves[0].key),
    FIRST_SHELF_LABEL_JS: JSON.stringify(`Open ${shelves[0].title}`),
    INK: ink,
    ACCENT: accent,
    HIGHLIGHT: highlight,
    INK_RGB: rgb(ink),
    ACCENT_RGB: rgb(accent),
    HIGHLIGHT_RGB: rgb(highlight),
    ACCENT_DEEP: mix(accent, '#000000', 0.85),
    ACCENT_SOFT: mix(accent, '#ffffff', 0.7),
    PAGE_DARK: pageDark,
    SURFACE_DARK: mix(ink, '#000000', 0.7),
    RAISED_DARK: ink,
    HOVER_DARK: mix(ink, '#ffffff', 0.9),
    LINE_DARK: mix(ink, '#ffffff', 0.75),
    PAPER_LIGHT: mix(ink, '#ffffff', 0.04),
    LINE_LIGHT: mix(ink, '#ffffff', 0.18),
    MUTED_LIGHT: mix(ink, '#808080', 0.45),
    BODY_LIGHT: mix(ink, '#111111', 0.55),
  };
}

const fill = (text, v) => text.replace(/\{\{([A-Z_]+)\}\}/g, (m, key) => {
  if (!(key in v)) throw new Error(`starter template uses an unknown value ${m}`);
  return v[key];
});

function copyTemplate(from, to, v) {
  let count = 0;
  for (const name of readdirSync(from)) {
    const src = join(from, name);
    const target = join(to, name.replace(/\.template$/, '').replace(/^dot_/, '.'));
    if (statSync(src).isDirectory()) {
      count += copyTemplate(src, target, v);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, fill(readFileSync(src, 'utf8'), v));
    count++;
  }
  return count;
}

const NEW_USAGE = `Usage: fieldmanual new [folder] [--name "My Field Manual"] [--short-name myfm]
    [--description "..."] [--ink #1b2a41] [--accent #c0392b] [--highlight #4fc3f7]
    [--shelves "guides:Guides,labs:Labs"] [--port 4321] [--core <npm dependency spec>] [--yes]

Writes a new field manual site into [folder] (default my_field_manual). It asks
for anything you leave out unless you pass --yes.
`;

// The work of `fieldmanual new` without the prompts or the printing, for tools
// that build on the core and for tests. `opts` takes the same names as the flags. It throws an
// Error whose message says what to change.
export function createSite(opts, core) {
  const folder = resolve(opts.folder ?? 'my_field_manual');
  if (existsSync(folder) && readdirSync(folder).length > 0) {
    throw new Error(`${folder} already exists and is not empty. Pick a new folder.`);
  }
  const v = values(opts, folder, core);
  const count = copyTemplate(join(core, 'template'), folder, v);
  return { folder, count, title: v.TITLE, shortName: v.SHORT_NAME, port: Number(v.PORT) };
}

export async function newSite(args, core) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(NEW_USAGE);
    return 0;
  }
  const opts = parseArgs(args);
  const folder = resolve(opts._[0] ?? 'my_field_manual');
  if (existsSync(folder) && readdirSync(folder).length > 0) {
    console.error(`fieldmanual new: ${folder} already exists and is not empty. Pick a new folder.`);
    return 2;
  }
  await ask(opts);
  let made;
  try {
    made = createSite({ ...opts, folder }, core);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const rel = relative(process.cwd(), made.folder) || '.';
  console.log(`Wrote ${made.count} files for "${made.title}" in ${rel}.`);
  console.log('\nTo install its packages, run this in the new folder:');
  console.log('  npm install');
  console.log('To draw the covers of its manuals (needs Chrome or chrome-headless-shell):');
  console.log('  npx fieldmanual covers');
  console.log('To read it while you write:');
  console.log('  npm run dev');
  return 0;
}
