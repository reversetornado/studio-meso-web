"""Demo data for the portal.

Real (from Studio MESO's own files): team, verticals and companies (when the contact list is
given), target events, fairs MESO has built at, project names and categories.
Sample (made up so the screens have something to show, marked source='sample'):
invoices, deals, project stages, deliverables, tasks and call/mail activity.
Replace the sample rows by importing the real files; `potamia demo --clear-sample` removes them.
"""
import random
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import delete, select

from . import models as m

TEAM = [
    ("Kajal Gutgutia", "Founder & Design Head", "leadership", ["founder", "approver"]),
    ("Abhijeet Kumar", "General Manager, Design & Architecture", "leadership", ["gm", "approver"]),
    ("Sandeep Sharma", "Business Development Manager", "bd", ["bd"]),
    ("Shelka Aggarwal", "Senior Executive, Interior Design", "design", ["designer"]),
    ("Armaan Hasan", "Executive, 3D Visualisation", "design", ["designer", "bd_support"]),
    ("Bridhi Garodia", "Executive, Brand Strategy & Graphics", "design", ["designer", "bd_support"]),
    ("Debroop Roy Choudhury", "Executive, Architecture", "design", ["designer"]),
    ("Manjima Das", "Executive, Architecture", "design", ["designer"]),
    ("Jay Kumar Hind", "Operations & Accounts", "ops", ["finance"]),
]

# Target list (Bridhi's sheet) - dates as listed there, unverified.
TARGET_EVENTS = [
    ("India Art Fair 2027", "NSIC Exhibition Complex, Delhi", date(2027, 2, 4), "Art & design"),
    ("Ambiente 2027", "Messe Frankfurt", date(2027, 1, 29), "Home & lifestyle"),
    ("India Design ID New Delhi 2027", "NSIC Grounds, New Delhi", None, "Design"),
    ("Lakme Fashion Week", "Jio World Convention Centre, Mumbai", None, "Fashion"),
    ("Grazia Young Fashion Awards 2027", None, None, "Fashion"),
    ("Aashni + Co Luxury Pret Bridal Trunk Show", None, None, "Fashion & jewellery"),
    ("S&S Trunk Show 2026", "Hyatt Regency, New Delhi", None, "Fashion & jewellery"),
]
# Fairs MESO has built stands at (project list sheet). Two dates checked with organisers on 11 Dec 2026.
DELIVERED = [
    ("New Delhi World Book Fair 2027", "Bharat Mandapam, New Delhi", date(2027, 1, 16), "Orient BlackSwan, National Book Trust", "Publishing", "confirmed", "https://www.nbtindia.gov.in/bookfairs/"),
    ("IHGF Delhi Fair Spring 2027", "India Expo Mart, Greater Noida", date(2027, 3, 15), "Nodi, Akansha and others", "Home & handicrafts", "confirmed", "https://epch.in/ihgf-delhi-fair-spring-autumn-edition-dates-year-2027-2030"),
    ("Sugandh Expo", "Kolkata", None, "Abhinav, Imperial", "Fragrance", "unconfirmed", None),
    ("Automechanika New Delhi", "New Delhi", None, "Elofic", "Automotive", "unconfirmed", None),
    ("AIAMA Expo", None, None, "Aarav, Abhinav, Imperial", "Agarbatti & fragrance", "unconfirmed", None),
    ("Bharat Tex", "Bharat Mandapam, New Delhi", None, "Surbhi, Velcord", "Textiles", "unconfirmed", None),
    ("Beautyworld Middle East", "Dubai", None, "Pentachem, Imperial", "Beauty", "unconfirmed", None),
    ("Simppar", "Paris", None, "AAC", "Fragrance raw materials", "unconfirmed", None),
    ("World Perfumery Congress", "Geneva", None, "AAC, Herbochem", "Fragrance", "unconfirmed", None),
    ("Design Democracy", None, None, "Several booths", "Design", "unconfirmed", None),
    ("FAFAI Expo", None, None, "Petorose, AACIPL", "Flavours & fragrance", "unconfirmed", None),
    ("Bharat Mobility", "New Delhi", None, "INDAG", "Mobility", "unconfirmed", None),
]
# Project names and categories from the project list; stages, values and dates are SAMPLE.
PROJECTS = [
    ("P26-01", "Parsons Experience Centre, Karnal", "Museum & experience", "technical", "Shelka Aggarwal", 4_800_000, 25, "green", 2),
    ("P26-02", "Haryana Vidhan Sabha exhibition", "Exhibition", "client_review", "Bridhi Garodia", 3_200_000, 9, "amber", 3),
    ("P26-03", "MP office, Delhi", "Office", "production", "Debroop Roy Choudhury", 6_500_000, 40, "green", 1),
    ("P26-04", "Makwuds Experience Centre", "Museum & experience", "revisions", "Shelka Aggarwal", 3_900_000, -6, "red", 4),
    ("P26-05", "Imperial - Beautyworld Middle East", "Exhibition", "approved", "Armaan Hasan", 1_800_000, 14, "green", 2),
    ("P26-06", "Elofic - Automechanika", "Exhibition", "concept", "Armaan Hasan", 1_500_000, 33, "green", 0),
    ("P26-07", "Vedas store, Bistupur", "Retail", "site", "Manjima Das", 2_600_000, 6, "amber", 1),
    ("P26-08", "Havells Utsav retail rollout", "Retail", "brief", "Bridhi Garodia", 5_500_000, 60, "green", 0),
    ("P26-09", "Shrijan Valley School, Ranchi", "Architecture", "technical", "Debroop Roy Choudhury", 7_200_000, 75, "green", 2),
    ("P26-10", "Surbhi - Bharat Tex", "Exhibition", "concept", "Manjima Das", 1_200_000, 50, "green", 1),
]


