from typing import NoReturn

from fastapi import APIRouter

from app.errors import ApiError, Problem


def feature_router(feature: str, prefix: str = "") -> APIRouter:
    return APIRouter(
        prefix=prefix,
        tags=[feature],
        responses={
            422: {"model": Problem, "description": "Invalid input"},
            501: {"model": Problem, "description": "Feature unavailable"},
        },
    )


def unavailable() -> NoReturn:
    raise ApiError(501, "feature_unavailable")
