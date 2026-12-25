"""Build the daily sheet: python demo/build_daily.py out.html [team.json]. Keep the real team file out of this public repository."""
import base64
import json
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
glyph = base64.b64encode((here.parent / "web/icons/glyph.png").read_bytes()).decode()
page = (here / "daily.html").read_text().replace("GLYPH", "data:image/png;base64," + glyph)
if len(sys.argv) > 2:
    team = [[row[0], row[4]] for row in json.loads(Path(sys.argv[2]).read_text())]
    text = json.dumps(team, ensure_ascii=False).replace("<", "\\u003c")
    page, n = re.subn(r"const TEAM=\[.*?\]\];", lambda _: f"const TEAM={text};", page, count=1)
    assert n == 1
Path(sys.argv[1]).write_text(page)
