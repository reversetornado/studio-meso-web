"""HTTP API + the portal app. Run: potamia serve  (or uvicorn potamia.api:app).

/api/v1/portal            everything the dashboard shows, one call
/api/v1/<entity>          list / create / update for companies, contacts, opportunities, activities,
                          tasks, events, projects, deliverables, invoices, people, vendors,
                          purchase_orders, site_logs, snags, leaves
/api/v1/files, /links     photos, PDFs and links on any item
/api/v1/notifications     the signed-in person's alerts
/api/v1/me                who is signed in and what they may change
/api/v1/imports           upload an .xlsx/.csv/.pdf; same importers as `potamia import`
/api/v1/hooks/website-lead  signed webhook from the studiomeso.co.in Cloudflare Worker
/api/v1/automations/<job> run a job now
Docs at /docs (OpenAPI).
"""
import hashlib
import hmac
import shutil
import tempfile
from datetime import date, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import BackgroundTasks, Body, Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import Boolean, Date, DateTime, Integer, delete, inspect, select, update as update_
from sqlalchemy.exc import IntegrityError

from . import alerts, auth, automations, files, importers, models as m, portal
from .config import settings
from .db import init_db, session

WEB = Path(__file__).resolve().parent.parent / "web"
from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(_app):
    cfg = settings()
    if cfg.google_client_id and cfg.jwt_secret in ("", "change-me"):
        raise RuntimeError("Set POTAMIA_JWT_SECRET to a long random value before turning sign-in on")
    init_db()
    yield


app = FastAPI(title="POTAMIA", version="0.1.0", lifespan=lifespan,
              description="Studio MESO operating system: BD, design, events, goal.")

ENTITIES = {
    "companies": (m.Company, ("bd",)), "contacts": (m.Contact, ("bd",)), "opportunities": (m.Opportunity, ("bd", "gm")),
    "activities": (m.Activity, ()), "tasks": (m.Task, ()), "events": (m.Event, ("bd",)),
    "projects": (m.Project, ("designer", "gm")), "deliverables": (m.Deliverable, ("designer",)),
    "invoices": (m.Invoice, ("finance",)), "people": (m.Person, ("gm",)),
    "vendors": (m.Vendor, ("finance",)), "purchase_orders": (m.PurchaseOrder, ()),
    "site_logs": (m.SiteLog, ()), "snags": (m.Snag, ()), "leaves": (m.Leave, ()),
}
LEADERS = {"gm", "founder", "admin"}  # can edit everything and are the only ones who approve
SENSITIVE = {"invoices": ("finance", "gm", "founder")}
CHOICES = {
    "tasks": {"status": m.TASK_STATUSES, "area": ["bd", "design", "ops"], "priority": [1, 2, 3]},
    "opportunities": {"stage": [k for k, _, _ in m.DEAL_STAGES]},
    "companies": {"lead_status": ["open", "interested", "declined", "client"], "sop_step": m.SOP_KEYS},
    "projects": {"stage": m.DESIGN_STAGES, "health": ["green", "amber", "red"]},
    "deliverables": {"status": ["draft", "sent", "approved", "changes"]},
    "activities": {"kind": ["call", "mail", "whatsapp", "meeting", "note"]},
    "purchase_orders": {"status": ["draft", "approved", "ordered", "received", "cancelled"]},
    "snags": {"status": ["open", "fixed"]},
    "leaves": {"status": ["pending", "approved", "declined"], "kind": ["casual", "sick", "earned", "unpaid"]},
}
ROLES = {"founder", "gm", "approver", "bd", "bd_support", "designer", "finance", "admin"}
# Set by the server only; ignored when a client sends them.
SERVER_SET = {"id", "created_at", "updated_at", "source", "norm_name", "approved_by_id", "requested_by_id", "decided_by_id"}
PO_NEXT = {"draft": {"approved", "cancelled"}, "approved": {"ordered", "cancelled", "draft"},
           "ordered": {"received", "cancelled"}, "received": set(), "cancelled": {"draft"}}