def clear_sample(s):
    for model in (m.Activity, m.Task, m.Deliverable, m.Invoice, m.Opportunity, m.Project):
        s.execute(delete(model).where(model.source == "sample"))


def seed(s, contacts_xlsx: str | None = None, today: date | None = None, rnd_seed: int = 7):
    from .importers import import_contacts_xlsx
    today = today or date.today()
    rnd = random.Random(rnd_seed)
    people = {}
    for name, title, team, roles in TEAM:
        p = s.scalar(select(m.Person).where(m.Person.name == name)) or m.Person(name=name, source="website team page")
        p.title, p.team, p.roles = title, team, roles
        s.add(p); people[name] = p
    s.flush()

    if contacts_xlsx:
        print(import_contacts_xlsx(s, contacts_xlsx))
    s.flush()
    for v in s.scalars(select(m.Vertical)).all():  # owners for the demo: BD manager by default (sample)
        if v.owner_id is None:
            v.owner = people["Sandeep Sharma"] if "Jewellery" not in v.name else people["Bridhi Garodia"]

    for name, venue, start, sector in TARGET_EVENTS:
        if not s.scalar(select(m.Event).where(m.Event.name == name)):
            s.add(m.Event(name=name, venue=venue, starts_on=start, sector=sector, status="target",
                          date_status="unconfirmed", source="Bridhi exhibition list"))
    for name, venue, start, hist, sector, ds, url in DELIVERED:
        if not s.scalar(select(m.Event).where(m.Event.name == name)):
            s.add(m.Event(name=name, venue=venue, starts_on=start, meso_history=hist, sector=sector, status="target",
                          date_status=ds, url=url, source="MESO project list"))
    s.flush()

    clear_sample(s)
    designers = {p.name: p for p in people.values()}
    projects = []
    for code, name, cat, stage, lead, value, due_in, health, revs in PROJECTS:
        pr = s.scalar(select(m.Project).where(m.Project.code == code))
        if pr:
            s.delete(pr); s.flush()
        pr = m.Project(code=code, name=name, category=cat, stage=stage, lead_designer=designers[lead], value_inr=value,
                       starts_on=today - timedelta(days=rnd.randint(20, 120)), due_on=today + timedelta(days=due_in),
                       health=health, revisions=revs, source="sample")
        s.add(pr); projects.append(pr)
    s.flush()
    for pr in projects:
        if pr.stage in ("client_review", "revisions", "approved", "concept"):
            sent = today - timedelta(days=rnd.choice([2, 3, 6, 8, 11]))
            status = "approved" if pr.stage == "approved" else "sent"
            s.add(m.Deliverable(project_id=pr.id, kind="concept_deck", title="Concept deck", version=pr.revisions + 1,
                                status=status, sent_on=sent, decided_on=today - timedelta(days=1) if status == "approved" else None,
                                source="sample"))

    # Sample invoices: Apr-Nov of FY27 (monthly invoiced revenue before GST)
    monthly = [1_850_000, 2_100_000, 2_600_000, 2_200_000, 3_050_000, 2_900_000, 3_400_000, 3_150_000]
    for i, amt in enumerate(monthly):
        mon = date(2026, 4 + i, 1) if 4 + i <= 12 else date(2027, i - 8, 1)
        if mon > today:
            break
        for j, part in enumerate((0.55, 0.45)):
            num = f"SAMPLE-{mon:%y%m}-{j + 1}"
            s.add(m.Invoice(number=num, client=PROJECTS[(i + j) % len(PROJECTS)][1], issued_on=mon + timedelta(days=9 + 10 * j),
                            amount_inr=int(amt * part), gst_inr=int(amt * part * 0.18),
                            paid_inr=int(amt * part * 1.18) if i < 6 else int(amt * part * 0.6), source="sample"))

    # Sample deals from interested leads
    interested = s.scalars(select(m.Company).where(m.Company.lead_status == "interested")).all()
    stages = ["qualified", "qualified", "brief", "proposal", "proposal", "negotiation", "won", "lost"]
    for k, c in enumerate(interested[:16]):
        st = stages[k % len(stages)]
        s.add(m.Opportunity(company=c, title=f"{c.name} - {['experience centre', 'exhibition stand', 'store design', 'clinic interiors'][k % 4]}",
                            stage=st, owner=people["Sandeep Sharma"] if k % 3 else people["Abhijeet Kumar"],
                            value_inr=rnd.choice([1_200_000, 1_800_000, 2_500_000, 3_500_000, 5_000_000]),
                            expected_close=today + timedelta(days=rnd.randint(10, 100)),
                            next_action="Send revised proposal" if st == "proposal" else "Discovery call",
                            next_action_on=today + timedelta(days=rnd.randint(-3, 7)), source="sample"))
        c.next_action, c.next_action_on = "Follow-up call", today - timedelta(days=rnd.randint(0, 4)) if k % 2 else today + timedelta(days=2)
        c.owner = people["Sandeep Sharma"]

    # Sample activity for the last 8 weeks: Monday/Thursday calling rounds
    companies = s.scalars(select(m.Company)).all()
    bd_people = [people[n] for n in ("Sandeep Sharma", "Bridhi Garodia", "Armaan Hasan")]
    for w in range(8, 0, -1):
        monday = today - timedelta(days=today.weekday() + 7 * w)
        for day, kind, n in ((0, "call", 18 + 3 * (8 - w)), (3, "call", 14 + 3 * (8 - w)), (1, "mail", 25 + 5 * (8 - w)),
                             (2, "whatsapp", 4 + (8 - w)), (4, "meeting", 1 + (8 - w) // 3)):
            for _ in range(n):
                c = rnd.choice(companies) if companies else None
                at = datetime.combine(monday + timedelta(days=day), time(11, 0), tzinfo=timezone.utc)
                s.add(m.Activity(kind=kind, company_id=c.id if c else None, person_id=rnd.choice(bd_people).id,
                                 happened_at=at, outcome=rnd.choice(["connected", "no_answer", "no_answer", "interested", "sent"]),
                                 source="sample"))

    # Sample tasks (shape of the WhatsApp daily lists)
    T = [
        ("Kajal Gutgutia", "Approve Ambiente 2027 mail campaign", "bd", 0, "review", 1),
        ("Kajal Gutgutia", "Approve calling script v2", "bd", 1, "todo", 1),
        ("Abhijeet Kumar", "Review Makwuds revised concept before client call", "design", -1, "in_progress", 1),
        ("Abhijeet Kumar", "Weekly review: pipeline and design health", "ops", 2, "todo", 2),
        ("Sandeep Sharma", "Monday call round: Lab-grown diamonds (25 leads)", "bd", 0, "todo", 1),
        ("Sandeep Sharma", "Follow up IVF lead after centre visit", "bd", -2, "todo", 1),
        ("Sandeep Sharma", "Proposal: jewellery store concept", "bd", 3, "in_progress", 2),
        ("Shelka Aggarwal", "Makwuds - revision 4 renders", "design", 0, "in_progress", 1),
        ("Shelka Aggarwal", "Parsons - GFC drawings set", "design", 6, "todo", 2),
        ("Armaan Hasan", "Elofic stand - 3 concept views", "design", 2, "in_progress", 1),
        ("Armaan Hasan", "Imperial Beautyworld - final renders for print", "design", -1, "blocked", 1),
        ("Bridhi Garodia", "Vidhan Sabha exhibition - graphics panel copy", "design", 1, "in_progress", 1),
        ("Bridhi Garodia", "Compile India Art Fair 2027 exhibitor list", "bd", 4, "todo", 2),
        ("Debroop Roy Choudhury", "MP office - site measurement check", "design", 0, "todo", 2),
        ("Debroop Roy Choudhury", "Shrijan Valley - structural coordination", "design", 9, "todo", 3),
        ("Manjima Das", "Vedas store - snag list walk", "design", 1, "todo", 1),
        ("Manjima Das", "Surbhi Bharat Tex - moodboard", "design", 3, "in_progress", 2),
        ("Jay Kumar Hind", "Raise invoice: MP office milestone 2", "ops", 0, "todo", 1),
        ("Jay Kumar Hind", "Collect receivables over 45 days", "ops", -3, "in_progress", 1),
    ]
    for who, title, area, due, status, pr in T:
        s.add(m.Task(title=title, assignee=people[who], area=area, status=status, priority=pr,
                     due_on=today + timedelta(days=due), blocked_reason="Waiting for client logo files" if status == "blocked" else None,
                     source="sample"))
    for k in range(14):  # done this week
        s.add(m.Task(title="Completed item", assignee=people[TEAM[k % len(TEAM)][0]], status="done", area="design",
                     due_on=today - timedelta(days=k % 5), done_on=today - timedelta(days=k % 6), source="sample"))
