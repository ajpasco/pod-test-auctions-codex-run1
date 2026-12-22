import type { NextRequest } from "next/server";
import { forwardPublishedPhoto, forwardSample, forwardSession, isPublishedPhotoRoute, isSessionRoute } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { browserSessionCookie } from "../../../lib/session";

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const settings = webSettings();
  const { path } = await context.params;
  const endpoint = path.join("/");
  if (isSessionRoute(request.method, endpoint)) {
    const host = request.headers.get("host") ?? "";
    const protocol = new URL(request.url).protocol;
    const localOrigin = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)
      ? `${protocol}//${host}`
      : "";
    const cookieName = browserSessionCookie(host, settings.hosted);
    return forwardSession(request, endpoint, settings.apiUrl, settings.appHost ?? localOrigin, cookieName);
  }
  if (request.method === "GET" && isPublishedPhotoRoute(endpoint)) {
    return forwardPublishedPhoto(endpoint, settings.apiUrl);
  }
  if (settings.hosted) return Response.json({ code: "not_found" }, { status: 404 });
  return forwardSample(request, path, settings.apiUrl);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
