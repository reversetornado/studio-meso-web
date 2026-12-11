"""HTTP API + the portal app. Run: potamia serve  (or uvicorn potamia.api:app).

/api/v1/portal            everything the dashboard shows, one call
/api/v1/<entity>          list / create / update for companies, contacts, opportunities, activities,
                          tasks, events, projects, deliverables, invoices, people
/api/v1/imports           upload an .xlsx/.csv/.pdf; same importers as `potamia import`
/api/v1/hooks/website-lead  signed webhook from the studiomeso.co.in Cloudflare Worker
/api/v1/automations/<job> run a job now
Docs at /docs (OpenAPI).
"""
import hashlib
import hmac
import shutil
import tempfile
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import Body, Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import Date, inspect, select

from . import auth, automations, importers, models as m, portal
from .config import settings
from .db import init_db, session

WEB = Path(__file__).resolve().parent.parent / "web"
from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(_app):
    init_db()
    yield


app = FastAPI(title="POTAMIA", version="0.1.0", lifespan=lifespan,
              description="Studio MESO operating system: BD, design, events, goal.")

ENTITIES = {
    "companies": (m.Company, ("bd",)), "contacts": (m.Contact, ("bd",)), "opportunities": (m.Opportunity, ("bd", "gm")),
    "activities": (m.Activity, ()), "tasks": (m.Task, ()), "events": (m.Event, ("bd",)),
    "projects": (m.Project, ("designer", "gm")), "deliverables": (m.Deliverable, ("designer",)),
    "invoices": (m.Invoice, ("finance",)), "people": (m.Person, ("gm",)),
}
SENSITIVE = {"invoices": ("finance", "gm", "founder")}


def row(obj) -> dict:
    return {c.key: (v.isoformat() if hasattr(v, "isoformat") else v)
            for c in inspect(obj).mapper.column_attrs for v in [getattr(obj, c.key)]}


def audit(s, user, action, entity, eid, detail=None):
    s.add(m.AuditEvent(actor=user.get("sub", "?"), action=action, entity=entity, entity_id=str(eid), detail=detail))


def coerce(model, data: dict) -> dict:
    cols = {c.key: c for c in inspect(model).mapper.column_attrs}
    out = {}
    for k, v in data.items():
        if k in cols and k not in ("id", "created_at", "updated_at"):
            col = cols[k].columns[0]
            out[k] = date.fromisoformat(v) if isinstance(col.type, Date) and isinstance(v, str) else v
    return out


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


@app.get("/api/v1/{entity}")
def list_(entity: str, q: str | None = None, limit: int = 200, offset: int = 0, u=Depends(auth.current_user)):
    model, _ = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    if entity in SENSITIVE and not (set(SENSITIVE[entity]) | {"admin"}) & u.roles:
        raise HTTPException(403)
    with session() as s:
        st = select(model)
        if q and hasattr(model, "name"):
            st = st.where(model.name.ilike(f"%{q}%"))
        return [row(o) for o in s.scalars(st.order_by(model.id).offset(offset).limit(min(limit, 1000)))]


@app.post("/api/v1/{entity}", status_code=201)
def create(entity: str, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    model, roles = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    auth.require(*roles)(u)
    with session() as s:
        o = model(**coerce(model, data), source=f"api:{u.get('sub')}")
        if entity == "companies":
            o.norm_name = importers.norm(o.name)
        s.add(o)
        s.flush()
        audit(s, u, "create", entity, o.id, data)
        return row(o)


@app.patch("/api/v1/{entity}/{oid}")
def update(entity: str, oid: int, data: dict[str, Any] = Body(...), u=Depends(auth.current_user)):
    model, roles = ENTITIES.get(entity) or (None, None)
    if not model:
        raise HTTPException(404)
    auth.require(*roles)(u)
    with session() as s:
        o = s.get(model, oid) or (_ for _ in ()).throw(HTTPException(404))
        changes = coerce(model, data)
        if entity == "opportunities" and changes.get("stage") == "lost" and not (changes.get("lost_reason") or o.lost_reason):
            raise HTTPException(422, "A lost deal needs a reason")
        before = {k: getattr(o, k) for k in changes}
        for k, v in changes.items():
            setattr(o, k, v)
        audit(s, u, "update", entity, oid, {"before": {k: str(v) for k, v in before.items()}, "after": data})
        return row(o)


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
    return {"ok": True}


if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
