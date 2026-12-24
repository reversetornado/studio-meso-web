"""POTAMIA data model.

Plain SQLAlchemy tables that work on Postgres (production) and SQLite (laptop/tests).
Money is stored as integer rupees. Times are UTC. Every business row keeps a `source`
(where it came from: import file + row, website, manual) so numbers can be traced.
"""
from datetime import date, datetime, timezone

from sqlalchemy import (JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text,
                        UniqueConstraint)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now():
    return datetime.now(timezone.utc)


# The BD SOP ("Outreach & conversion process"), in order. A lead's `sop_step` is the
# last step it has completed. Keys are stable; labels can be renamed freely.
SOP_STEPS = [
    ("listed", "Exhibitor list compiled"),
    ("poc_found", "Specific POC found (mobile + email)"),
    ("campaign_sent", "Mail campaign sent"),
    ("called_r1", "Calling round 1"),
    ("interested", "Interested / discussed"),
    ("personal_mail", "Personalised mail sent"),
    ("followup_call", "Follow-up call"),
    ("profile_shared", "Profile shared on WhatsApp/mail"),
    ("called_after_profile", "Called after profile (1-2 days)"),
    ("meeting", "Meeting scheduled (within 1 week)"),
    ("followed_up", "Followed up after meeting"),
]
SOP_KEYS = [k for k, _ in SOP_STEPS]

# Opportunity (deal) stages once a lead becomes real business.
DEAL_STAGES = [
    ("qualified", "Qualified", 0.20),
    ("brief", "Brief / discovery", 0.30),
    ("proposal", "Proposal sent", 0.45),
    ("negotiation", "Negotiation", 0.65),
    ("won", "Won", 1.0),
    ("lost", "Lost", 0.0),
]
DEAL_PROB = {k: p for k, _, p in DEAL_STAGES}

# Design delivery stages for a project.
DESIGN_STAGES = ["brief", "concept", "client_review", "revisions", "approved",
                 "technical", "production", "site", "handover"]

TASK_STATUSES = ["proposed", "todo", "in_progress", "blocked", "review", "done", "cancelled"]


class Stamped:
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    source: Mapped[str] = mapped_column(String(300), default="manual")


class Person(Stamped, Base):
    __tablename__ = "people"
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str | None] = mapped_column(String(200), unique=True)
    title: Mapped[str | None] = mapped_column(String(200))
    team: Mapped[str] = mapped_column(String(40), default="design")  # leadership, bd, design, ops
    roles: Mapped[list] = mapped_column(JSON, default=list)  # e.g. ["gm", "approver"]
    phone: Mapped[str | None] = mapped_column(String(40))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    capacity_hours: Mapped[int] = mapped_column(Integer, default=40)


class Vertical(Stamped, Base):
    __tablename__ = "verticals"
    name: Mapped[str] = mapped_column(String(120), unique=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    priority: Mapped[int] = mapped_column(Integer, default=3)  # 1 = highest
    pitch: Mapped[str | None] = mapped_column(Text)
    owner = relationship("Person")


class Company(Stamped, Base):
    __tablename__ = "companies"
    __table_args__ = (UniqueConstraint("norm_name", "vertical_id"),)
    name: Mapped[str] = mapped_column(String(250))
    norm_name: Mapped[str] = mapped_column(String(250), index=True)
    vertical_id: Mapped[int | None] = mapped_column(ForeignKey("verticals.id"))
    city: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(2), default="IN")
    website: Mapped[str | None] = mapped_column(String(300))
    notes: Mapped[str | None] = mapped_column(Text)
    # Lead progress through the BD SOP
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    sop_step: Mapped[str | None] = mapped_column(String(40))
    lead_status: Mapped[str] = mapped_column(String(20), default="open")  # open, interested, declined, client
    next_action: Mapped[str | None] = mapped_column(String(300))
    next_action_on: Mapped[date | None] = mapped_column(Date)
    do_not_contact: Mapped[bool] = mapped_column(Boolean, default=False)
    vertical = relationship("Vertical")
    owner = relationship("Person")
    contacts = relationship("Contact", back_populates="company", cascade="all, delete-orphan")


class Contact(Stamped, Base):
    __tablename__ = "contacts"
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"))
    name: Mapped[str | None] = mapped_column(String(200))
    designation: Mapped[str | None] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(200))
    phone: Mapped[str | None] = mapped_column(String(60))
    linkedin: Mapped[str | None] = mapped_column(String(300))
    is_generic: Mapped[bool] = mapped_column(Boolean, default=False)  # info@, care@, switchboard
    opted_out: Mapped[bool] = mapped_column(Boolean, default=False)
    company = relationship("Company", back_populates="contacts")


