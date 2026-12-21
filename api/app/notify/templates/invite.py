from html import escape
from urllib.parse import urlencode, urljoin

SUBJECT = "You’re invited to Lotline"
INSTRUCTIONS = "Use this single-use link in the next 7 days to create your account."


def invite_message(origin: str, token: str, recipient: str) -> tuple[str, str]:
    link = urljoin(origin, "/join?" + urlencode({"token": token}))
    return action_message(SUBJECT, INSTRUCTIONS, "Accept invite", link, recipient)


def action_message(
    subject: str, instructions: str, action: str, link: str, recipient: str, *, framed: bool = False
) -> tuple[str, str]:
    text = f"{subject}\n\n{instructions}\n\n{action}: {link}"
    frame = (
        "padding:clamp(16px,3vw,32px);background:#FFFFFF;border:1px solid #D3D0CC;border-radius:24px"
        if framed
        else "padding:16px 32px"
    )
    # Inline the approved palette and typography for clients that strip stylesheets.
    html = f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#F6F5F3;color:#171719;font:16px/1.5 Geist,system-ui,sans-serif">
  <div style="{frame}">
    <article style="box-sizing:border-box;max-width:640px;margin:auto;padding:24px;
      padding:clamp(16px,4vw,32px);background:#FFFFFF;border:1px solid #D3D0CC;border-radius:16px">
      <p style="margin:0 0 16px;font-size:20px;font-weight:850;letter-spacing:-.07em"><span
        aria-hidden="true" style="display:inline-block;width:12px;height:12px;background:#F44223;
        margin-right:8px;transform:skew(-12deg)"></span>Lotline</p>
      <p style="margin:0 0 16px;color:#69696E;font-size:14px;overflow-wrap:anywhere">To {escape(recipient)}</p>
      <h1 style="margin:0 0 12px;font-size:32px;line-height:1.12;letter-spacing:-.045em">{escape(subject)}</h1>
      <p style="margin:0 0 16px">{escape(instructions)}</p>
      <a href="{escape(link, quote=True)}" style="display:inline-block;padding:9px 16px;border:1px solid #F44223;
        border-radius:999px;background:#F44223;color:#171719;font-weight:700;text-decoration:none">{escape(action)}</a>
    </article>
  </div>
</body>
</html>"""
    return text, html
