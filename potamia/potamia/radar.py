"""Event radar: watch organiser and listing pages for upcoming fairs, add them as *suggested* events.

Sources live in radar_sources.yaml (url + sector). The radar fetches each page politely (robots.txt
respected, one request per source per run, identifying user agent), pulls out event names and dates
(with Claude when POTAMIA_ANTHROPIC_API_KEY is set, a simple date pattern otherwise), and stores
them with status 'suggested' and date_status 'unconfirmed'. A person confirms dates before an event
becomes a target. It never collects personal contact details from these pages.
"""
import json
import re
import urllib.robotparser
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

import httpx
from sqlalchemy import select

from . import models as m
from .config import settings
from .importers import parse_start_date

UA = "POTAMIA-event-radar/0.1 (+studio internal tool)"
SOURCES = Path(__file__).resolve().parent.parent / "radar_sources.yaml"


def load_sources() -> list[dict]:
    import yaml
    if not SOURCES.exists():
        return []
    return yaml.safe_load(SOURCES.read_text()) or []


def allowed(url: str) -> bool:
    u = urlparse(url)
    rp = urllib.robotparser.RobotFileParser()
    try:
        r = httpx.get(f"{u.scheme}://{u.netloc}/robots.txt", headers={"User-Agent": UA}, timeout=10)
        rp.parse(r.text.splitlines() if r.status_code == 200 else [])
    except httpx.HTTPError:
        return True
    return rp.can_fetch(UA, url)


def extract(text: str, sector: str) -> list[dict]:
    cfg = settings()
    if cfg.anthropic_api_key:
        import anthropic
        msg = anthropic.Anthropic(api_key=cfg.anthropic_api_key).messages.create(
            model=cfg.claude_model, max_tokens=2000,
            messages=[{"role": "user", "content":
                       "List trade fairs/exhibitions on this page as a JSON array of objects with keys name, city, "
                       "dates_text, starts_on (YYYY-MM-DD or null if not stated exactly). Do not guess dates. Page:\n\n"
                       + text[:40000]}])
        body = msg.content[0].text
        found = json.loads(body[body.find("["): body.rfind("]") + 1] or "[]")
    else:
        found = []
        for line in text.splitlines():
            if re.search(r"(expo|fair|exhibition|show|week|congress)", line, re.I) and parse_start_date(line):
                found.append({"name": line.strip()[:200], "dates_text": line.strip()[:120], "starts_on": None})
    for f in found:
        f["sector"] = sector
    return found


def scan(s, today: date) -> str:
    added = 0
    for src in load_sources():
        url = src["url"]
        if not allowed(url):
            continue
        try:
            r = httpx.get(url, headers={"User-Agent": UA}, timeout=20, follow_redirects=True)
        except httpx.HTTPError:
            continue
        text = re.sub(r"<[^>]+>", "\n", r.text)
        for ev in extract(text, src.get("sector", "")):
            start = date.fromisoformat(ev["starts_on"]) if ev.get("starts_on") else parse_start_date(ev.get("dates_text") or "")
            if start and start < today:
                continue
            name = ev["name"].strip()
            if s.scalar(select(m.Event).where(m.Event.name == name)):
                continue
            s.add(m.Event(name=name, city=ev.get("city"), starts_on=start, dates_text=ev.get("dates_text"),
                          sector=ev.get("sector"), url=url, status="suggested", date_status="unconfirmed", source=f"radar:{url}"))
            added += 1
    return f"{added} new events suggested"
