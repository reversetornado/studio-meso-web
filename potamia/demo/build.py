"""Build a one-file demo of the desks with invented data: python demo/build.py out.html"""
import base64
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
web = here.parent / "web"
glyph = "data:image/png;base64," + base64.b64encode((web / "icons/glyph.png").read_bytes()).decode()
html = (web / "desk.html").read_text()
for old, new in {
    '<link rel="stylesheet" href="desk.css">': f"<style>{(web / 'desk.css').read_text()}</style>",
    '<script src="desk.js"></script>': f"<script>{(here / 'data.js').read_text()}</script>\n<script>{(web / 'desk.js').read_text()}</script>",
    '<link rel="icon" href="icons/glyph.png">\n': "",
    '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icons/icon-512.png">\n<meta name="apple-mobile-web-app-title" content="MESO OS">\n': "",
    "icons/glyph.png": glyph,
    "<title>Studio MESO OS</title>": '<title>Studio MESO OS</title>\n<meta name="claude:search" content="Working demo of a design studio management dashboard with invented sample data. '
        'An owner overview with money, approvals and site photos, plus desks for today, tasks, sales pipeline, projects, design approvals, purchase orders, site logs, invoices and team leave. Orange sidebar, boards and forms; try it as different team members.">',
}.items():
    assert old in html, old
    html = html.replace(old, new)
Path(sys.argv[1]).write_text(html)
