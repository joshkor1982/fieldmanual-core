"""The content checkers must pass good content and name what is wrong with bad content.

Each test copies real content, breaks one rule in the copy, and expects the
checker to report that rule. Run from the repository root:

    python3 -m unittest discover -s tests/python
"""
from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import check_onepagers  # noqa: E402

SLUG = "zarf"
DOCS = ROOT / "src" / "content" / "docs" / "docs"


class OnePagers(unittest.TestCase):
    """scripts/check_onepagers.py: the word budgets and layout of a one-pager."""

    def setUp(self):
        self.good = json.loads((ROOT / "src" / "data" / "onepagers" / f"{SLUG}.json").read_text(encoding="utf-8"))
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def problems(self, data, slug: str = SLUG) -> list[str]:
        path = Path(self.tmp.name) / f"{slug}.json"
        path.write_text(json.dumps(data), encoding="utf-8")
        return check_onepagers.check(path)

    def broken(self, change, expect: str):
        data = copy.deepcopy(self.good)
        change(data)
        found = self.problems(data)
        self.assertTrue(found, "the checker passed broken content")
        self.assertTrue(any(expect in p for p in found), f"wanted {expect!r} in {found}")

    def test_good_file_passes(self):
        self.assertEqual(self.problems(self.good), [])

    def test_every_real_file_passes(self):
        paths = sorted((ROOT / "src" / "data" / "onepagers").glob("*.json"))
        self.assertGreater(len(paths), 0)
        for path in paths:
            self.assertEqual(check_onepagers.check(path), [], path.name)

    def test_sheet_with_no_manual(self):
        found = self.problems(self.good, slug="no_such_manual")
        self.assertIn("no manual or book with this name", found)

    def test_sheet_for_a_book_folder_passes(self):
        sheet = json.loads((ROOT / "src" / "data" / "onepagers" / "zarf_guide.json").read_text(encoding="utf-8"))
        self.assertTrue((DOCS / "zarf_guide" / "index.md").exists())
        self.assertEqual(self.problems(sheet, slug="zarf_guide"), [])

    def test_invalid_json(self):
        path = Path(self.tmp.name) / f"{SLUG}.json"
        path.write_text('{"title": "Zarf",', encoding="utf-8")
        found = check_onepagers.check(path)
        self.assertEqual(len(found), 1)
        self.assertIn("not valid JSON", found[0])

    def test_em_dash(self):
        self.broken(lambda d: d.__setitem__("one_line", d["one_line"].rstrip(".") + " \u2014 always."), "dash")

    def test_en_dash_in_a_bullet(self):
        self.broken(lambda d: d["panels"][0]["bullets"].__setitem__(0, "Pulls fail from 1 \u2013 3 times."), "dash")

    def test_filler_word(self):
        self.broken(lambda d: d.__setitem__("remember", "Everything the far side needs is really inside the package."), "filler word 'really'")

    def test_filler_word_in_a_command_is_allowed(self):
        def change(d):
            d["commands"][0]["code"] = "zarf tools really-simply"
        data = copy.deepcopy(self.good)
        change(data)
        self.assertEqual([p for p in self.problems(data) if "filler" in p], [])

    def test_unknown_field(self):
        self.broken(lambda d: d.__setitem__("summary", "An extra field."), "unknown field 'summary'")

    def test_missing_field(self):
        self.broken(lambda d: d.pop("nuggets"), "no nuggets")

    def test_one_line_two_sentences(self):
        self.broken(lambda d: d.__setitem__("one_line", "Zarf packs an app and every image it needs into one file. You carry that file across the gap."), "one_line: want exactly one sentence")

    def test_one_line_too_short(self):
        self.broken(lambda d: d.__setitem__("one_line", "Zarf packs apps."), "one_line: 3 words")

    def test_wrong_number_of_panels(self):
        self.broken(lambda d: d.__setitem__("panels", d["panels"][:5]), "panels: want 6 or 8")

    def test_question_panel_title(self):
        self.broken(lambda d: d["panels"][0].__setitem__("title", "The Problem?"), "not a question")

    def test_long_panel_title(self):
        self.broken(lambda d: d["panels"][0].__setitem__("title", "A Panel Title That Runs Long"), "title wants 1 to 4 words")

    def test_duplicate_panel_title(self):
        self.broken(lambda d: d["panels"][1].__setitem__("title", d["panels"][0]["title"]), "duplicate title")

    def test_unknown_diagram_kind(self):
        self.broken(lambda d: d["panels"][0]["diagram"].__setitem__("kind", "tree"), "diagram wants kind flow, stack or set")

    def test_flow_with_too_many_nodes(self):
        self.broken(lambda d: d["panels"][0]["diagram"].__setitem__("nodes", ["One", "Two", "Three", "Four", "Five"]), "flow wants 2 to 4 nodes")

    def test_node_too_long(self):
        self.broken(lambda d: d["panels"][0]["diagram"]["nodes"].__setitem__(0, "A node label far too long"), "over 20 characters")

    def test_note_on_a_flow(self):
        self.broken(lambda d: d["panels"][0]["diagram"].__setitem__("note", "Only a stack diagram takes a note."), "only a stack diagram takes a note")

    def test_one_bullet(self):
        self.broken(lambda d: d["panels"][0].__setitem__("bullets", d["panels"][0]["bullets"][:1]), "want 2 or 3 bullets")

    def test_long_bullet(self):
        self.broken(lambda d: d["panels"][0]["bullets"].__setitem__(0, " ".join(["word"] * 14) + "."), "bullet: 14 words")

    def test_commands_and_core_together(self):
        self.broken(lambda d: d.__setitem__("core", {"title": "Core", "items": ["one two three"] * 4}), "want commands or core, not both")

    def test_wrong_number_of_commands(self):
        self.broken(lambda d: d.__setitem__("commands", d["commands"][:5]), "commands: want 6, 8 or 10")

    def test_long_command(self):
        self.broken(lambda d: d["commands"][0].__setitem__("code", "zarf package deploy " + "x" * 40), "want 46 or fewer")

    def test_wrong_number_of_nuggets(self):
        self.broken(lambda d: d.__setitem__("nuggets", d["nuggets"][:5]), "nuggets: want 6 or 8")


