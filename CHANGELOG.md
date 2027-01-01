# Changelog

Each release is a git tag. A site takes a release by moving the
`fieldmanual-core` pin in its `package.json`. A change that makes a site edit
its config or its content is a new major version.

## Unreleased

- New sites override `domutils` to `^4.1.0` under `css-select` 6
  (CVE-2026-145165, GHSA-42h4-gpjh-8xhf). Existing sites need to add the
  same override to their own `package.json` and run `npm install`.
- Flash card decks can live as JSON, one file per deck in `src/data/decks/`;
  the core joins them with the decks in `src/data/flashcards.mjs`. New sites
  write their sample deck that way.
- `createSite` and `STARTER_DEFAULTS`: the work of `fieldmanual new` without
  the prompts, for tools that build on the core. The package now exports
  `./starter`, `./config`, `./deploy` and `./virtual`.
- `fieldmanual new --help` prints its usage instead of writing a site into a
  folder named `--help`.
- New sites ignore built Zarf packages (`deploy/uds/*.tar.zst`).

## 0.1.0 (2026-12-27)

- First release: the engine behind the field manual sites, extracted into its
  own repository. Library, shelf, book and manual pages; one-pagers, flash
  cards, games and builders; covers; the knowledge and llms exports; the
  changelog page and feed; the complete edition; site search.
- `fieldmanual` command: `new`, `covers`, `check-links`, `check-onepagers`,
  `import-book`, `container` and `deploy` (static, podman, helm, uds).
- Container image and Helm chart for serving a built site.
