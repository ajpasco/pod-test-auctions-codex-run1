from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.accounts.registration import normalized_email as normalized_email
from app.routers.stubs import feature_router, unavailable

router = feature_router("accounts")

Email = Annotated[str, StringConstraints(min_length=1, max_length=254)]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]
Token = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class SignIn(BaseModel):
    email: Email
    password: Password


class TokenInput(BaseModel):
    token: Token


class PasswordReset(TokenInput):
    password: Password
    repeat_password: Password


class ResetRequest(BaseModel):
    email: Email


class PrivateAccount(BaseModel):
    id: int
    email: str
    display_name: str
    email_confirmed: bool
    is_admin: bool
    suspended: bool


@router.post("/auth/password-reset", operation_id="requestPasswordReset", status_code=204)
async def request_password_reset(_input: ResetRequest) -> None:
    unavailable()


@router.post("/auth/password-reset/confirm", operation_id="resetPassword", status_code=204)
async def reset_password(_input: PasswordReset) -> None:
    unavailable()


@router.delete("/account", operation_id="deleteAccount", status_code=204)
async def delete_account() -> None:
    unavailable()
