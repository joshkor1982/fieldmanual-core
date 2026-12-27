# fieldmanual-core

`fieldmanual-core` is the engine of a field manual website: a static library
site of manuals and books on shelves, with practice games, flash cards,
one-page briefs, covers, a search index and plain-text exports for local tools.
It is an npm package for Astro and Starlight. It holds every page, component,
style, font and content tool, and no content of its own.

Each site that uses it is a thin overlay: a small repository with a config
file, a theme, its manuals and its data. The site pins a release of the core,
the way an environment repository pins a release of the code it deploys.

## The Core Holds the Code and the Overlay Holds the Values

Two field manual sites built from one copied scaffold drift apart: a fix made
in one never reaches the other. This package ends the copying. You fix a page
or a tool once, here, and every site takes the fix by moving its pin.

What lives where:

| Part | Lives in | Examples |
| --- | --- | --- |
| Engine | the core | library pages, games, one-pager layout, styles, fonts, cover renderer, checkers, importer |
| Facts | the overlay's `fieldmanual.config.mjs` | title, home page words, shelves, topic map, features, cover lettering |
| Colors | the overlay's `src/theme.css` | every color, light and dark |
| Content | the overlay's `src/content/` and `src/data/` | manuals, books, games, decks, one-pagers |
| Assets | the overlay's `public/` and `src/assets/` | marks, favicon, covers, figures |

A site's `astro.config.mjs` is about ten lines and never changes:

```js
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { fieldManual } from 'fieldmanual-core';
import config from './fieldmanual.config.mjs';

export default defineConfig({
  site: config.site,
  integrations: fieldManual(config, { starlight }),
});
```

Its `src/content.config.ts` is one line:

```ts
export { collections } from 'fieldmanual-core/content';
```

`fieldManual()` checks the config, configures Starlight from it, and adds the
core's own integration. That integration adds the library pages with
`injectRoute`, hands the site's config, data, changelog and theme to the pages
through Vite virtual modules (`virtual:fieldmanual/config`,
`virtual:fieldmanual/data`, `virtual:fieldmanual/changelog`,
`virtual:fieldmanual/theme.css`), and reads the manuals from the site's folder,
never from its own.

## Make a New Site

The `fieldmanual new` command writes a new overlay from the starter template:
a config file, a theme drawn from three colors, marks in those colors, one
sample manual with a one-pager, a game and a flash card deck. It asks for
anything you leave out, or takes it all as flags.

To make a site from the core's folder, name the new folder and its facts:

```sh
node bin/fieldmanual.mjs new ../harbor_field_manual --name "Harbor Field Manual" --short-name hfm --ink "#14324a" --accent "#d9480f" --highlight "#66d9e8" --shelves "seamanship:Seamanship,weather:Weather Desk"
```

The new site's `package.json` pins the core with a `file:` path to this folder.
Pass `--core <spec>` to pin a git tag instead. Then, in the new folder, install
the packages:

```sh
npm install
```

To draw the covers of its manuals (this needs Chrome or chrome-headless-shell):

```sh
npx fieldmanual covers
```

To build it:

```sh
npm run build
```

## Take a New Core Release

A site pins the core in its `package.json`. On one machine a `file:` pin to
the core's folder is the quickest loop: a change in the core shows up at the
site's next build, with nothing to reinstall. Everywhere else, pin a git tag,
for example `"fieldmanual-core": "git+ssh://<host>/<owner>/fieldmanual-core.git#v0.2.0"`.

To take a new release, change the tag in the site's `package.json`, then
install it:

```sh
npm install
```

Then build the site and read the pages the release changed:

```sh
npm run build
```

The core lists `astro`, `@astrojs/starlight`, `three` and `github-slugger` as
peer dependencies, so the site installs them and there is one copy of each. A
`file:` pin is a symlink to a folder with no `node_modules` of its own, so the
core asks Vite to resolve those four packages from the site's root.

## The Config File Holds Every Fact That Differs

`fieldmanual.config.mjs` at the site root exports one object. The build checks
it first and stops with a message that names the key at fault, for example
`fieldmanual.config.mjs: "shelves[2].title" is missing` or
`"shelfs" is not a key this config knows`. It also checks that every file the
config names exists and that the theme sets every color property.

