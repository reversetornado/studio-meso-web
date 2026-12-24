"""Build the one-file design preview of the people-first dashboard: python demo/build_studio.py out.html"""
import base64
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
glyph = base64.b64encode((here.parent / "web/icons/glyph.png").read_bytes()).decode()
Path(sys.argv[1]).write_text((here / "studio.html").read_text().replace("GLYPH", "data:image/png;base64," + glyph))
