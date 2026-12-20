from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.routers.stubs import feature_router, unavailable

router = feature_router("accounts")

Email = Annotated[str, StringConstraints(min_length=1, max_length=254)]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]
DisplayName = Annotated[str, StringConstraints(min_length=2, max_length=30)]
Token = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class SignIn(BaseModel):
    email: Email
    password: Password


class Register(SignIn):
    display_name: DisplayName
    repeat_password: Password
    invite_token: Token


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
    suspended: bool


class PrivateSettings(BaseModel):
    outbid: bool
    ending_soon: bool
    lost: bool
    unsold: bool
    payment_received: bool


@router.post("/auth/sign-in", operation_id="signIn")
async def sign_in(_input: SignIn) -> PrivateAccount:
    unavailable()


@router.post("/auth/sign-out", operation_id="signOut", status_code=204)
async def sign_out() -> None:
    unavailable()


@router.post("/auth/register", operation_id="registerAccount")
async def register(_input: Register) -> PrivateAccount:
    unavailable()


@router.post("/auth/confirm-email", operation_id="confirmEmail")
async def confirm_email(_input: TokenInput) -> PrivateAccount:
    unavailable()


@router.post("/auth/password-reset", operation_id="requestPasswordReset", status_code=204)
async def request_password_reset(_input: ResetRequest) -> None:
    unavailable()


@router.post("/auth/password-reset/confirm", operation_id="resetPassword", status_code=204)
async def reset_password(_input: PasswordReset) -> None:
    unavailable()


@router.get("/account", operation_id="getAccount")
async def get_account() -> PrivateAccount:
    unavailable()


@router.get("/account/settings", operation_id="getSettings")
async def settings() -> PrivateSettings:
    unavailable()


@router.patch("/account/settings", operation_id="updateSettings")
async def update_settings(_input: PrivateSettings) -> PrivateSettings:
    unavailable()


@router.delete("/account", operation_id="deleteAccount", status_code=204)
async def delete_account() -> None:
    unavailable()
