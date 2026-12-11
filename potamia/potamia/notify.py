"""Notifications: saved in the database (the bell in the app), then sent on every configured channel.

Channels: web push (installed app on phone/desktop), email (Google Workspace SMTP), WhatsApp
(Business Platform templates only, to team members who opted in). A channel with no settings is skipped.
Nothing here messages clients: outreach goes through approval in the BD screens.
"""
import json
import logging
import smtplib
from email.message import EmailMessage
from urllib.parse import urlparse

import httpx
from sqlalchemy import select

from . import models as m
from .config import settings

log = logging.getLogger("potamia.notify")


def _push(s, person_id, title, body, link):
    cfg = settings()
    if not cfg.vapid_private_key:
        return False
    from pywebpush import WebPushException, webpush
    sent = False
    for sub in s.scalars(select(m.PushSubscription).where(m.PushSubscription.person_id == person_id)):
        try:
            webpush({"endpoint": sub.endpoint, "keys": sub.keys}, json.dumps({"title": title, "body": body, "link": link}),
                    vapid_private_key=cfg.vapid_private_key, vapid_claims={"sub": cfg.vapid_subject})
            sent = True
        except WebPushException as e:
            if e.response is not None and e.response.status_code in (404, 410):
                s.delete(sub)  # app uninstalled
            log.warning("push failed: %s", e)
    return sent


def _email(to, title, body):
    cfg = settings()
    if not cfg.smtp_url or not to:
        return False
    u = urlparse(cfg.smtp_url)
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = u.username, to, f"POTAMIA: {title}"
    msg.set_content(body)
    with smtplib.SMTP(u.hostname, u.port or 587, timeout=20) as smtp:
        smtp.starttls()
        smtp.login(u.username, u.password)
        smtp.send_message(msg)
    return True


def _whatsapp(phone, template, params):
    cfg = settings()
    if not (cfg.whatsapp_token and cfg.whatsapp_phone_id and phone):
        return False
    r = httpx.post(f"https://graph.facebook.com/v21.0/{cfg.whatsapp_phone_id}/messages",
                   headers={"Authorization": f"Bearer {cfg.whatsapp_token}"}, timeout=20,
                   json={"messaging_product": "whatsapp", "to": phone, "type": "template",
                         "template": {"name": template, "language": {"code": "en"},
                                      "components": [{"type": "body", "parameters": [{"type": "text", "text": p} for p in params]}]}})
    return r.is_success


def notify(s, person: "m.Person", title: str, body: str, link: str | None = None, whatsapp_template: str | None = None):
    n = m.Notification(person_id=person.id, title=title, body=body, link=link, channels=["app"], source="automation")
    s.add(n)
    for name, fn in (("push", lambda: _push(s, person.id, title, body, link)),
                     ("email", lambda: _email(person.email, title, body)),
                     ("whatsapp", lambda: whatsapp_template and _whatsapp(person.phone, whatsapp_template, [title, body[:900]]))):
        try:
            if fn():
                n.channels = [*n.channels, name]
        except Exception as e:  # one broken channel must not stop the others
            log.warning("%s failed: %s", name, e)
    return n
