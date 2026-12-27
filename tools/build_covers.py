#!/usr/bin/env python3
"""Render every manual's cover, light and dark, into public/covers/{light,dark}/.

Run it from the site folder through the `fieldmanual` command, which passes
the site's config to the cover renderer.

A manual is src/content/docs/docs/<slug>.md or the index.md of a book folder.
The cover reads the manual's front matter: `cover_title`, `cover_subtitle` and
`cover_dek` when the importer wrote them, otherwise the title and description.

Render every cover:
    npx fieldmanual covers

Render the covers of named manuals only:
    npx fieldmanual covers helm kubernetes
"""
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from cover import render  # noqa: E402

from site_config import DOCS, ROOT  # noqa: E402

OUT = ROOT / "public/covers"


def field(text: str, key: str) -> str:
    m = re.search(rf'^{key}:\s*"(.*)"\s*$', text, re.M) or re.search(rf"^{key}:\s*(.*?)\s*$", text, re.M)
    return m.group(1).replace('\\"', '"') if m else ""


def manuals() -> list[tuple[str, Path]]:
    found = []
    for path in sorted(DOCS.iterdir()):
        if path.is_dir() and (path / "index.md").exists():
            found.append((path.name, path / "index.md"))
        elif path.suffix == ".md" and path.stem != "index":
            found.append((path.stem, path))
    return found


def jobs_for(slug: str, page: Path) -> list[tuple]:
    text = page.read_text(encoding="utf-8")
    front = text.split("\n---", 1)[0]
    # "Helm Field Manual" prints as "Helm" over the line "> FIELD MANUAL_", as the house covers do.
    title = field(front, "cover_title") or re.sub(r"\s*Field Manual$", "", re.sub(r":.*$", "", field(front, "title"))) or slug
    subtitle = field(front, "cover_subtitle") or ("Study Book" if page.name == "index.md" else "Field Manual")
    dek = field(front, "cover_dek") or field(front, "description")
    return [(OUT / theme / f"{slug}.png", title, subtitle, dek, theme) for theme in ("light", "dark")]


def render_covers(only: list[str] | None = None) -> int:
    jobs = [job for slug, page in manuals() if not only or slug in only for job in jobs_for(slug, page)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda job: render(*job), jobs))
    return len(jobs)


if __name__ == "__main__":
    print("covers rendered:", render_covers(sys.argv[1:] or None))