@app.exception_handler(IntegrityError)
async def integrity(_req, _exc):
    return JSONResponse({"detail": "Not saved: this number or name already exists, or a linked item is missing"}, 409)


def may_write(u, entity) -> bool:
    roles = ENTITIES[entity][1]
    return not roles or bool(u.roles & (LEADERS | set(roles)))


def need_write(u, entity):
    if not may_write(u, entity):
        raise HTTPException(403, "Your role cannot change this")


def row(obj) -> dict:
    return {c.key: (v.isoformat() if hasattr(v, "isoformat") else v)
            for c in inspect(obj).mapper.column_attrs for v in [getattr(obj, c.key)]}


def seen(u, entity, o) -> dict:
    """A row as this person may see it: project value is for leadership, finance and BD."""
    r = row(o)
    if entity == "projects" and not u.roles & (LEADERS | {"finance", "bd"}):
        r.pop("value_inr")
    return r


def audit(s, user, action, entity, eid, detail=None):
    s.add(m.AuditEvent(actor=user.get("sub", "?"), action=action, entity=entity, entity_id=str(eid), detail=detail))


def coerce(entity: str, model, data: dict, creating: bool = False) -> dict:
    """Keep known fields, check them, and turn date text into dates. Bad input gives a plain 422."""
    cols = {c.key: c.columns[0] for c in inspect(model).mapper.column_attrs}
    out = {}
    for k, v in data.items():
        if k not in cols or k in SERVER_SET:
            continue
        col, label = cols[k], k.removesuffix("_id").removesuffix("_inr").replace("_", " ")
        if isinstance(v, str):
            v = v.strip()
        if v is None or v == "":
            if not col.nullable:
                raise HTTPException(422, f"Fill in: {label}")
            out[k] = None
            continue
        try:
            if isinstance(col.type, Date):
                v = date.fromisoformat(v)
            elif isinstance(col.type, DateTime):
                v = datetime.fromisoformat(v)
            elif isinstance(col.type, Boolean):
                if not isinstance(v, bool):
                    raise ValueError
            elif isinstance(col.type, Integer):
                if isinstance(v, bool) or int(v) != v or not 0 <= v < 2**31:
                    raise ValueError
                v = int(v)
        except (TypeError, ValueError):
            raise HTTPException(422, f"Check this value: {label}")
        size = getattr(col.type, "length", None)
        if size and (not isinstance(v, str) or len(v) > size):
            raise HTTPException(422, f"Too long (max {size} letters): {label}")
        allowed = CHOICES.get(entity, {}).get(k)
        if allowed and v not in allowed:
            raise HTTPException(422, f"Not a valid choice for {label}")
        out[k] = v
    if creating:
        for k, col in cols.items():
            if k not in SERVER_SET and not col.nullable and col.default is None and k not in out:
                raise HTTPException(422, f"Fill in: {k.removesuffix('_id').replace('_', ' ')}")
    return out