class Event(Stamped, Base):
    __tablename__ = "events"
    __table_args__ = (UniqueConstraint("name", "starts_on"),)
    name: Mapped[str] = mapped_column(String(250))
    organiser: Mapped[str | None] = mapped_column(String(200))
    venue: Mapped[str | None] = mapped_column(String(250))
    city: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str | None] = mapped_column(String(2))
    starts_on: Mapped[date | None] = mapped_column(Date)
    ends_on: Mapped[date | None] = mapped_column(Date)
    dates_text: Mapped[str | None] = mapped_column(String(120))
    date_status: Mapped[str] = mapped_column(String(20), default="unconfirmed")  # confirmed / unconfirmed
    sector: Mapped[str | None] = mapped_column(String(120))
    url: Mapped[str | None] = mapped_column(String(400))
    status: Mapped[str] = mapped_column(String(20), default="watch")  # suggested, watch, target, skip
    meso_history: Mapped[str | None] = mapped_column(String(300))  # clients MESO built for here
    exhibitor_count: Mapped[int] = mapped_column(Integer, default=0)


class EventExhibitor(Base):
    __tablename__ = "event_exhibitors"
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"), primary_key=True)
    stand: Mapped[str | None] = mapped_column(String(60))


class Opportunity(Stamped, Base):
    __tablename__ = "opportunities"
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id"))
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id"))
    title: Mapped[str] = mapped_column(String(250))
    stage: Mapped[str] = mapped_column(String(20), default="qualified")
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    value_inr: Mapped[int] = mapped_column(Integer, default=0)
    probability: Mapped[float | None] = mapped_column()  # None = stage default
    expected_close: Mapped[date | None] = mapped_column(Date)
    next_action: Mapped[str | None] = mapped_column(String(300))
    next_action_on: Mapped[date | None] = mapped_column(Date)
    lost_reason: Mapped[str | None] = mapped_column(String(300))
    company = relationship("Company")
    owner = relationship("Person")

    @property
    def weighted(self) -> float:
        p = self.probability if self.probability is not None else DEAL_PROB.get(self.stage, 0)
        return self.value_inr * p


class Activity(Stamped, Base):
    """One touch: a call, mail, WhatsApp, meeting or note. The SOP's 'master tracker'."""
    __tablename__ = "activities"
    kind: Mapped[str] = mapped_column(String(20))  # call, mail, whatsapp, meeting, note
    company_id: Mapped[int | None] = mapped_column(ForeignKey("companies.id"))
    opportunity_id: Mapped[int | None] = mapped_column(ForeignKey("opportunities.id"))
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"))
    person_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    happened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    outcome: Mapped[str | None] = mapped_column(String(40))  # connected, no_answer, interested, declined, sent, replied
    notes: Mapped[str | None] = mapped_column(Text)
    sop_step: Mapped[str | None] = mapped_column(String(40))


class Project(Stamped, Base):
    __tablename__ = "projects"
    code: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(250))
    company_id: Mapped[int | None] = mapped_column(ForeignKey("companies.id"))
    opportunity_id: Mapped[int | None] = mapped_column(ForeignKey("opportunities.id"))
    category: Mapped[str] = mapped_column(String(60))  # Exhibition, Museum, Retail, Office, F&B, Architecture
    stage: Mapped[str] = mapped_column(String(20), default="brief")
    lead_designer_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    value_inr: Mapped[int] = mapped_column(Integer, default=0)
    starts_on: Mapped[date | None] = mapped_column(Date)
    due_on: Mapped[date | None] = mapped_column(Date)
    health: Mapped[str] = mapped_column(String(10), default="green")
    revisions: Mapped[int] = mapped_column(Integer, default=0)
    lead_designer = relationship("Person")
    company = relationship("Company")


class Deliverable(Stamped, Base):
    __tablename__ = "deliverables"
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    kind: Mapped[str] = mapped_column(String(30))  # moodboard, concept_deck, render, drawing, boq
    title: Mapped[str] = mapped_column(String(250))
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20), default="draft")  # draft, sent, approved, changes
    sent_on: Mapped[date | None] = mapped_column(Date)
    decided_on: Mapped[date | None] = mapped_column(Date)
    file_id: Mapped[int | None] = mapped_column(ForeignKey("documents.id"))


class Task(Stamped, Base):
    __tablename__ = "tasks"
    title: Mapped[str] = mapped_column(String(300))
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"))
    company_id: Mapped[int | None] = mapped_column(ForeignKey("companies.id"))
    area: Mapped[str] = mapped_column(String(20), default="design")  # bd, design, ops
    status: Mapped[str] = mapped_column(String(20), default="todo")
    priority: Mapped[int] = mapped_column(Integer, default=2)  # 1 high, 3 low
    due_on: Mapped[date | None] = mapped_column(Date)
    due_stated: Mapped[bool] = mapped_column(Boolean, default=True)  # False = estimated, never invented as stated
    blocked_reason: Mapped[str | None] = mapped_column(String(300))
    done_on: Mapped[date | None] = mapped_column(Date)
    assignee = relationship("Person")


class Invoice(Stamped, Base):
    __tablename__ = "invoices"
    number: Mapped[str] = mapped_column(String(60), unique=True)
    client: Mapped[str] = mapped_column(String(250))
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"))
    issued_on: Mapped[date] = mapped_column(Date)
    amount_inr: Mapped[int] = mapped_column(Integer)  # before GST: invoiced revenue
    gst_inr: Mapped[int] = mapped_column(Integer, default=0)
    paid_inr: Mapped[int] = mapped_column(Integer, default=0)
    due_on: Mapped[date | None] = mapped_column(Date)


