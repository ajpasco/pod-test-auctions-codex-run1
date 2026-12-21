import subprocess
import sys
from collections.abc import Iterator
from urllib.parse import urlsplit
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql

from app.main import app
from app.settings import load_settings


@pytest.fixture
def proof_database(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    settings = load_settings("migration")
    assert settings.environment == "test"
    database = f"lotline_test_catalog_proof_{uuid4().hex}"
    identifier = sql.Identifier(database)
    url = urlsplit(settings.database_url)._replace(path=f"/{database}").geturl()
    with psycopg.connect(**settings.database_connect_args, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(identifier))
        try:
            monkeypatch.setenv("DATABASE_URL", url)
            subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
            yield
        finally:
            admin.execute(sql.SQL("DROP DATABASE {}").format(identifier))


def test_proof_seed_refuses_development(
    proof_database: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    with monkeypatch.context() as development:
        development.setenv("APP_ENV", "development")
        result = subprocess.run(
            [sys.executable, "-m", "app.dev", "seed-proof"],
            capture_output=True,
            text=True,
            check=False,
        )

    assert result.returncode != 0, result.stdout
    assert "seed-proof requires APP_ENV=test" in result.stderr
    with TestClient(app) as client:
        response = client.get("/listings")
        assert response.status_code == 200
        assert response.json()["items"] == []


def test_proof_seed_reaches_ordered_public_catalog(proof_database: None) -> None:
    dev = [sys.executable, "-m", "app.dev"]
    subprocess.run([*dev, "seed", "--feature", "catalog"], check=True)

    with TestClient(app) as client:

        def browse(page: int) -> dict:
            response = client.get("/listings", params={"page": page})
            assert response.status_code == 200
            result = response.json()
            assert result["page"] == page
            return result

        sample_first, sample_second = browse(1), browse(2)
        assert sample_first["featured"]
        assert sample_second["items"] and not sample_second["has_more"]
        sample_count = len(sample_first["items"]) + len(sample_second["items"])
        last_index = sample_count + 100_000 - 1
        last_page = last_index // 24 + 1

        subprocess.run([*dev, "seed-proof"], check=True)

        first, second, third = browse(1), browse(2), browse(3)
        assert second["has_more"]
        assert first == sample_first
        assert second["items"][: len(sample_second["items"])] == sample_second["items"]

        penultimate, last, beyond = browse(last_page - 1), browse(last_page), browse(last_page + 1)
        for previous, current in ((second, third), (penultimate, last)):
            assert previous["has_more"] and len(previous["items"]) == 24
            items = previous["items"] + current["items"]
            assert len({item["auction_id"] for item in items}) == len(items)
            assert items == sorted(
                items, key=lambda item: (item["effective_end_at"], item["auction_id"])
            )
        proof_items = third["items"] + penultimate["items"] + last["items"]
        assert all(item["title"].startswith("Proof listing ") for item in proof_items)
        assert all(item["status"] == "live" for item in proof_items)
        assert len(last["items"]) == last_index % 24 + 1
        assert not last["has_more"]
        assert beyond["items"] == [] and not beyond["has_more"]

        subprocess.run([*dev, "seed-proof"], check=True)
        assert [browse(page) for page in (1, 2, 3, last_page)] == [first, second, third, last]
