from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.main import app
from app.settings import load_settings

ROOT = Path(__file__).resolve().parents[2]


def test_health_and_private_contract() -> None:
    with TestClient(app) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/healthz").headers["x-content-type-options"] == "nosniff"
        assert client.get("/baseline/records").status_code == 401
        assert client.post("/baseline/demo-session", json={"account": "a"}).status_code == 204
        records = client.get("/baseline/records")
        assert records.headers["cache-control"] == "no-store"
        assert records.json() == [
            {
                "id": 1,
                "label": "Sample camera",
                "amount_cents": 123450,
                "created_at": "2026-12-20T12:00:00Z",
            }
        ]
        assert client.get("/baseline/records/2").status_code == 404
        assert client.post("/baseline/demo-session", json={"account": "b"}).status_code == 204
        assert client.get("/baseline/records/1").status_code == 404
        assert client.get("/baseline/records/2").json()["label"] == "Sample turntable"


def test_production_requires_real_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("APP_HOST", "replace-me")
    for process in ("api", "worker"):
        with pytest.raises(ValueError, match="APP_HOST"):
            load_settings(process)
    for command in ("seed", "sent-messages", "seed-proof"):
        result = subprocess.run(
            [ROOT / "bin" / command], capture_output=True, text=True, check=False
        )
        assert result.returncode != 0
        assert "development or test" in result.stderr


def test_migration_round_trip() -> None:
    settings = load_settings("api")
    assert settings.environment == "test"
    url = make_url(settings.database_url)
    assert url.port != 54329
    with create_engine(url.set(drivername="postgresql+psycopg")).connect() as db:

        def migrate(direction: str, revision: str) -> None:
            subprocess.run([sys.executable, "-m", "alembic", direction, revision], check=True)

        query = text(
            "SELECT r.id, r.account_id, a.id, r.amount_cents, r.sequence, r.created_at, "
            "r.fingerprint, r.label FROM baseline_records r "
            "JOIN baseline_accounts a ON a.id = r.account_id ORDER BY r.id"
        )

        def snapshot() -> list[tuple[object, ...]]:
            rows = [tuple(row) for row in db.execute(query)]
            db.commit()
            for row in rows:
                assert row[6] == hashlib.sha256(str(row[7]).encode()).hexdigest()
            return rows

        migrate("downgrade", "0001")
        original = snapshot()
        assert len(original) == 2
        for direction, revision in (("upgrade", "head"), ("downgrade", "0001"), ("upgrade", "head")):
            migrate(direction, revision)
            assert snapshot() == original


def test_shared_vectors() -> None:
    from app.baseline import fingerprint, starting_price

    vectors = json.loads((ROOT / "tests/vectors/baseline.json").read_text())
    for case in vectors["fingerprints"]:
        assert fingerprint(case["text"]) == case["sha256"]
    for case in vectors["prices"]:
        assert starting_price(case["cents"]) == case["expected"]
