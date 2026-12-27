#!/usr/bin/env python3
"""Check internal links and in-page anchors across the manuals.

Every link to /docs/<path>/ must name a page that exists, single pages and book
chapters alike, and every #anchor must match a heading or an explicit
<a id="..."> on the target page. Exit status 1 when any link is broken.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from site_config import DOCS, config  # noqa: E402


def slugify(heading: str) -> str:
    h = re.sub(r"`([^`]*)`", r"\1", heading).strip().lower()
    h = re.sub(r"[^\w\- ]", "", h)
    return h.replace(" ", "-")


def anchors(text: str) -> set[str]:
    body = re.sub(r"```.*?```", "", text, flags=re.S)
    seen: dict[str, int] = {}
    # An explicit id on any element is a target too, such as <span id="..."> in an imported guide.
    out = set(re.findall(r'<\w+ id="([^"]+)"', body))
    for h in re.findall(r"^#{1,6} (.+)$", body, re.M):
        s = slugify(h)
        n = seen.get(s, 0)
        out.add(s if n == 0 else f"{s}-{n}")
        seen[s] = n + 1
    return out


def page_key(path: Path) -> str:
    rel = path.relative_to(DOCS).with_suffix("")
    return str(rel.parent) if rel.name == "index" else str(rel)


pages = {page_key(p): p.read_text(encoding="utf-8") for p in DOCS.rglob("*.md")}
index = {k: anchors(v) for k, v in pages.items()}
if config("features", {}).get("complete", True):
    index["complete"] = set()  # the core's Every Manual in Reading Order page
bad = []
for key, text in pages.items():
    body = re.sub(r"```.*?```", "", text, flags=re.S)
    for target in re.findall(r"\]\(((?:/docs/[^)\s]*)|(?:#[^)\s]+))\)", body):
        if target.startswith("#"):
            slug, anchor = key, target[1:]
        else:
            m = re.match(r"/docs/([^#]+?)/?(?:#(.+))?$", target)
            if not m:
                bad.append((key, target, "unparsed"))
                continue
            slug, anchor = m.group(1), m.group(2)
        if slug not in index:
            bad.append((key, target, "no such page"))
        elif anchor and anchor not in index[slug]:
            bad.append((key, target, "no such heading"))
for b in bad:
    print(f"{b[0]}: {b[1]} ({b[2]})")
print(f"{len(bad)} broken" if bad else "all internal links resolve")
sys.exit(1 if bad else 0)