| Key | Required | What it sets |
| --- | --- | --- |
| `site` | yes | The site's full address, such as `http://localhost:4321`. Pass it to `defineConfig` as well. |
| `port` | no | The dev and preview port. Default 4321. |
| `title` | yes | The site's name, in the header, page titles, footer, logo lockups and llms.txt. |
| `shortName` | yes | A short lowercase name. It names the code themes and is the default `storagePrefix`. |
| `description` | yes | One sentence: the home page description and the Starlight description. |
| `storagePrefix` | no | The prefix of the browser storage keys that keep game and deck scores. Default `shortName`. |
| `wordmark` | no | `{ lead, accent }`: the name on the home page and logo, with `accent` in the accent color. Default: the whole title as `lead`. |
| `home` | no | `{ headline, what, ways, links, libraryLabel, logo }`: the home page line under the name, a short paragraph under it, the shelf buttons (`[{ shelf, label }]`), more buttons after the library button (`[{ label, href }]`), and the library button's label. `logo` is `{ light, dark, width, height, label, cursor }`: a wide logo that carries the site's name, shown large with six stars around it in place of the turning book, and on the logo above each page's tag and on every cover. `cursor` is `[left, top, width, height]` in percent of the logo, the box of an underscore cursor in the picture, which then blinks. |
| `descriptions` | no | Page descriptions: `library`, `manuals`, `complete`, `changelog`, `games`, `onepagers`, `onepagersAll`, `llms`. Each has a generic default. |
| `logo` | yes | `{ light, dark, docsLight, docsDark, alt, wordless, width, height }`: the marks. `light` and `dark` are paths under `public/` (start with `/`); `docsLight` and `docsDark` are paths from the site root (start with `./`) for the manual pages' header. `wordless: true` says the mark spells the name, so the headers show the mark alone, 26 pixels tall; `width` and `height` are its size in pixels. |
| `favicon` | yes | The favicon, a path under `public/`. |
| `hero` | yes, unless `home.logo` is set | `{ light, dark }`: the still images of the turning book, shown until it starts to turn. |
| `themeColor` | yes | `{ light, dark }`: the browser bar color, as `#rrggbb`. |
| `theme` | no | The theme file. Default `./src/theme.css`. |
| `codeColors` | yes | `{ light, dark }`, each `{ background, ink, comment, keyword, string, number, name }` as `#rrggbb`: the code block colors. |
| `covers` | yes | `{ brand, edition, series, foot, palettes }`: the cover lettering, and `palettes.light` and `palettes.dark`, each `{ bg, ink, soft, line, rule }`. |
| `shelves` | yes | The shelves in reading order. Each is `{ key, title, blurb, icon, featured, unit }`. A manual names its shelf's `key` in its front matter. `icon` names a drawing in `src/components/CategoryIcon.astro`: `books`, `book`, `lab`, `interview`, `games`, `start`, `orchestration`, `runtime`, `networking`, `hardware`, `provisioning`, `identity`, `policy`, `delivery`, `cloud`, `data`, `messaging`, `observability`, `languages`, `practice`, `ai`, `linux`, and the smaller set named `res-*` and `p-*` there. `featured` puts the shelf first and opens it in the sidebar. `unit` names a book's parts on the shelf page: `chapter` or the default `page`. |
| `topics` | no | The topic map behind the Learn More keys: `skip`, a regular expression (as a string) for manuals that are not where a fact is learned, and `decks`, a map from a deck key to the manuals it draws on. |
| `flashcards` | no | `{ fixedPrompt }`: deck keys that ask one question for every card. |
| `commandWords` | no | Commands whose game answers show in the code font, such as `kubectl`. |
| `subjectLogos` | no | `{ dir, aliases }`: the `public/` folder of subject logos for one-pagers and flash cards, and names that differ from a sheet's key. |
| `nav` | no | Labels for `home`, `library`, `onepagers`, `games`, `builders` and `changelog`; `side`, one `{ label, href }` link at the right of the header; `repo`, the address of the source repository, shown as a GitHub link; and `extra`, the site's own links, each `{ label, href, after }`, placed after the core link `after` names or at the end. |
| `sidebar` | no | `label`, `overview` and `complete` labels of the first sidebar group; `library`, Starlight sidebar entries added to that group; `after`, Starlight sidebar entries after the shelves; and `bookLabel`, what a book's group is called: `cover` (default: `cover_title`, else the title up to a colon) or `title` (the full title). |
| `footer` | no | `{ text, links }`: the footer's name (default `title`) and its links. |
| `features` | no | `games`, `flashcards`, `onepagers`, `builders`, `knowledge`, `llms`, `changelog`, `complete`, `search`, each `true` (default) or `false`. A feature that is off adds no pages and no nav link. `llms` needs `knowledge`. `builders` stays off while `src/data/builders/` holds no pack. `search` puts a search key in the header of the site's own pages; it reads the index the build writes. |
| `starlight` | no | `{ editLink, social }`, passed to Starlight for the manual pages. |

