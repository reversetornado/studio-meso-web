"""Daily goal suggestions: plain rules over the portal numbers, ordered by impact on the 2x goal.

Each rule reads the portal snapshot (see portal.build) and may return one suggestion:
  {priority 1-3, area, title, why, action, owner}
Rules are deliberately simple and explainable; tune thresholds here, not in the UI.
"""
from datetime import date


def _cr(v):
    return f"Rs {v / 1e7:.2f} cr" if v >= 1e7 else f"Rs {v / 1e5:.1f} L"


def suggestions(p: dict, today: date) -> list[dict]:
    out = []
    g, bd, de, ev = p["goal"], p["bd"], p["design"], p["events"]
    add = lambda pr, area, title, why, action, owner="Abhijeet": out.append(
        dict(priority=pr, area=area, title=title, why=why, action=action, owner=owner))

    # 1. Revenue pace against the target
    if g["months_left"] > 0 and g["run_rate_needed"] > g["run_rate_actual"] * 1.15:
        add(1, "Goal", f"Invoice {_cr(g['run_rate_needed'])} a month to reach the target",
            f"Invoiced {_cr(g['invoiced_ytd'])} so far; {_cr(g['gap'])} left in {g['months_left']} months. "
            f"Recent pace is {_cr(g['run_rate_actual'])} a month.",
            "Bill every completed milestone this week and chase approvals that unlock the next invoice.")

    # 2. Pipeline coverage: weighted pipeline should be ~3x what is still needed
    if g["gap"] > 0 and g["coverage"] < p["meta"]["coverage_goal"]:
        need = g["gap"] * p["meta"]["coverage_goal"] - g["pipeline_weighted"]
        add(1, "BD", f"Add {_cr(need)} of weighted pipeline",
            f"Weighted pipeline covers {g['coverage']:.1f}x of the revenue still needed; the goal is "
            f"{p['meta']['coverage_goal']:.0f}x because not every deal closes.",
            "Move interested leads to proposals: send 3 proposals this week from the 'Interested' list.", "Sandeep")

    # 3. SOP: follow-ups are 'extremely crucial'
    if bd["followups_due"] > 0:
        add(1, "BD", f"{bd['followups_due']} follow-up calls are due",
            "Leads that showed interest or got the profile have not been called back on time (SOP steps 7 and 9).",
            "Call them today, then log the outcome in the tracker.", "Sandeep")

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
        add(2, "BD", f"Start the {v['name']} campaign",
            f"{v['not_contacted']} companies not contacted yet, {v['with_poc']} with a named contact.",
            "Prepare the mail campaign for Kajal's approval and send the first batch of 25.",
            v.get("owner") or "Unassigned: pick an owner")

    # 6. Events inside 90 days with no exhibitor outreach
    for e in ev["upcoming"][:5]:
        if e["days_away"] <= 90 and e["leads"] == 0:
            add(2, "Events", f"{e['name']} is {e['days_away']} days away",
                "No exhibitors from this event are in the pipeline yet. Exhibitors book stand designers 6-10 weeks out.",
                "Compile the exhibitor list (SOP step 1) and find POCs this week.", "BD team")
            break

    # 7. Design approvals waiting on clients
    slow = [a for a in de["approvals_waiting"] if a["days_waiting"] >= 5]
    if slow:
        a = slow[0]
        add(2, "Design", f"{len(slow)} client approvals waiting 5+ days",
            f"Oldest: {a['project']} ({a['deliverable']}) for {a['days_waiting']} days. Approvals hold up the next invoice.",
            "Call the client contact today and agree a decision date.", a.get("owner") or "Project lead")

    # 8. Projects at risk
    risky = [x for x in de["projects"] if x["health"] == "red"]
    if risky:
        add(1, "Design", f"{len(risky)} project(s) at risk",
            ", ".join(x["name"] for x in risky[:3]) + " are behind their due dates.",
            "Re-plan with the team in today's stand-up; move one person if needed.")

    # 9. Overloaded people
    heavy = [x for x in p["people"] if x["load"] >= 120]
    if heavy:
        add(3, "People", f"{', '.join(x['name'].split()[0] for x in heavy)} {'is' if len(heavy) == 1 else 'are'} over capacity",
            "Open work is above 120% of a normal week.", "Reassign or reschedule two tasks.")

    # 10. Repeat clients: the cheapest revenue
    rc = ev.get("repeat_events_next_quarter", 0)
    if rc:
        add(2, "BD", f"Pitch past clients for {rc} fairs coming up",
            "MESO has built stands at these fairs before; existing clients convert far faster than cold leads.",
            "Send each past client a 're-book for 2027' note with last year's photos.", "Kajal")

    out.sort(key=lambda r: r["priority"])
    return out
