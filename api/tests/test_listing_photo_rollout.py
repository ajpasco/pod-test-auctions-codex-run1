from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from test_publish import DRAFT, HEADERS, PASSWORD, publish, save
from test_publish import seller as seller

from app.main import app

RUNBOOK = Path(__file__).resolve().parents[2] / "docs/runbooks/migrations.md"
PHASES = {
    "Preflight": ("Previous", "Compatible", "Paused"),
    "Rollout": ("Mixed", "Compatible", "Paused"),
    "Released": ("Current", "Compatible", "Open"),
    "Rollback": ("Mixed", "Compatible", "Paused"),
    "Rolled back": ("Previous", "Compatible", "Paused"),
}


def documented_phases():
    phases = {}
    for line in RUNBOOK.read_text().splitlines():
        if line.startswith("|"):
            phase, *columns = (part.strip() for part in line.strip("|").split("|"))
            if phase in PHASES:
                phases[phase] = tuple(columns)
    return phases


@pytest.mark.parametrize("scheduled", [False, True], ids=["live", "scheduled"])
def test_persisted_photo_stays_readable_at_every_deployment_phase(seller, scheduled):
    owner, _, _, photo_id, media = seller
    start = (datetime.now(UTC) + timedelta(hours=1)).isoformat() if scheduled else None
    result = publish(owner, save(owner, photo_id, start))
    assert result.status_code == 200, result.text
    assert result.json()["status"] == ("scheduled" if scheduled else "live")

    with TestClient(app, base_url="https://testserver") as visitor:
        lot = visitor.get(f"/auctions/{result.json()['auction_id']}").json()
        (public_url,) = lot["photo_urls"]
        assert public_url.startswith("/api/listing-photos/")
        phases = documented_phases()
        assert phases == PHASES, (
            "The runbook must pin photo reads before publishing and through rollback"
        )
        for phase, (_, photo_pool, _) in phases.items():
            assert photo_pool == "Compatible", phase
            response = visitor.get(public_url.removeprefix("/api"))
            assert response.status_code == 200, phase
            assert response.headers["content-type"] == "image/webp", phase
            assert response.content == media, phase


def test_compatible_photo_handler_does_not_expose_draft_variants(seller):
    owner, _, _, photo_id, media = seller
    with TestClient(app, base_url="https://testserver") as visitor:
        public_path = f"/listing-photos/{photo_id}"
        unknown = visitor.get(public_path)
        assert unknown.status_code == 404
        assert unknown.json()["code"] == "photo_not_found"
        for variant in ("preview", "thumbnail"):
            private_path = f"{DRAFT}/photos/{photo_id}/{variant}"
            assert visitor.get(private_path).status_code == 401
            allowed = owner.get(private_path)
            assert allowed.status_code == 200 and allowed.content == media

        signed_in = visitor.post(
            "/auth/sign-in",
            json={"email": "demo-bidder@lotline.invalid", "password": PASSWORD},
            headers=HEADERS,
        )
        assert signed_in.status_code == 200
        assert visitor.get(public_path).status_code == 404
        for variant in ("preview", "thumbnail"):
            assert visitor.get(f"{DRAFT}/photos/{photo_id}/{variant}").status_code == 404