The features turn on these pages:

| Feature | Pages |
| --- | --- |
| always | `/`, `/library/`, `/manuals/`, `/category/<shelf>/` |
| `complete` | `/docs/complete/`, and its sidebar link |
| `changelog` | `/changelog/`, from the site's `CHANGELOG.md`, and `/changelog.xml`, its RSS feed |
| `builders` | `/builders/` and `/builders/<pack>/`, one hands-on lab per pack in `src/data/builders/<pack>.mjs`: a diagram to build, files to fill in and a terminal that runs them. `src/lib/cluster_game.mjs` judges a pack and `src/lib/builder_check.mjs` checks it |
| `games` | `/games/<game>/`, from `src/data/games.mjs` |
| `flashcards` | `/flashcards/<deck>/` and `/flashcards/`, from `src/data/flashcards.mjs` and `src/data/flashcard_notes.mjs` |
| `games` or `flashcards` | `/games/` |
| `onepagers` | `/onepagers/`, `/onepagers/all/`, `/onepagers/<sheet>/`, `/onepagers/category/<shelf>/`, from `src/data/onepagers/` |
| `knowledge` | `/knowledge/<page>.md`, each manual's Markdown source |
| `llms` | `/llms.txt`, an index of the knowledge pages |

## A Shelf, a Book and the Complete Edition

A shelf page lists its manuals with their covers: the featured shelf in its
reading order, every other shelf A to Z. A book shows its chapter count. A
manual that the site publishes as `public/field-manuals/<slug>.pdf` or
`public/field-manuals/epub/<slug>.epub` gains a PDF or EPUB key under its
cover, and on Every Manual in Reading Order, which also lists each book's
chapters under its row.

A site whose manuals carry front matter of their own adds those fields to the
schema, so the build checks them:

```ts
import { z } from 'astro/zod';
import { fieldManualCollections } from 'fieldmanual-core/content';

export const collections = fieldManualCollections({
  extend: z.object({ reviewed: z.string().optional() }),
});
```

## The Theme File Sets Every Color

The core's stylesheet holds shapes, sizes and type, and reads every brand color
from custom properties that the site's theme file sets. The theme sets each
property on `:root` for the light theme, and again on
`:root[data-theme='dark']` where the dark theme differs. The build stops and
names any property the theme leaves out.

| Group | Properties |
| --- | --- |
| Surfaces and text | `--bg-page`, `--bg-surface`, `--bg-raised`, `--bg-hover`, `--fg-body`, `--fg-strong`, `--fg-muted`, `--line-color`, `--line-soft` |
| Accent and marks | `--accent` (links), `--hard` (offset shadows), `--rule-gold` (rules and stars), `--brand-gold` (accent text), `--on-accent`, `--danger`, `--danger-bg`, `--danger-edge`, `--aside-tone`, `--tag-bg`, `--tag-ink` |
| Glow, as `r g b` | `--c-glow` (halos around marks and icons), `--glow`, `--key-glow` (light under the ivory keys) |
| Keys and cards | `--key-top`, `--key-ink`, `--key-text`, `--lit`, `--lit-glow`, `--lit-hot`, `--cover-edge`, `--cover-shadow`, `--card-shadow` |
| Paper | `--paper-ink-body`, `--paper-ink-strong`, `--paper-ink-muted`, `--paper-ink-accent`, `--paper-rule`, `--paper-on-accent`: the inks of one-pagers, flash cards and pressable cards, which stay paper in both themes |
| Colored keys | `--action-top`, `--action-skirt`, `--action-edge`, `--action-glow`, `--action-ink`: the Read, PDF and Book keys under a cover |
| Turning book | `--book-cover`, `--book-worn`, `--book-page`, `--book-line`, `--book-shadow`, `--book-shadow-alpha` |
| Code blocks | `--doc-code-bg`, `--doc-code-edge` |
| Starlight | `--sl-color-accent-low`, `--sl-color-accent`, `--sl-color-accent-high`, `--sl-color-white`, `--sl-color-gray-1` to `--sl-color-gray-6`, `--sl-color-black`, `--sl-color-hairline`, `--sl-color-bg-nav` |

