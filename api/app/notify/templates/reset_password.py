from urllib.parse import urlencode, urljoin

from app.notify.templates.invite import action_message

SUBJECT = "Reset your Lotline password"


def reset_message(origin: str, token: str, recipient: str) -> tuple[str, str]:
    link = urljoin(origin, "/reset/confirm?" + urlencode({"token": token}))
    return action_message(
        SUBJECT,
        "This link works once and expires in 1 hour.",
        "Reset password",
        link,
        recipient,
    )
