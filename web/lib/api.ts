import type { NextRequest } from "next/server";
import type { components, operations } from "./api.generated";

export type SampleRecord = components["schemas"]["Record"];
export type SampleAccount = components["schemas"]["DemoLogin"]["account"];
export type PublicLotCard = components["schemas"]["PublicLotCard"];
export type CatalogQuery = NonNullable<operations["browseListings"]["parameters"]["query"]>;
export type PublicLotPage = operations["browseListings"]["responses"][200]["content"]["application/json"];
export const retryMessage = "That didn’t go through. Try again.";

export class SampleApiError extends Error {
  constructor(readonly code: string) {
    super(code === "sample_account_missing" ? "Run bin/seed to create the sample accounts." : retryMessage);
  }
}

type Problem = components["schemas"]["Problem"];
type RegistrationProblems = components["schemas"]["RegistrationProblems"];

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly field?: string | null,
    readonly additionalErrors: Problem[] = [],
  ) {
    super(retryMessage);
  }
}

async function request(path: string | URL, options: RequestInit = {}, signal: AbortSignal | null = AbortSignal.timeout(10_000)) {
  const result = await fetch(path, {
    ...options,
    cache: "no-store",
    signal,
  });
  if (!result.ok) {
    const body: Partial<RegistrationProblems> = await result.json().catch(() => ({}));
    if (body.code === "sample_account_missing") throw new SampleApiError(body.code);
    throw new ApiRequestError(result.status, body.code ?? "unexpected_error", body.field, body.additional_errors);
  }
  return result;
}

export async function browseListings(origin: URL, page: number, filters: CatalogQuery = {}): Promise<PublicLotPage> {
  const url = new URL("/listings", origin);
  url.searchParams.set("page", String(page));
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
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
  return proxyResponse(new URL(path, origin), {
    method: request.method,
    body: isLogin ? await request.text() : undefined,
    headers,
  });
}

const csrfHeader = "x-csrf-protection";
const watchAccountHeader = "x-watch-account";
const watchOperationHeader = "x-watch-operation";
const watchlistPath = "account/watchlist";
const watchPath = /^account\/watchlist\/[0-9]+$/;
const settingsAccountHeader = "x-settings-account";
const browserSessionKey = "lotline:session-change";
export const watchReloadRecoveryKey = "lotline:watch-reload";
export const sessionCookieName = "__Host-lotline_session";
export const sessionTokenPattern = /^[A-Za-z0-9_-]{43}$/;
type Credentials = components["schemas"]["SignIn"];
export type Account = components["schemas"]["PrivateAccount"];
export type EmailSettings = components["schemas"]["PrivateSettings"];

export function browserSessionRevision() {
  try {
    return window.localStorage.getItem(browserSessionKey);
  } catch {
    return null;
  }
}

export function onBrowserSessionChange(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === browserSessionKey) listener();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(browserSessionKey, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(browserSessionKey, listener);
  };
}

export function clearLegacyWatchStorage() {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("lotline:watch-change:")) window.localStorage.removeItem(key);
    }
  } catch {
    // Some browsers disable storage entirely.
  }
}

function notifyBrowserSessionChange() {
  clearLegacyWatchStorage();
  try {
    window.sessionStorage.removeItem(watchReloadRecoveryKey);
  } catch {
    // The session change still invalidates in-memory watch state.
  }
  try {
    // A change marker is enough to invalidate cached state across tabs.
    window.localStorage.setItem(browserSessionKey, crypto.randomUUID());
  } catch {
    // Focus and visibility checks still refresh the session when storage is unavailable.
  }
  window.dispatchEvent(new Event(browserSessionKey));
}

export async function readEmailSettings(origin: URL, session: string) {
  const result = await request(new URL("account/settings", origin), {
    headers: { Cookie: `${sessionCookieName}=${session}` },
    redirect: "error",
  });
  const expectedAccount = result.headers.get(settingsAccountHeader);
  if (!expectedAccount) throw new Error(retryMessage);
  const choices = await result.json() as EmailSettings;
  return { expectedAccount, choices };
}

export async function saveEmailSettings(settings: EmailSettings, expectedAccount: string) {
  await request("/api/account/settings", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      [csrfHeader]: "1",
      [settingsAccountHeader]: expectedAccount,
    },
    body: JSON.stringify(settings),
  });
}

export async function signIn(credentials: Credentials) {
  await request("/api/auth/sign-in", {
    method: "POST",
    headers: { "Content-Type": "application/json", [csrfHeader]: "1" },
    body: JSON.stringify(credentials),
  });
  notifyBrowserSessionChange();
}