The neutral colors of the house design stay in the core: the warm paper stock,
the ivory keycaps, print black, shadow blacks and the amber of a caution
callout. The starter's `src/theme.css` is a complete example drawn from three
colors.

Three more properties are optional; without them the core falls back:

| Property | Colors | Without it |
| --- | --- | --- |
| `--star` | the stars beside headings and around the logo | `--rule-gold` beside headings, `--accent` around the home page logo |
| `--mark-good` | a builder's marks: parts still to place, blanks and fences | `--fg-strong` |
| `--builder-ok` | a builder connection that works | a fixed green |

## A Site Adds Its Own Pages and Tools Beside the Core's

A site keeps pages and tools of its own without forking the engine. A page in
the site's `src/pages/` at a route the core does not use is built beside the
core's pages, and the core adds nothing at that route. Such a page uses the
core's look by importing the same files the core's pages do:

```astro
---
import 'fieldmanual-core/styles/fonts.css';
import 'virtual:fieldmanual/theme.css';
import 'fieldmanual-core/styles/pro.css';
import PageHead from 'fieldmanual-core/components/PageHead.astro';
import SiteNav from 'fieldmanual-core/components/SiteNav.astro';
import SiteFooter from 'fieldmanual-core/components/SiteFooter.astro';
import { loadCatalog } from 'fieldmanual-core/lib/catalog.ts';
---
<html lang="en" class="fm" data-theme="light">
  <head><PageHead title="Notes" description="Notes on the library." /></head>
  <body class="fm"><SiteNav /><main id="main">...</main><SiteFooter /></body>
</html>
```

To link the page from the header, from the manual pages' header and from the
first sidebar group, name it in the config:

```js
nav: { extra: [{ label: 'Notes', href: '/notes/', after: 'builders' }] },
sidebar: { library: [{ label: 'Notes', link: '/notes/' }] },
```

Scripts and data of the site's own, such as a checker that writes a JSON file
a site page reads, live in the site's `scripts/` and `src/data/` and never
pass through the core.

## A Site Can Replace a Page or a Component

To replace one of the core's pages, add a page at the same route in the site's
`src/pages/`, for example `src/pages/library.astro` for `/library/` or
`src/pages/category/[cat].astro` for the shelf pages. The core finds it and
does not add its own page for that route, so Astro never sees two pages for
one route. (Astro 7 lets a project page win such a collision today, with a
warning that a later version will refuse it.) A site may also add pages at
routes the core does not use.

To replace one of the core's components, put a file with the same name in the
site's `src/overrides/`, for example `src/overrides/SiteFooter.astro`. Every
core page that imports `SiteFooter.astro` then gets the site's file, and so do
the manual pages for `DocsThemeSelect.astro` and `DocsSocialIcons.astro`. The
site's component reads the config the same way the core's does:

```js
import config from 'virtual:fieldmanual/config';
```

## The fieldmanual Command Runs the Tools on the Current Site

The package installs a `fieldmanual` command. Every command except `new` runs
on the site in the current folder: it loads and checks that site's config,
then runs the tool. The tools are Python 3 scripts in `tools/`.

| Command | What it does |
| --- | --- |
| `npx fieldmanual check-links` | Checks every link to `/docs/<page>/` and every `#anchor` between manuals. Exits 1 on a broken one. |
| `npx fieldmanual check-onepagers [name ...]` | Checks one-pagers against their word budgets and layout rules. Exits 1 on a broken rule. |
| `npx fieldmanual check-builders` | Checks every builder pack in `src/data/builders/`: each scenario's solution solves it, the starting board does not, every rule can fail with a reason, and every link names a manual that exists. Exits 1 on a problem. |
| `npx fieldmanual covers [slug ...]` | Renders each manual's light and dark cover into `public/covers/` with headless Chrome, in the site's lettering and colors. |
| `npx fieldmanual import-book <dir> --shelf <key> [--order N]` | Imports an AsciiDoc house book as a book of chapter pages. Needs `asciidoctor` and `pandoc`. |
| `npx fieldmanual print-onepagers [--save]` | Prints each one-pager to PDF from the running site and reports any that spill past one Letter page. |
| `npx fieldmanual new [folder] [flags]` | Writes a new site from the starter template. |

