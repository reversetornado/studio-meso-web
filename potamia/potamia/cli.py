"""Terminal commands. Everything the portal shows can be fed from here.

  potamia init                         create tables
  potamia import <file or folder>...   load Excel contact lists, event lists, invoice registers, PDFs
  potamia demo [--contacts x.xlsx]     load demo data (real team/events + flagged sample numbers)
  potamia export web/data/demo.json    write the portal JSON (for the static demo)
  potamia brief                        print today's goal, health and suggestions
  potamia run <job>                    run an automation now (daily_brief, call_lists, ...)
  potamia user add <email> <name>      allow a teammate to sign in
  potamia serve                        start the API, portal and scheduler
"""
import json
from datetime import date
from pathlib import Path

import typer

from .db import init_db, session

app = typer.Typer(help="POTAMIA: Studio MESO's portal and CRM backend", no_args_is_help=True)
user = typer.Typer(help="Manage who can sign in")
app.add_typer(user, name="user")


@app.command()
def init():
    """Create the database tables."""
    init_db()
    typer.echo("Database ready.")


@app.command("import")
def import_(paths: list[Path]):
    """Import .xlsx / .csv / .pdf files or whole folders. Safe to run again: nothing is duplicated."""
    from .importers import import_path
    init_db()
    for p in paths:
        with session() as s:
            for r in import_path(s, str(p)):
                typer.echo(str(r))


@app.command()
def demo(contacts: Path = typer.Option(None, help="Collated contact list .xlsx"), today: str = typer.Option(None),
         clear_sample: bool = typer.Option(False, help="Remove sample rows instead")):
    """Load demo data, or remove it with --clear-sample once real data is in."""
    from .seed import clear_sample as clear, seed
    init_db()
    with session() as s:
        if clear_sample:
            clear(s)
            typer.echo("Sample rows removed.")
        else:
            seed(s, str(contacts) if contacts else None, today=date.fromisoformat(today) if today else None)
            typer.echo("Demo data loaded. Sample rows are marked source='sample'.")


@app.command()
def export(out: Path = Path("web/data/demo.json"), today: str = typer.Option(None)):
    """Write the portal JSON to a file."""
    from .portal import build
    with session() as s:
        data = build(s, date.fromisoformat(today) if today else None)
    out.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, default=str, indent=1)
    out.write_text(body)
    out.with_suffix(".js").write_text(f"window.POTAMIA_DEMO = {body};\n")  # lets index.html open without a server
    typer.echo(f"Wrote {out}")


@app.command()
def brief(today: str = typer.Option(None)):
    """Print where we stand today."""
    from .portal import build
    with session() as s:
        p = build(s, date.fromisoformat(today) if today else None)
    g = p["goal"]
    typer.echo(f"{p['meta']['fy_label']}: invoiced Rs {g['invoiced_ytd'] / 1e7:.2f} cr, projected Rs {g['projected_fy'] / 1e7:.2f} cr, "
               f"pipeline cover {g['coverage']:.1f}x")
    for h in p["health"]:
        typer.echo(f"  {h['label']:<16} {h['score']:>3}  {h['status']}")
    typer.echo("Today:")
    for r in p["recommendations"]:
        typer.echo(f"  - {r['title']}: {r['action']}")


@app.command()
def run(job: str, today: str = typer.Option(None)):
    """Run one automation now."""
    from .automations import run as run_job
    typer.echo(run_job(job, date.fromisoformat(today) if today else None))


@user.command("add")
def user_add(email: str, name: str, roles: str = typer.Option("designer", help="comma list: founder,gm,bd,designer,finance,admin")):
    from sqlalchemy import select
    from . import models as m
    from .api import ROLES
    from .config import settings
    email, name, role_list = email.strip().lower(), name.strip(), [r.strip() for r in roles.split(",") if r.strip()]
    domain = settings().allowed_email_domain
    if not name or not email.endswith("@" + domain) or email.startswith("@"):
        raise typer.BadParameter(f"Give a name and an email ending in @{domain}")
    if not role_list or set(role_list) - ROLES:
        raise typer.BadParameter(f"Roles can be: {', '.join(sorted(ROLES))}")
    init_db()
    with session() as s:
        p = (s.scalar(select(m.Person).where(m.Person.email == email)) or s.scalar(select(m.Person).where(m.Person.name == name))
             or m.Person())
        p.name, p.email, p.roles, p.active = name, email, role_list, True
        s.add(p)
    typer.echo(f"{name} can sign in with {email}")


@app.command()
def serve(host: str = "0.0.0.0", port: int = 8000, scheduler: bool = True):
    """Start the portal, API and automations."""
    import uvicorn
    if scheduler:
        from .automations import start_scheduler
        start_scheduler()
    uvicorn.run("potamia.api:app", host=host, port=port)


if __name__ == "__main__":
    app()
