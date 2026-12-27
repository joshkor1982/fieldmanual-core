---
title: About
description: What this library is and how it is built.
---

{{TITLE}} is a library of field manuals. Each manual sits on a shelf, and the
library pages, games and one-pagers are drawn from the manuals.

## How This Site Is Built

The site is a thin overlay on `fieldmanual-core`. This repository holds the
config file, the theme, the manuals and the data. The core holds the pages,
the styles and the tools, and the site pins a release of it in
`package.json`.
