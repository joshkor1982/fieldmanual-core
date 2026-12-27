// Every page's Markdown source, served as text, for reading with local tools.
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';

export async function getStaticPaths() {
  const entries = await getCollection('docs');
  return entries
    .filter((e) => !e.data.draft && e.id && e.id !== 'index' && e.body)
    .map((e) => ({ params: { slug: e.id.replace(/\/index$/, '') }, props: { entry: e } }));
}

export const GET: APIRoute = ({ props }) => {
  const { entry } = props;
  const path = '/' + entry.id.replace(/\/index$/, '') + '/';
  const meta = [`# ${entry.data.title}`, entry.data.description, `Web page: ${path}`].filter(Boolean);
  return new Response(meta.join('\n\n') + '\n\n---\n\n' + entry.body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
