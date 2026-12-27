// Build-time catalog: reads the manual pages once and lists every manual on
// the shelves, single pages and books alike, with any PDF or EPUB of it the
// site publishes. Nothing here runs in the browser.
import { getCollection } from 'astro:content';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import config from 'virtual:fieldmanual/config';
import { MANUALS, chaptersOf } from './categories.mjs';

export type Chapter = { url: string; title: string };

export type Module = {
  kind: 'page' | 'book';
  slug: string;
  url: string;
  title: string;
  short: string;
  // What a link to the manual reads as: "the Helm Field Manual", or a book's own title.
  label: string;
  description: string;
  category: string;
  // How many chapters a book has, and the chapters in reading order. A page has none.
  chapters: number;
  toc: Chapter[];
  // The manual as a PDF or an EPUB, when the site publishes one at
  // public/field-manuals/<slug>.pdf or public/field-manuals/epub/<slug>.epub.
  pdf: string | null;
  epub: string | null;
};

// "The First Round: Meeting the Team" shelves as "The First Round", and
// "Helm Field Manual" shelves as "Helm".
export const shortTitle = (title: string) => title.replace(/\s*Field Manual$/, '').replace(/:.*$/, '').trim();

const published = (path: string) => (existsSync(join(config.root, 'public', path)) ? `/${path}` : null);

export async function loadCatalog(): Promise<{ modules: Module[] }> {
  const docs = await getCollection('docs');
  const byId = new Map(docs.map((e) => [e.id.replace(/\.mdx?$/, ''), e]));
  // Starlight names a book's index page after its folder, so both shapes are docs/<slug>.
  const entryOf = (id: string) => byId.get(id) ?? byId.get(`${id}/index`);
  const modules: Module[] = MANUALS.map((m: { slug: string; kind: 'page' | 'book'; category: string }) => {
    const entry = entryOf(`docs/${m.slug}`);
    if (!entry) throw new Error(`no page found for the manual "${m.slug}"`);
    const data = entry.data as { title: string; description?: string };
    const toc: Chapter[] = m.kind === 'book'
      ? chaptersOf(m.slug).map((c: { slug: string }) => {
        const title = (entryOf(c.slug)?.data as { title: string } | undefined)?.title;
        if (!title) throw new Error(`no page found for the chapter "${c.slug}"`);
        return { url: `/${c.slug}/`, title };
      })
      : [];
    return {
      kind: m.kind,
      slug: m.slug,
      url: `/docs/${m.slug}/`,
      title: data.title,
      short: shortTitle(data.title),
      label: /^the /i.test(data.title) ? data.title : `the ${data.title}`,
      description: data.description ?? '',
      category: m.category,
      chapters: toc.length,
      toc,
      pdf: published(`field-manuals/${m.slug}.pdf`),
      epub: published(`field-manuals/epub/${m.slug}.epub`),
    };
  });
  return { modules };
}
