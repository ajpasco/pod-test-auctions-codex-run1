import { forwardSample, forwardSession, isSessionRoute } from "../../../lib/api";
import { webSettings } from "../../../lib/env";

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const settings = webSettings();
  const { path } = await context.params;
  const endpoint = path.join("/");
  if (isSessionRoute(request.method, endpoint)) {
    const host = request.headers.get("host") ?? "";
    const protocol = new URL(request.url).protocol;
    const localOrigin = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)
      ? `${protocol}//${host}`
      : "";
    return forwardSession(request, endpoint, settings.apiUrl, settings.appHost ?? localOrigin);
  }
  if (settings.hosted) return Response.json({ code: "not_found" }, { status: 404 });
  return forwardSample(request, path, settings.apiUrl);
}

export const GET = handle;
export const POST = handle;
