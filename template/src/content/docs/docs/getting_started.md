---
title: Getting Started Field Manual
description: How to add a manual, a one-pager, a game and a flash card deck to this library.
category: {{FIRST_SHELF}}
sidebar:
  order: 10
---

This manual explains how the library is put together, so you can add your own
manuals next to it. Each section below covers one kind of content.

## Add a Manual

A manual is a Markdown page in `src/content/docs/docs/`. Its front matter names
the shelf it sits on with `category`, and `sidebar.order` sets its place on the
shelf. A book is a folder with an `index.md` and one page per chapter.

To check every link between manuals, run this from the site folder:

```sh
npx fieldmanual check-links
```

## Add a One-Pager

A one-pager briefs a reader on a whole manual on one printed page. It is a JSON
file in `src/data/onepagers/`, named after the manual's slug.

To check every one-pager against its word budgets, run this:

```sh
npx fieldmanual check-onepagers
```

## Draw the Covers

Every manual has a light and a dark cover, drawn from its title and
description in the site's colors.

To draw them, run this:

```sh
npx fieldmanual covers
```

## Add a Game or a Deck

Games live in `src/data/games.mjs` and flash card decks in
`src/data/flashcards.mjs`. The games page lists every game and every deck.
