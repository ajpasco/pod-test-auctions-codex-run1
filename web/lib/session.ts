import { cookies, headers } from "next/headers";
import { readAccount, sessionCookieName, sessionTokenPattern } from "./api";
import { webSettings } from "./env";

const lotId = /^[1-9][0-9]{0,18}$/;

export function isLotId(id: string): boolean {
  return lotId.test(id) && BigInt(id) <= 9_223_372_036_854_775_807n;
}

export function signInForLot(id: string): string {
  return `/sign-in?lot=${encodeURIComponent(id)}&intent=bid`;
}

export function signInDestination(lot?: string | string[], intent?: string | string[]): string {
  if (intent === "bid" && typeof lot === "string" && isLotId(lot)) {
    return `/lots/${lot}?intent=bid`;
  }
  if (intent === "confirm-email") return "/confirm-email";
  return "/browse";
}

export function browserSessionCookie(host: string | null, hosted: boolean): string {
  if (hosted) return sessionCookieName;
  // Browsers scope cookies by hostname and path. Local checkouts also differ by port.
  const port = host?.match(/^(?:localhost|127\.0\.0\.1):(\d{1,5})$/)?.[1];
  return `${sessionCookieName}_local_${port ?? "default"}`;
}

export async function currentSession() {
  const { hosted } = webSettings();
  const [requestCookies, requestHeaders] = await Promise.all([cookies(), headers()]);
  const cookieName = browserSessionCookie(requestHeaders.get("host"), hosted);
  const token = requestCookies.get(cookieName)?.value;
  return token && sessionTokenPattern.test(token) ? token : null;
}

export async function currentAccount() {
  const token = await currentSession();
  return token ? readAccount(webSettings().apiUrl, token) : null;
}
