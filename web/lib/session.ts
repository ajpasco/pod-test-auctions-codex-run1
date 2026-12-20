import { cookies } from "next/headers";
import { readAccount, sessionCookieName } from "./api";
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
  return "/browse";
}

export async function currentAccount() {
  const token = (await cookies()).get(sessionCookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return readAccount(webSettings().apiUrl, token);
}
