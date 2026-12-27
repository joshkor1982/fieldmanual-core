#!/usr/bin/env python3
"""Import one AsciiDoc house book into the site as a book of chapter pages.

A house book is a folder with book.toml, book.adoc (the attributes, the parts
and the include order) and chapters/*.adoc, plus figures/. The importer turns
it into:

  src/content/docs/docs/<slug>/index.md        the book's opening page: what
                                               it is and its chapter list
  src/content/docs/docs/<slug>/<chapter>.md    one page per chapter file, in
                                               the book's include order
  public/books/<slug>/figures/                 the book's figures
  public/covers/{light,dark}/<slug>.png        its covers

The shelf comes from --shelf, one of the shelves in the site's
fieldmanual.config.mjs, and is written into the index page's front matter,
which is all the core needs to put the book on that shelf. The sidebar shows the book as one collapsed group with its chapters in
order, grouped by part when the book has parts.

How a chapter is converted: Asciidoctor (the reference AsciiDoc processor)
renders it to DocBook, and pandoc writes that as GitHub-flavored Markdown
through tools/asciidoc_to_page.lua in the core. Before that, the importer does three
things Asciidoctor cannot do for one chapter on its own:

  * cross references to other chapters (<<id>>) get the target's title as
    their text, and the filter points them at the chapter page holding the id
  * code callouts (<1> at the end of a code line) become circled numbers in
    the code, and the callout list under the block becomes a numbered list
  * the book's attributes from book.adoc apply to every chapter

Re-running the importer replaces the book's pages, figures and covers, so the
AsciiDoc stays the source and the site copy is never edited by hand.

Usage, from the site folder:
    npx fieldmanual import-book <book_dir> --shelf books
    npx fieldmanual import-book <book_dir> --shelf books --order 20
    npx fieldmanual import-book <book_dir> --shelf books --out /tmp/check   # convert only, outside the site
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from site_config import DOCS, ROOT as SITE, config  # noqa: E402

FILTER = Path(__file__).resolve().parent / "asciidoc_to_page.lua"
SHELVES = tuple(s["key"] for s in config("shelves", [])) or None

CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
ANCHOR_LINE = re.compile(r"^\[\[([\w:.-]+)(?:,\s*([^\]]+))?\]\]\s*$|^\[#([\w:.-]+)[^\]]*\]\s*$")
INLINE_ANCHOR = re.compile(r"\[\[([\w:.-]+)(?:,[^\]]*)?\]\]|anchor:([\w:.-]+)\[")
HEADING = re.compile(r"^(=+)\s+(.+?)\s*$")
STYLE_LINE = re.compile(r"^\[(preface|appendix|glossary|bibliography|colophon|dedication|abstract|index)\]\s*$")
XREF_SHORT = re.compile(r"<<([\w:.-]+)>>")
XREF_MACRO = re.compile(r"xref:([\w:.-]+)\[\]")
CALLOUT_MARK = re.compile(r"(\s*)((?://|#|--|;;|%)\s*)?((?:<(?:\d+|\.)>\s*)+)$")
CALLOUT_ITEM = re.compile(r"^<(\d+|\.)>\s+(.*)$")
CODE_SPAN = re.compile(r"(?<![\\`+\w])`([^`\n]+?)`(?![`\w])")


def need(tool: str) -> str:
    path = shutil.which(tool)
    if not path:
        sys.exit(f"{tool} is not installed. Install it (brew install {tool}) and run this again.")
    return path


def asciidoc_id(title: str) -> str:
    """Asciidoctor's automatic section id: _ prefix, lowercase, words joined by _."""
    s = re.sub(r"<[^>]+>|&\w+;", "", title).lower()
    s = re.sub(r"[^\w]+", "_", s).strip("_")
    return "_" + s


def plain(title: str) -> str:
    """A heading's text without AsciiDoc inline markup."""
    t = re.sub(r"`([^`]*)`", r"\1", title)
    t = re.sub(r"[*_]{1,2}([^*_]+)[*_]{1,2}", r"\1", t)
    return t.replace("+", "").strip()


# ---------- Reading the book ----------

