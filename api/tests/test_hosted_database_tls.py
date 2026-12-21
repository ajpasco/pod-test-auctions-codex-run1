import pytest

from app.settings import load_settings

HOSTED_URL = "postgresql://lotline@database.invalid/{mode}_lotline_app"


@pytest.mark.parametrize("mode", ["staging", "production"])
@pytest.mark.parametrize("sslmode", ["disable", "allow", "prefer", "require", "verify-ca"])
def test_hosted_database_refuses_tls_without_hostname_verification(
    monkeypatch: pytest.MonkeyPatch, mode: str, sslmode: str
) -> None:
    monkeypatch.setenv("APP_ENV", mode)
    monkeypatch.setenv("RESOURCE_NAMESPACE", f"{mode}-lotline")
    monkeypatch.setenv("DATABASE_URL", HOSTED_URL.format(mode=mode) + f"?sslmode={sslmode}")
    with pytest.raises(ValueError, match="verify-full"):
        load_settings("migration")


@pytest.mark.parametrize("query", ["", "?sslmode=verify-full&sslrootcert=/run/postgres-ca.pem"])
def test_hosted_connection_pins_verified_tls(monkeypatch: pytest.MonkeyPatch, query: str) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("RESOURCE_NAMESPACE", "production-lotline")
    monkeypatch.setenv("DATABASE_URL", HOSTED_URL.format(mode="production") + query)
    monkeypatch.setenv("PGSSLMODE", "disable")
    monkeypatch.setenv("PGGSSENCMODE", "prefer")
    connection = load_settings("migration").database_connect_args
    assert connection["sslmode"] == "verify-full"
    assert connection["gssencmode"] == "disable"
    if query:
        assert connection["sslrootcert"] == "/run/postgres-ca.pem"


def test_local_database_can_use_plaintext(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql://lotline@127.0.0.1:25003/lotline_test?sslmode=disable"
    )
    assert load_settings("developer").database_connect_args["sslmode"] == "disable"
