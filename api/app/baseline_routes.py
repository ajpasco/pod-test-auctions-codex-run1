from datetime import datetime
from secrets import token_urlsafe
from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Request, Response
from pydantic import BaseModel
from sqlalchemy import delete, func, select, text

from app.baseline import fingerprint
from app.db.models import BaselineAccount, BaselineRecord, BaselineSession
from app.dependencies import SESSION_COOKIE, Account, Database, RuntimeSettings
from app.errors import ApiError, Problem

router = APIRouter(
    prefix="/baseline",
    responses={
        401: {"model": Problem, "description": "A sample session is required"},
        403: {"model": Problem, "description": "Origin refused"},
        404: {"model": Problem, "description": "Record or sample account unavailable"},
        422: {"model": Problem, "description": "Invalid input"},
        500: {"model": Problem, "description": "Unexpected failure"},
    },
)


class DemoLogin(BaseModel):
    account: Literal["a", "b"]


class Record(BaseModel):
    id: int
    label: str
    amount_cents: int
    created_at: datetime


@router.post("/demo-session", status_code=204)
async def demo_session(
    request: Request,
    payload: DemoLogin,
    session: Database,
    settings: RuntimeSettings,
    previous: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> Response:
    if not settings.local:
        raise ApiError(404, "not_found")
    # Cross-site forms cannot send this JSON body, and browsers send this header
    # for cross-site fetches. The API does not enable cross-origin credentials.
    if request.headers.get("sec-fetch-site") in ("cross-site", "same-site"):
        raise ApiError(403, "origin_refused")
    account = await session.scalar(
        select(BaselineAccount.id).where(BaselineAccount.sample_code == payload.account)
    )
    if account is None:
        raise ApiError(404, "sample_account_missing", "account")
    token = token_urlsafe(32)
    await session.execute(delete(BaselineSession).where(BaselineSession.expires_at <= func.now()))
    if previous is not None and len(previous) == 43:
        await session.execute(
            delete(BaselineSession).where(BaselineSession.digest == fingerprint(previous))
        )
    expiry = await session.scalar(select(func.now() + text("interval '1 hour'")))
    session.add(BaselineSession(account_id=account, digest=fingerprint(token), expires_at=expiry))
    await session.commit()
    response = Response(status_code=204)
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict", max_age=3600)
    return response


def private_record(record: BaselineRecord) -> Record:
    return Record(
        id=record.id,
        label=record.label,
        amount_cents=record.amount_cents,
        created_at=record.created_at,
    )


@router.get("/records")
async def records(account: Account, session: Database) -> list[Record]:
    rows = await session.scalars(
        select(BaselineRecord)
        .where(BaselineRecord.account_id == account)
        .order_by(BaselineRecord.id)
    )
    return [private_record(row) for row in rows]


@router.get("/records/{record_id}")
async def record_by_id(record_id: int, account: Account, session: Database) -> Record:
    if not 0 < record_id <= 2**63 - 1:
        raise ApiError(404, "not_found")
    row = await session.scalar(
        select(BaselineRecord).where(
            BaselineRecord.id == record_id, BaselineRecord.account_id == account
        )
    )
    if row is None:
        raise ApiError(404, "not_found")
    return private_record(row)
