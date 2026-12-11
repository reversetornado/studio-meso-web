"""Build the one JSON snapshot the portal screens draw from (GET /api/v1/portal).

Everything on the dashboard is computed here from the database, so the web app, the
phone app, the daily brief and the CLI all show the same numbers.
"""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select

from . import models as m
from .config import settings
from .recommend import suggestions


def _month_starts(start: date, end: date):
    d = date(start.year, start.month, 1)
    while d <= end:
        yield d
        d = date(d.year + (d.month == 12), d.month % 12 + 1, 1)


def build(s, today: date | None = None) -> dict:
    cfg = settings()
    today = today or date.today()
    p: dict = {"meta": {
        "as_of": today.isoformat(), "fy_label": cfg.fy_label, "fy_start": cfg.fy_start.isoformat(),
        "fy_end": cfg.fy_end.isoformat(), "target": cfg.revenue_target_inr, "baseline": cfg.revenue_baseline_inr,
        "coverage_goal": cfg.pipeline_coverage_goal, "call_days": cfg.call_days.split(","),
        "sample": bool(s.scalar(select(func.count()).select_from(m.Invoice).where(m.Invoice.source == "sample"))),
    }}

    # ---------- Goal: invoiced revenue against the 2x target ----------
    inv = s.scalars(select(m.Invoice).where(m.Invoice.issued_on.between(cfg.fy_start, cfg.fy_end))).all()
    by_month = Counter()
    for i in inv:
        by_month[i.issued_on.strftime("%Y-%m")] += i.amount_inr
    months = list(_month_starts(cfg.fy_start, cfg.fy_end))
    cum, rows = 0, []
    for k, ms in enumerate(months, 1):
        key = ms.strftime("%Y-%m")
        done = ms <= today
        cum += by_month.get(key, 0)
        rows.append({"month": key, "invoiced": by_month.get(key, 0) if done else None,
                     "cumulative": cum if done else None, "target_path": round(cfg.revenue_target_inr * k / len(months))})
    ytd = sum(i.amount_inr for i in inv if i.issued_on <= today)
    elapsed = [r for r in rows if r["invoiced"] is not None]
    last3 = [r["invoiced"] for r in elapsed[-3:]]
    months_left = len(rows) - len(elapsed)
    gap = max(cfg.revenue_target_inr - ytd, 0)
    opps = s.scalars(select(m.Opportunity)).all()
    open_opps = [o for o in opps if o.stage not in ("won", "lost")]
    weighted = sum(o.weighted for o in open_opps)
    collected = sum(i.paid_inr for i in inv)
    p["goal"] = {
        "invoiced_ytd": ytd, "collected_ytd": collected, "receivable": sum(i.amount_inr + i.gst_inr - i.paid_inr for i in inv),
        "months": rows, "months_left": months_left, "gap": gap,
        "run_rate_needed": round(gap / months_left) if months_left else 0,
        "run_rate_actual": round(sum(last3) / len(last3)) if last3 else 0,
        "projected_fy": ytd + (round(sum(last3) / len(last3)) if last3 else 0) * months_left,
        "pipeline_weighted": round(weighted), "pipeline_total": sum(o.value_inr for o in open_opps),
        "coverage": (weighted / gap) if gap else 99,
        "won_ytd": sum(o.value_inr for o in opps if o.stage == "won" and o.updated_at.date() >= cfg.fy_start),
    }

    # ---------- BD ----------
    companies = s.scalars(select(m.Company)).all()
    idx = {k: i for i, k in enumerate(m.SOP_KEYS)}
    reached = Counter()
    for c in companies:
        if c.sop_step in idx:
            for k in m.SOP_KEYS[: idx[c.sop_step] + 1]:
                reached[k] += 1
    funnel = [{"step": k, "label": lbl, "count": reached[k]} for k, lbl in m.SOP_STEPS]
    vert = defaultdict(lambda: Counter())
    vnames = {v.id: v for v in s.scalars(select(m.Vertical)).all()}
    for c in companies:
        v = vert[c.vertical_id]
        v["companies"] += 1
        v["not_contacted"] += c.sop_step in (None, "listed", "poc_found")
        v["with_poc"] += any(ct.email and not ct.is_generic for ct in c.contacts)
        v["interested"] += c.lead_status == "interested"
        v["declined"] += c.lead_status == "declined"
        v["approached"] += c.sop_step not in (None, "listed", "poc_found")
    verticals = sorted(({"name": vnames[k].name if k in vnames else "Unsorted",
                         "owner": vnames[k].owner.name if k in vnames and vnames[k].owner else None, **dict(v)}
                        for k, v in vert.items()), key=lambda x: -x["companies"])
    since = datetime.now(timezone.utc) - timedelta(weeks=8)
    acts = s.scalars(select(m.Activity).where(m.Activity.happened_at >= since)).all()
    weeks = defaultdict(Counter)
    for a in acts:
        wk = a.happened_at.date() - timedelta(days=a.happened_at.weekday())
        weeks[wk.isoformat()][a.kind] += 1
    activity_weeks = [{"week": w, **{k: weeks[w].get(k, 0) for k in ("call", "mail", "whatsapp", "meeting")}}
                      for w in sorted(weeks)]
    due = [c for c in companies if c.next_action_on and c.next_action_on <= today and c.lead_status != "declined"]
    deals = []
    for key, label, prob in m.DEAL_STAGES:
        os_ = [o for o in opps if o.stage == key]
        deals.append({"stage": key, "label": label, "count": len(os_), "value": sum(o.value_inr for o in os_),
                      "weighted": round(sum(o.weighted for o in os_))})
    p["bd"] = {
        "companies": len(companies), "funnel": funnel, "verticals": verticals, "activity_weeks": activity_weeks,
        "deals": deals, "followups_due": len(due),
        "call_list_today": sum(1 for c in companies if c.sop_step in ("campaign_sent", "interested", "profile_shared") and c.lead_status != "declined"),
        "interested": [{"company": c.name, "vertical": c.vertical.name if c.vertical else "", "step": c.sop_step,
                        "next_action": c.next_action, "next_on": c.next_action_on.isoformat() if c.next_action_on else None,
                        "owner": c.owner.name if c.owner else None}
                       for c in companies if c.lead_status == "interested"][:25],
        "open_deals": [{"title": o.title, "company": o.company.name, "stage": o.stage, "value": o.value_inr,
                        "owner": o.owner.name if o.owner else None,
                        "close": o.expected_close.isoformat() if o.expected_close else None} for o in open_opps],
    }

    # ---------- Design ----------
    projects = s.scalars(select(m.Project)).all()
    dels = s.scalars(select(m.Deliverable)).all()
    pname = {x.id: x for x in projects}
    waiting = sorted(({"project": pname[d.project_id].name, "deliverable": f"{d.title} v{d.version}",
                       "days_waiting": (today - d.sent_on).days,
                       "owner": pname[d.project_id].lead_designer.name if pname[d.project_id].lead_designer else None}
                      for d in dels if d.status == "sent" and d.sent_on), key=lambda a: -a["days_waiting"])
    active = [x for x in projects if x.stage != "handover"]
    p["design"] = {
        "stages": [{"stage": st, "count": sum(1 for x in active if x.stage == st)} for st in m.DESIGN_STAGES],
        "projects": [{"code": x.code, "name": x.name, "category": x.category, "stage": x.stage, "health": x.health,
                      "lead": x.lead_designer.name if x.lead_designer else None, "due": x.due_on.isoformat() if x.due_on else None,
                      "value": x.value_inr, "revisions": x.revisions,
                      "progress": round(100 * m.DESIGN_STAGES.index(x.stage) / (len(m.DESIGN_STAGES) - 1))}
                     for x in sorted(active, key=lambda x: x.due_on or date.max)],
        "approvals_waiting": waiting,
        "approved_30d": sum(1 for d in dels if d.status == "approved" and d.decided_on and (today - d.decided_on).days <= 30),
        "avg_revisions": round(sum(x.revisions for x in active) / len(active), 1) if active else 0,
        "by_category": dict(Counter(x.category for x in active)),
    }

    # ---------- Events ----------
    events = s.scalars(select(m.Event)).all()
    lead_counts = Counter(r for (r,) in s.execute(select(m.EventExhibitor.event_id)).all())
    upcoming = sorted((e for e in events if e.starts_on and e.starts_on >= today), key=lambda e: e.starts_on)
    p["events"] = {
        "upcoming": [{"name": e.name, "venue": e.venue, "city": e.city, "starts_on": e.starts_on.isoformat(),
                      "days_away": (e.starts_on - today).days, "status": e.status, "date_status": e.date_status,
                      "leads": lead_counts.get(e.id, 0), "history": e.meso_history, "sector": e.sector} for e in upcoming],
        "undated": [{"name": e.name, "venue": e.venue, "status": e.status, "history": e.meso_history, "sector": e.sector}
                    for e in events if not e.starts_on],
        "repeat_events_next_quarter": sum(1 for e in upcoming if e.meso_history and (e.starts_on - today).days <= 100),
    }

    # ---------- People and tasks ----------
    tasks = s.scalars(select(m.Task)).all()
    people = s.scalars(select(m.Person).where(m.Person.active)).all()
    p["people"] = []
    for x in people:
        mine = [t for t in tasks if t.assignee_id == x.id]
        open_ = [t for t in mine if t.status not in ("done", "cancelled")]
        p["people"].append({
            "name": x.name, "title": x.title, "team": x.team, "open": len(open_),
            "overdue": sum(1 for t in open_ if t.due_on and t.due_on < today),
            "done_week": sum(1 for t in mine if t.done_on and (today - t.done_on).days < 7),
            "blocked": sum(1 for t in open_ if t.status == "blocked"),
            "load": round(100 * len(open_) / 8),  # 8 open tasks ~ a full week; refine with estimates later
        })
    p["tasks"] = [{"title": t.title, "assignee": t.assignee.name if t.assignee else None, "area": t.area,
                   "status": t.status, "priority": t.priority, "due": t.due_on.isoformat() if t.due_on else None,
                   "overdue": bool(t.due_on and t.due_on < today and t.status not in ("done", "cancelled")),
                   "project": pname[t.project_id].name if t.project_id in pname else None, "blocked_reason": t.blocked_reason}
                  for t in sorted(tasks, key=lambda t: (t.status == "done", t.due_on or date.max, t.priority))]

    # ---------- Health scores (0-100) ----------
    g = p["goal"]
    pace = min(100, round(100 * (g["projected_fy"] / cfg.revenue_target_inr))) if cfg.revenue_target_inr else 0
    cover = min(100, round(100 * g["coverage"] / cfg.pipeline_coverage_goal))
    calls_last = activity_weeks[-1]["call"] if activity_weeks else 0
    bd_act = min(100, round(100 * calls_last / 60))  # 60 calls a week = 2 rounds of 30
    late = sum(1 for x in active if x.health == "red")
    design = max(0, 100 - 25 * late - 5 * len([a for a in waiting if a["days_waiting"] >= 5]))
    open_all = [t for t in tasks if t.status not in ("done", "cancelled")]
    ontime = round(100 * (1 - sum(1 for t in open_all if t.due_on and t.due_on < today) / max(len(open_all), 1)))
    status = lambda v: "ok" if v >= 75 else ("warn" if v >= 50 else "bad")
    p["health"] = [
        {"key": "revenue", "label": "Revenue pace", "score": pace, "status": status(pace),
         "why": "Projected FY invoicing at the recent monthly pace, as a share of the target"},
        {"key": "pipeline", "label": "Pipeline cover", "score": cover, "status": status(cover),
         "why": f"Weighted pipeline against {cfg.pipeline_coverage_goal:.0f}x the revenue still needed"},
        {"key": "bd", "label": "BD activity", "score": bd_act, "status": status(bd_act),
         "why": "Calls logged last week against 60 (two SOP calling rounds)"},
        {"key": "design", "label": "Design delivery", "score": design, "status": status(design),
         "why": "Starts at 100; minus 25 per late project and 5 per approval waiting 5+ days"},
        {"key": "tasks", "label": "Tasks on time", "score": ontime, "status": status(ontime),
         "why": "Open tasks that are not past their due date"},
    ]
    p["recommendations"] = suggestions(p, today)
    p["automations"] = AUTOMATIONS
    return p


