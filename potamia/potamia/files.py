"""Photos, PDFs and links attached to a project, site log, snag, purchase order, invoice, design item or task.

Pictures are always redrawn before saving: that proves they are pictures, drops hidden data such as GPS
location, and keeps them small. Stored files are never changed or overwritten, so backups can copy them once.
"""
import io
import uuid
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException
from PIL import Image, ImageOps

from .config import settings

MAX_BYTES = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 60_000_000  # refuse pictures built to exhaust memory
FULL, THUMB = 2000, 480


def folder() -> Path:
    p = Path(settings().files_dir) / "attached"
    p.mkdir(parents=True, exist_ok=True)
    return p


def _jpeg(img, size: int, path: Path):
    img = img.copy()
    img.thumbnail((size, size))
    img.save(path, "JPEG", quality=82, optimize=True)


def store(data: bytes, filename: str) -> dict:
    """Save one upload. Returns kind, name, path and size for its row."""
    if not data:
        raise HTTPException(422, "This file is empty")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "This file is too big. The limit is 20 MB")
    name, key = (Path(filename or "file").name or "file")[:200], uuid.uuid4().hex
    if data[:5] == b"%PDF-":
        (folder() / f"{key}.pdf").write_bytes(data)
        return {"kind": "pdf", "name": name, "path": f"{key}.pdf", "size": len(data)}
    try:
        img = Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP", "GIF"))
        img = ImageOps.exif_transpose(img)
        if img.mode in ("RGBA", "LA", "P"):
            img = img.convert("RGBA")
            white = Image.new("RGB", img.size, "white")
            white.paste(img, mask=img.getchannel("A"))
            img = white
        img = img.convert("RGB")
    except Exception:
        raise HTTPException(415, "Only photos (JPG, PNG) and PDF files can be added")
    _jpeg(img, FULL, folder() / f"{key}.jpg")
    _jpeg(img, THUMB, folder() / f"{key}.thumb.jpg")
    return {"kind": "image", "name": name, "path": f"{key}.jpg", "size": (folder() / f"{key}.jpg").stat().st_size}


def check_link(url) -> str:
    url = url.strip() if isinstance(url, str) else ""
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname or "." not in u.hostname or u.username or len(url) > 1000 or any(c.isspace() for c in url):
        raise HTTPException(422, "Paste the full link, starting with https://")
    return url


def link_name(url: str) -> str:
    host, path = urlparse(url).hostname or "", urlparse(url).path
    for needle, label in (("canva.", "Canva design"), ("docs.google.com/spreadsheets", "Google Sheet"), ("docs.google.com/document", "Google Doc"),
                          ("docs.google.com/presentation", "Google Slides"), ("drive.google.com", "Google Drive"), ("figma.com", "Figma file")):
        if needle in host + path:
            return label
    return host.removeprefix("www.")
