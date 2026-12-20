"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { formatCountdown, formatDate } from "../../lib/format";

const CatalogTime = createContext({ now: 0, viewerTime: false });

function subscribe(tick: () => void) {
  const interval = window.setInterval(tick, 1000);
  return () => window.clearInterval(interval);
}

function currentSecond() {
  return Math.floor(Date.now() / 1000);
}

export function CatalogClock({ renderedAt, children }: { renderedAt: number; children: ReactNode }) {
  const browserSecond = useSyncExternalStore(subscribe, currentSecond, () => null);
  return (
    <CatalogTime.Provider value={{
      now: browserSecond ?? renderedAt,
      viewerTime: browserSecond !== null,
    }}>
      {children}
    </CatalogTime.Provider>
  );
}

export function LotCountdown({ end, featured = false }: { end: string; featured?: boolean }) {
  const { now, viewerTime } = useContext(CatalogTime);
  const seconds = (Date.parse(end) - now * 1000) / 1000;
  const soon = seconds > 0 && seconds < 15 * 60;
  const date = formatDate(end, viewerTime ? undefined : "UTC");
  const classes = featured ? "feature-countdown" : "countdown";
  return (
    <time className={soon ? `${classes} soon` : classes} dateTime={end} title={date}>
      {soon && <span className="sr-only">Ending soon, </span>}
      {seconds > 0 ? formatCountdown(seconds) : "Ended"}
      <span className="sr-only"> · {date}</span>
    </time>
  );
}
