"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { isLotId } from "../../lib/lot-id";

function auctionPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^\/lots\/([0-9]+)(\?intent=bid)?$/.exec(value);
  return match && isLotId(match[1]) ? value : null;
}

function originKey(accountId: number) {
  return `confirmation-sell-origin:${accountId}`;
}

export function SellFromAuction({ accountId, lotId, bidIntent = false, navigation = false }: {
  accountId: number;
  lotId: string;
  bidIntent?: boolean;
  navigation?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- Give Sell its own history entry for this auction.
    <a className={navigation ? undefined : "button"} href="/sell" onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      try {
        sessionStorage.setItem(originKey(accountId), `/lots/${lotId}${bidIntent ? "?intent=bid" : ""}`);
      } catch {
        // Sell can still open when the browser disables storage.
      }
    }}>{navigation ? "Sell" : "Sell an item"}</a>
  );
}

const subscribe = () => () => {};
const serverOrigin = () => null;

export function SellConfirmationReturn({ accountId }: { accountId: number }) {
  const key = originKey(accountId);
  const auction = useSyncExternalStore(subscribe, () => {
    try {
      return auctionPath(sessionStorage.getItem(key)) ?? auctionPath(window.history.state?.[key]);
    } catch {
      return null;
    }
  }, serverOrigin);

  useEffect(() => {
    if (!auction) return;
    // Keep the origin with this Sell visit across reloads and history navigation.
    window.history.replaceState({ ...window.history.state, [key]: auction }, "");
    sessionStorage.removeItem(key);
  }, [auction, key]);

  return auction
    ? <a className="button" href={auction}>Back to auction</a>
    : <Link className="button" href="/browse">Browse lots</Link>;
}