class Links(unittest.TestCase):
    """scripts/check_links.py: every link between pages and every anchor resolves.

    The checker reads the manuals beside its own folder, so each test copies the
    script and the real manuals into a temporary tree, breaks one link there,
    and runs the copy.
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "scripts").mkdir()
        shutil.copy2(ROOT / "scripts" / "check_links.py", self.root / "scripts" / "check_links.py")
        self.docs = self.root / "src" / "content" / "docs" / "docs"
        shutil.copytree(DOCS, self.docs)

    def run_checker(self) -> subprocess.CompletedProcess:
        return subprocess.run([sys.executable, str(self.root / "scripts" / "check_links.py")], capture_output=True, text=True, check=False)

    def append(self, page: str, text: str):
        path = self.docs / page
        path.write_text(path.read_text(encoding="utf-8") + text, encoding="utf-8")

    def test_real_manuals_pass(self):
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)
        self.assertIn("all internal links resolve", run.stdout)

    def test_link_to_a_missing_page(self):
        self.append("zarf.md", "\nSee [the missing manual](/docs/no_such_manual/).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 1)
        self.assertIn("zarf: /docs/no_such_manual/ (no such page)", run.stdout)
        self.assertIn("1 broken", run.stdout)

    def test_link_to_a_missing_heading(self):
        self.append("zarf.md", "\nSee [Purpose](/docs/zarf/#no-such-heading).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 1)
        self.assertIn("zarf: /docs/zarf/#no-such-heading (no such heading)", run.stdout)

    def test_in_page_anchor_to_a_missing_heading(self):
        self.append("zarf.md", "\nBack to [the top](#nowhere-on-this-page).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 1)
        self.assertIn("zarf: #nowhere-on-this-page (no such heading)", run.stdout)

    def test_link_into_a_book_chapter(self):
        chapter = sorted(p for p in (self.docs / "zarf_guide").glob("*.md") if p.name != "index.md")[0]
        self.append("zarf.md", f"\nRead [the first chapter](/docs/zarf_guide/{chapter.stem}/).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)
        self.append("zarf.md", "\nRead [a chapter](/docs/zarf_guide/no_such_chapter/).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 1)
        self.assertIn("/docs/zarf_guide/no_such_chapter/ (no such page)", run.stdout)

    def test_repeated_heading_takes_a_number(self):
        self.append("zarf.md", "\n## Repeated Heading\n\nOne.\n\n## Repeated Heading\n\nTwo.\n\n[Second](#repeated-heading-1)\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)

    def test_explicit_anchor_counts(self):
        self.append("zarf.md", '\n<a id="hand-made-anchor"></a>\n\n[Here](#hand-made-anchor)\n')
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)

    def test_link_inside_a_code_block_is_ignored(self):
        self.append("zarf.md", "\n```md\n[example](/docs/no_such_manual/)\n```\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)

    def test_bare_docs_link_is_reported(self):
        self.append("zarf.md", "\nSee [the docs](/docs/).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 1)
        self.assertIn("zarf: /docs/ (unparsed)", run.stdout)

    def test_complete_page_link_resolves(self):
        self.append("zarf.md", "\nRead [everything](/docs/complete/).\n")
        run = self.run_checker()
        self.assertEqual(run.returncode, 0, run.stdout)


if __name__ == "__main__":
    unittest.main()
