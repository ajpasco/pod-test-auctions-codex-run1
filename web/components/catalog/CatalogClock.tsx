"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { catalogClockOffset, retryMessage } from "../../lib/api";
import { formatCountdown, formatDate } from "../../lib/format";

const CatalogTime = createContext<number | null | undefined>(undefined);

function createClock() {
  let reading: number | null | "failed" | "retrying" = null;
  let retry: (() => void) | undefined;

  return {
    subscribe(tick: () => void) {
      const lifetime = new AbortController();
      let interval: number | undefined;
      function setReading(next: typeof reading) {
        reading = next;
        tick();
      }
      function sample() {
        void catalogClockOffset(lifetime.signal).then((serverOffset) => {
          if (lifetime.signal.aborted) return;
          const update = () => setReading(serverOffset + performance.now());
          update();
          interval = window.setInterval(update, 1000);
        }, () => {
          if (!lifetime.signal.aborted) setReading("failed");
        });
      }
      retry = () => {
        if (reading !== "failed") return;
        setReading("retrying");
        sample();
      };
      setReading(null);
      sample();
      return () => {
        retry = undefined;
        lifetime.abort();
        window.clearInterval(interval);
      };
    },
    getSnapshot() {
      return reading;
    },
    retry() {
      retry?.();
    },
  };
}

export function CatalogClock({ children }: { children: ReactNode }) {
  const [{ subscribe, getSnapshot, retry }] = useState(createClock);
  const reading = useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  const retrying = reading === "retrying";
  const now = typeof reading === "string" ? null : reading;
  return (
    <CatalogTime.Provider value={now}>
      {(reading === "failed" || retrying) && (
        <p className="note actions warn" aria-busy={retrying}>
          <span role="alert">{retryMessage}</span>
          <button type="button" disabled={retrying} onClick={retry}>
            {retrying ? "Syncing countdowns…" : "Retry countdowns"}
          </button>
        </p>
      )}
      {children}
    </CatalogTime.Provider>
  );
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
