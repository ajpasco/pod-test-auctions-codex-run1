"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { catalogClockOffset } from "../../lib/api";
import { formatCountdown, formatDate } from "../../lib/format";

const CatalogTime = createContext({ now: 0, viewerTime: false });

function createClock(renderedAt: number) {
  let now: number | null = null;

  return {
    subscribe(tick: () => void) {
      let active = true;
      let offset = (now ?? renderedAt) - performance.now();
      function update() {
        now = offset + performance.now();
        tick();
      }
      update();
      const interval = window.setInterval(update, 1000);
      void catalogClockOffset().then((serverOffset) => {
        if (!active) return;
        offset = serverOffset;
        update();
      }, () => {
        // Keep advancing from the render time if the clock sample is unavailable.
      });
      return () => {
        active = false;
        window.clearInterval(interval);
      };
    },
    getSnapshot() {
      return now;
    },
  };
}

export function CatalogClock({ renderedAt, children }: { renderedAt: number; children: ReactNode }) {
  const { subscribe, getSnapshot } = useMemo(() => createClock(renderedAt), [renderedAt]);
  const now = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return (
    <CatalogTime.Provider value={{
      now: now ?? renderedAt,
      viewerTime: now !== null,
    }}>
      {children}
    </CatalogTime.Provider>
  );
}

export function LotCountdown({ end, featured = false }: { end: string; featured?: boolean }) {
  const { now, viewerTime } = useContext(CatalogTime);
  const seconds = (Date.parse(end) - now) / 1000;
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
