#!/usr/bin/env python3
"""Print every one-pager to PDF with headless Chrome and report any that do
not fit on one Letter page. The local site must be running, at the port in
the site's config or at BASE.

    npx fieldmanual print-onepagers                          # every one-pager
    npx fieldmanual print-onepagers istio helm               # named ones
    BASE=http://127.0.0.1:4321 npx fieldmanual print-onepagers
    npx fieldmanual print-onepagers --save                   # also keep the PDFs

With --save, each one-page PDF is written to public/field-manuals/onepagers/,
where the One-Pagers page links to it.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from chrome_path import find_chrome  # noqa: E402
from site_config import ROOT, config  # noqa: E402

SHEETS = ROOT / "src" / "data" / "onepagers"
BASE = os.environ.get("BASE", f"http://127.0.0.1:{config('port', 4321)}")
OUT = ROOT / "public" / "field-manuals" / "onepagers"
SAVE = "--save" in sys.argv
CHROME = os.environ.get("CHROME") or find_chrome()


def pages(slug: str) -> int:
    with tempfile.TemporaryDirectory() as folder:
        pdf = Path(folder) / "sheet.pdf"
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={folder}/profile",
             f"--print-to-pdf={pdf}", f"{BASE}/onepagers/{slug}/"],
            check=False, capture_output=True, timeout=120,
        )
        if not pdf.exists():
            return 0
        count = len(re.findall(rb"/Type\s*/Page[^s]", pdf.read_bytes()))
        if SAVE and count == 1:
            (OUT / f"{slug}.pdf").write_bytes(pdf.read_bytes())
        return count


def main() -> int:
    names = [a for a in sys.argv[1:] if a != "--save"]
    slugs = names or sorted(p.stem for p in SHEETS.glob("*.json"))
    if SAVE:
        OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        counts = dict(zip(slugs, pool.map(pages, slugs)))
    bad = {slug: count for slug, count in counts.items() if count != 1}
    for slug, count in bad.items():
        print(f"{slug}: {count} pages" if count else f"{slug}: did not print")
    print(f"{len(slugs) - len(bad)} of {len(slugs)} one-pagers print on one page")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
