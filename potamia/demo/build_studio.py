"""Build the design preview: python demo/build_studio.py out.html [team.json [sop.json]]. The page reads its map files from map/ beside it.

team.json holds [name, title, team, sees admin, face image, portrait image] rows in the same order as TEAM. sop.json holds the studio's own steps, tips and headings. Keep both out of this public repository."""
import base64
import json
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
glyph = base64.b64encode((here.parent / "web/icons/glyph.png").read_bytes()).decode()
page = (here / "studio.html").read_text().replace("GLYPH", "data:image/png;base64," + glyph).replace("PLUSCODE", (here / "plus.js").read_text()).replace("DAYCODE", (here / "day.js").read_text()).replace("FAIRCODE", (here / "fairs.js").read_text()).replace("ZOOMCODE", (here / "zoom.js").read_text()).replace("ZOOMCSS", (here / "zoom.css").read_text())
if len(sys.argv) > 2:
    team = json.dumps(json.loads(Path(sys.argv[2]).read_text()), ensure_ascii=False).replace("<", "\\u003c")
    page, n = re.subn(r"const TEAM=\[.*?\]\];", lambda _: f"const TEAM={team};", page, count=1)
    assert n == 1
if len(sys.argv) > 3:
    sop = json.dumps(json.loads(Path(sys.argv[3]).read_text()), ensure_ascii=False).replace("<", "\\u003c")
    assert page.count("const SOPX=null;") == 1
    page = page.replace("const SOPX=null;", f"const SOPX={sop};")
Path(sys.argv[1]).write_text(page)
