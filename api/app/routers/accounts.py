from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.accounts.registration import normalized_email as normalized_email
from app.routers.stubs import feature_router, unavailable

router = feature_router("accounts")

Email = Annotated[str, StringConstraints(min_length=1, max_length=254)]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]


class SignIn(BaseModel):
    email: Email
    password: Password


class PrivateAccount(BaseModel):
    id: int
    email: str
    display_name: str
    email_confirmed: bool
    is_admin: bool
    suspended: bool


@router.delete("/account", operation_id="deleteAccount", status_code=204)
async def delete_account() -> None:
    unavailable()