def read_book(book: Path) -> dict:
    meta = tomllib.loads((book / "book.toml").read_text(encoding="utf-8"))
    source = book / meta.get("source", "book.adoc")
    attrs: dict[str, str] = {}
    chapters: list[dict] = []
    part = None
    title = None
    for line in source.read_text(encoding="utf-8").splitlines():
        if line.startswith("//"):
            continue
        m = re.match(r"^:([\w-]+)(!?):\s*(.*)$", line)
        if m and not chapters:
            attrs[m.group(1) + ("!" if m.group(2) else "")] = m.group(3)
            continue
        m = re.match(r"^=\s+(.+?)\s*$", line)
        if m:
            # The first level-0 heading is the document title; later ones open parts.
            if title is None:
                title = m.group(1)
            else:
                part = m.group(1)
            continue
        m = re.match(r"^include::(.+?\.adoc)\[\]", line)
        if m:
            chapters.append({"file": (source.parent / m.group(1)).resolve(), "part": part})
    return {"meta": meta, "attrs": attrs, "chapters": chapters, "title": title or meta.get("title", book.name)}


def scan_chapter(path: Path) -> dict:
    """The chapter's title, kind, and every anchor in it with its heading text."""
    lines = path.read_text(encoding="utf-8").splitlines()
    pending_id = None
    pending_style = None
    kind = "chapter"
    title = None
    top_id = None
    anchors: dict[str, dict] = {}
    in_block = None
    for line in lines:
        if line in ("----", "....", "++++", "////"):
            in_block = None if in_block == line else (in_block or line)
            continue
        if in_block:
            continue
        m = ANCHOR_LINE.match(line)
        if m:
            pending_id = m.group(1) or m.group(3)
            continue
        m = STYLE_LINE.match(line)
        if m:
            pending_style = m.group(1)
            continue
        m = HEADING.match(line)
        if m and len(m.group(1)) <= 6:
            text = plain(m.group(2))
            ident = pending_id or asciidoc_id(m.group(2))
            if title is None:
                title = text
                top_id = ident
                if pending_style:
                    kind = pending_style
            anchors[ident] = {"title": text, "top": ident == top_id}
            pending_id = pending_style = None
            continue
        if line.strip() and not line.startswith("[") and not line.startswith("."):
            if pending_id:
                anchors[pending_id] = {"title": pending_id.replace("-", " ").replace("_", " ").strip().capitalize(), "top": False}
            pending_id = None
            pending_style = None
        for m in INLINE_ANCHOR.finditer(line):
            ident = m.group(1) or m.group(2)
            anchors.setdefault(ident, {"title": ident.replace("-", " ").capitalize(), "top": False})
    if title is None:
        sys.exit(f"{path} has no heading to use as the chapter title")
    return {"title": title, "kind": kind, "top_id": top_id, "anchors": anchors}


# ---------- Preparing a chapter for Asciidoctor ----------

def literal_spans(line: str) -> str:
    """Make a code span literal when Asciidoctor would read macros inside it.

    `https://<host>` would become a link and `<<` the start of a cross
    reference, and the DocBook Asciidoctor writes for either is invalid XML.
    `+...+` keeps the span's text exactly as written.
    """
    def fix(m: re.Match) -> str:
        inner = m.group(1)
        if "+" not in inner and any(t in inner for t in ("://", "<<", ">>", "link:", "xref:")):
            return f"`+{inner}+`"
        return m.group(0)
    return CODE_SPAN.sub(fix, line)


def prepare(text: str, titles: dict[str, str]) -> str:
    out: list[str] = []
    in_code = None
    # After a code block closes, its callout list may follow: items, the lines
    # that continue an item, and blank lines between items.
    callouts = False
    blank = False
    auto = 0
    for line in text.splitlines():
        if line in ("----", "...."):
            if in_code == line:
                in_code = None
                callouts, blank = True, False
            elif in_code is None:
                in_code = line
                auto = 0
            out.append(line)
            continue
        if in_code:
            m = CALLOUT_MARK.search(line)
            if m and line[: m.start()].strip():
                marks = re.findall(r"<(\d+|\.)>", m.group(3))
                numbers = []
                for mark in marks:
                    if mark == ".":
                        auto += 1
                        numbers.append(auto)
                    else:
                        numbers.append(int(mark))
                glyphs = " ".join(CIRCLED[n - 1] if 0 < n <= len(CIRCLED) else f"({n})" for n in numbers)
                line = f"{line[: m.start()]}{m.group(1)}{m.group(2) or ''}{glyphs}"
            out.append(line)
            continue
        if callouts:
            m = CALLOUT_ITEM.match(line)
            if m:
                out.append(f". {literal_spans(m.group(2))}")
                blank = False
                continue
            if not line.strip():
                blank = True
            elif blank or (out and out[-1] in ("----", "....")):
                callouts = False
        line = literal_spans(line)
        line = XREF_SHORT.sub(lambda m: f"<<{m.group(1)},{titles.get(m.group(1), m.group(1))}>>", line)
        line = XREF_MACRO.sub(lambda m: f"xref:{m.group(1)}[{titles.get(m.group(1), m.group(1))}]", line)
        out.append(line)
    return "\n".join(out) + "\n"


