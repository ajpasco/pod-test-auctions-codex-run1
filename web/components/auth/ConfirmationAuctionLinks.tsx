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

export function SellFromAuction({ lotId, bidIntent = false, navigation = false }: {
  lotId: string;
  bidIntent?: boolean;
  navigation?: boolean;
}) {
  const auction = `/lots/${lotId}${bidIntent ? "?intent=bid" : ""}`;
  return (
    // A document navigation gives Sell its own history entry for this auction.
    <a className={navigation ? undefined : "button"} href={`/sell#${auction}`}>
      {navigation ? "Sell" : "Sell an item"}
    </a>
  );
}

const subscribe = () => () => {};
const serverOrigin = () => null;

export function SellConfirmationReturn({ accountId }: { accountId: number }) {
  const key = originKey(accountId);
  const auction = useSyncExternalStore(subscribe, () =>
    auctionPath(window.location.hash.slice(1)) ?? auctionPath(window.history.state?.[key]),
  serverOrigin);

  useEffect(() => {
    if (!auction || auctionPath(window.location.hash.slice(1)) !== auction) return;
    // Keep the origin with this Sell visit across reloads and history navigation.
    window.history.replaceState(
      { ...window.history.state, [key]: auction },
      "",
      window.location.pathname + window.location.search,
    );
  }, [auction, key]);

  return auction
    ? <a className="button" href={auction}>Back to auction</a>
    : <Link className="button" href="/browse">Browse lots</Link>;
}
