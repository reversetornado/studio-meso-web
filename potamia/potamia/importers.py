"""Turn the studio's Excel sheets and PDFs into POTAMIA records.

Every importer is idempotent: running the same file twice creates nothing new.
Each one returns a report you can print. Nothing is deleted or silently merged.
"""
import hashlib
import re
import shutil
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

import openpyxl
from sqlalchemy import select

from . import models as m
from .config import settings

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE = re.compile(r"(?:\+?\d[\d\s-]{7,}\d)")
GENERIC = re.compile(r"^(info|contact|care|support|sales|hello|admin|office|enquir\w*|customer\w*)@", re.I)
SECTION_ROWS = re.compile(r"^(established|emerging|vertical integrators|public|private|banks?|developers|"
                          r"already doing.*|single speciality.*|senior living|impact)$", re.I)


@dataclass
class Report:
    file: str
    created: dict = field(default_factory=dict)
    skipped: dict = field(default_factory=dict)
    notes: list = field(default_factory=list)

    def add(self, kind, n=1, skipped=False):
        d = self.skipped if skipped else self.created
        d[kind] = d.get(kind, 0) + n

    def __str__(self):
        c = ", ".join(f"{v} {k}" for k, v in self.created.items()) or "nothing new"
        s = ", ".join(f"{v} {k}" for k, v in self.skipped.items())
        out = f"{self.file}: created {c}" + (f"; already there: {s}" if s else "")
        return out + "".join(f"\n  - {n}" for n in self.notes)


def norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (name or "").lower())


def txt(v) -> str:
    return "" if v is None else str(v).strip()


def lead_status_from_remarks(remarks: str) -> tuple[str, str | None]:
    """Read free-text remarks the team typed and map them to (lead_status, sop_step)."""
    r = re.sub(r"not interested", "NI", remarks or "", flags=re.I)
    if re.search(r"meeting", r, re.I):
        return "interested", "meeting"
    if re.search(r"in conversation|replied|asked to (send|mail|share|connect)|please share|share detail|interested|call back|visit", r, re.I):
        return "interested", "interested"
    if re.search(r"\bNI\b", r):
        return "declined", "called_r1"
    if re.search(r"profile|brochure", r, re.I) and re.search(r"sent|shared|whatsapp", r, re.I):
        return "open", "profile_shared"
    if re.search(r"mail sent|sent|whatsapp|pitch", r, re.I):
        return "open", "campaign_sent"
    if remarks.strip(" |"):
        return "open", "called_r1"
    return "open", None


def _header_row(rows):
    """Find the header row: the first row that names a company/brand/bank column."""
    for i, r in enumerate(rows[:6]):
        cells = [txt(c).lower() for c in r]
        if any(re.search(r"company|brand|bank name|developers|name of company", c) for c in cells):
            return i, cells
    return 0, [txt(c).lower() for c in rows[0]]


def _cols(header, *patterns):
    return [i for i, h in enumerate(header) if any(re.search(p, h) for p in patterns)]


SHEET_ALIASES = {"Mangesh": "Packaging"}  # extend when a sheet is named after its researcher


