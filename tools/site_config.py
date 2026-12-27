"""Where the tools find the site they work on, and the site's config.

Every tool works on the site in the current working directory, never on the
folder the tool lives in. The `fieldmanual` command loads the site's
fieldmanual.config.mjs, checks it, and passes it here as JSON in the
FIELDMANUAL_CONFIG environment variable.
"""
import json
import os
from pathlib import Path

ROOT = Path.cwd()
CORE = Path(__file__).resolve().parent.parent
DOCS = ROOT / "src" / "content" / "docs" / "docs"
CONFIG = json.loads(os.environ.get("FIELDMANUAL_CONFIG") or "{}")


def config(key: str, default=None):
    """One top-level key of the site's config, or `default` when the tool runs
    without the `fieldmanual` command."""
    return CONFIG.get(key, default)
