"""Rules behind the desks: who may do what, and what a bad entry gets back."""
import pytest
from fastapi.testclient import TestClient

from potamia import auth, db, models as m
from tests.test_core import fresh_db  # noqa: F401


@pytest.fixture
def team():
    from potamia.api import app
    c, out = TestClient(app), {}
    with db.session() as s:
        for key, roles in {"gm": ["gm"], "founder": ["founder"], "bd": ["bd"], "des": ["designer"], "fin": ["finance"]}.items():
            s.add(m.Person(name=key, email=f"{key}@studiomeso.co.in", roles=roles))
    for key in ("gm", "founder", "bd", "des", "fin"):
        h = {"Authorization": "Bearer " + auth.issue(f"{key}@studiomeso.co.in")}

        def call(method, path, body=None, h=h):
            return c.request(method, "/api/v1/" + path, headers=h, json=body)
        out[key] = call
    return out


def new(call, entity, **d):
    r = call("POST", entity, d)
    assert r.status_code == 201, r.text
    return r.json()


def test_purchase_order_needs_leader_approval(team):
    v = new(team["fin"], "vendors", name="Wood Co")
    po = new(team["des"], "purchase_orders", number="PO-1", vendor_id=v["id"], items="Ply", amount_inr=1000, status="approved", approved_by_id=1)
    assert po["status"] == "draft" and po["approved_by_id"] is None
    u = f"purchase_orders/{po['id']}"
    assert team["des"]("PATCH", u, {"status": "approved"}).status_code == 403
    assert team["des"]("PATCH", u, {"status": "ordered"}).status_code == 422
    assert team["founder"]("PATCH", u, {"status": "approved"}).json()["approved_by_id"]
    assert team["des"]("PATCH", u, {"amount_inr": 999999}).status_code == 422
    assert team["des"]("PATCH", u, {"amount_inr": 999999, "status": "ordered"}).status_code == 422
    assert team["des"]("PATCH", u, {"status": "ordered"}).json()["ordered_on"]
    assert team["fin"]("PATCH", u, {"status": "received"}).json()["received_on"]
    assert team["des"]("POST", "purchase_orders", {"number": "PO-1", "vendor_id": v["id"], "items": "x"}).status_code == 409


def test_leave_is_private_and_only_leaders_decide(team):
    lv = new(team["des"], "leaves", person_id=1, starts_on="2027-01-04", ends_on="2027-01-05", reason="private")
    assert lv["person_id"] != 1 and lv["status"] == "pending"
    assert team["bd"]("GET", "leaves").json() == []
    assert len(team["gm"]("GET", "leaves").json()) == 1
    u = f"leaves/{lv['id']}"
    assert team["des"]("PATCH", u, {"status": "approved"}).status_code == 403
    assert team["bd"]("PATCH", u, {"reason": "x"}).status_code == 403
    assert team["gm"]("PATCH", u, {"status": "approved"}).status_code == 200
    assert team["des"]("PATCH", u, {"ends_on": "2027-02-05"}).status_code == 403
    assert team["des"]("POST", "leaves", {"starts_on": "2027-01-05", "ends_on": "2027-01-04"}).status_code == 422
    assert team["des"]("POST", "leaves", {"starts_on": "2027-01-05"}).status_code == 422


def test_money_and_roles(team):
    p = new(team["gm"], "projects", code="P1", name="Stand", category="Exhibition", value_inr=500)
    assert "value_inr" not in team["des"]("GET", "projects").json()[0]
    r = team["des"]("PATCH", f"projects/{p['id']}", {"value_inr": 1, "stage": "concept"})
    assert r.status_code == 200 and "value_inr" not in r.json()
    assert team["bd"]("GET", "projects").json()[0]["value_inr"] == 500
    assert team["des"]("GET", "invoices").status_code == 403
    assert team["des"]("POST", "opportunities", {}).status_code == 403
    assert team["gm"]("PATCH", "people/1", {"roles": ["admin"]}).status_code == 403
    assert team["gm"]("PATCH", "people/1", {"roles": ["king"]}).status_code == 422
    me = team["des"]("GET", "me").json()
    assert not me["leader"] and "invoices" not in me["read"] and "people" not in me["write"]


def test_removed_person_is_out_at_once(team):
    pid = team["des"]("GET", "me").json()["id"]
    assert team["gm"]("PATCH", f"people/{pid}", {"active": False}).status_code == 200
    assert team["des"]("GET", "me").status_code == 401


def test_bad_input_is_explained(team):
    g = team["gm"]
    for body in ({}, {"title": " "}, {"title": "x", "due_on": "soon"}, {"title": "x", "status": "maybe"}, {"title": "x" * 301}, {"title": 5}, {"title": "x", "assignee_id": -1}):
        r = g("POST", "tasks", body)
        assert r.status_code == 422 and isinstance(r.json()["detail"], str), body
    assert g("POST", "tasks", {"title": "x", "assignee_id": 999}).status_code == 409
    c = new(g, "companies", name="Delta Labs")
    assert g("POST", "companies", {"name": "DELTA LABS"}).status_code == 409
    d = new(g, "opportunities", title="Deal", company_id=c["id"])
    assert g("PATCH", f"opportunities/{d['id']}", {"stage": "lost"}).status_code == 422
    t = new(g, "tasks", title="x")
    assert g("PATCH", f"tasks/{t['id']}", {"status": "done"}).json()["done_on"]
    assert g("PATCH", f"tasks/{t['id']}", {"status": "todo"}).json()["done_on"] is None
    new(team["bd"], "activities", kind="call", company_id=c["id"], outcome="connected")
    assert len(g("GET", f"activities?company_id={c['id']}").json()) == 1 and g("GET", "activities?company_id=999").json() == []


def test_sign_in_needs_a_real_secret(monkeypatch):
    from potamia.api import app
    from potamia.config import settings
    monkeypatch.setenv("POTAMIA_GOOGLE_CLIENT_ID", "x")
    settings.cache_clear()
    with pytest.raises(RuntimeError), TestClient(app):
        pass
    settings.cache_clear()
