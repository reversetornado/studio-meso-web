"""Settings, read from environment variables or a .env file (see .env.example)."""
from datetime import date
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="POTAMIA_", extra="ignore")

    # Database: Postgres in production, SQLite file for a laptop.
    database_url: str = "sqlite:///./potamia.db"

    # Business goal. Amounts in INR. FY start month 4 = April (Indian FY).
    fy_label: str = "FY27"
    fy_start: date = date(2026, 4, 1)  # confirm: FY27 = Apr 2026 - Mar 2027
    fy_end: date = date(2027, 3, 31)
    revenue_target_inr: int = 60_000_000  # Rs 6 cr invoiced revenue
    revenue_baseline_inr: int = 30_000_000  # Rs 3 cr invoiced revenue last FY
    pipeline_coverage_goal: float = 3.0  # weighted pipeline should be 3x the revenue still needed
    timezone: str = "Asia/Kolkata"

    # Auth: Google Workspace sign-in, limited to the company domain.
    google_client_id: str = ""
    allowed_email_domain: str = "studiomeso.co.in"
    jwt_secret: str = "change-me"  # set a long random value in production
    api_keys: str = ""  # comma-separated keys for scripts and the CLI against a remote server

    # Notifications (all optional; each channel is skipped when not configured).
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@studiomeso.co.in"
    smtp_url: str = ""  # e.g. smtp://user:pass@smtp.gmail.com:587
    whatsapp_token: str = ""  # WhatsApp Business Platform (Cloud API)
    whatsapp_phone_id: str = ""

    # AI extraction for the event radar and document reading (optional).
    anthropic_api_key: str = ""
    claude_model: str = "claude-opus-5-5"

    # Automations
    daily_brief_time: str = "09:30"  # local time
    call_days: str = "mon,thu"  # SOP: calling rounds twice a week
    files_dir: str = "./files"  # where uploaded originals are kept


@lru_cache
def settings() -> Settings:
    return Settings()
