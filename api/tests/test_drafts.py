from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app

HEADERS = {
    "Origin": "http://127.0.0.1:3000",
    "X-CSRF-Protection": "1",
}
PASSWORD = "Lotline sample account 2026"  # noqa: S105 -- public sample fixture.


def sign_in(client: TestClient, role: str) -> None:
    response = client.post(
        "/auth/sign-in",
        json={"email": f"demo-{role}@lotline.invalid", "password": PASSWORD},
        headers=HEADERS,
    )
    assert response.status_code == 200


def test_photo_upload_requires_a_seller_and_enforces_size() -> None:
    photo = f"/seller/draft/photos/{uuid4()}"
    with TestClient(app, base_url="https://testserver") as client:
        assert client.get("/seller/draft").status_code == 401
        sign_in(client, "seller")
        oversized = client.post(
            photo,
            content=b"x" * 10_000_001,
            headers={**HEADERS, "Content-Type": "image/png"},
        )
        assert oversized.status_code == 422
        assert oversized.json()["code"] == "invalid_photo"
        pending = client.post(
            photo, content=b"corrupt", headers={**HEADERS, "Content-Type": "image/png"}
        )
        assert pending.status_code == 200
        assert pending.json()["status"] == "pending"
        sign_in(client, "bidder")
        assert client.get(photo).status_code == 404


def test_start_window_uses_the_local_instant_and_preserves_draft() -> None:
    with TestClient(app, base_url="https://testserver") as client:
        sign_in(client, "admin")
        endpoint = "/seller/draft"
        original = client.get(endpoint)
        assert original.status_code == 200
        now = datetime.now(UTC)
        base = {
            "title": "Sample timing draft",
            "description": "A listing with a future start",
            "category": "Other",
            "starting_price_cents": 100,
            "duration_days": 1,
            "photo_ids": [str(uuid4())],
        }
        for instant in (now + timedelta(days=7, minutes=1), now - timedelta(minutes=1)):
            response = client.post(
                endpoint, json={**base, "starts_at": instant.isoformat()}, headers=HEADERS
            )
            assert response.json()["field"] == "starts_at"
        valid = client.post(
            endpoint,
            json={**base, "starts_at": (now + timedelta(days=7, minutes=-1)).isoformat()},
            headers=HEADERS,
        )
        assert valid.status_code == 422
        assert valid.json()["field"] == "photo_ids"
        assert client.get(endpoint).json() == original.json()
