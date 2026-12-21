"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { browserSessionRevision, onBrowserSessionChange, retryMessage, setAuctionWatch } from "../../lib/api";

type WatchState = { watching: boolean; pending: boolean };

const states = new Map<string, WatchState>();
const watchChangeKey = "lotline:watch-change";
const listeners = new Set<() => void>();

function watchRevision() {
  try {
    return window.localStorage.getItem(watchChangeKey);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(key: string, state: WatchState | undefined) {
  if (state) states.set(key, state);
  else states.delete(key);
  listeners.forEach((listener) => listener());
}

const serverSnapshot = () => undefined;

export function WatchSync() {
  const router = useRouter();
  useEffect(() => {
    function refreshWatches(event: StorageEvent) {
      if (event.key !== watchChangeKey) return;
      for (const [key, state] of states) {
        if (!state.pending) states.delete(key);
      }
      listeners.forEach((listener) => listener());
      router.refresh();
    }

    const stop = onBrowserSessionChange(() => {
      states.clear();
      listeners.forEach((listener) => listener());
      router.refresh();
    });
    window.addEventListener("storage", refreshWatches);
    return () => {
      stop();
      window.removeEventListener("storage", refreshWatches);
    };
  }, [router]);
  return null;
}

export function Heart() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.8 8.7c0 4.1-8.8 9.6-8.8 9.6s-8.8-5.5-8.8-9.6c0-4.1 5.2-6.5 8.8-2.1 3.6-4.4 8.8-2 8.8 2.1Z" />
    </svg>
  );
}

export function WatchButton({ accountId, id, title, watched }: {
  accountId: number;
  id: number;
  title: string;
  watched: boolean;
}) {
  const router = useRouter();
  const key = `${accountId}/${id}`;
  const state = useSyncExternalStore(subscribe, () => states.get(key), serverSnapshot);
  const watching = state?.watching ?? watched;
  const pending = state?.pending ?? false;
  const [error, setError] = useState(false);

  async function toggle() {
    const previous = states.get(key);
    if (previous?.pending) return;
    const sessionRevision = browserSessionRevision();
    const revision = watchRevision();
    const writing = { watching, pending: true };
    const isCurrentSession = () =>
      states.get(key) === writing && sessionRevision === browserSessionRevision();
    publish(key, writing);
    setError(false);
    try {
      const confirmed = await setAuctionWatch(id, accountId, !watching);
      if (!isCurrentSession()) return;
      // Cross-tab changes can commit while this response is in transit.
      publish(key, revision === watchRevision() ? { watching: confirmed.watching, pending: false } : undefined);
    } catch {
      if (!isCurrentSession()) return;
      publish(key, revision === watchRevision() ? previous : undefined);
      setError(true);
      router.refresh();
      return;
    }
    router.refresh();
    try {
      window.localStorage.setItem(watchChangeKey, crypto.randomUUID());
    } catch {
      // Other tabs can still read the saved state on their next navigation.
    }
  }

  return (
    <>
      <button type="button" className="watch icon-button" aria-label={`${watching ? "Unwatch" : "Watch"} ${title}`}
        aria-pressed={watching} aria-busy={pending} disabled={pending} onClick={toggle}>
        <Heart />
      </button>
      {error && <p className="note warn" role="alert">{retryMessage}</p>}
    </>
  );
}
