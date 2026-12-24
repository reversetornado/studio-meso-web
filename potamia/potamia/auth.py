"""Sign-in: Google Workspace ID token -> POTAMIA session token (JWT). Scripts use API keys.

Only emails on the company domain that also exist as an active Person can sign in.
Roles come from Person.roles; the API checks them with `require(...)`.
"""
import hmac
import time

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy import select

from . import models as m
from .config import settings
from .db import session

SESSION_HOURS = 12


def verify_google(id_token: str) -> str:
    from google.auth.transport import requests as greq
    from google.oauth2 import id_token as gid
    cfg = settings()
    if not cfg.google_client_id:
        raise HTTPException(503, "Google sign-in is not configured (POTAMIA_GOOGLE_CLIENT_ID)")
    info = gid.verify_oauth2_token(id_token, greq.Request(), cfg.google_client_id)
    email = info.get("email", "").lower()
    if not info.get("email_verified") or info.get("hd") != cfg.allowed_email_domain:
        raise HTTPException(403, "Use your company Google account")
    return email


def issue(email: str) -> str:
    with session() as s:
        p = s.scalar(select(m.Person).where(m.Person.email == email, m.Person.active.is_(True)))
        if not p:
            raise HTTPException(403, "Not on the team list. Ask an admin to run: potamia user add")
        claims = {"sub": email, "pid": p.id, "roles": p.roles, "exp": int(time.time()) + SESSION_HOURS * 3600}
    return jwt.encode(claims, settings().jwt_secret, algorithm="HS256")


class User(dict):
    @property
    def roles(self):
        return set(self.get("roles", []))


def current_user(authorization: str = Header(default=""), x_api_key: str = Header(default="")) -> User:
    keys = [k.strip() for k in settings().api_keys.split(",") if k.strip()]
    if x_api_key and any(hmac.compare_digest(x_api_key, k) for k in keys):
        return User(sub="api-key", pid=None, roles=["admin"])
    if authorization.startswith("Bearer "):
        try:
            claims = jwt.decode(authorization[7:], settings().jwt_secret, algorithms=["HS256"])
        except jwt.PyJWTError:
            raise HTTPException(401, "Session expired, sign in again")
        # Roles come from the database each time, so removing someone works at once, not after 12 hours.
        with session() as s:
            p = s.get(m.Person, claims.get("pid") or 0)
            if not p or not p.active:
                raise HTTPException(401, "This account is no longer active")
            return User(sub=claims["sub"], pid=p.id, name=p.name, roles=list(p.roles or []))
    raise HTTPException(401, "Sign in required")


def require(*roles):
    def dep(u: User = Depends(current_user)):
        if "admin" in u.roles or not roles or u.roles & set(roles):
            return u
        raise HTTPException(403, f"Needs one of: {', '.join(roles)}")
    return dep