const accountFormPaths = [
  "auth/invite/check", "auth/register", "auth/confirm-email", "auth/confirm-email/reissue",
  "auth/password-reset", "auth/password-reset/check", "auth/password-reset/confirm",
];

function postAccountForm(path: string, payload: object, signal?: AbortSignal) {
  return request(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [csrfHeader]: "1" },
    body: JSON.stringify(payload),
  }, signal);
}

export async function checkInvitation(token: string, signal: AbortSignal) {
  await postAccountForm("auth/invite/check", { token }, signal);
}

export async function registerAccount(payload: components["schemas"]["Register"]) {
  await postAccountForm("auth/register", payload);
  notifyBrowserSessionChange();
}

export async function confirmEmail(token: string) {
  await postAccountForm("auth/confirm-email", { token });
  notifyBrowserSessionChange();
}

export async function reissueConfirmation(signal: AbortSignal) {
  await postAccountForm(
    "auth/confirm-email/reissue", {}, AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  );
}

export async function requestPasswordReset(payload: components["schemas"]["ResetRequest"]) {
  await postAccountForm("auth/password-reset", payload);
}

export async function checkPasswordReset(payload: components["schemas"]["RegistrationToken"], signal: AbortSignal) {
  await postAccountForm(
    "auth/password-reset/check", payload, AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  );
}

export async function resetPassword(payload: components["schemas"]["PasswordReset"]) {
  await postAccountForm("auth/password-reset/confirm", payload);
  notifyBrowserSessionChange();
}

export async function createInvite(payload: components["schemas"]["InviteInput"]) {
  const result = await request("/api/admin/invites", {
    method: "POST",
    headers: { "Content-Type": "application/json", [csrfHeader]: "1" },
    body: JSON.stringify(payload),
  });
  return await result.json() as components["schemas"]["AdminInvite"];
}

export async function readAdminActions(origin: URL, session: string, cursor: URLSearchParams) {
  const url = new URL("admin/actions", origin);
  url.search = cursor.toString();
  const result = await request(url, {
    headers: { Cookie: `${sessionCookieName}=${session}` },
    redirect: "error",
  });
  return await result.json() as components["schemas"]["AdminAuditPage"];
}

export async function signOut() {
  await request("/api/auth/sign-out", { method: "POST", headers: { [csrfHeader]: "1" } });
  notifyBrowserSessionChange();
}