def convert(chapter_text: str, base: Path, attrs: dict[str, str], book_title: str,
            anchors_json: Path, page: str, figures: str) -> tuple[str, list[str]]:
    asciidoctor, pandoc = need("asciidoctor"), need("pandoc")
    head = f"= {book_title}\n:doctype: book\n\n"
    args = [asciidoctor, "-b", "docbook5", "-B", str(base), "-o", "-", "-a", "doctype=book"]
    for key, value in attrs.items():
        if key in ("toc", "toclevels", "doctype", "source-highlighter"):
            continue
        args += ["-a", key if not value else f"{key}={value}"]
    args.append("-")
    db = subprocess.run(args, input=head + chapter_text, capture_output=True, text=True)
    warnings = [w for w in db.stderr.splitlines() if w.strip()]
    if db.returncode != 0:
        sys.exit(f"asciidoctor failed:\n{db.stderr}")
    md = subprocess.run([pandoc, "-f", "docbook", "-t", "gfm", "--wrap=none", "--lua-filter", str(FILTER),
                         "-M", f"fm_anchors={anchors_json}", "-M", f"fm_page={page}", "-M", f"fm_figures={figures}"],
                        input=db.stdout, capture_output=True, text=True)
    if md.returncode != 0:
        sys.exit(f"pandoc failed:\n{md.stderr}")
    warnings += [w for w in md.stderr.splitlines() if w.strip()]
    return md.stdout, warnings


# ---------- Writing pages ----------