def rules(s, u, entity: str, o, ch: dict) -> None:
    """Business rules for one save. `o` is the saved row, or None when creating. Edits `ch` in place."""
    leader, today = bool(u.roles & LEADERS), date.today()
    was = getattr(o, "status", None)
    now_ = ch.get("status", was)
    if entity == "opportunities" and ch.get("stage") == "lost" and not (ch.get("lost_reason") or (o and o.lost_reason)):
        raise HTTPException(422, "A lost deal needs a reason")
    if entity == "projects" and not u.roles & (LEADERS | {"finance", "bd"}):
        ch.pop("value_inr", None)
    if entity == "tasks" and "status" in ch and now_ != was:
        ch["done_on"] = today if now_ == "done" else None
    if entity == "snags" and "status" in ch and now_ != was:
        ch["fixed_on"] = today if now_ == "fixed" else None
    if entity == "deliverables" and "status" in ch and now_ != was:
        if now_ == "sent":
            ch.setdefault("sent_on", today)
        ch["decided_on"] = today if now_ in ("approved", "changes") else None
    if entity == "activities" and o is None and u.get("pid"):
        ch["person_id"] = u["pid"]
    if entity == "site_logs":
        if ch.get("progress", 0) > 100:
            raise HTTPException(422, "Progress is a percentage, 0 to 100")
        if o is None and u.get("pid"):
            ch["person_id"] = u["pid"]
    if entity == "people":
        if "roles" in ch and (not isinstance(ch["roles"], list) or not set(ch["roles"]) <= ROLES):
            raise HTTPException(422, "Unknown role")
        if "roles" in ch and "admin" in set(ch["roles"]) ^ set((o and o.roles) or []) and "admin" not in u.roles:
            raise HTTPException(403, "Only an admin can give or remove the admin role")
        if ch.get("email"):
            ch["email"] = ch["email"].lower()
    if entity == "companies" and o is None:
        same = s.scalar(select(m.Company).where(m.Company.norm_name == importers.norm(ch["name"]),
                                                m.Company.vertical_id == ch.get("vertical_id")))
        if same:
            raise HTTPException(409, f"{same.name} is already in the list")
    if entity == "purchase_orders":
        if o is None:
            ch["status"], ch["requested_by_id"] = "draft", u.get("pid")
        elif now_ != was:
            if now_ not in PO_NEXT[was]:
                raise HTTPException(422, "A purchase order goes draft, approved, ordered, received")
            if now_ == "approved":
                if not leader:
                    raise HTTPException(403, "Only the founder or GM can approve a purchase order")
                ch["approved_by_id"] = u.get("pid")
            if now_ == "draft":
                ch["approved_by_id"] = None
            if now_ in ("ordered", "received"):
                ch[f"{now_}_on"] = today
        if o is not None and was != "draft" and any(
                k in ch and ch[k] != getattr(o, k) for k in ("amount_inr", "gst_inr", "vendor_id", "items", "number")):
            raise HTTPException(422, "Already approved. Move it back to draft to change it")
    if entity == "leaves":
        if not leader:
            if o is not None and (o.person_id != u.get("pid") or was != "pending"):
                raise HTTPException(403, "Only the founder or GM can change this")
            ch["person_id"] = u.get("pid")
            if ch.get("status", "pending") != "pending":
                raise HTTPException(403, "Only the founder or GM can approve leave")
        if o is None:
            ch["status"] = "pending"
        elif now_ != was:
            ch["decided_by_id"] = u.get("pid") if now_ != "pending" else None
        start, end = ch.get("starts_on") or o.starts_on, ch.get("ends_on") or o.ends_on
        if end < start:
            raise HTTPException(422, "The last day is before the first day")


@app.get("/api/v1/auth/config")
def auth_config():
    cfg = settings()
    return {"google_client_id": cfg.google_client_id, "domain": cfg.allowed_email_domain, "vapid_public_key": cfg.vapid_public_key}


@app.post("/api/v1/auth/google")
def login(body: dict = Body(...)):
    return {"token": auth.issue(auth.verify_google(body["id_token"]))}


@app.get("/api/v1/portal")
def get_portal(u=Depends(auth.current_user)):
    with session() as s:
        p = portal.build(s)
    if not ({"finance", "gm", "founder", "admin"} & u.roles):
        p["goal"] = {k: v for k, v in p["goal"].items() if k in ("months", "months_left")}  # money only for leadership
    return p


@app.get("/api/v1/recommendations")
def recs(u=Depends(auth.current_user)):
    with session() as s:
        return portal.build(s)["recommendations"]


# ---------- photos, PDFs and links ----------
HOLDERS = ("projects", "site_logs", "snags", "purchase_orders", "invoices", "deliverables", "tasks")


def may_see(u, entity) -> bool:
    return entity not in SENSITIVE or bool(u.roles & (LEADERS | set(SENSITIVE[entity])))


def attach(s, u, entity: str, entity_id: int, **fields) -> dict:
    o = s.get(ENTITIES[entity][0], entity_id)
    if not o:
        raise HTTPException(404, "The item this belongs to was not found")
    a = m.Attachment(entity=entity, entity_id=entity_id, project_id=o.id if entity == "projects" else o.project_id,
                     person_id=u.get("pid"), source=f"api:{u.get('sub')}", **fields)
    s.add(a)
    s.flush()
    audit(s, u, "attach", entity, entity_id, {"file": a.id, "name": a.name})
    return file_row(u, a)


