from urllib.parse import urlencode, urljoin

SUBJECT = "You’re invited to Lotline"


def invite_message(origin: str, token: str) -> str:
    link = urljoin(origin, "/join?" + urlencode({"token": token}))
    return (
        "Use this single-use link in the next 7 days to create your Lotline account.\n\n"
        f"Accept invite: {link}"
    )