class Vendor(Stamped, Base):
    __tablename__ = "vendors"
    name: Mapped[str] = mapped_column(String(250), unique=True)
    category: Mapped[str | None] = mapped_column(String(120))  # carpentry, lighting, print, marble...
    contact_name: Mapped[str | None] = mapped_column(String(200))
    phone: Mapped[str | None] = mapped_column(String(60))
    email: Mapped[str | None] = mapped_column(String(200))
    gstin: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class PurchaseOrder(Stamped, Base):
    """draft -> approved (founder or GM only) -> ordered -> received. Or cancelled."""
    __tablename__ = "purchase_orders"
    number: Mapped[str] = mapped_column(String(60), unique=True)
    vendor_id: Mapped[int] = mapped_column(ForeignKey("vendors.id"))
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"))
    items: Mapped[str] = mapped_column(Text)
    amount_inr: Mapped[int] = mapped_column(Integer, default=0)  # before GST
    gst_inr: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    expected_on: Mapped[date | None] = mapped_column(Date)
    ordered_on: Mapped[date | None] = mapped_column(Date)
    received_on: Mapped[date | None] = mapped_column(Date)
    approved_by_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    requested_by_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))


class SiteLog(Stamped, Base):
    """One daily report from a site."""
    __tablename__ = "site_logs"
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    person_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    log_on: Mapped[date] = mapped_column(Date)
    progress: Mapped[int] = mapped_column(Integer, default=0)  # percent of site work done
    workers: Mapped[int] = mapped_column(Integer, default=0)
    work_done: Mapped[str] = mapped_column(Text)
    issues: Mapped[str | None] = mapped_column(Text)


class Snag(Stamped, Base):
    __tablename__ = "snags"
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    title: Mapped[str] = mapped_column(String(300))
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    status: Mapped[str] = mapped_column(String(20), default="open")  # open, fixed
    due_on: Mapped[date | None] = mapped_column(Date)
    fixed_on: Mapped[date | None] = mapped_column(Date)


class Leave(Stamped, Base):
    __tablename__ = "leaves"
    person_id: Mapped[int] = mapped_column(ForeignKey("people.id"))
    kind: Mapped[str] = mapped_column(String(20), default="casual")
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    reason: Mapped[str | None] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending, approved, declined
    decided_by_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))


class Attachment(Stamped, Base):
    """A photo, PDF or link on any row. `removed` hides it; the file itself stays, so a mistake can be undone."""
    __tablename__ = "attachments"
    entity: Mapped[str] = mapped_column(String(40), index=True)
    entity_id: Mapped[int] = mapped_column(Integer, index=True)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"), index=True)
    person_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    kind: Mapped[str] = mapped_column(String(10))  # image, pdf, link
    name: Mapped[str] = mapped_column(String(200))
    path: Mapped[str | None] = mapped_column(String(100))
    url: Mapped[str | None] = mapped_column(String(1000))
    size: Mapped[int] = mapped_column(Integer, default=0)
    removed: Mapped[bool] = mapped_column(Boolean, default=False)


class Document(Stamped, Base):
    __tablename__ = "documents"
    filename: Mapped[str] = mapped_column(String(300))
    path: Mapped[str] = mapped_column(String(500))
    sha256: Mapped[str] = mapped_column(String(64), unique=True)
    kind: Mapped[str] = mapped_column(String(40), default="other")  # gst, udyam, ca_certificate, tender, contract, deck
    text: Mapped[str | None] = mapped_column(Text)
    pages: Mapped[int] = mapped_column(Integer, default=0)
    valid_until: Mapped[date | None] = mapped_column(Date)
    confidential: Mapped[bool] = mapped_column(Boolean, default=True)


class Notification(Stamped, Base):
    __tablename__ = "notifications"
    person_id: Mapped[int | None] = mapped_column(ForeignKey("people.id"))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    link: Mapped[str | None] = mapped_column(String(300))
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    channels: Mapped[list] = mapped_column(JSON, default=list)  # which channels delivered it


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    person_id: Mapped[int] = mapped_column(ForeignKey("people.id"))
    endpoint: Mapped[str] = mapped_column(String(600), unique=True)
    keys: Mapped[dict] = mapped_column(JSON)


class AutomationRun(Base):
    __tablename__ = "automation_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job: Mapped[str] = mapped_column(String(60))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    ok: Mapped[bool] = mapped_column(Boolean, default=True)
    summary: Mapped[str | None] = mapped_column(Text)


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    actor: Mapped[str] = mapped_column(String(200))
    action: Mapped[str] = mapped_column(String(40))
    entity: Mapped[str] = mapped_column(String(60))
    entity_id: Mapped[str | None] = mapped_column(String(60))
    detail: Mapped[dict | None] = mapped_column(JSON)
