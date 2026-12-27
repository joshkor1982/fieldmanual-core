// A plain-text index of the library, for reading it with local tools.
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import config from 'virtual:fieldmanual/config';

export const GET: APIRoute = async () => {
  const entries = (await getCollection('docs'))
    .filter((e) => !e.data.draft && e.id && e.id !== 'index' && e.body)
    .sort((a, b) => a.id.localeCompare(b.id));
  const text = [
    `# ${config.title}`,
    `> ${config.descriptions.llms}`,
    '## Source pages',
    ...entries.map((e) => `- [${e.data.title}](/knowledge/${e.id.replace(/\/index$/, '')}.md): ${e.data.description || ''}`),
  ].join('\n\n');
  return new Response(text + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
