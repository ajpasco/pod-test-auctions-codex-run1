"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { catalogClockOffset } from "../../lib/api";
import { formatCountdown, formatDate } from "../../lib/format";

const CatalogTime = createContext<number | null | undefined>(undefined);

function createClock() {
  let now: number | null = null;

  return {
    subscribe(tick: () => void) {
      let active = true;
      let interval: number | undefined;
      void catalogClockOffset().then((serverOffset) => {
        if (!active) return;
        function update() {
          now = serverOffset + performance.now();
          tick();
        }
        update();
        interval = window.setInterval(update, 1000);
      }, () => {
        // Keep showing the deadline until a server clock sample is available.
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

export function CatalogClock({ children }: { children: ReactNode }) {
  const [{ subscribe, getSnapshot }] = useState(createClock);
  const now = useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  return <CatalogTime.Provider value={now}>{children}</CatalogTime.Provider>;
}

export function LotCountdown({ end, featured = false }: { end: string; featured?: boolean }) {
  const now = useContext(CatalogTime);
  const seconds = now == null ? null : (Date.parse(end) - now) / 1000;
  const soon = seconds !== null && seconds > 0 && seconds < 15 * 60;
  const date = formatDate(end, now === undefined ? "UTC" : undefined);
  const classes = featured ? "feature-countdown" : "countdown";
  const deadline = (
    <time className={soon ? `${classes} soon` : classes} dateTime={end} title={date}>
      {soon && <span className="sr-only">Ending soon, </span>}
      {seconds === null ? date : seconds > 0 ? formatCountdown(seconds) : "Ended"}
      {seconds !== null && <span className="sr-only"> · {date}</span>}
    </time>
  );
  if (!featured) return deadline;
  return (
    <span>
      <small className="muted">{seconds === null ? "Deadline" : "Ends in"}</small>
      <strong>{deadline}</strong>
    </span>
  );
}
