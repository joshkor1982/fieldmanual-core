// An RSS feed of the site's editions at /changelog.xml, built from CHANGELOG.md.
import type { APIRoute } from 'astro';
import config from 'virtual:fieldmanual/config';
import { editions, feed } from '../lib/changelog.mjs';

export const GET: APIRoute = () => new Response(feed(config, editions(config.root)), {
  headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
});