def import_contacts_xlsx(s, path: str) -> Report:
    """Collated contact list: one sheet per vertical, named '<Vertical>_<Researcher>'."""
    rep = Report(Path(path).name)
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = [r for r in ws.iter_rows(values_only=True) if any(c not in (None, "") for c in r)]
        if not rows:
            continue
        hi, header = _header_row(rows)
        name_cols = _cols(header, r"company|brand|bank name|developers|name of company")
        if not name_cols or re.search(r"exhibition|event", ws.title, re.I):
            rep.notes.append(f"sheet '{ws.title}' skipped (no company column, or it is an events list)")
            continue
        vname, _, researcher = ws.title.partition("_")
        if vname.strip() in SHEET_ALIASES:  # sheets named after a person, not a vertical
            vname, researcher = SHEET_ALIASES[vname.strip()], vname
        vertical = s.scalar(select(m.Vertical).where(m.Vertical.name == vname.strip()))
        if not vertical:
            vertical = m.Vertical(name=vname.strip(), source=f"{rep.file}#{ws.title}")
            s.add(vertical); s.flush(); rep.add("verticals")
        cc = name_cols[0]
        contact_cols = _cols(header, r"contact person|^contact$|owner|^name$|directors|contact person-")
        email_cols = _cols(header, r"mail|email")
        phone_cols = _cols(header, r"contact|phone|mobile|main no")
        remark_cols = [i for i, h in enumerate(header) if re.search(r"remark|comment|status|calling|\d{1,2}[-/]\d{1,2}|jan|feb|mar|kajal", h)]
        current = None
        for ri, r in enumerate(rows[hi + 1:], start=hi + 2):
            r = list(r) + [None] * 40
            name = txt(r[cc]).split("\n")[0].strip()
            blob = " ".join(txt(r[i]) for i in set(email_cols + contact_cols + phone_cols))
            if name and not SECTION_ROWS.match(name) and len(name) < 120:
                key = norm(name)
                company = s.scalar(select(m.Company).where(m.Company.norm_name == key, m.Company.vertical_id == vertical.id))
                if company:
                    rep.add("companies", skipped=True)
                else:
                    remarks = " | ".join(txt(r[i]) for i in remark_cols if txt(r[i]))
                    status, step = lead_status_from_remarks(remarks)
                    company = m.Company(name=name, norm_name=key, vertical=vertical, notes=remarks or None,
                                        lead_status=status, sop_step=step or "listed",
                                        source=f"{rep.file}#{ws.title}!row{ri}")
                    s.add(company); s.flush(); rep.add("companies")
                current = company
            elif current is None or not blob.strip():
                continue
            # contacts on this row (a row with no company name adds a contact to the company above)
            emails = EMAIL.findall(blob)
            phones = [p.strip() for p in PHONE.findall(" ".join(txt(r[i]) for i in phone_cols))]
            person = " ".join(txt(r[i]).split("\n")[0] for i in contact_cols if txt(r[i]))[:200] or None
            if not (emails or phones or person):
                continue
            email = emails[0] if emails else None
            exists = any((c.email and c.email == email) or (c.name and c.name == person) for c in current.contacts)
            if exists:
                rep.add("contacts", skipped=True)
                continue
            s.add(m.Contact(company=current, name=person, email=email, phone=phones[0] if phones else None,
                            is_generic=bool(email and GENERIC.match(email)), source=f"{rep.file}#{ws.title}!row{ri}"))
            rep.add("contacts")
            if current.sop_step == "listed" and email and not GENERIC.match(email):
                current.sop_step = "poc_found"
    return rep


MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def parse_start_date(text: str) -> date | None:
    """'August 7th- 9th, 2026' -> 2026-08-07. Returns None when not clear (never guesses)."""
    t = (text or "").lower()
    year = re.search(r"(20\d\d)", t)
    mon = re.search(r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*", t)
    day = re.search(r"(?<!\d)(\d{1,2})(?:st|nd|rd|th)?(?!\d)", t)
    if not (year and mon and day) or "tentative" in t or "announced" in t:
        return None
    try:
        return date(int(year.group(1)), MONTHS[mon.group(1)], int(day.group(1)))
    except ValueError:
        return None


def import_events_xlsx(s, path: str, sheet: str | None = None) -> Report:
    """Event lists: columns like 'Exhibition/ Pop up Name', 'Venue', 'Dates'."""
    rep = Report(Path(path).name)
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheets = [wb[sheet]] if sheet else [ws for ws in wb.worksheets if re.search(r"exhibition|event", ws.title, re.I)]
    for ws in sheets:
        rows = [r for r in ws.iter_rows(values_only=True) if any(c not in (None, "") for c in r)]
        header = [txt(c).lower() for c in rows[0]]
        nc = (_cols(header, r"exhibition|event|name") or [1])[0]
        vc = (_cols(header, r"venue|city|location") or [None])[0]
        dc = (_cols(header, r"date") or [None])[0]
        for ri, r in enumerate(rows[1:], start=2):
            name = txt(r[nc]).strip()
            if not name:
                continue
            dates = txt(r[dc]) if dc is not None else ""
            start = parse_start_date(dates)
            if s.scalar(select(m.Event).where(m.Event.name == name, m.Event.starts_on == start)):
                rep.add("events", skipped=True); continue
            s.add(m.Event(name=name, venue=txt(r[vc]) if vc is not None else None, dates_text=dates or None,
                          starts_on=start, date_status="unconfirmed", status="target",
                          source=f"{rep.file}#{ws.title}!row{ri}"))
            rep.add("events")
    return rep


def import_invoices(s, path: str) -> Report:
    """Invoice register (xlsx or csv) with columns: number, client, date, amount [, gst, paid, project]."""
    import csv
    rep = Report(Path(path).name)
    if path.lower().endswith(".csv"):
        rows = list(csv.reader(open(path, newline="", encoding="utf-8-sig")))
    else:
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).active
        rows = [list(r) for r in ws.iter_rows(values_only=True) if any(c not in (None, "") for c in r)]
    header = [txt(c).lower() for c in rows[0]]
    col = lambda *p: (_cols(header, *p) or [None])[0]
    cn, cc, cd, ca = col(r"invoice|number|no"), col(r"client|customer|party"), col(r"date"), col(r"amount|taxable|value")
    cg, cp = col(r"gst|tax"), col(r"paid|received")
    for ri, r in enumerate(rows[1:], start=2):
        if not txt(r[cn]):
            continue
        if s.scalar(select(m.Invoice).where(m.Invoice.number == txt(r[cn]))):
            rep.add("invoices", skipped=True); continue
        d = r[cd]
        d = d.date() if isinstance(d, datetime) else (d if isinstance(d, date) else datetime.strptime(txt(d)[:10], "%Y-%m-%d").date())
        money = lambda v: int(round(float(re.sub(r"[^\d.]", "", txt(v)) or 0)))
        s.add(m.Invoice(number=txt(r[cn]), client=txt(r[cc]), issued_on=d, amount_inr=money(r[ca]),
                        gst_inr=money(r[cg]) if cg is not None and cg != ca else 0,
                        paid_inr=money(r[cp]) if cp is not None else 0, source=f"{rep.file}!row{ri}"))
        rep.add("invoices")
    return rep


