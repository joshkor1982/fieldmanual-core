# {{TITLE}}

{{DESCRIPTION}}

## This Site Is an Overlay on fieldmanual-core

This repository holds only what makes this site this site. The engine, every
library page, component, style, font and content tool, lives in the
`fieldmanual-core` package, which this site pins in `package.json`. The core is
the code; this repository holds the values.

These files are this site's own:

- `fieldmanual.config.mjs`: the title, the home page words, the marks, the
  shelves, the cover lettering and the features that are on. The core's README
  lists every key.
- `src/theme.css`: every color, for the light and the dark theme.
- `src/content/`: the manuals and the About page.
- `src/data/`: the games, flash card decks and one-pagers.
- `public/` and `src/assets/`: the marks, the favicon and the covers.

## Read the Site

The first time, install the packages:

```sh
npm install
```

To draw the covers of the manuals, which needs Chrome or chrome-headless-shell:

```sh
npx fieldmanual covers
```

To serve the site while you write, at `{{SITE_URL}}`:

```sh
npm run dev
```

To build the static site into `dist/`:

```sh
npm run build
```

## Take a New Core Release

The pin is the `fieldmanual-core` entry in `package.json`. Point it at a tag of
the core's git repository, change the tag to take a new release, then install
it:

```sh
npm install
```

## Replace a Core Page or Component

To replace one library page, add your own page at the same route in
`src/pages/`, for example `src/pages/library.astro`. The core leaves that route
to your page. To replace one of the core's components, put a file with the same
name in `src/overrides/`, for example `src/overrides/SiteFooter.astro`.
