"""Photos, PDFs, links and alerts."""
import io

from PIL import Image

from potamia import db, models as m
from tests.test_core import fresh_db  # noqa: F401
from tests.test_desk import new, team  # noqa: F401


def jpg(size=(3000, 1500), fmt="JPEG", **kw):
    b = io.BytesIO()
    Image.new("RGB", size, "red").save(b, fmt, **kw)
    return b.getvalue()


def client(call):
    from fastapi.testclient import TestClient
    from potamia.api import app
    h = call.__defaults__[1]
    c = TestClient(app)

    def send(entity, eid, data, name="a.jpg"):
        return c.post("/api/v1/files", headers=h, data={"entity": entity, "entity_id": eid}, files={"file": (name, data)})
    send.get = lambda path: c.get("/api/v1/" + path, headers=h)
    send.post = lambda path, **k: c.post("/api/v1/" + path, headers=h, **k)
    return send


def test_photo_is_shrunk_cleaned_and_private(team):
    p = new(team["gm"], "projects", code="P1", name="Stand", category="Exhibition")
    exif = Image.Exif()
    exif[0x010E] = "SECRET-PLACE"
    des = client(team["des"])
    r = des("projects", p["id"], jpg(exif=exif), "../../site.jpg")
    assert r.status_code == 201 and r.json()["name"] == "site.jpg" and "path" not in r.json()
    body = des.get(f"files/{r.json()['id']}/content")
    assert Image.open(io.BytesIO(body.content)).size == (2000, 1000) and b"SECRET" not in body.content
    assert Image.open(io.BytesIO(des.get(f"files/{r.json()['id']}/content?thumb=1").content)).size == (480, 240)
    from fastapi.testclient import TestClient
    from potamia.api import app
    assert TestClient(app).get(f"/api/v1/files/{r.json()['id']}/content").status_code == 401
    assert des("projects", p["id"], jpg((50, 50), "PNG"), "x.png").status_code == 201
    log = new(team["des"], "site_logs", project_id=p["id"], log_on="2027-01-04", work_done="Frame")
    assert des("site_logs", log["id"], b"%PDF-1.4 x", "b.pdf").json()["project_id"] == p["id"]
    assert len(des.get(f"files?project_id={p['id']}").json()) == 3 and len(des.get("files?kind=image&limit=1").json()) == 1


def test_bad_uploads_and_links(team):
    p = new(team["gm"], "projects", code="P1", name="Stand", category="Exhibition")
    d = client(team["des"])
    assert d("projects", p["id"], b"<svg onload=alert(1)>", "x.jpg").status_code == 415
    assert d("projects", p["id"], b"").status_code == 422
    assert d("projects", 999, jpg()).status_code == 404
    assert d("people", 1, jpg()).status_code == 422
    assert d("projects", p["id"], b"%PDF-" + b"0" * (20 * 1024 * 1024)).status_code == 413
    link = lambda url: team["des"]("POST", "links", {"entity": "projects", "entity_id": p["id"], "url": url})
    for bad in ("javascript:alert(1)", "http://x.com", "https://", "https://a b.com", "https://me@x.com", None, 5):
        assert link(bad).status_code == 422, bad
    assert link("https://www.canva.com/design/abc").json()["name"] == "Canva design"
    assert link("https://docs.google.com/spreadsheets/d/1").json()["name"] == "Google Sheet"


def test_invoice_files_stay_private_and_only_owner_removes(team):
    p = new(team["gm"], "projects", code="P1", name="Stand", category="Exhibition")
    i = new(team["fin"], "invoices", number="1", client="c", issued_on="2027-01-01", amount_inr=5, project_id=p["id"])
    f = client(team["fin"])("invoices", i["id"], b"%PDF-1.4", "inv.pdf").json()
    des = client(team["des"])
    assert des.get(f"files?project_id={p['id']}").json() == [] and des.get(f"files/{f['id']}/content").status_code == 404
    assert des("invoices", i["id"], jpg()).status_code == 403
    a = des("projects", p["id"], jpg()).json()
    assert team["bd"]("DELETE", f"files/{a['id']}").status_code == 403
    assert team["des"]("DELETE", f"files/{a['id']}").status_code == 200
    assert des.get(f"files/{a['id']}/content").status_code == 404 and des.get("files").json() == []


