"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { browserSessionRevision, onBrowserSessionChange, readBrowserAccount, retryMessage, setAuctionWatch } from "../../lib/api";

type WatchState = { watching: boolean; pending: boolean; snapshots: Set<string> };
type Viewer = number | null | "failed" | "retrying" | undefined;

const states = new Map<string, WatchState>();
const watchChangePrefix = "lotline:watch-change:";
const listeners = new Set<() => void>();
let verifiedAccount: Viewer;
let syncCount = 0;
let stopSync: (() => void) | undefined;
let verification: AbortController | undefined;

function watchRevision(key: string) {
  try {
    return window.localStorage.getItem(watchChangePrefix + key);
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

function invalidateViewer() {
  verification?.abort();
  verification = undefined;
  verifiedAccount = undefined;
  listeners.forEach((listener) => listener());
}

function verifyViewer(retry = false) {
  if (verification) return;
  const check = new AbortController();
  verification = check;
  const revision = browserSessionRevision();
  if (retry) {
    verifiedAccount = "retrying";
    listeners.forEach((listener) => listener());
  }

  function finish(accountId: Viewer) {
    if (check.signal.aborted) return;
    verification = undefined;
    if (revision !== browserSessionRevision()) return;
    verifiedAccount = accountId;
    listeners.forEach((listener) => listener());
  }

  void readBrowserAccount(check.signal).then(
    (account) => finish(account?.id ?? null),
    () => finish("failed"),
  );
}

export function WatchSync({ accountId }: { accountId: number }) {
  const router = useRouter();
  const viewer = useSyncExternalStore(subscribe, () => verifiedAccount, serverSnapshot);
  useEffect(() => {
    if ((typeof viewer === "number" || viewer === null) && viewer !== accountId) router.refresh();
  }, [accountId, router, viewer]);
  useLayoutEffect(() => {
    syncCount += 1;
    if (!stopSync) stopSync = startWatchSync(() => router.refresh());
    return () => {
      syncCount -= 1;
      if (syncCount > 0) return;
      stopSync?.();
      stopSync = undefined;
      invalidateViewer();
    };
  }, [router]);

  if (viewer !== "failed" && viewer !== "retrying") return null;
  return (
    <div className="panel" aria-busy={viewer === "retrying"}>
      <p className="note warn" role="alert">{retryMessage}</p>
      <div className="actions">
        <button type="button" className="primary" disabled={viewer === "retrying"} onClick={() => verifyViewer(true)}>
          {viewer === "retrying" ? "Loading account…" : "Retry account"}
        </button>
      </div>
    </div>
  );
}

function startWatchSync(refresh: () => void) {
  function refreshWatches(event: StorageEvent) {
    if (!event.key?.startsWith(watchChangePrefix)) return;
    const key = event.key.slice(watchChangePrefix.length);
    if (!states.get(key)?.pending) publish(key, undefined);
    refresh();
  }

  const stop = onBrowserSessionChange(() => {
    states.clear();
    invalidateViewer();
    verifyViewer();
    refresh();
  });
  if (verifiedAccount === undefined) verifyViewer();
  function verifyOnFocus() {
    flushSync(invalidateViewer);
    verifyViewer();
  }
  function hideBeforeFreeze(event: PageTransitionEvent) {
    if (event.persisted) flushSync(invalidateViewer);
  }
  function verifyAfterRestore(event: PageTransitionEvent) {
    if (!event.persisted) return;
    verifyViewer();
    refresh();
  }
  window.addEventListener("focus", verifyOnFocus);
  window.addEventListener("storage", refreshWatches);
  window.addEventListener("pagehide", hideBeforeFreeze);
  window.addEventListener("pageshow", verifyAfterRestore);
  return () => {
    stop();
    window.removeEventListener("focus", verifyOnFocus);
    window.removeEventListener("storage", refreshWatches);
    window.removeEventListener("pagehide", hideBeforeFreeze);
    window.removeEventListener("pageshow", verifyAfterRestore);
  };
}

export function Heart() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.8 8.7c0 4.1-8.8 9.6-8.8 9.6s-8.8-5.5-8.8-9.6c0-4.1 5.2-6.5 8.8-2.1 3.6-4.4 8.8-2 8.8 2.1Z" />
    </svg>
  );
}

export function WatchButton({ accountId, id, title, watched, snapshot }: {
  accountId: number;
  id: number;
  title: string;
  watched: boolean;
  snapshot: string;
}) {
  const router = useRouter();
  const key = `${accountId}/${id}`;
  const state = useSyncExternalStore(subscribe, () => states.get(key), serverSnapshot);
  const viewer = useSyncExternalStore(subscribe, () => verifiedAccount, serverSnapshot);
  // Views displayed during a write can hold a server snapshot from before it committed.
  // Apply the confirmation to those views while fresh reads supply their own state.
  const watching = state && (state.pending || state.snapshots.has(snapshot)) ? state.watching : watched;
  const pending = state?.pending ?? false;
  const [error, setError] = useState(false);

  useLayoutEffect(() => {
    const active = states.get(key);
    if (active?.pending) active.snapshots.add(snapshot);
  }, [key, snapshot, pending]);

  async function toggle() {
    if (verifiedAccount !== accountId || states.get(key)?.pending) return;
    const sessionRevision = browserSessionRevision();
    const revision = watchRevision(key);
    const writing = { watching, pending: true, snapshots: new Set([snapshot]) };
    const isCurrentSession = () => {
      if (states.get(key) !== writing) return false;
      if (sessionRevision === browserSessionRevision()) return true;
      publish(key, undefined);
      return false;
    };
    publish(key, writing);
    setError(false);
    try {
      const confirmed = await setAuctionWatch(id, accountId, !watching);
      if (!isCurrentSession()) return;
      // Cross-tab changes can commit while this response is in transit.
      publish(key, revision === watchRevision(key)
        ? { watching: confirmed.watching, pending: false, snapshots: writing.snapshots }
        : undefined);
    } catch {
      if (!isCurrentSession()) return;
      // The write may have committed. Let the refreshed server props replace the local override.
      publish(key, undefined);
      setError(true);
    }
    router.refresh();
    try {
      window.localStorage.setItem(watchChangePrefix + key, crypto.randomUUID());
    } catch {
      // Other tabs can still read the saved state on their next navigation.
    }
  }

  if (viewer !== accountId) return null;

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
