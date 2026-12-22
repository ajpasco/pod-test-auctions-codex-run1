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
      let request: AbortController | undefined;
      let interval: number | undefined;
      function setReading(next: typeof reading) {
        reading = next;
        tick();
      }
      function stop() {
        request?.abort();
        window.clearInterval(interval);
      }
      function sample(pending: "retrying" | null = null) {
        stop();
        const controller = new AbortController();
        request = controller;
        const wallStart = Date.now();
        const monotonicStart = performance.now();
        setReading(pending);
        void catalogClockOffset(controller.signal).then((serverOffset) => {
          if (controller.signal.aborted) return;
          const update = () => {
            const monotonicNow = performance.now();
            // On some systems the monotonic clock pauses during sleep.
            if (Date.now() - wallStart - (monotonicNow - monotonicStart) > 500) {
              sample(pending);
              return;
            }
            setReading(serverOffset + monotonicNow);
          };
          interval = window.setInterval(update, 1000);
          update();
        }, () => {
          if (!controller.signal.aborted) setReading("failed");
        });
      }
      function visibilityChanged() {
        if (document.hidden) {
          stop();
          setReading(null);
        } else {
          sample();
        }
      }
      function pageShown(event: PageTransitionEvent) {
        if (event.persisted && !document.hidden) sample();
      }
      retry = () => {
        if (reading === "failed") sample("retrying");
      };
      document.addEventListener("visibilitychange", visibilityChanged);
      window.addEventListener("pageshow", pageShown);
      visibilityChanged();
      return () => {
        retry = undefined;
        document.removeEventListener("visibilitychange", visibilityChanged);
        window.removeEventListener("pageshow", pageShown);
        stop();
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

export function LotCountdown({ end, featured = false, inline = false }: {
  end: string; featured?: boolean; inline?: boolean;
}) {
  const now = useContext(CatalogTime);
  const seconds = now == null ? null : (Date.parse(end) - now) / 1000;
  const soon = seconds !== null && seconds > 0 && seconds < 15 * 60;
  const date = formatDate(end, now === undefined ? "UTC" : undefined);
  const classes = featured ? "feature-countdown" : "countdown";
  const deadline = (
    <time className={inline ? undefined : soon ? `${classes} soon` : classes} dateTime={end} title={date}>
      {soon && <span className="sr-only">Ending soon, </span>}
      {seconds === null ? date : seconds > 0 ? formatCountdown(seconds) : "Ended"}
      {seconds !== null && <span className="sr-only"> · {date}</span>}
    </time>
  );
  if (!featured) return deadline;
  const label = seconds === null ? "Deadline" : seconds > 0 ? "Ends in" : "Status";
  return (
    <span>
      <small className="muted">{label}</small>
      <strong>{deadline}</strong>
    </span>
  );
}
