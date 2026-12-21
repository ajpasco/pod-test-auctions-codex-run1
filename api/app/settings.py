from __future__ import annotations

import os
import re
from base64 import urlsafe_b64encode
from contextlib import suppress
from dataclasses import dataclass, field
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal
from urllib.parse import parse_qsl, urlsplit

from cryptography.fernet import Fernet
from psycopg import ProgrammingError
from psycopg.conninfo import conninfo_to_dict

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
    "SEAL_KEY",
    "MAIL_FROM",
    "RESEND_API_KEY",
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
class PhotoStorage:
    bucket: str
    endpoint: str
    access_key: str = field(repr=False)
    secret_key: str = field(repr=False)


@dataclass(frozen=True)
class Settings:
    environment: str
    database_url: str = field(repr=False)
    database_connect_args: dict[str, str] = field(repr=False)
    namespace: str
    app_host: str | None
    sentry_dsn: str | None
    mail_from: str | None = field(default=None, repr=False)
    resend_api_key: str | None = field(default=None, repr=False)
    seal_key: Fernet | None = field(default=None, repr=False)

    admin_email: str | None = field(default=None, repr=False)

    photo_storage: PhotoStorage | None = field(default=None, repr=False)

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


def database_connect_args(database_url: str, *, hosted: bool) -> dict[str, str]:
    for variable in ("PGHOSTADDR", "PGSERVICE", "PGOPTIONS"):
        if os.environ.get(variable):
            raise ValueError(f"{variable} must be unset when using DATABASE_URL")

    try:
        url = urlsplit(database_url)
        port = url.port
        options = parse_qsl(url.query, strict_parsing=True, keep_blank_values=True)
        if url.scheme != "postgresql" or url.fragment:
            raise ValueError
        connection = {
            name: str(value)
            for name, value in conninfo_to_dict(database_url).items()
            if value is not None
        }
    except ProgrammingError, ValueError:
        raise ValueError("DATABASE_URL must be a valid PostgreSQL URI") from None

    if any(name not in {"sslmode", "sslrootcert"} or not value for name, value in options):
        raise ValueError("DATABASE_URL supports only sslmode and sslrootcert query options")
    if len(dict(options)) != len(options):
        raise ValueError("DATABASE_URL query options must be unique")

    host = connection.get("host", "")
    name = connection.get("dbname", "")
    if (
        not re.fullmatch(r"[a-zA-Z0-9.:-]+", host)
        or not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", name)
        or not connection.get("user")
    ):
        raise ValueError("DATABASE_URL must name one PostgreSQL host, database and user")
    if port in {0, 54329}:
        raise ValueError("DATABASE_URL must use a valid port outside the protected Lotline port")
    if hosted and host.casefold().rstrip(".") in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("Hosted DATABASE_URL must use a separate database host")
    if not hosted and (host != "127.0.0.1" or port is None):
        raise ValueError("Local DATABASE_URL must use a dedicated loopback port")
    # Pin the libpq default so PGPORT cannot supply a different runtime target.
    connection["port"] = str(port or 5432)
    return connection


def local_seal_key(mode: str) -> Fernet:
    # Keep the random key outside PostgreSQL and share it between local processes.
    path = Path(__file__).resolve().parents[2] / f".env.invite-seal-{mode}"
    if not path.exists():
        with NamedTemporaryFile(dir=path.parent, prefix=".env.invite-seal-") as temporary:
            temporary.write(Fernet.generate_key())
            temporary.flush()
            # Publish the complete file atomically if another process hasn't won.
            with suppress(FileExistsError):
                os.link(temporary.name, path)
    return Fernet(path.read_bytes())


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
    connection = database_connect_args(database_url, hosted=hosted)
    if hosted:
        if process != "backup" and connection.get("sslmode", "verify-full") != "verify-full":
            raise ValueError("Hosted DATABASE_URL requires sslmode=verify-full")
        # libpq favors GSS encryption over TLS when both are available.
        connection.update(sslmode="verify-full", gssencmode="disable")
        namespace = required("RESOURCE_NAMESPACE")
        if not re.fullmatch(rf"{mode}-[a-z0-9][a-z0-9-]{{0,40}}", namespace):
            raise ValueError(f"RESOURCE_NAMESPACE must start with {mode}-")
        database_prefix = namespace.replace("-", "_") + "_"
        if not connection["dbname"].startswith(database_prefix):
            raise ValueError("DATABASE_URL must name a database in the resource namespace")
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
        namespace = f"{mode}-{connection['dbname']}"
    seal_key = None
    if process in {"api", "worker"}:
        if hosted:
            secret = values["SEAL_KEY"].encode()
            seal_key = Fernet(urlsafe_b64encode(sha256(secret).digest()))
        else:
            seal_key = local_seal_key(mode)
    photo_storage = None
    if "R2_BUCKET" in values:
        photo_storage = PhotoStorage(
            values["R2_BUCKET"],
            f"https://{values['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            values["R2_ACCESS_KEY_ID"],
            values["R2_SECRET_ACCESS_KEY"],
        )
    return Settings(
        mode,
        database_url,
        connection,
        namespace,
        values.get("APP_HOST"),
        values.get("SENTRY_DSN_API"),
        values.get("MAIL_FROM"),
        values.get("RESEND_API_KEY"),
        seal_key,
        values.get("ADMIN_EMAIL") or (os.environ.get("ADMIN_EMAIL") if not hosted else None),
        photo_storage,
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
    database = settings.database_connect_args
    bucket = required("R2_BACKUP_BUCKET")
    if not bucket.startswith(f"{settings.namespace}-") or bucket == required("R2_BUCKET"):
        raise ValueError("R2_BACKUP_BUCKET must be a distinct production bucket in the namespace")
    account = required("R2_ACCOUNT_ID")
    if not re.fullmatch(r"[a-f0-9]{32}", account) or not re.fullmatch(r"[a-z0-9-]{3,63}", bucket):
        raise ValueError("Invalid backup account or bucket identifier")
    if not database.get("password"):
        raise ValueError("DATABASE_URL requires explicit backup database credentials")
    dump_env = {
        "PATH": os.environ.get("PATH", os.defpath),
        "PGHOST": database["host"],
        "PGPORT": database["port"],
        "PGDATABASE": database["dbname"],
        "PGUSER": database["user"],
        "PGPASSWORD": database["password"],
        "PGPASSFILE": os.devnull,
        "PGSSLMODE": database["sslmode"],
        "PGGSSENCMODE": database["gssencmode"],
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
