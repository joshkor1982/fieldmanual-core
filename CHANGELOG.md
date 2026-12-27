# Changelog

Each release is a git tag. A site takes a release by moving the
`fieldmanual-core` pin in its `package.json`. A change that makes a site edit
its config or its content is a new major version.

## 0.1.0 (2026-12-27)

- First release: the engine behind the field manual sites, extracted into its
  own repository. Library, shelf, book and manual pages; one-pagers, flash
  cards, games and builders; covers; the knowledge and llms exports; the
  changelog page and feed; the complete edition; site search.
- `fieldmanual` command: `new`, `covers`, `check-links`, `check-onepagers`,
  `import-book`, `container` and `deploy` (static, podman, helm, uds).
- Container image and Helm chart for serving a built site.
