"""Scheduled jobs. Run inside the server (APScheduler) or one at a time from the terminal: potamia run <job>.

Every job is safe to run twice, records an AutomationRun row, and only notifies the team.
Client-facing sends (mail batches, WhatsApp profile shares) are queued for Kajal's approval, never sent here.
"""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select

from . import models as m
from . import portal
from .config import settings
from .db import session
from .notify import notify


def _today():
    return datetime.now(ZoneInfo(settings().timezone)).date()


def _people(s, role=None):
    ps = s.scalars(select(m.Person).where(m.Person.active.is_(True))).all()
    return [p for p in ps if role is None or role in (p.roles or [])]


def daily_brief(s, today: date):
    """09:30: each person gets their tasks for today; leadership gets the goal + top 3 recommendations."""
    p = portal.build(s, today)
    recs = p["recommendations"][:3]
    g = p["goal"]
    lead_body = (f"Invoiced {g['invoiced_ytd'] / 1e7:.2f} cr of {settings().revenue_target_inr / 1e7:.0f} cr. "
                 f"Pipeline cover {g['coverage']:.1f}x.\n" + "\n".join(f"- {r['title']}: {r['action']}" for r in recs))
    n = 0
    for person in _people(s):
        mine = [t for t in p["tasks"] if t["assignee"] == person.name and t["status"] != "done"
                and t["due"] and t["due"] <= today.isoformat()]
        body = "\n".join(f"- {t['title']}" + (" (late)" if t["overdue"] else "") for t in mine) or "No tasks due."
        if {"founder", "gm"} & set(person.roles or []):
            body = lead_body + "\n\nYour tasks:\n" + body
        notify(s, person, f"Your day, {today:%a %d %b}", body, link="/desk.html#today", whatsapp_template="daily_brief")
        n += 1
    return f"brief sent to {n} people"


def call_lists(s, today: date):
    """Mon/Thu (SOP step 4/5): calling list for BD, Indian participants first, real POCs before generic numbers."""
    if today.strftime("%a").lower()[:3] not in settings().call_days:
        return "not a calling day"
    cs = s.scalars(select(m.Company).where(m.Company.sop_step.in_(("campaign_sent", "interested", "profile_shared")),
                                         m.Company.lead_status != "declined", m.Company.do_not_contact.is_(False))).all()
    named = lambda c: any(not k.is_generic and not k.opted_out for k in c.contacts)
    calls = sorted(cs, key=lambda c: (c.country != "IN", not named(c), c.next_action_on or date.max))
    for person in _people(s, "bd"):
        notify(s, person, f"Calling round: {len(calls)} companies",
               "\n".join(f"- {c.name} ({c.vertical.name if c.vertical else ''})" for c in calls[:25]), link="/desk.html#sales-companies")
    return f"{len(calls)} calls listed"


def followup_chaser(s, today: date):
    """SOP step 7 and 9 are 'extremely crucial': anything past its next-action date goes to the owner."""
    late = s.scalars(select(m.Company).where(m.Company.next_action_on < today, m.Company.lead_status == "interested")).all()
    by_owner = {}
    for c in late:
        if c.owner:
            by_owner.setdefault(c.owner, []).append(c)
    for owner, cs in by_owner.items():
        notify(s, owner, f"{len(cs)} follow-ups overdue", "\n".join(f"- {c.name}: {c.next_action}" for c in cs), link="/desk.html#sales-companies")
    return f"{len(late)} overdue follow-ups"


def approval_chaser(s, today: date):
    """Client approvals waiting 5+ days: remind the lead designer and the GM."""
    waiting = s.scalars(select(m.Deliverable).where(m.Deliverable.status == "sent",
                                                    m.Deliverable.sent_on <= today - timedelta(days=5))).all()
    gms = _people(s, "gm")
    for d in waiting:
        pr = s.get(m.Project, d.project_id)
        for person in {pr.lead_designer, *gms} - {None}:
            notify(s, person, f"Approval pending: {pr.name}", f"{d.title} v{d.version} sent {d.sent_on:%d %b}, no decision yet.",
                   link="/desk.html#design")
    return f"{len(waiting)} approvals waiting"


def event_radar(s, today: date):
    from .radar import scan
    return scan(s, today)


JOBS = {"daily_brief": daily_brief, "call_lists": call_lists, "followup_chaser": followup_chaser,
        "approval_chaser": approval_chaser, "event_radar": event_radar}


def run(job: str, today: date | None = None) -> str:
    with session() as s:
        run = m.AutomationRun(job=job)
        s.add(run)
        try:
            run.summary = JOBS[job](s, today or _today())
        except Exception as e:
            run.ok, run.summary = False, f"{type(e).__name__}: {e}"
            raise
        return run.summary


def start_scheduler():
    from apscheduler.schedulers.background import BackgroundScheduler
    cfg = settings()
    hh, mm = map(int, cfg.daily_brief_time.split(":"))
    sch = BackgroundScheduler(timezone=cfg.timezone)
    sch.add_job(run, "cron", args=["daily_brief"], day_of_week="mon-sat", hour=hh, minute=mm, id="daily_brief")
    sch.add_job(run, "cron", args=["call_lists"], day_of_week=cfg.call_days, hour=9, id="call_lists")
    sch.add_job(run, "cron", args=["followup_chaser"], day_of_week="mon-sat", hour=10, id="followup_chaser")
    sch.add_job(run, "cron", args=["approval_chaser"], day_of_week="mon-fri", hour=16, id="approval_chaser")
    sch.add_job(run, "cron", args=["event_radar"], day_of_week="mon", hour=8, id="event_radar")
    sch.start()
    return sch
