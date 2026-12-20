import { forwardSample } from "../../../lib/api";
import { webSettings } from "../../../lib/env";

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const settings = webSettings();
  if (settings.hosted) return Response.json({ code: "not_found" }, { status: 404 });
  return forwardSample(request, (await context.params).path, settings.apiUrl);
}

export const GET = handle;
export const POST = handle;