def file_row(u, a) -> dict:
    r = row(a)
    r.pop("path"), r.pop("removed"), r.pop("source")
    return {**r, "mine": bool(u.roles & LEADERS) or (a.person_id is not None and a.person_id == u.get("pid"))}


def holder(u, entity):
    if entity not in HOLDERS:
        raise HTTPException(422, "Files cannot be added here")
    if not may_see(u, entity):
        raise HTTPException(403, "Your role cannot open this")


def one_file(s, u, fid: int):
    a = s.get(m.Attachment, fid)
    if not a or a.removed or not may_see(u, a.entity):
        raise HTTPException(404)
    return a


@app.get("/api/v1/files")
def file_list(entity: str | None = None, entity_id: int | None = None, project_id: int | None = None, kind: str | None = None,
              limit: int = 200, u=Depends(auth.current_user)):
    A = m.Attachment
    st = select(A).where(A.removed.is_(False), A.entity.in_([e for e in HOLDERS if may_see(u, e)]))
    for col, val in ((A.entity, entity), (A.entity_id, entity_id), (A.project_id, project_id), (A.kind, kind)):
        if val is not None:
            st = st.where(col == val)
    with session() as s:
        return [file_row(u, a) for a in s.scalars(st.order_by(A.id.desc()).limit(max(1, min(limit, 500))))]


@app.post("/api/v1/files", status_code=201)
def file_add(entity: str = Form(...), entity_id: int = Form(...), file: UploadFile = File(...), u=Depends(auth.current_user)):
    holder(u, entity)
    with session() as s:
        if not s.get(ENTITIES[entity][0], entity_id):
            raise HTTPException(404, "The item this belongs to was not found")
    saved = files.store(file.file.read(files.MAX_BYTES + 1), file.filename)
    with session() as s:
        return attach(s, u, entity, entity_id, **saved)


