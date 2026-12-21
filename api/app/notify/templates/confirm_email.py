from urllib.parse import urlencode, urljoin

from app.notify.templates.invite import action_message

SUBJECT = "Confirm your Lotline email"


def confirmation_message(origin: str, token: str, recipient: str) -> tuple[str, str]:
    link = urljoin(origin, "/confirm-email?" + urlencode({"token": token}))
    return action_message(
        SUBJECT,
        "Confirm this email address to finish setting up bidding and selling.",
        "Confirm email",
        link,
        recipient,
    )