async function requestAccount(path: string | URL, options: RequestInit, signal?: AbortSignal): Promise<Account | null> {
  try {
    const result = await request(path, { ...options, redirect: "error" }, signal);
    return await result.json() as Account;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
}

export function readAccount(origin: URL, session: string) {
  return requestAccount(new URL("account", origin), {
    headers: { Cookie: `${sessionCookieName}=${session}` },
  });
}

export function readBrowserAccount(signal: AbortSignal) {
  return requestAccount("/api/account", {}, AbortSignal.any([signal, AbortSignal.timeout(10_000)]));
}

export async function readPublicLot(origin: URL, id: string) {
  try {
    const result = await request(new URL(`auctions/${id}`, origin));
    return await result.json() as components["schemas"]["PublicAuction"];
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

export type SellerDraft = components["schemas"]["DraftSnapshot"];
export type DraftDetails = components["schemas"]["DraftDetails"];
export type DraftPhoto = components["schemas"]["DraftPhoto"];
export type PublishedListing = components["schemas"]["PublishedListing"];
export type SellerListingRow = components["schemas"]["SellerListingRow"];

const draftPath = "/api/seller/draft";
const draftSellerHeader = "x-draft-seller";
const photoRoute = /^seller\/draft\/photos\/[0-9a-f-]{36}$/u;

export function draftPhotoUrl(id: string, variant?: "preview" | "thumbnail") {
  return `${draftPath}/photos/${id}${variant ? `/${variant}` : ""}`;
}

export async function readDraftPhotoDataUrl(id: string, variant: "preview" | "thumbnail", signal: AbortSignal) {
  const response = await request(draftPhotoUrl(id, variant), {}, signal);
  const image = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(image);
  });
}

export async function readSellerDraft(seller: number, signal: AbortSignal): Promise<SellerDraft> {
  const result = await request(draftPath, { headers: { [draftSellerHeader]: String(seller) } },
    AbortSignal.any([signal, AbortSignal.timeout(10_000)]));
  return result.json();
}

export async function saveSellerDraft(seller: number, details: DraftDetails): Promise<components["schemas"]["SavedDraftPreview"]> {
  const result = await request(draftPath, {
    method: "POST",
    headers: { "Content-Type": "application/json", [csrfHeader]: "1", [draftSellerHeader]: String(seller) },
    body: JSON.stringify(details),
  });
  return result.json();
}

export async function publishSellerDraft(seller: number, version: string, signal: AbortSignal): Promise<PublishedListing> {
  const result = await request(`${draftPath}/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [csrfHeader]: "1", [draftSellerHeader]: String(seller) },
    body: JSON.stringify({ version }),
  }, signal);
  return result.json();
}

export async function readMyListings(origin: URL, session: string): Promise<SellerListingRow[]> {
  const result = await request(new URL("seller/listings", origin), {
    headers: { Cookie: `${sessionCookieName}=${session}` },
    redirect: "error",
  });
  return result.json();
}

export function isPublishedPhotoRoute(path: string) {
  return /^listing-photos\/[0-9a-f-]{36}$/u.test(path);
}

export function forwardPublishedPhoto(path: string, apiOrigin: URL) {
  return proxyResponse(new URL(path, apiOrigin), {});
}

export async function uploadDraftPhoto(seller: number, id: string, file: File, type: string): Promise<DraftPhoto> {
  const signal = AbortSignal.timeout(10_000);
  const headers = { [csrfHeader]: "1", [draftSellerHeader]: String(seller) };
  const result = await request(`${draftPhotoUrl(id)}/prepare`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ content_type: type, size: file.size }),
  }, signal);
  const reservation: components["schemas"]["UploadReservation"] = await result.json();
  if (reservation.status === "local") {
    const uploaded = await request(draftPhotoUrl(id), {
      method: "POST",
      headers: { ...headers, "Content-Type": type },
      body: file,
    }, signal);
    return uploaded.json();
  }
  if (reservation.upload_url) {
    // R2 receives only the image and its signed content type. Session data stays on Lotline.
    const uploaded = await fetch(reservation.upload_url, {
      method: "PUT", body: file, headers: { "Content-Type": type }, credentials: "omit",
      redirect: "error", referrerPolicy: "no-referrer", signal,
    });
    if (!uploaded.ok) throw new Error(retryMessage);
    return completeDraftPhoto(seller, id, signal);
  }
  if (reservation.status === "uploading") throw new Error(retryMessage);
  return { id, status: reservation.status };
}

export async function completeDraftPhoto(seller: number, id: string, signal?: AbortSignal): Promise<DraftPhoto> {
  const result = await request(`${draftPhotoUrl(id)}/complete`, {
    method: "POST",
    headers: { [csrfHeader]: "1", [draftSellerHeader]: String(seller) },
  }, signal);
  return result.json();
}

export async function readDraftPhoto(id: string, signal: AbortSignal): Promise<DraftPhoto> {
  const result = await request(draftPhotoUrl(id), {}, signal);
  return result.json();
}

export async function removeDraftPhoto(seller: number, id: string) {
  await request(draftPhotoUrl(id), {
    method: "DELETE",
    headers: { [csrfHeader]: "1", [draftSellerHeader]: String(seller) },
  });
}

export async function readWatchlist(origin: URL, session: string) {
  const result = await request(new URL(watchlistPath, origin), {
    headers: { Cookie: `${sessionCookieName}=${session}` },
    redirect: "error",
  });
  return result.json() as Promise<operations["getWatchlist"]["responses"][200]["content"]["application/json"]>;
}

export async function readBrowserWatchlist(accountId: number, signal: AbortSignal) {
  const result = await request(`/api/${watchlistPath}`, {
    headers: { [watchAccountHeader]: String(accountId) },
  }, signal);
  return result.json() as Promise<PublicLotPage>;
}

export async function setAuctionWatch(id: number, accountId: number, watching: boolean, operation: string, signal: AbortSignal) {
  const result = await request(`/api/${watchlistPath}/${id}`, {
    method: watching ? "PUT" : "DELETE",
    headers: { [csrfHeader]: "1", [watchAccountHeader]: String(accountId), [watchOperationHeader]: operation },
  }, signal);
  return result.json() as Promise<components["schemas"]["PrivateWatch"]>;
}

export function isSessionRoute(method: string, path: string): boolean {
  if (path === "seller/draft") return method === "GET" || method === "POST";
  if (path === "seller/draft/publish") return method === "POST";
  if (photoRoute.test(path)) return ["GET", "POST", "DELETE"].includes(method);
  if (method === "POST" && /\/(?:prepare|complete)$/u.test(path)) {
    return photoRoute.test(path.slice(0, path.lastIndexOf("/")));
  }
  if (method === "GET" && /\/(?:preview|thumbnail)$/u.test(path)) {
    return photoRoute.test(path.slice(0, path.lastIndexOf("/")));
  }
  return (method === "GET" && (path === "account" || path === "account/settings" || path === watchlistPath))
    || ((method === "PUT" || method === "DELETE") && watchPath.test(path))
    || (method === "PATCH" && path === "account/settings")
    || (method === "POST" && (path === "auth/sign-in" || path === "auth/sign-out" || path === "admin/invites" || accountFormPaths.includes(path)));
}

export async function forwardSession(
  request: NextRequest,
  path: string,
  apiOrigin: URL,
  webOrigin: string,
  cookieName: string,
) {
  const headers = new Headers();
  if (path === "auth/password-reset") {
    const client = request.headers.get("x-lotline-client-ip");
    if (client) headers.set("x-forwarded-for", client);
  }
  const token = request.cookies.get(cookieName)?.value;
  if (token && sessionTokenPattern.test(token)) {
    headers.set("cookie", `${sessionCookieName}=${token}`);
  }

  const photoUpload = request.method === "POST" && photoRoute.test(path);
  const draftJson = request.method === "POST" && (path === "seller/draft" || path === "seller/draft/publish" || (path.endsWith("/prepare") && path.startsWith("seller/draft/")));
  const hasJsonBody = draftJson || path === "auth/sign-in" || path === "admin/invites" || accountFormPaths.includes(path) || request.method === "PATCH";
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    if (origin !== webOrigin || (fetchSite && fetchSite !== "same-origin") || request.headers.get(csrfHeader) !== "1") {
      return Response.json({ code: "origin_refused" }, { status: 403 });
    }
    headers.set("origin", origin);
    headers.set(csrfHeader, "1");
    if (hasJsonBody) {
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
        return Response.json({ code: "invalid_input" }, { status: 415 });
      }
      headers.set("content-type", "application/json");
    }
  }
  if (path.startsWith("seller/draft")) {
    const seller = request.headers.get(draftSellerHeader);
    if (request.method !== "GET" && !seller) return Response.json({ code: "invalid_input" }, { status: 422 });
    if (seller) headers.set(draftSellerHeader, seller);
    if (photoUpload) headers.set("content-type", request.headers.get("content-type") ?? "");
  }
  if (request.method === "PATCH") {
    const expectedAccount = request.headers.get(settingsAccountHeader);
    if (!expectedAccount) return Response.json({ code: "invalid_input" }, { status: 422 });
    headers.set(settingsAccountHeader, expectedAccount);
  }
  if (path === watchlistPath || watchPath.test(path)) {
    const expectedAccount = request.headers.get(watchAccountHeader);
    if (!expectedAccount) return Response.json({ code: "invalid_input" }, { status: 422 });
    headers.set(watchAccountHeader, expectedAccount);
  }
  if (watchPath.test(path)) {
    const operation = request.headers.get(watchOperationHeader);
    if (operation) headers.set(watchOperationHeader, operation);
  }
  const url = new URL(path, apiOrigin);
  if (path === "account/settings" || watchPath.test(path)) url.search = request.nextUrl.search;
  const options: RequestInit & { duplex?: "half" } = { method: request.method, headers };
  if (watchPath.test(path)) options.signal = AbortSignal.timeout(20_000);
  if (photoUpload) {
    options.body = request.body;
    options.duplex = "half";
  } else if (hasJsonBody) {
    options.body = await request.text();
  }
  const response = await proxyResponse(url, options, path === "account/settings" && request.method === "GET" ? [settingsAccountHeader] : []);
  const setCookie = response.headers.get("set-cookie");
  if (cookieName !== sessionCookieName && setCookie?.startsWith(`${sessionCookieName}=`)) {
    response.headers.set("set-cookie", cookieName + setCookie.slice(sessionCookieName.length));
  }
  return response;
}

async function proxyResponse(url: URL, options: RequestInit, additionalHeaders: string[] = []) {
  const next = await fetch(url, {
    ...options,
    redirect: "error",
    cache: "no-store",
    signal: options.signal === undefined ? AbortSignal.timeout(10_000) : options.signal,
  });
  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  for (const name of ["content-type", "x-request-id", "set-cookie", ...additionalHeaders]) {
    const value = next.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(next.body, { status: next.status, headers: responseHeaders });
}