@app.post("/api/v1/links", status_code=201)
def link_add(d: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    entity, eid, name = d.get("entity"), d.get("entity_id"), d.get("name")
    holder(u, entity)
    if not isinstance(eid, int) or isinstance(eid, bool) or not (name is None or isinstance(name, str)):
        raise HTTPException(422, "Check this link")
    url = files.check_link(d.get("url"))
    with session() as s:
        return attach(s, u, entity, eid, kind="link", url=url, name=((name or "").strip() or files.link_name(url))[:200])


@app.get("/api/v1/files/{fid}/content")
def file_content(fid: int, thumb: bool = False, u=Depends(auth.current_user)):
    with session() as s:
        a = one_file(s, u, fid)
        if a.kind == "link":
            raise HTTPException(404)
        path, kind, name = files.folder() / a.path, a.kind, a.name
    if thumb and kind == "image":
        path = path.with_suffix(".thumb.jpg")
    if not path.exists():
        raise HTTPException(404, "This file is missing on the server")
    return FileResponse(path, media_type="image/jpeg" if kind == "image" else "application/pdf", filename=name,
                        headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox"})


@app.delete("/api/v1/files/{fid}")
def file_remove(fid: int, u=Depends(auth.current_user)):
    with session() as s:
        a = one_file(s, u, fid)
        if not file_row(u, a)["mine"]:
            raise HTTPException(403, "Only the person who added this, the founder or the GM can remove it")
        a.removed = True
        audit(s, u, "remove file", a.entity, a.entity_id, {"file": a.id, "name": a.name})
    return {"ok": True}


# ---------- alerts ----------
@app.get("/api/v1/notifications")
def alerts_list(u=Depends(auth.current_user)):
    N = m.Notification
    with session() as s:
        return [{"id": n.id, "title": n.title, "body": n.body, "link": n.link, "read": n.read, "at": n.created_at.isoformat()}
                for n in s.scalars(select(N).where(N.person_id == u.get("pid")).order_by(N.id.desc()).limit(40))]


@app.post("/api/v1/notifications/read")
def alerts_read(d: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    upto = d.get("upto")
    if not isinstance(upto, int):
        raise HTTPException(422, "Check this value: upto")
    N = m.Notification
    with session() as s:
        s.execute(update_(N).where(N.person_id == u.get("pid"), N.id <= upto).values(read=True))
    return {"ok": True}


@app.post("/api/v1/imports")
def upload(file: UploadFile = File(...), u=Depends(auth.require("gm", "founder", "bd", "finance"))):
    fname = Path(file.filename or "").name
    suffix = Path(fname).suffix.lower()
    if ("invoice" in fname.lower() or "sales" in fname.lower()) and not may_see(u, "invoices"):
        raise HTTPException(403, "Only accounts, the GM and the founder can load invoices")
    if suffix not in (".xlsx", ".csv", ".pdf"):
        raise HTTPException(415, "Upload .xlsx, .csv or .pdf")
    with tempfile.TemporaryDirectory() as d:
        dest = Path(d) / fname
        with dest.open("wb") as f:
            shutil.copyfileobj(file.file, f)
        with session() as s:
            try:
                return [str(r) for r in importers.import_path(s, str(dest))]
            except HTTPException:
                raise
            except Exception:
                s.rollback()
                raise HTTPException(422, "Could not read this file. Check that it is a normal Excel file with headings in the first row")


@app.get("/api/v1/me")
def me(u=Depends(auth.current_user)):
    return {"id": u.get("pid"), "name": u.get("name") or u["sub"], "roles": sorted(u.roles),
            "leader": bool(u.roles & LEADERS), "vapid": settings().vapid_public_key,
            "goal": {"target": settings().revenue_target_inr, "from": settings().fy_start, "to": settings().fy_end, "label": settings().fy_label}
            if u.roles & (LEADERS | {"finance"}) else None, "write": [e for e in ENTITIES if may_write(u, e)],
            "read": [e for e in ENTITIES if e not in SENSITIVE or u.roles & (LEADERS | set(SENSITIVE[e]))]}


@app.get("/api/v1/{entity}")
def list_(entity: str, q: str | None = None, limit: int = 200, offset: int = 0,
          company_id: int | None = None, project_id: int | None = None, u=Depends(auth.current_user)):
    model, _ = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    if entity in SENSITIVE and not (set(SENSITIVE[entity]) | {"admin"}) & u.roles:
        raise HTTPException(403)
    with session() as s:
        st = select(model)
        if q and hasattr(model, "name"):
            st = st.where(model.name.ilike(f"%{q}%"))
        for col, val in (("company_id", company_id), ("project_id", project_id)):
            if val is not None and hasattr(model, col):
                st = st.where(getattr(model, col) == val)
        if entity == "leaves" and not u.roles & LEADERS:  # leave reasons are private
            st = st.where(m.Leave.person_id == u.get("pid"))
        return [seen(u, entity, o) for o in s.scalars(st.order_by(model.id).offset(offset).limit(min(limit, 1000)))]


@app.post("/api/v1/{entity}", status_code=201)
def create(entity: str, later: BackgroundTasks, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    model, _ = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    need_write(u, entity)
    with session() as s:
        ch = coerce(entity, model, data, creating=entity != "leaves" or bool(u.roles & LEADERS))
        if entity == "leaves" and not (ch.get("starts_on") and ch.get("ends_on")):
            raise HTTPException(422, "Fill in the first and last day")
        rules(s, u, entity, None, ch)
        o = model(**ch, source=f"api:{u.get('sub')}")
        if entity == "companies":
            o.norm_name = importers.norm(o.name)
        s.add(o)
        s.flush()
        audit(s, u, "create", entity, o.id, data)
        later.add_task(alerts.after_save, entity, model, o.id, ch, True, u.get("pid"))
        return seen(u, entity, o)


@app.patch("/api/v1/{entity}/{oid}")
def update(entity: str, oid: int, later: BackgroundTasks, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    model, _ = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    need_write(u, entity)
    with session() as s:
        o = s.get(model, oid)
        if not o:
            raise HTTPException(404)
        changes = coerce(entity, model, data)
        rules(s, u, entity, o, changes)
        before = {k: getattr(o, k) for k in changes}
        fresh = {k: v for k, v in changes.items() if v != before[k]}
        for k, v in changes.items():
            setattr(o, k, v)
        if entity == "companies" and "name" in changes:
            o.norm_name = importers.norm(o.name)
        s.flush()
        later.add_task(alerts.after_save, entity, model, oid, fresh, False, u.get("pid"))
        audit(s, u, "update", entity, oid, {"before": {k: str(v) for k, v in before.items()}, "after": data})
        return seen(u, entity, o)


@app.post("/api/v1/automations/{job}")
def run_job(job: str, u=Depends(auth.require("gm"))):
    if job not in automations.JOBS:
        raise HTTPException(404)
    return {"job": job, "result": automations.run(job)}


PUSH_HOSTS = ("googleapis.com", "push.apple.com", "mozilla.com", "windows.com")  # Chrome, Safari, Firefox, Edge


@app.post("/api/v1/push/subscribe")
def push_subscribe(sub: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    """Turn on alerts for this phone. A phone belongs to whoever signed in on it last."""
    end, keys, P = sub.get("endpoint"), sub.get("keys"), m.PushSubscription
    host = (urlparse(end).hostname or "") if isinstance(end, str) else ""
    if not (isinstance(end, str) and end.startswith("https://") and len(end) <= 600 and any(host == h or host.endswith("." + h) for h in PUSH_HOSTS)
            and isinstance(keys, dict) and all(isinstance(keys.get(k), str) and len(keys[k]) < 200 for k in ("p256dh", "auth"))):
        raise HTTPException(422, "This phone or browser gave an alert address we do not recognise")
    if not u.get("pid"):
        raise HTTPException(403, "Sign in as a person first")
    with session() as s:
        s.execute(delete(P).where(P.endpoint == end))
        s.add(P(person_id=u["pid"], endpoint=end, keys={k: keys[k] for k in ("p256dh", "auth")}))
    return {"ok": True}


@app.post("/api/v1/push/unsubscribe")
def push_unsubscribe(sub: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    with session() as s:
        s.execute(delete(m.PushSubscription).where(m.PushSubscription.endpoint == str(sub.get("endpoint")), m.PushSubscription.person_id == u.get("pid")))
    return {"ok": True}


@app.post("/api/v1/push/test")
def push_test(u=Depends(auth.current_user)):
    with session() as s:
        p = s.get(m.Person, u.get("pid") or 0)
        if not p:
            raise HTTPException(403, "Sign in as a person first")
        n = alerts.notify(s, p, "Alerts are on", "You will hear about new tasks, approvals and problems on site.", link="/desk.html#today")
        return {"sent": "push" in n.channels}


@app.post("/api/v1/hooks/website-lead")
async def website_lead(request: Request, x_signature: str = Header(default="")):
    """The website Worker signs the raw body with HMAC-SHA256 using POTAMIA_JWT_SECRET."""
    raw = await request.body()
    good = hmac.new(settings().jwt_secret.encode(), raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(good, x_signature):
        raise HTTPException(401, "Bad signature")
    d = await request.json()
    with session() as s:
        name = d.get("company") or d.get("name") or "Website enquiry"
        c = s.scalar(select(m.Company).where(m.Company.norm_name == importers.norm(name), m.Company.vertical_id.is_(None)))
        if not c:
            c = m.Company(name=name, norm_name=importers.norm(name), sop_step="interested", lead_status="interested",
                          next_action="Call back website enquiry", next_action_on=date.today(), source="website")
            s.add(c)
            s.flush()
        if d.get("email") or d.get("phone"):
            s.add(m.Contact(company_id=c.id, name=d.get("name"), email=d.get("email"), phone=d.get("phone"), source="website"))
        s.add(m.Activity(kind="note", company_id=c.id, notes=d.get("message"), outcome="inbound", source="website"))
        return {"company_id": c.id}


@app.get("/healthz")
def health():
    with session() as s:
        s.execute(select(1))  # healthy means the database answers too
    return {"ok": True}


if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
