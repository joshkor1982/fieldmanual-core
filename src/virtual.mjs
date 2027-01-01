// The Vite plugin that hands the site's config, data, changelog and theme to
// the core's pages. Each name below is a module a core page imports; the
// plugin answers it with code generated from the site, so the core never
// reaches into a site folder by a relative path.
//
//   virtual:fieldmanual/config     the resolved config, plus `root` and `version`
//   virtual:fieldmanual/data       GAMES, DECKS and NOTES from the site's src/data,
//                                  and BUILDERS, a loader for each builder pack.
//                                  DECKS joins flashcards.mjs with one JSON file
//                                  per deck in src/data/decks/, the form the
//                                  studio edits.
//   virtual:fieldmanual/changelog  the site's CHANGELOG.md as a component
//   virtual:fieldmanual/theme.css  the site's theme file
//
// It also lets a site replace one of the core's components: when a core file
// imports ../components/<Name>.astro and the site has src/overrides/<Name>.astro,
// the site's file is used instead.
import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

const PREFIX = 'virtual:fieldmanual/';

export function virtualModules(config, coreDir) {
  const root = config.root;
  const coreComponents = join(coreDir, 'src', 'components') + sep;
  const override = (name) => join(root, 'src', 'overrides', name);
  const data = (name) => join(root, 'src', 'data', name);
  const modules = {
    config: () => `export default ${JSON.stringify(config)};`,
    data: () => {
      const f = config.features;
      const lines = [];
      lines.push(f.games && existsSync(data('games.mjs'))
        ? `export { GAMES } from ${JSON.stringify(data('games.mjs'))};`
        : 'export const GAMES = [];');
      const deckFiles = f.flashcards && existsSync(data('decks'))
        ? readdirSync(data('decks')).filter((n) => n.endsWith('.json')).sort()
        : [];
      lines.push(f.flashcards && existsSync(data('flashcards.mjs'))
        ? `import { DECKS as CODE_DECKS } from ${JSON.stringify(data('flashcards.mjs'))};`
        : 'const CODE_DECKS = [];');
      deckFiles.forEach((n, i) => lines.push(`import deck${i} from ${JSON.stringify(join(data('decks'), n))};`));
      lines.push(`export const DECKS = [...CODE_DECKS${deckFiles.map((_, i) => `, deck${i}`).join('')}];`);
      lines.push(f.flashcards && existsSync(data('flashcard_notes.mjs'))
        ? `export { NOTES } from ${JSON.stringify(data('flashcard_notes.mjs'))};`
        : 'export const NOTES = {};');
      // One loader per pack, keyed by file name, the shape import.meta.glob
      // gives, so a pack that fails to load can be left out on its own.
      const packs = (config.builderPacks ?? []).map((f) => `  ${JSON.stringify(f)}: () => import(${JSON.stringify(join(data('builders'), f))}),`);
      lines.push(`export const BUILDERS = {\n${packs.join('\n')}\n};`);
      return lines.join('\n');
    },
    changelog: () => `export { Content } from ${JSON.stringify(join(root, 'CHANGELOG.md'))};`,
  };

  return {
    name: 'fieldmanual-core:virtual',
    enforce: 'pre',
    resolveId(id, importer) {
      if (importer && id.endsWith('.astro') && id.startsWith('.') && importer.startsWith(coreDir)) {
        const target = resolve(dirname(importer), id);
        if (target.startsWith(coreComponents) && existsSync(override(basename(target)))) return override(basename(target));
      }
      if (!id.startsWith(PREFIX)) return null;
      const name = id.slice(PREFIX.length);
      if (name === 'theme.css') return resolve(root, config.theme);
      if (name in modules) return `\0${id}`;
      return null;
    },
    load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return null;
      return modules[id.slice(PREFIX.length + 1)]();
    },
  };
}
