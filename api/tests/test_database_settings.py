from typing import get_args

import pytest

from app.settings import Process, backup_settings, load_settings


@pytest.mark.parametrize("option", ["host", "hostaddr", "port", "dbname", "service", "options"])
def test_database_url_rejects_connection_target_options(
    monkeypatch: pytest.MonkeyPatch, option: str
) -> None:
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv(
        "DATABASE_URL", f"postgresql://lotline@127.0.0.1:25003/lotline_test?{option}=1"
    )
    for process in ("api", "worker", "migration", "developer"):
        with pytest.raises(ValueError, match="DATABASE_URL"):
            load_settings(process)


@pytest.mark.parametrize("variable", ["PGHOSTADDR", "PGSERVICE", "PGOPTIONS"])
def test_all_database_processes_reject_ambient_target_overrides(
    monkeypatch: pytest.MonkeyPatch, variable: str
) -> None:
    monkeypatch.setenv(variable, "1")
    for process in get_args(Process):
        hosted = process == "backup"
        monkeypatch.setenv("APP_ENV", "production" if hosted else "test")
        monkeypatch.setenv("RESOURCE_NAMESPACE", "production-lotline")
        monkeypatch.setenv(
            "DATABASE_URL",
            "postgresql://lotline@database.invalid/production_lotline_app"
            if hosted
            else "postgresql://lotline@127.0.0.1:25003/lotline_test",
        )
        with pytest.raises(ValueError, match=variable):
            load_settings(process)


@pytest.mark.parametrize(
    "suffix",
    [
        ":54329/production_lotline_app",
        "/production_lotline_app?port=54329",
        "/production_lotline_app?dbname=staging_lotline_app",
        "/production_lotline_%2Fapp",
    ],
)
def test_hosted_migration_and_backup_validate_the_same_coordinates(
    monkeypatch: pytest.MonkeyPatch, suffix: str
) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("RESOURCE_NAMESPACE", "production-lotline")
    monkeypatch.setenv("DATABASE_URL", f"postgresql://lotline@database.invalid{suffix}")
    for process in ("migration", "backup"):
        with pytest.raises(ValueError, match="DATABASE_URL"):
            load_settings(process)


def test_backup_uses_the_validated_target_with_explicit_tls(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for name, value in {
        "APP_ENV": "production",
        "RESOURCE_NAMESPACE": "production-lotline",
        "DATABASE_URL": (
            "postgresql://backup%2Breader:fixture%40pass@database.invalid:6543/"
            "production_lotline_app?sslmode=require"
        ),
        "R2_BUCKET": "production-lotline-images",
        "R2_BACKUP_BUCKET": "production-lotline-archives",
        "R2_ACCOUNT_ID": "a" * 32,
        "BACKUP_DB_ROOT_CERT": "/scratch/ca.pem",
        "BACKUP_R2_ACCESS_KEY_ID": "backup-access",
        "BACKUP_R2_SECRET_ACCESS_KEY": "backup-secret",
        "BACKUP_R2_PRIVACY_TOKEN": "backup-privacy",
    }.items():
        monkeypatch.setenv(name, value)
    settings = backup_settings()
    assert (
        settings.database_dump_env
        | {
            "PGHOST": "database.invalid",
            "PGPORT": "6543",
            "PGDATABASE": "production_lotline_app",
            "PGUSER": "backup+reader",
            "PGPASSWORD": "fixture@pass",
            "PGSSLMODE": "verify-full",
            "PGSSLROOTCERT": "/scratch/ca.pem",
        }
        == settings.database_dump_env
    )
