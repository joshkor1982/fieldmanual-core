#!/usr/bin/env python3
"""Render one manual cover in the site's lockup: the site's mark, a heavy
title, a colored rule, and mono details.

The lettering and colors come from `covers` in the site's config, and the mark
from `logo`: theme="dark" uses the dark palette and mark, theme="light" the
light ones. A site with a home page logo (`home.logo`, a wide logo with the
site's name) gets the logo lockup instead: stars in the top corner, and the
logo centered with the same six stars around it that the site draws. Writes a 570x900 PNG at 2x with headless Chrome. The fonts are the
core's own.

Usage, from the site folder:
    npx fieldmanual covers
"""
import subprocess
import sys
import tempfile
from html import escape as html_escape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from chrome_path import find_chrome  # noqa: E402
from site_config import CORE, ROOT, config  # noqa: E402

CHROME = find_chrome()


def star(x, y, r):
    """The four-point star of the site's pages, centered at x, y."""
    return f'<path d="M{x},{y - r} Q{x},{y} {x + r},{y} Q{x},{y} {x},{y + r} Q{x},{y} {x - r},{y} Q{x},{y} {x},{y - r} Z"/>'


# A small cluster for the top left corner: one large star and two small ones.
CORNER_STARS = star(11, 11, 10) + star(31, 6, 4.5) + star(43, 15, 3)
# The stars around a wide logo, drawn on a field a sixth wider than the logo on each side.
LOGO_STARS = (star(24, 34, 15) + star(50, 4, 7) + star(8, 92, 6)
              + star(418, 24, 13) + star(386, 2, 6) + star(434, 82, 6))


def render(out, title, subtitle, dek="", theme="dark"):
    covers, logo = config("covers"), config("logo")
    if not covers or not logo:
        sys.exit("cover.py needs the site's config: run it as `npx fieldmanual covers` from the site folder")
    P = dict(covers["palettes"][theme])
    P["red"] = P.pop("rule")
    BRAND, FOOT, SERIES, edition = covers["brand"], covers["foot"], covers["series"], covers["edition"]
    title, subtitle, dek = html_escape(title), html_escape(subtitle), html_escape(dek)
    fonts = (CORE / "fonts").as_uri()
    wide = (config("home") or {}).get("logo")
    mark = (ROOT / "public" / (wide or logo)[theme].lstrip("/")).as_uri()
    big = 62 if len(title) <= 14 else (46 if len(title) <= 22 else 36)
    if wide:
        top = f'<div class="top"><svg class="stars" viewBox="0 0 60 22" aria-hidden="true">{CORNER_STARS}</svg><span>{html_escape(edition)}</span></div>'
        lockup = f'<div class="logo"><svg viewBox="0 0 442 113" aria-hidden="true">{LOGO_STARS}</svg><img src="{mark}" alt="" /></div>'
    else:
        top = f'<div class="top"><b>{html_escape(BRAND)}</b><span>{html_escape(edition)}</span></div>'
        lockup = f'<img class="mark" src="{mark}" alt="" />'
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family:'Saira'; src:url('{fonts}/Saira-Variable.ttf'); font-weight:100 900; }}
@font-face {{ font-family:'IBM Plex Mono'; src:url('{fonts}/IBMPlexMono-Medium.ttf'); font-weight:500; }}
* {{ margin:0; box-sizing:border-box; }}
body {{ width:570px; height:900px; background:{P['bg']}; color:{P['ink']}; font-family:Saira,sans-serif; position:relative; overflow:hidden; }}
.top {{ display:flex; justify-content:space-between; align-items:baseline; margin:40px 40px 0; padding:0 0 12px; border-bottom:2px solid {P['red']}; }}
.top b {{ font-family:'IBM Plex Mono'; font-weight:500; font-size:11.5px; letter-spacing:.14em; color:{P['ink']}; }}
.top span {{ font-family:'IBM Plex Mono'; font-weight:500; font-size:10px; letter-spacing:.14em; color:{P['soft']}; }}
.mark {{ display:block; margin:56px auto 0; height:300px; width:auto; }}
.top .stars {{ width:60px; height:22px; fill:{P['red']}; align-self:center; }}
.logo {{ position:relative; margin:135px auto 0; width:330px; }}
.logo img {{ display:block; width:100%; }}
.logo svg {{ position:absolute; left:-17%; top:0; width:134%; height:100%; overflow:visible; fill:{P['red']}; }}
.block {{ position:absolute; left:40px; right:40px; bottom:152px; }}
.title {{ font-family:Saira; font-weight:800; font-size:{big}px; line-height:1.06; color:{P['ink']}; letter-spacing:.01em; }}
.rule {{ margin:18px 0 0; height:4px; width:150px; background:{P['red']}; }}
.sub {{ margin:18px 0 0; font-family:'IBM Plex Mono'; font-weight:500; font-size:15px; letter-spacing:.08em; color:{P['ink']}; text-transform:uppercase; }}
.dek {{ margin:16px 0 0; font-size:14.5px; line-height:1.5; color:{P['soft']}; max-width:470px; }}
.foot {{ position:absolute; left:40px; right:40px; bottom:72px; border-top:1px solid {P['line']}; padding-top:13px;
  display:flex; justify-content:space-between; align-items:flex-end; }}
.foot small {{ font-family:'IBM Plex Mono'; font-size:9.5px; letter-spacing:.12em; color:{P['soft']}; }}
</style></head><body>
{top}
{lockup}
<div class="block">
  <h1 class="title">{title}</h1>
  <div class="rule"></div>
  <p class="sub">&gt; {subtitle}_</p>
  <p class="dek">{dek}</p>
</div>
<div class="foot"><div><small>{html_escape(SERIES)}</small></div><small>{html_escape(FOOT)}</small></div>
</body></html>"""
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html)
        tmp = f.name
    try:
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
                        "--window-size=570,900", f"--screenshot={out}", Path(tmp).as_uri()],
                       check=True, capture_output=True)
    finally:
        Path(tmp).unlink(missing_ok=True)


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(2)
    render(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "",
           sys.argv[5] if len(sys.argv) > 5 else "dark")
