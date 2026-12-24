"""Alerts sent the moment something needs a person: a new task, an approval, a decision, a problem on site.

Runs after the save has finished, so a slow or broken phone alert never blocks or undoes the work.
"""
import logging

from . import models as m
from .db import session
from .notify import notify
from sqlalchemy import select

log = logging.getLogger("potamia.alerts")
DESK = "/desk.html"


def _leaders(s):
    return [p for p in s.scalars(select(m.Person).where(m.Person.active.is_(True))) if {"gm", "founder"} & set(p.roles or [])]


def build(s, entity: str, o, ch: dict, creating: bool, actor: int | None) -> list[tuple]:
    """(person, title, body, link) for everyone who should hear about this save."""
    name = lambda pid: (s.get(m.Person, pid).name if pid and s.get(m.Person, pid) else "Someone")
    project = s.get(m.Project, o.project_id) if getattr(o, "project_id", None) else None
    where = f" ({project.name})" if project else ""
    out = []
    if entity == "tasks" and ch.get("assignee_id") and o.status not in ("done", "cancelled"):
        out.append((s.get(m.Person, o.assignee_id), "New task for you", o.title + where, f"{DESK}#tasks"))
    if entity == "purchase_orders":
        if creating or ch.get("status") == "draft":
            vendor = s.get(m.Vendor, o.vendor_id)
            out += [(p, "Purchase to approve", f"{o.number}, {vendor.name}: Rs {o.amount_inr:,} before GST{where}", f"{DESK}#today") for p in _leaders(s)]
        elif ch.get("status") in ("approved", "cancelled") and o.requested_by_id:
            out.append((s.get(m.Person, o.requested_by_id), f"Purchase order {ch['status']}", f"{o.number}{where}", f"{DESK}#purchases"))
    if entity == "leaves":
        if creating:
            out += [(p, "Leave to approve", f"{name(o.person_id)}, {o.starts_on:%d %b} to {o.ends_on:%d %b}", f"{DESK}#today") for p in _leaders(s)]
        elif ch.get("status") in ("approved", "declined"):
            out.append((s.get(m.Person, o.person_id), f"Leave {ch['status']}", f"{o.starts_on:%d %b} to {o.ends_on:%d %b}", f"{DESK}#team-leave"))
    if entity == "site_logs" and ch.get("issues"):
        lead = project.lead_designer if project else None
        out += [(p, f"Problem on site: {project.name}", o.issues, f"{DESK}#projects-{project.id}") for p in {x.id: x for x in [*_leaders(s), *([lead] if lead else [])]}.values()]
    if entity == "snags" and ch.get("owner_id") and o.status == "open":
        out.append((s.get(m.Person, o.owner_id), "Snag for you to fix", o.title + where, f"{DESK}#site-snags"))
    return [x for x in out if x[0] and x[0].active and x[0].id != actor]


def after_save(entity: str, model, oid: int, ch: dict, creating: bool, actor: int | None):
    try:
        with session() as s:
            for person, title, body, link in build(s, entity, s.get(model, oid), ch, creating, actor):
                notify(s, person, title, body[:300], link=link)
    except Exception:
        log.exception("alert failed")
