from urllib.parse import parse_qs, urlencode, urljoin, urlsplit

from app.accounts.tokens import OPAQUE_TOKEN
from app.notify.templates.invite import action_message

SUBJECT = "Reset your Lotline password"
ACTION = "Reset password"
PATH = "/reset/confirm"


def reset_message(origin: str, token: str, recipient: str) -> tuple[str, str]:
    link = urljoin(origin, PATH + "#" + urlencode({"token": token}))
    return action_message(
        SUBJECT,
        "This link works once and expires in 1 hour.",
        ACTION,
        link,
        recipient,
        framed=True,
    )


def reset_message_token(body: str) -> str | None:
    # Accept the old query format when reconciling previously queued mail.
    link = body.rpartition("\n")[2].removeprefix(f"{ACTION}: ")
    try:
        url = urlsplit(link)
    except ValueError:
        return None
    if url.path == PATH:
        tokens = parse_qs(url.fragment or url.query).get("token", [])
        if len(tokens) == 1 and OPAQUE_TOKEN.fullmatch(tokens[0]):
            return tokens[0]
    return None
