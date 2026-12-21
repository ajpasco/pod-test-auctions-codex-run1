from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Identity, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class BaselineAccount(Base):
    __tablename__ = "baseline_accounts"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    sample_code: Mapped[str] = mapped_column(String(1), unique=True)


class BaselineRecord(Base):
    __tablename__ = "baseline_records"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("baseline_accounts.id"), index=True)
    label: Mapped[str] = mapped_column(Text)
    amount_cents: Mapped[int] = mapped_column(BigInteger)
    sequence: Mapped[int] = mapped_column(BigInteger, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    fingerprint: Mapped[str] = mapped_column(String(64))


class BaselineSession(Base):
    __tablename__ = "baseline_sessions"

    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("baseline_accounts.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class BaselineMessage(Base):
    __tablename__ = "baseline_messages"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    subject: Mapped[str] = mapped_column(Text)


class WorkerHeartbeat(Base):
    __tablename__ = "worker_heartbeats"

    worker_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ProofListing(Base):
    __tablename__ = "proof_listings"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    title: Mapped[str] = mapped_column(Text)
