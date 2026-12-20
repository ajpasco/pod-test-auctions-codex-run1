from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Literal
from urllib.parse import unquote, urlsplit

Process = Literal["api", "worker", "migration", "developer", "backup"]
HOSTED = ("staging", "production")
LOCAL = ("development", "test")
PLACEHOLDER = re.compile(
    r"placeholder|replace.?me|change.?me|your[-_]|example\.(?:com|net|org)|^dummy|^todo|^test$",
    re.IGNORECASE,
)
API_KEYS = (
    "APP_HOST",
    "API_HOST",
    "SEAL_KEY",
    "CSRF_SECRET",
    "ADMIN_EMAIL",
    "SUPPORT_EMAIL",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET",
    "R2_PUBLIC_BASE_URL",
    "SENTRY_DSN_API",
)
WORKER_KEYS = (
    "APP_HOST",
    "MAIL_FROM",
    "POSTMARK_API_TOKEN",
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET",
    "R2_BACKUP_BUCKET",
    "FINGERPRINT_REPO",
    "FINGERPRINT_REPO_TOKEN",
    "SENTRY_DSN_API",
)


@dataclass(frozen=True)
class Settings:
    environment: str
    database_url: str
    namespace: str
    app_host: str | None
    sentry_dsn: str | None

    @property
    def local(self) -> bool:
        return self.environment in LOCAL


def environment() -> str:
    value = os.environ.get("APP_ENV", "")
    if value not in (*LOCAL, *HOSTED):
        raise ValueError("APP_ENV must be development, test, staging or production")
    return value


def required(name: str, *, reject_placeholder: bool = True) -> str:
    value = os.environ.get(name, "").strip()
    if not value or (reject_placeholder and PLACEHOLDER.search(value)):
        raise ValueError(f"{name} is missing or a placeholder")
    return value


def require_developer_environment() -> None:
    if environment() not in LOCAL:
        raise ValueError("Local developer commands require development or test")


def load_settings(process: Process) -> Settings:
    mode = environment()
    hosted = mode in HOSTED
    if process == "developer":
        require_developer_environment()
    if process == "backup" and mode != "production":
        raise ValueError("Backup release hook requires APP_ENV=production")
    values = {}
    if hosted and process == "api":
        values = {name: required(name) for name in API_KEYS}
    if hosted and process == "worker":
        values = {name: required(name) for name in WORKER_KEYS}
    database_url = required("DATABASE_URL", reject_placeholder=hosted)
    database = urlsplit(database_url)
    if database.scheme != "postgresql" or not database.hostname or not database.path.strip("/"):
        raise ValueError("DATABASE_URL must name a PostgreSQL host and database")
    if database.port == 54329:
        raise ValueError("DATABASE_URL cannot use the protected Lotline port")
    if not hosted and (database.hostname != "127.0.0.1" or database.port is None):
        raise ValueError("Local DATABASE_URL must use a dedicated loopback port")
    if hosted:
        namespace = required("RESOURCE_NAMESPACE")
        if not re.fullmatch(rf"{mode}-[a-z0-9][a-z0-9-]{{0,40}}", namespace):
            raise ValueError(f"RESOURCE_NAMESPACE must start with {mode}-")
        database_prefix = namespace.replace("-", "_") + "_"
        if not database.path.removeprefix("/").startswith(database_prefix):
            raise ValueError("DATABASE_URL must name a database in the resource namespace")
        if database.hostname in {"localhost", "127.0.0.1", "::1"}:
            raise ValueError("Hosted DATABASE_URL must use a separate database host")
        for key in ("R2_BUCKET", "R2_BACKUP_BUCKET"):
            if key in values and not values[key].startswith(f"{namespace}-"):
                raise ValueError(f"{key} must use the resource namespace")
        if values.get("R2_BUCKET") and values["R2_BUCKET"] == values.get("R2_BACKUP_BUCKET"):
            raise ValueError("Backup and image buckets must be separate")
        if process == "api" and not values["STRIPE_SECRET_KEY"].startswith(("sk_test_", "rk_test_")):
            raise ValueError("STRIPE_SECRET_KEY must use Stripe test mode")
        for key in ("APP_HOST", "API_HOST", "R2_PUBLIC_BASE_URL", "SENTRY_DSN_API"):
            if key in values:
                url = urlsplit(values[key])
                if url.scheme != "https" or not url.hostname:
                    raise ValueError(f"{key} must use HTTPS")
    else:
        namespace = f"{mode}-{database.path.strip('/')}"
    return Settings(
        mode, database_url, namespace, values.get("APP_HOST"), values.get("SENTRY_DSN_API")
    )


@dataclass(frozen=True)
class BackupSettings:
    namespace: str
    database_dump_env: dict[str, str]
    account: str
    bucket: str
    access_key: str
    secret_key: str
    privacy_token: str


def backup_settings() -> BackupSettings:
    settings = load_settings("backup")
    database = urlsplit(settings.database_url)
    bucket = required("R2_BACKUP_BUCKET")
    if not bucket.startswith(f"{settings.namespace}-") or bucket == required("R2_BUCKET"):
        raise ValueError("R2_BACKUP_BUCKET must be a distinct production bucket in the namespace")
    account = required("R2_ACCOUNT_ID")
    if not re.fullmatch(r"[a-f0-9]{32}", account) or not re.fullmatch(r"[a-z0-9-]{3,63}", bucket):
        raise ValueError("Invalid backup account or bucket identifier")
    if not database.username or not database.password or not database.hostname:
        raise ValueError("DATABASE_URL requires explicit backup database credentials")
    dump_env = {
        "PATH": os.environ.get("PATH", os.defpath),
        "PGHOST": database.hostname,
        "PGPORT": str(database.port or 5432),
        "PGDATABASE": unquote(database.path.removeprefix("/")),
        "PGUSER": unquote(database.username),
        "PGPASSWORD": unquote(database.password),
        "PGPASSFILE": os.devnull,
        "PGSSLMODE": "verify-full",
        "PGSSLROOTCERT": required("BACKUP_DB_ROOT_CERT"),
    }
    return BackupSettings(
        settings.namespace,
        dump_env,
        account,
        bucket,
        required("BACKUP_R2_ACCESS_KEY_ID"),
        required("BACKUP_R2_SECRET_ACCESS_KEY"),
        required("BACKUP_R2_PRIVACY_TOKEN"),
    )
