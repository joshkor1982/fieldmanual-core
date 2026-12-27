// Read a site's CHANGELOG.md into editions, for the changelog feed. Each
// edition is a "## [x.y.z] - YYYY-MM-DD" heading and the text under it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const HEADING = /^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})\s*$/;

export function parseEditions(text) {
  const out = [];
  let current = null;
  for (const line of text.split('\n')) {
    const m = line.match(HEADING);
    if (m) {
      current = { version: m[1], date: m[2], body: [] };
      out.push(current);
    } else if (current) {
      current.body.push(line);
    }
  }
  return out.map((e) => ({ ...e, body: e.body.join('\n').trim() }));
}

export const editions = (root) => parseEditions(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The RSS 2.0 document for a site's editions, newest first as the file lists them.
export function feed({ site, title, shortName }, list) {
  const base = site.replace(/\/$/, '');
  const items = list.map((e) => [
    '    <item>',
    `      <title>Edition ${e.version}</title>`,
    `      <link>${base}/changelog/</link>`,
    `      <guid isPermaLink="false">${shortName}-edition-${e.version}</guid>`,
    `      <pubDate>${new Date(`${e.date}T12:00:00Z`).toUTCString()}</pubDate>`,
    `      <description>${esc(e.body)}</description>`,
    '    </item>',
  ].join('\n'));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${esc(title)}: Changelog</title>`,
    `    <link>${base}/changelog/</link>`,
    `    <description>New editions of the ${esc(title)}: new manuals, updates and fixes.</description>`,
    '    <language>en</language>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