To see every command and flag, run:

```sh
npx fieldmanual help
```

## The Core Builds Any Site Into a Container

A built site is a folder of static files. The core carries what it takes to
serve that folder from a container, so no site keeps a Dockerfile of its own:

- `container/Dockerfile` and `container/nginx.conf`: nginx on port 8080, run as
  a user that is not root. A missing page answers 404 with the site's own 404
  page, and `/healthz` answers `ok` for health probes.
- `chart/`: a Helm chart that runs the image on Kubernetes with a read-only
  file system, no added privileges, two replicas and a disruption budget.

The image holds the web server and the site's files, nothing else. The command
builds the site, then the image. It names the image after `shortName` in the
config and tags it with the version in the site's `package.json`:

```sh
npx fieldmanual container
```

To choose the name and the tag, for example for a registry:

```sh
npx fieldmanual container --image registry.example.test/team/site --tag 1.0.0
```

To use Podman, add `--engine podman`. To reuse the `dist/` you already built,
add `--no-build`. The command never pushes an image; push it yourself when you
mean to.

To try the image on your machine:

```sh
docker run --rm -p 8080:8080 site:1.0.0
```

## A Site Deploys Four Ways, Each on Its Own

A site chooses where it runs. The four ways are separate: use one, several or
none, and none of them needs another.

| Target | Where the site runs | Needs |
| --- | --- | --- |
| `static` | Any web server, or GitHub Pages. No container. | Nothing but the built `dist/` |
| `podman` | One host, as a systemd service | Podman |
| `helm` | Any Kubernetes cluster | A registry the cluster pulls from, Helm |
| `uds` | A cluster that runs UDS Core, as a Zarf package that carries the image | The `uds` command |

The facts come from one place, the `deploy` section of
`fieldmanual.config.mjs`. Every key has a default, so a site that only serves
static files leaves the section out:

```js
deploy: {
  name: 'myfm',                 // the name of the Deployment, Service and package
  namespace: 'myfm',            // default: the name
  image: 'registry.example.test/team/myfm',  // default: the name
  replicas: 2,
  expose: 'none',               // helm only: 'none', 'gateway' or 'uds'
  gateway: { hostname: 'manual.example.test', parentRef: { name: 'gateway', namespace: 'gateway-system' } },
  uds: { gateway: 'tenant', host: 'myfm', domain: 'uds.dev', login: false, groups: [] },
  podman: { address: '127.0.0.1', port: 8080 },
},
```

The command writes the files for one target into `deploy/<target>/` and prints
the commands to run next. It never touches a host or a cluster itself. The
files are generated: change the config and run the command again.

To write the static target, a GitHub Pages workflow you can copy into place:

```sh
npx fieldmanual deploy static
```

To write the Podman target, one systemd unit:

```sh
npx fieldmanual deploy podman
```

To write the plain Kubernetes target, a values file for the core's chart:

```sh
npx fieldmanual deploy helm
```

To write the UDS target, a Zarf package definition and its values file:

```sh
npx fieldmanual deploy uds
```

### What Each Kubernetes Option Does

On plain Kubernetes, `expose` decides how the site is reached. `none` makes a
Service inside the cluster and nothing else. `gateway` adds a Gateway API
`HTTPRoute` on the Gateway that `gateway.parentRef` names.

On a UDS cluster the package always carries a UDS `Package`, because that
cluster denies traffic to a namespace without one. Its operator builds the
network policies and the route for `uds.host`. Set `uds.login` to `true` to put
the cluster's Keycloak login in front of the site, and list group paths in
`uds.groups` to admit only members of those groups.

## The Core Tests Itself With a Fixture Site

The unit tests check the config checker, the features-to-pages map and the
page override rule. To run them, from the core's folder:

```sh
npm test
```

The fixture is a site written by the starter with no real content. The
`fixture` script writes it into `fixture/` (ignored by git), installs its
packages, runs the checkers and builds it:

```sh
npm run fixture
```

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). The fonts
are under the SIL Open Font License 1.1, with their license texts in `fonts/`.