def quoted(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def first_sentence(markdown: str, limit: int = 200) -> str:
    for block in markdown.split("\n\n"):
        b = block.strip()
        if not b or b[0] in "<:#|`>-*!0123456789[" or b.startswith("```"):
            continue
        text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", b)
        text = re.sub(r"[`*_]", "", text).replace("\n", " ")
        m = re.match(r"(.+?[.!?])(\s|$)", text)
        sentence = m.group(1) if m else text
        return sentence if len(sentence) <= limit else sentence[: limit - 3].rsplit(" ", 1)[0] + "..."
    return ""


def chapter_slug(path: Path) -> str:
    return re.sub(r"[^a-z0-9_]+", "_", path.stem.lower()).strip("_")


def label_for(kind: str, title: str, number: int | None, letter: str | None) -> str:
    if kind == "appendix" and letter:
        return f"Appendix {letter}: {title}"
    if number is not None:
        return f"{number}. {title}"
    return title


def build(book_dir: Path, shelf: str, order: int, slug: str, root: Path, covers: bool) -> int:
    book = read_book(book_dir)
    meta, cover = book["meta"], book["meta"].get("cover", {})
    docs = root / "src/content/docs/docs" / slug
    public = root / "public/books" / slug
    figures_url = f"/books/{slug}/figures"

    scanned = [scan_chapter(c["file"]) | c for c in book["chapters"]]
    for c in scanned:
        c["slug"] = chapter_slug(c["file"])
        c["page"] = f"/docs/{slug}/{c['slug']}/"
    # Every anchor, the page that holds it, and whether any cross reference
    # points at it. Asciidoctor gives every heading an automatic id (_like_this);
    # the filter keeps one of those only when something links to it.
    referenced = set()
    for c in scanned:
        text = c["file"].read_text(encoding="utf-8")
        referenced.update(m.group(1) for m in re.finditer(r"<<([\w:.-]+)", text))
        referenced.update(m.group(1) for m in re.finditer(r"xref:([\w:.-]+)\[", text))
    anchors: dict[str, dict] = {}
    titles: dict[str, str] = {}
    for c in scanned:
        for ident, a in c["anchors"].items():
            anchors[ident] = {"page": c["page"], "top": a["top"], "ref": ident in referenced}
            titles[ident] = a["title"]

    if docs.exists():
        shutil.rmtree(docs)
    docs.mkdir(parents=True)
    if public.exists():
        shutil.rmtree(public)
    fig_src = book_dir / meta.get("figures", "figures")
    if fig_src.is_dir():
        public.mkdir(parents=True)
        shutil.copytree(fig_src, public / "figures", ignore=shutil.ignore_patterns("*.py", "*.pyc", "__pycache__"))

    all_warnings: list[str] = []
    number, letters = 0, iter("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    with tempfile.TemporaryDirectory(prefix="fieldmanual-import-") as tmp:
        anchors_json = Path(tmp) / "anchors.json"
        anchors_json.write_text(json.dumps(anchors), encoding="utf-8")
        for position, c in enumerate(scanned, start=1):
            if c["kind"] == "chapter":
                number += 1
                c["label"] = label_for("chapter", c["title"], number, None)
            elif c["kind"] == "appendix":
                c["label"] = label_for("appendix", c["title"], None, next(letters))
            else:
                c["label"] = c["title"]
            if c["kind"] == "appendix":
                c["part"] = None
            text = prepare(c["file"].read_text(encoding="utf-8"), titles)
            body, warnings = convert(text, c["file"].parent, book["attrs"], book["title"], anchors_json, c["page"], figures_url)
            all_warnings += [f"{c['file'].name}: {w}" for w in warnings]
            front = ["---", f"title: {quoted(c['title'])}"]
            desc = first_sentence(body)
            if desc:
                front.append(f"description: {quoted(desc)}")
            if c["part"]:
                front.append(f"part: {quoted(c['part'])}")
            front += ["sidebar:", f"  label: {quoted(c['label'])}", f"  order: {position}", "---", ""]
            (docs / f"{c['slug']}.md").write_text("\n".join(front) + body.strip() + "\n", encoding="utf-8")

    # The opening page: what the book is, and its chapters in order.
    title = meta.get("title", book["title"])
    subject = meta.get("subject", "")
    lines = [
        "---",
        f"title: {quoted(title)}",
        f"description: {quoted(subject)}",
        f"category: {shelf}",
        f"cover_title: {quoted(cover.get('title', title.split(':')[0]))}",
        f"cover_subtitle: {quoted(cover.get('series', 'Study Book'))}",
        f"cover_dek: {quoted(cover.get('dek', subject))}",
        "sidebar:",
        '  label: "Contents"',
        f"  order: {order}",
        "---",
        "",
    ]
    if cover.get("dek"):
        lines += [f"{cover['dek']}.", ""] if not cover["dek"].endswith(".") else [cover["dek"], ""]
    if subject:
        lines += [f"This book covers {subject[0].lower() + subject[1:]}.", ""]
    lines += ["## Chapters", ""]
    part = object()
    for c in scanned:
        if c["part"] != part and c["part"]:
            lines += ["", f"**{c['part']}**", ""]
        part = c["part"]
        lines.append(f"- [{c['label']}]({c['page']})")
    lines += [
        "",
        "## Where This Copy Comes From",
        "",
        f"This is the site edition of the AsciiDoc house book `{book_dir.name}`, imported on {date.today().isoformat()}. "
        "The AsciiDoc is the source. To change the text, edit the book there and import it again; the importer replaces these pages.",
        "",
    ]
    (docs / "index.md").write_text("\n".join(lines), encoding="utf-8")

    for w in all_warnings:
        print("warning:", w)
    print(f"imported {len(scanned)} chapters of {title!r} into {docs.relative_to(root)} on the {shelf} shelf")
    if covers and root == SITE:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from build_covers import render_covers
        print("covers rendered:", render_covers([slug]))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("book_dir", type=Path, help="the house book folder, holding book.toml")
    parser.add_argument("--shelf", required=True, choices=SHELVES, help="the shelf the book goes on")
    parser.add_argument("--order", type=int, default=100, help="the book's place on its shelf (lower comes first)")
    parser.add_argument("--slug", help="the URL name of the book (default: the folder name)")
    parser.add_argument("--out", type=Path, help="write the pages under this folder instead of the site, for checking")
    parser.add_argument("--no-covers", action="store_true", help="skip rendering the covers")
    args = parser.parse_args()
    book_dir = args.book_dir.resolve()
    if not (book_dir / "book.toml").exists():
        sys.exit(f"{book_dir} has no book.toml")
    slug = args.slug or re.sub(r"[^a-z0-9_]+", "_", book_dir.name.lower())
    return build(book_dir, args.shelf, args.order, slug, args.out.resolve() if args.out else SITE, not args.no_covers)


if __name__ == "__main__":
    sys.exit(main())
