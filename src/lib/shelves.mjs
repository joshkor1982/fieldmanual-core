// The library's shelves, read from the site's manuals. A manual names its shelf
// in its own front matter (`category: <shelf key>`), so adding a manual never
// means editing the config. The config only says which shelves exist, in
// reading order, and what each is for. `icon` picks the drawing in
// CategoryIcon.astro.
//
// A manual is one of two shapes under src/content/docs/docs/ in the site:
//   <slug>.md          a single page
//   <slug>/index.md    a book: the index page opens it and every other page in
//                      the folder is a chapter, ordered by `sidebar.order`
// Either way the front matter of the page (or the book's index) carries
// `category`, and `sidebar.order` places the manual on its shelf.
//
// This module takes the site root as an argument and never looks at its own
// folder, so the same code serves every site.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const docsDir = (root) => join(root, 'src', 'content', 'docs', 'docs');

function frontMatter(file) {
  const text = readFileSync(file, 'utf8');
  return text.startsWith('---') ? text.slice(3, text.indexOf('\n---', 3)) : '';
}

const field = (front, key) => front.match(new RegExp(`^${key}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1];

// Read `category` and the shelf order from each manual's front matter.
function shelved(docs, shelves) {
  if (!existsSync(docs)) throw new Error(`fieldmanual: the manuals folder ${docs} does not exist`);
  const found = [];
  for (const name of readdirSync(docs)) {
    const path = join(docs, name);
    let file, slug, kind;
    if (statSync(path).isDirectory()) {
      file = join(path, 'index.md');
      if (!existsSync(file)) throw new Error(`docs/${name}/ is a book folder with no index.md`);
      slug = name;
      kind = 'book';
    } else if (name.endsWith('.md') && name !== 'index.md') {
      file = path;
      slug = name.replace(/\.md$/, '');
      kind = 'page';
    } else {
      continue;
    }
    const front = frontMatter(file);
    const category = front.match(/^category:\s*["']?([\w-]+)["']?\s*$/m)?.[1];
    const order = Number(front.match(/^\s+order:\s*(\d+)\s*$/m)?.[1] ?? 1000);
    if (!category) throw new Error(`${slug} has no "category" in its front matter`);
    if (!shelves.some((s) => s.key === category)) throw new Error(`${slug} names the shelf "${category}", which fieldmanual.config.mjs does not define in "shelves"`);
    found.push({ slug, kind, category, order });
  }
  return found.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

// A book's chapters in order, each with the part it belongs to, if any.
function chapters(docs, slug) {
  const dir = join(docs, slug);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'index.md')
    .map((f) => {
      const front = frontMatter(join(dir, f));
      return {
        slug: `docs/${slug}/${f.replace(/\.md$/, '')}`,
        order: Number(front.match(/^\s+order:\s*(\d+)\s*$/m)?.[1] ?? 1000),
        part: field(front, 'part') ?? null,
      };
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

// Everything the pages and the sidebar need to know about the shelves of the
// site at `root`, given the shelves its config defines.
export function readLibrary(root, shelves, { bookLabel = 'cover' } = {}) {
  const docs = docsDir(root);
  const MANUALS = shelved(docs, shelves);

  // The sidebar entry for one manual. A page is one link. A book is a collapsed
  // group named for the book: its opening page, then its chapters, with the
  // chapters of each part in a group of their own.
  function sidebarEntry(manual) {
    if (manual.kind === 'page') return { slug: `docs/${manual.slug}` };
    const front = frontMatter(join(docs, manual.slug, 'index.md'));
    const title = field(front, 'title') ?? manual.slug;
    const label = bookLabel === 'title' ? title : field(front, 'cover_title') || title.replace(/:.*$/, '');
    const items = [{ slug: `docs/${manual.slug}` }];
    let group = null;
    for (const c of chapters(docs, manual.slug)) {
      if (!c.part) { items.push({ slug: c.slug }); group = null; continue; }
      if (!group || group.label !== c.part) {
        group = { label: c.part, items: [] };
        items.push(group);
      }
      group.items.push({ slug: c.slug });
    }
    return { label, collapsed: true, items };
  }

  // Every shelf, with the manuals on it. A shelf with no manuals yet is left
  // out of the pages, so the site never shows an empty shelf.
  const CATEGORIES = shelves
    .map((s) => {
      const manuals = MANUALS.filter((m) => m.category === s.key);
      return { ...s, manuals, slugs: manuals.map((m) => m.slug) };
    })
    .filter((s) => s.slugs.length > 0);

  const chaptersOf = (slug) => chapters(docs, slug);
  return { MANUALS, CATEGORIES, sidebarEntry, chaptersOf };
}
