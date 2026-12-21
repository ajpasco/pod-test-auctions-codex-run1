"""Create a PostgreSQL archive and verify it in a private R2 bucket."""

import hashlib
import json
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from http.client import HTTPException, HTTPSConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from app.settings import BackupSettings, backup_settings


class BackupError(RuntimeError):
    pass


def domain_settings(settings: BackupSettings, endpoint: str) -> object:
    connection = HTTPSConnection("api.cloudflare.com", timeout=15)
    path = f"/client/v4/accounts/{settings.account}/r2/buckets/{settings.bucket}/domains/{endpoint}"
    try:
        connection.request(
            "GET", path, headers={"Authorization": f"Bearer {settings.privacy_token}"}
        )
        response = connection.getresponse()
        if response.status != 200:
            raise BackupError("Unable to confirm R2 bucket privacy")
        payload = json.load(response)
        if payload.get("success") is not True:
            raise BackupError("Unable to confirm R2 bucket privacy")
        return payload.get("result")
    finally:
        connection.close()


def confirm_private(settings: BackupSettings) -> None:
    managed = domain_settings(settings, "managed")
    custom = domain_settings(settings, "custom")
    if not isinstance(managed, dict) or managed.get("enabled") is not False:
        raise BackupError("R2 managed public access is enabled or unverified")
    if not isinstance(custom, dict) or not isinstance(custom.get("domains"), list):
        raise BackupError("R2 custom domain status is unverified")
    if any(
        not isinstance(domain, dict) or domain.get("enabled") is not False
        for domain in custom["domains"]
    ):
        raise BackupError("R2 custom domain access is enabled or unverified")


def archive(settings: BackupSettings) -> tuple[str, str]:
    executable = shutil.which("pg_dump", path=settings.database_dump_env["PATH"])
    if executable is None:
        raise BackupError("pg_dump is required on the operator PATH")
    confirm_private(settings)
    with TemporaryDirectory(prefix="lotline-backup-") as directory:
        dump = Path(directory) / "database.dump"
        subprocess.run(  # noqa: S603 -- fixed command with a generated output path
            [executable, "--format=custom", "--no-password", "--file", str(dump)],
            env=settings.database_dump_env,
            stdin=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        if dump.stat().st_size == 0:
            raise BackupError("PostgreSQL archive is empty")
        with dump.open("rb") as contents:
            checksum = hashlib.file_digest(contents, "sha256").hexdigest()

        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        key = f"{settings.namespace}/database/{stamp}-{uuid4().hex}.dump"
        s3 = boto3.client(
            "s3",
            endpoint_url=f"https://{settings.account}.r2.cloudflarestorage.com",
            region_name="auto",
            aws_access_key_id=settings.access_key,
            aws_secret_access_key=settings.secret_key,
        )
        s3.upload_file(str(dump), settings.bucket, key, ExtraArgs={"Metadata": {"sha256": checksum}})
        head = s3.head_object(Bucket=settings.bucket, Key=key)
        if (
            head.get("ContentLength") != dump.stat().st_size
            or head.get("Metadata", {}).get("sha256") != checksum
        ):
            raise BackupError("Private backup size or metadata did not match")
        copy = Path(directory) / "verified.dump"
        s3.download_file(settings.bucket, key, str(copy))
        with copy.open("rb") as contents:
            if hashlib.file_digest(contents, "sha256").hexdigest() != checksum:
                raise BackupError("Private backup checksum did not match")
        confirm_private(settings)
        return key, checksum


def main() -> int:
    try:
        settings = backup_settings()
        key, checksum = archive(settings)
    except (
        BackupError,
        HTTPException,
        ValueError,
        OSError,
        BotoCoreError,
        ClientError,
        subprocess.CalledProcessError,
    ) as error:
        # Error strings from database, AWS and HTTP clients may contain credentials.
        reason = str(error) if isinstance(error, BackupError) else type(error).__name__
        print(f"Backup failed: {reason}", file=sys.stderr)
        return 1
    print(f"Private backup confirmed {key} sha256={checksum}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