DOC_KINDS = [(r"GST REG|Registration Certificate", "gst"), (r"UDYAM", "udyam"), (r"Net Worth|Chartered Accountant", "ca_certificate"),
             (r"Annexure", "tender"), (r"Agreement|Purchase Order", "contract"), (r"Curriculum|CV", "cv")]


def import_pdf(s, path: str, kind: str | None = None) -> Report:
    """Keep the original file, extract its text for search, classify it."""
    import pdfplumber
    rep = Report(Path(path).name)
    data = Path(path).read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    if s.scalar(select(m.Document).where(m.Document.sha256 == sha)):
        rep.add("documents", skipped=True)
        return rep
    store = Path(settings().files_dir) / sha[:2] / f"{sha}{Path(path).suffix.lower()}"
    store.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, store)
    text, pages = "", 0
    try:
        with pdfplumber.open(path) as pdf:
            pages = len(pdf.pages)
            text = "\n".join((p.extract_text() or "") for p in pdf.pages[:60])
    except Exception as e:  # scanned or damaged PDFs still get stored
        rep.notes.append(f"text not extracted: {e}")
    if not text.strip():
        rep.notes.append("no text layer (scanned image) - stored, but OCR is needed to search it")
    if not kind:
        kind = next((k for pat, k in DOC_KINDS if re.search(pat, text, re.I)), "other")
    s.add(m.Document(filename=Path(path).name, path=str(store), sha256=sha, kind=kind, text=text or None,
                     pages=pages, source=f"file:{Path(path).name}"))
    rep.add("documents")
    return rep


def import_path(s, path: str) -> list[Report]:
    """Pick the right importer by file type and content. Folders are walked."""
    p = Path(path)
    if p.is_dir():
        return [r for f in sorted(p.rglob("*")) if f.is_file() for r in import_path(s, str(f))]
    suffix = p.suffix.lower()
    if suffix == ".pdf":
        return [import_pdf(s, str(p))]
    if suffix in (".xlsx", ".xlsm"):
        name = p.name.lower()
        if "invoice" in name or "sales" in name:
            return [import_invoices(s, str(p))]
        reports = [import_contacts_xlsx(s, str(p))]
        wb = openpyxl.load_workbook(str(p), read_only=True)
        if any(re.search(r"exhibition|event", t, re.I) for t in wb.sheetnames):
            reports.append(import_events_xlsx(s, str(p)))
        return reports
    if suffix == ".csv" and "invoice" in p.name.lower():
        return [import_invoices(s, str(p))]
    return [Report(p.name, notes=["skipped: unknown file type"])]
