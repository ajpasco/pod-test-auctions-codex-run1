import * as Sentry from "@sentry/nextjs";

export function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return new Response(null, { status: 403 });
  }
  Sentry.captureMessage("web_render_failed", "error");
  return new Response(null, { status: 204 });
}