def test_alerts_reach_the_right_people(team):
    me = {k: team[k]("GET", "me").json()["id"] for k in team}
    titles = lambda k: [n["title"] for n in team[k]("GET", "notifications").json()]
    new(team["gm"], "tasks", title="Draw", assignee_id=me["des"])
    t = new(team["des"], "tasks", title="Mine", assignee_id=me["des"])
    team["gm"]("PATCH", f"tasks/{t['id']}", {"assignee_id": me["des"], "title": "Renamed"})
    assert titles("des") == ["New task for you"]
    v = new(team["fin"], "vendors", name="Wood Co")
    po = new(team["des"], "purchase_orders", number="PO-1", vendor_id=v["id"], items="Ply", amount_inr=100000)
    new(team["des"], "leaves", starts_on="2027-01-04", ends_on="2027-01-05", reason="private")
    assert titles("gm") == titles("founder") == ["Leave to approve", "Purchase to approve"] and titles("bd") == []
    assert "private" not in str(team["gm"]("GET", "notifications").json())
    team["founder"]("PATCH", f"purchase_orders/{po['id']}", {"status": "approved"})
    assert titles("des")[0] == "Purchase order approved"
    p = new(team["gm"], "projects", code="P1", name="Stand", category="Exhibition", lead_designer_id=me["des"])
    new(team["bd"], "site_logs", project_id=p["id"], log_on="2027-01-04", work_done="x", issues="No power")
    assert titles("des")[0] == titles("gm")[0] == "Problem on site: Stand"
    top = team["des"]("GET", "notifications").json()[0]["id"]
    team["des"]("POST", "notifications/read", {"upto": top})
    assert all(n["read"] for n in team["des"]("GET", "notifications").json()) and not team["gm"]("GET", "notifications").json()[0]["read"]


def test_phone_belongs_to_last_sign_in(team):
    sub = {"endpoint": "https://fcm.googleapis.com/fcm/send/x", "keys": {"p256dh": "a", "auth": "b"}}
    for bad in ({}, {**sub, "endpoint": "https://10.0.0.1/x"}, {**sub, "endpoint": "https://evilgoogleapis.com/x"}, {**sub, "keys": {}}):
        assert team["des"]("POST", "push/subscribe", bad).status_code == 422
    assert team["des"]("POST", "push/subscribe", sub).status_code == 200
    assert team["bd"]("POST", "push/subscribe", sub).status_code == 200
    with db.session() as s:
        assert [x.person_id for x in s.query(m.PushSubscription)] == [team["bd"]("GET", "me").json()["id"]]
    team["bd"]("POST", "push/unsubscribe", sub)
    with db.session() as s:
        assert s.query(m.PushSubscription).count() == 0


def test_loading_a_sheet(team, tmp_path):
    from tests.test_core import contacts_xlsx
    x = contacts_xlsx(tmp_path / "c.xlsx").read_bytes()
    ok = client(team["bd"]).post("imports", files={"file": ("contacts.xlsx", x)})
    assert ok.status_code == 200 and len(team["bd"]("GET", "companies").json()) == 3
    assert client(team["founder"]).post("imports", files={"file": ("contacts.xlsx", x)}).status_code == 200
    assert client(team["des"]).post("imports", files={"file": ("contacts.xlsx", x)}).status_code == 403
    assert client(team["bd"]).post("imports", files={"file": ("invoices.xlsx", x)}).status_code == 403
    assert client(team["bd"]).post("imports", files={"file": ("bad.xlsx", b"nope")}).status_code == 422
