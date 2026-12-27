// The changelog feed: editions are read from the headings, and the feed
// escapes what it carries.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feed, parseEditions } from '../src/lib/changelog.mjs';

const TEXT = `# Changelog

Every edition, newest first.

## [0.2.0] - 2026-02-01

### Added

- A manual on <tags> & ampersands.

## [0.1.0] - 2026-01-01

The first edition.
`;

test('each edition heading starts an edition with the text under it', () => {
  const list = parseEditions(TEXT);
  assert.deepEqual(list.map((e) => [e.version, e.date]), [['0.2.0', '2026-02-01'], ['0.1.0', '2026-01-01']]);
  assert.equal(list[1].body, 'The first edition.');
});

test('the feed names the site, links the changelog and escapes markup', () => {
  const xml = feed({ site: 'http://localhost:4321/', title: 'Test Field Manual', shortName: 'tfm' }, parseEditions(TEXT));
  assert.match(xml, /<title>Test Field Manual: Changelog<\/title>/);
  assert.match(xml, /<link>http:\/\/localhost:4321\/changelog\/<\/link>/);
  assert.match(xml, /<guid isPermaLink="false">tfm-edition-0\.2\.0<\/guid>/);
  assert.match(xml, /&lt;tags&gt; &amp; ampersands/);
  assert.equal((xml.match(/<item>/g) ?? []).length, 2);
});
