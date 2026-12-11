import hashlib
import hmac
import json
from datetime import date

import pytest
from openpyxl import Workbook

from potamia import db, importers, models as m, portal


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    monkeypatch.setenv("POTAMIA_DATABASE_URL", f"sqlite:///{tmp_path}/t.db")
    monkeypatch.setenv("POTAMIA_API_KEYS", "testkey")
    monkeypatch.setenv("POTAMIA_FILES_DIR", str(tmp_path / "files"))
    from potamia.config import settings
    settings.cache_clear()
    db.reset_engine()
    db.init_db()
    yield
    db.reset_engine()


def contacts_xlsx(path):
    wb = Workbook()
    ws = wb.active
    ws.title = "IVF_Test"
    ws.append(["S.No", "Company Name", "Contact Person", "Email", "Phone", "Remarks"])
    ws.append([1, "Alpha IVF", "Dr A", "a.person@alpha.com", "9876543210", "Interested, asked for profile"])
    ws.append([2, "Beta Fertility", None, "info@beta.com", None, "Mail sent"])
    ws.append([3, "Gamma Clinic", None, None, None, "Not interested"])
    wb.save(path)
    return path


def test_import_is_idempotent(tmp_path):
    p = contacts_xlsx(tmp_path / "c.xlsx")
    with db.session() as s:
        importers.import_contacts_xlsx(s, str(p))
    with db.session() as s:
        importers.import_contacts_xlsx(s, str(p))
    with db.session() as s:
        assert s.query(m.Company).count() == 3
        assert s.query(m.Contact).count() == 2
        alpha = s.query(m.Company).filter_by(name="Alpha IVF").one()
        assert alpha.lead_status == "interested"
        assert s.query(m.Contact).filter_by(email="info@beta.com").one().is_generic
        assert s.query(m.Company).filter_by(name="Gamma Clinic").one().lead_status == "declined"


def test_dates_are_never_guessed():
    assert importers.parse_start_date("15-19 March 2027") == date(2027, 3, 15)
    assert importers.parse_start_date("Tentative, early 2027") is None


def test_portal_and_recommendations():
    from potamia.seed import seed
    with db.session() as s:
        seed(s, None, today=date(2026, 12, 11))
    with db.session() as s:
        p = portal.build(s, date(2026, 12, 11))
    assert p["meta"]["target"] == 60_000_000
    assert {h["key"] for h in p["health"]} == {"revenue", "pipeline", "bd", "design", "tasks"}
    assert p["recommendations"] and p["recommendations"][0]["priority"] == 1
    assert len(p["bd"]["funnel"]) == 11
    json.dumps(p, default=str)


def test_api_auth_and_webhook():
    from fastapi.testclient import TestClient
    from potamia.api import app
    c = TestClient(app)
    assert c.get("/api/v1/portal").status_code == 401
    h = {"X-API-Key": "testkey"}
    assert c.get("/api/v1/portal", headers=h).status_code == 200
    r = c.post("/api/v1/companies", headers=h, json={"name": "Delta Labs"})
    assert r.status_code == 201
    oid = r.json()["id"]
    assert c.patch(f"/api/v1/companies/{oid}", headers=h, json={"next_action": "Call", "next_action_on": "2026-12-14"}).status_code == 200
    body = json.dumps({"name": "Ravi", "company": "Zeta Retail", "message": "Need a store"}).encode()
    sig = hmac.new(b"change-me", body, hashlib.sha256).hexdigest()
    assert c.post("/api/v1/hooks/website-lead", content=body, headers={"X-Signature": "bad"}).status_code == 401
    assert c.post("/api/v1/hooks/website-lead", content=body, headers={"X-Signature": sig}).status_code == 200


def test_automations_run_without_channels():
    from potamia import automations
    from potamia.seed import seed
    with db.session() as s:
        seed(s, None, today=date(2026, 12, 11))
    assert "brief sent" in automations.run("daily_brief", date(2026, 12, 11))
    assert automations.run("call_lists", date(2026, 12, 11)) == "not a calling day"
    with db.session() as s:
        assert s.query(m.Notification).count() >= 9
        assert s.query(m.AutomationRun).count() == 2