AUTOMATIONS = [
    {"name": "Event radar", "when": "Every Monday 8:00", "does": "Checks the organiser sites in radar_sources.yaml and suggests upcoming fairs in MESO's verticals with dates and links.", "approval": "BD lead marks each one Target or Skip", "channel": "Portal + push"},
    {"name": "Exhibitor list builder", "when": "When an event is marked Target", "does": "Pulls the public exhibitor list into companies (SOP step 1), de-duplicated against existing leads.", "approval": "Reviewed before contacts are searched", "channel": "Portal"},
    {"name": "POC finder", "when": "After an exhibitor list is added", "does": "Flags generic emails and switchboard numbers so the team looks for a named person (SOP step 2).", "approval": "None (read only)", "channel": "Portal"},
    {"name": "Mail campaign batches", "when": "On approval", "does": "Sends the approved campaign in batches from the company Google Workspace account, logs every send and reply.", "approval": "Kajal approves template and list", "channel": "Gmail"},
    {"name": "Call lists", "when": "Monday and Thursday 9:00", "does": "Builds each person's call list, Indian participants first, with the script and last notes.", "approval": "None", "channel": "Portal + push"},
    {"name": "Follow-up chaser", "when": "Daily 10:00", "does": "Reminds the owner 1-2 days after a profile is shared and when a meeting follow-up is due.", "approval": "None", "channel": "Push + WhatsApp to staff"},
    {"name": "Profile share", "when": "On click", "does": "Sends the approved company profile as a WhatsApp Business template or mail.", "approval": "Kajal-approved template", "channel": "WhatsApp Business / Gmail"},
    {"name": "Daily brief", "when": "Every day 9:30", "does": "Each person gets their day: tasks, calls, approvals; Abhijeet and Kajal get the health scores and today's suggestions.", "approval": "None", "channel": "Push + email"},
    {"name": "Approval chaser", "when": "Daily", "does": "Flags client approvals waiting 5+ days and drafts a polite nudge.", "approval": "Designer sends", "channel": "Portal"},
    {"name": "Website leads", "when": "Instantly", "does": "Every enquiry from studiomeso.co.in becomes a lead with an owner and a next action.", "approval": "None", "channel": "Portal + WhatsApp alert"},
]
