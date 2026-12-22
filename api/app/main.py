from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal
from uuid import uuid4

from anyio import CapacityLimiter
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.base import RequestResponseEndpoint
from starlette.responses import JSONResponse

from app.baseline_routes import router
from app.db.engine import make_engine
from app.dependencies import Database
from app.errors import ApiError, Problem
from app.routers import (
    accounts,
    admin,
    admin_audit,
    admin_invites,
    auctions,
    catalog,
    evidence,
    listing_drafts,
    listing_publish,
    listings,
    password_reset,
    payments,
    preferences,
    ratings,
    registration,
    sessions,
    watches,
)
from app.security import HEADERS
from app.settings import load_settings
from app.telemetry import configure_telemetry, log_event, log_request, report_error


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[dict[str, object]]:
    settings = load_settings("api")
    configure_telemetry(settings.sentry_dsn, settings.environment)
    engine = make_engine(settings.database_connect_args)
    reset_engine = make_engine(settings.database_connect_args, pool_size=1, max_overflow=0)
    app.state.settings = settings
    app.state.engine = engine
    app.state.worker_stale = False
    try:
        yield {
            "engine": engine,
            "sign_in_slots": CapacityLimiter(4),
            "reset_engine": reset_engine,
            "reset_intake": password_reset.ResetIntake(),
        }
    finally:
        await reset_engine.dispose()
        await engine.dispose()


app = FastAPI(title="Lotline", version="0.1.0", lifespan=lifespan, docs_url=None, redoc_url=None)
app.include_router(router)
for feature in (
    accounts,
    sessions,
    listing_drafts,
    listing_publish,
    listings,
    auctions,
    catalog,
    evidence,
    watches,
    password_reset,
    payments,
    preferences,
    ratings,
    registration,
    admin,
    admin_audit,
    admin_invites,
):
    app.include_router(feature.router)


@app.middleware("http")
async def request_metadata(request: Request, call_next: RequestResponseEndpoint) -> Response:
    request.state.request_id = uuid4().hex
    response = await call_next(request)
    apply_headers(request, response)
    log_request(request.state.request_id, response.status_code)
    return response


def apply_headers(request: Request, response: Response) -> None:
    response.headers.update(HEADERS)
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Request-ID"] = request.state.request_id
    if not request.app.state.settings.local:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"


@app.exception_handler(ApiError)
async def domain_error(_request: Request, error: ApiError) -> JSONResponse:
    return JSONResponse({"code": error.code, "field": error.field}, status_code=error.status)


@app.exception_handler(RequestValidationError)
async def invalid_input(_request: Request, error: RequestValidationError) -> JSONResponse:
    errors = error.errors()
    location: tuple[str | int, ...] = errors[0]["loc"] if errors else ()
    field = (
        location[1]
        if len(location) > 1
        and location[0] in ("body", "path", "query", "header", "cookie")
        and isinstance(location[1], str)
        else None
    )
    return JSONResponse(Problem(code="invalid_input", field=field).model_dump(), status_code=422)


@app.get("/healthz", responses={503: {"model": Problem}})
async def health(session: Database) -> dict[str, Literal["ok"]]:
    try:
        await session.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise ApiError(503, "database_unavailable") from None
    return {"status": "ok"}


@app.get("/healthz/worker", responses={503: {"model": Problem}})
async def worker_health(request: Request, session: Database) -> dict[str, Literal["ok"]]:
    try:
        available = await session.scalar(
            text(
                "SELECT EXISTS (SELECT 1 FROM worker_heartbeats "
                "WHERE seen_at > now() - interval '30 seconds')"
            )
        )
    except SQLAlchemyError:
        raise ApiError(503, "database_unavailable") from None
    if not available:
        if not request.app.state.worker_stale:
            request.app.state.worker_stale = True
            log_event("worker_stale")
            report_error("worker_stale")
        raise ApiError(503, "worker_stale")
    request.app.state.worker_stale = False
    return {"status": "ok"}


@app.exception_handler(Exception)
async def unexpected_error(request: Request, _error: Exception) -> JSONResponse:
    log_event("request_failed")
    report_error("request_failed")
    response = JSONResponse({"code": "unexpected_error", "field": None}, status_code=500)
    apply_headers(request, response)
    log_request(request.state.request_id, 500)
    return response
