import { cookies, headers } from "next/headers";
import { readAccount, sessionCookieName, sessionTokenPattern } from "./api";
import { webSettings } from "./env";
import { isLotId } from "./lot-id";

export { isLotId } from "./lot-id";

export function signInForLot(id: string, intent: "bid" | "watch" = "bid"): string {
  return `/sign-in?lot=${encodeURIComponent(id)}&intent=${intent}`;
}

export function signInDestination(lot?: string | string[], intent?: string | string[]): string {
  if ((intent === "bid" || intent === "watch") && typeof lot === "string" && isLotId(lot)) {
    return `/lots/${lot}${intent === "bid" ? "?intent=bid" : ""}`;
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
