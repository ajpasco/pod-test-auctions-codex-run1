from datetime import timedelta
from hashlib import sha256

from sqlalchemy import Connection

from app.db.domain import auth_tokens, invites, rate_limits, sessions, users
from app.sample_data import preferences
from app.sample_data.common import ADMIN, BUYER, CLOSED_AT, DEMO, SELLER, database_time, put

SAMPLE_EMAIL = "demo-invite@lotline.invalid"
SAMPLE_INVITE = "lotline-sample-invite"

# Argon2id hash of the documented, public local sample password.
DEMO_ARGON2_DIGEST = (
    "$argon2id$v=19$m=65536,t=3,p=4$Gs0Re1d6HEnPCD+p0xlO/A"
    "$sCoGMSp28xkqHtDMXAkp0L13QFjGo8zG+p3+mh913iM"
)


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


def seed(db: Connection) -> None:
    now = database_time(db)
    # Confirm before the earliest auction in the historical fixtures opened.
    confirmed_at = min(now, CLOSED_AT) - timedelta(days=2)
    for identifier, label in ((SELLER, "Seller"), (BUYER, "Bidder"), (ADMIN, "Admin")):
        put(
            db,
            users,
            id=identifier,
            email=f"demo-{label.lower()}@lotline.invalid",
            display_name=f"Sample {label}",
            password_hash=DEMO_ARGON2_DIGEST,
            created_at=confirmed_at,
            email_confirmed_at=confirmed_at,
            is_admin=identifier == ADMIN,
        )
        preferences.seed(db, identifier)

    put(
        db,
        invites,
        id=DEMO,
        issuer_id=ADMIN,
        email=SAMPLE_EMAIL,
        token_hash=digest(SAMPLE_INVITE),
        expires_at=now + timedelta(days=7),
    )
    put(
        db,
        auth_tokens,
        user_id=BUYER,
        kind="reset_password",
        token_hash=digest("lotline-sample-password-reset"),
        expires_at=now + timedelta(hours=1),
    )
    put(
        db,
        sessions,
        user_id=BUYER,
        device="Sample browser",
        token_hash=digest("lotline-sample-session"),
        expires_at=now + timedelta(days=30),
    )
    put(db, rate_limits, kind="bid", key=str(BUYER), window_start=CLOSED_AT, count=1)
