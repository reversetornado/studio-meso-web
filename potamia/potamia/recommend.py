"""Daily goal suggestions: plain rules over the portal numbers, ordered by impact on the 2x goal.

Each rule reads the portal snapshot (see portal.build) and may return one suggestion:
  {priority 1-3, area, title, why, action, owner}
Rules are deliberately simple and explainable; tune thresholds here, not in the UI.
"""
from datetime import date


def _cr(v):
    return f"₹{v / 1e7:.2f} cr" if v >= 1e7 else f"₹{v / 1e5:.1f} L"


def suggestions(p: dict, today: date) -> list[dict]:
    out = []
    g, bd, de, ev = p["goal"], p["bd"], p["design"], p["events"]
    add = lambda pr, area, title, why, action, owner="Abhijeet": out.append(
        dict(priority=pr, area=area, title=title, why=why, action=action, owner=owner))

    # 1. Revenue pace against the target
    if g["months_left"] > 0 and g["run_rate_needed"] > g["run_rate_actual"] * 1.15:
        add(1, "Goal", f"Bill {_cr(g['run_rate_needed'])} every month till March",
            f"We have billed {_cr(g['invoiced_ytd'])} so far and {_cr(g['gap'])} is still to come in {g['months_left']} months. "
            f"Lately we bill about {_cr(g['run_rate_actual'])} a month.",
            "Raise an invoice for every finished stage this week, and push clients for the approvals that let us bill.")

    # 2. Pipeline coverage: weighted pipeline should be ~3x what is still needed
    if g["gap"] > 0 and g["coverage"] < p["meta"]["coverage_goal"]:
        need = g["gap"] * p["meta"]["coverage_goal"] - g["pipeline_weighted"]
        add(1, "BD", f"We need more deals on the table",
            f"Open deals could bring about {_cr(g['pipeline_weighted'])}, but {_cr(g['gap'])} is still to come. "
            f"Since not every deal closes, we want about {p['meta']['coverage_goal']:.0f} times that in deals.",
            "Send 3 proposals this week to companies that already said they are interested.", "Sandeep")

    # 3. SOP: follow-ups are 'extremely crucial'
    if bd["followups_due"] > 0:
        add(1, "BD", f"Call back {bd['followups_due']} interested companies",
            "They showed interest or got our profile, and the call back date has passed.",
            "Call them today and note what they said.", "Sandeep")

    # 4. Calling rhythm: Monday and Thursday
    if today.strftime("%a").lower()[:3] in p["meta"]["call_days"]:
        add(2, "BD", "Calling day: round of calls on today's list",
            "The SOP sets calling twice a week, Monday and Thursday.",
            f"{bd['call_list_today']} leads are queued for today, Indian participants first.", "BD team")

    # 5. Untouched verticals with reachable contacts
    cold = sorted((v for v in bd["verticals"] if v["not_contacted"] >= 20 and v["with_poc"] >= 10),
                  key=lambda v: -v["with_poc"])
    if cold:
        v = cold[0]
        add(2, "BD", f"Start reaching out to {v['name']}",
            f"{v['not_contacted']} companies here have not heard from us yet, and we have a real contact person for {v['with_poc']}.",
            "Write the mail, get Kajal's OK, then send it to the first 25.",
            v.get("owner") or "Unassigned: pick an owner")

    # 6. Events inside 90 days with no exhibitor outreach
    for e in ev["upcoming"][:5]:
        if e["days_away"] <= 90 and e["leads"] == 0:
            add(2, "Events", f"{e['name']} is in {e['days_away']} days",
                "We have not contacted any of its exhibitors yet. Companies book stand designers 6 to 10 weeks before.",
                "Make the exhibitor list and find contact people this week.", "BD team")
            break

    # 7. Design approvals waiting on clients
    slow = [a for a in de["approvals_waiting"] if a["days_waiting"] >= 5]
    if slow:
        a = slow[0]
        add(2, "Design", f"{len(slow)} client(s) have not replied on designs for 5+ days",
            f"Longest wait: {a['project']}, {a['days_waiting']} days. We can't bill the next stage until they say yes.",
            "Call the client today and fix a date for their decision.", a.get("owner") or "Project lead")

    # 8. Projects at risk
    risky = [x for x in de["projects"] if x["health"] == "red"]
    if risky:
        add(1, "Design", f"{len(risky)} project(s) running late",
            ", ".join(x["name"] for x in risky[:3]) + " is past its due date.",
            "Sit with the team today, re-plan, and add a person if needed.")

    # 9. Overloaded people
    heavy = [x for x in p["people"] if x["load"] >= 120]
    if heavy:
        add(3, "People", f"{', '.join(x['name'].split()[0] for x in heavy)} {'is' if len(heavy) == 1 else 'are'} over capacity",
            "They have more work than fits in a week.", "Reassign or reschedule two tasks.")

    # 10. Repeat clients: the cheapest revenue
    rc = ev.get("repeat_events_next_quarter", 0)
    if rc:
        add(2, "BD", f"Ask past clients to book us again for {rc} fairs",
            "We built stands at these fairs before. Old clients say yes much faster than new ones.",
            "Send each one a short note with last year's photos.", "Kajal")

    out.sort(key=lambda r: r["priority"])
    return out
