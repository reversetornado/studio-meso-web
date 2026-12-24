"""HTTP API + the portal app. Run: potamia serve  (or uvicorn potamia.api:app).

/api/v1/portal            everything the dashboard shows, one call
/api/v1/<entity>          list / create / update for companies, contacts, opportunities, activities,
                          tasks, events, projects, deliverables, invoices, people, vendors,
                          purchase_orders, site_logs, snags, leaves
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

from fastapi import Body, Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import Boolean, Date, DateTime, Integer, inspect, select
from sqlalchemy.exc import IntegrityError

from . import auth, automations, importers, models as m, portal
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
SERVER_SET = {"id", "created_at", "updated_at", "source", "norm_name", "approved_by_id", "decided_by_id"}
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
            ch["status"] = "draft"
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


@app.get("/api/v1/me")
def me(u=Depends(auth.current_user)):
    return {"id": u.get("pid"), "name": u.get("name") or u["sub"], "roles": sorted(u.roles),
            "leader": bool(u.roles & LEADERS), "write": [e for e in ENTITIES if may_write(u, e)],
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
def create(entity: str, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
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
        return seen(u, entity, o)


@app.patch("/api/v1/{entity}/{oid}")
def update(entity: str, oid: int, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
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
        for k, v in changes.items():
            setattr(o, k, v)
        if entity == "companies" and "name" in changes:
            o.norm_name = importers.norm(o.name)
        s.flush()
        audit(s, u, "update", entity, oid, {"before": {k: str(v) for k, v in before.items()}, "after": data})
        return seen(u, entity, o)


@app.post("/api/v1/imports")
def upload(file: UploadFile = File(...), u=Depends(auth.require("gm", "bd", "finance"))):
    suffix = Path(file.filename).suffix.lower()
    if suffix not in (".xlsx", ".csv", ".pdf"):
        raise HTTPException(415, "Upload .xlsx, .csv or .pdf")
    with tempfile.TemporaryDirectory() as d:
        dest = Path(d) / Path(file.filename).name
        with dest.open("wb") as f:
            shutil.copyfileobj(file.file, f)
        with session() as s:
            return [str(r) for r in importers.import_path(s, str(dest))]


@app.post("/api/v1/automations/{job}")
def run_job(job: str, u=Depends(auth.require("gm"))):
    if job not in automations.JOBS:
        raise HTTPException(404)
    return {"job": job, "result": automations.run(job)}


@app.post("/api/v1/push/subscribe")
def push_subscribe(sub: dict = Body(...), u=Depends(auth.current_user)):
    with session() as s:
        if not s.scalar(select(m.PushSubscription).where(m.PushSubscription.endpoint == sub["endpoint"])):
            s.add(m.PushSubscription(person_id=u["pid"], endpoint=sub["endpoint"], keys=sub["keys"]))
    return {"ok": True, "vapid_public_key": settings().vapid_public_key}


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
