import type { components, operations } from "./api.generated";

export type SampleRecord = components["schemas"]["Record"];
export type SampleAccount = components["schemas"]["DemoLogin"]["account"];
export type PublicLotCard = components["schemas"]["PublicLotCard"];
export type PublicLotPage = operations["browseListings"]["responses"][200]["content"]["application/json"];
export const retryMessage = "That didn’t go through. Try again.";

export class SampleApiError extends Error {
  constructor(readonly code: string) {
    super(code === "sample_account_missing" ? "Run bin/seed to create the sample accounts." : retryMessage);
  }
}

async function request(path: string, options: RequestInit = {}, signal?: AbortSignal) {
  const result = await fetch(path, {
    ...options,
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(10_000),
  });
  if (!result.ok) {
    const body: { code?: string } = await result.json().catch(() => ({}));
    throw new SampleApiError(body.code ?? "unexpected_error");
  }
  return result;
}

export async function browseListings(origin: URL, page: number): Promise<PublicLotPage> {
  const url = new URL("/listings", origin);
  url.searchParams.set("page", String(page));
  const result = await request(url.toString());
  return result.json() as Promise<PublicLotPage>;
}

export async function catalogClockOffset(lifetime: AbortSignal): Promise<number> {
  const deadline = AbortSignal.any([lifetime, AbortSignal.timeout(10_000)]);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sentAt = performance.now();
    const result = await request("/browse/clock", {}, deadline);
    const { now }: { now: number } = await result.json();
    const receivedAt = performance.now();
    if (!Number.isFinite(now)) throw new Error(retryMessage);
    // Limit the midpoint estimate's network uncertainty to 250 ms.
    if (receivedAt - sentAt <= 500) return now - (sentAt + receivedAt) / 2;
  }
  throw new Error(retryMessage);
}

export async function sampleRecords(account: SampleAccount): Promise<SampleRecord[]> {
  const deadline = AbortSignal.timeout(10_000);
  await request(
    "/api/baseline/demo-session",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ account }) },
    deadline,
  );
  const result = await request("/api/baseline/records", {}, deadline);
  return result.json() as Promise<SampleRecord[]>;
}

export async function forwardSample(request: Request, segments: string[], origin: URL) {
  const path = segments.join("/");
  const isLogin = request.method === "POST" && path === "baseline/demo-session";
  const isRead = request.method === "GET" && /^baseline\/records(?:\/[0-9]+)?$/.test(path);
  if (!isLogin && !isRead) return Response.json({ code: "not_found" }, { status: 404 });

  const headers = new Headers();
  for (const name of ["cookie", "content-type", "sec-fetch-site"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (isLogin) {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return Response.json({ code: "invalid_input" }, { status: 415 });
    }
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return Response.json({ code: "origin_refused" }, { status: 403 });
    }
  }
  const next = await fetch(new URL(path, origin), {
    method: request.method,
    body: isLogin ? await request.text() : undefined,
    headers,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  for (const name of ["content-type", "x-request-id", "set-cookie"]) {
    const value = next.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(next.body, { status: next.status, headers: responseHeaders });
}
