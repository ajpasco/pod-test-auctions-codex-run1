"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  ApiRequestError, browserSessionRevision, clearLegacyWatchStorage, onBrowserSessionChange, readBrowserAccount,
  readBrowserWatchlist, retryMessage, setAuctionWatch,
} from "../../lib/api";

type WatchState = {
  watching: boolean;
  pending: boolean;
  snapshots: Set<string>;
  needsRead?: boolean;
  failedBy?: string;
};
type Viewer = number | null | "failed" | "retrying" | undefined;

const feedbackDeadlineMs = 10_000;
const states = new Map<string, WatchState>();
const listeners = new Set<() => void>();
let verifiedAccount: Viewer;
let lastAccount: number | null | undefined;
let lastSessionRevision: string | null | undefined;
const watchRefreshers = new Map<string, () => void>();
let refreshOwner: string | undefined;
let stopSync: (() => void) | undefined;
let refreshWatchViews: (() => void) | undefined;
let observingSession = false;
let verification: AbortController | undefined;
let watchChannel: BroadcastChannel | undefined;
let watchRevision = 0;
let watchRefreshPending = false;
let watchRefreshExpired = false;
let watchRefreshTimer: ReturnType<typeof setTimeout> | undefined;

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
    if (typeof accountId === "number" || accountId === null) {
      if (accountId !== lastAccount || revision !== lastSessionRevision) states.clear();
      lastAccount = accountId;
      lastSessionRevision = revision;
    }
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
  const id = useId();
  const [refreshing, startTransition] = useTransition();
  const viewer = useSyncExternalStore(subscribe, () => verifiedAccount, serverSnapshot);
  const refreshExpired = useSyncExternalStore(subscribe, () => watchRefreshExpired && refreshOwner === id, serverSnapshot);
  const writing = useSyncExternalStore(subscribe, () => [...states.values()].some((state) => state.pending), serverSnapshot);
  useEffect(() => {
    if ((typeof viewer === "number" || viewer === null) && viewer !== accountId) router.refresh();
  }, [accountId, router, viewer]);
  useLayoutEffect(() => {
    if (!refreshing && refreshOwner === id) {
      refreshOwner = undefined;
      watchRefreshPending = false;
      watchRefreshExpired = false;
      clearTimeout(watchRefreshTimer);
      listeners.forEach((listener) => listener());
    }
  }, [id, refreshing]);
  useLayoutEffect(() => {
    watchRefreshers.set(id, () => startTransition(() => router.refresh()));
    if (!stopSync) stopSync = startWatchSync(() => router.refresh());
    // Session verification can temporarily remove every WatchSync on the page.
    if (watchRefreshPending && refreshOwner === undefined) refreshAfterWatchChange();
    return () => {
      watchRefreshers.delete(id);
      if (watchRefreshers.size) {
        if (refreshOwner === id) refreshAfterWatchChange();
        return;
      }
      refreshOwner = undefined;
      stopSync?.();
      stopSync = undefined;
      invalidateViewer();
    };
  }, [id, router, startTransition]);

  if (viewer === accountId && refreshExpired) {
    return (
      <div className="panel">
        <p className="note warn" role="alert">{retryMessage}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={writing}
            onClick={() => window.location.reload()}>Retry watch refresh</button>
        </div>
      </div>
    );
  }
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

function refreshAfterWatchChange() {
  const next = watchRefreshers.entries().next().value;
  if (!next) return;
  const [id, refresh] = next;
  // The broadcast carries no lot ID, so every displayed heart awaits the refresh.
  refreshOwner = id;
  listeners.forEach((listener) => listener());
  refresh();
}

function startWatchSync(refresh: () => void) {
  clearLegacyWatchStorage();
  refreshWatchViews = refresh;
  if (!observingSession) {
    observingSession = true;
    // Sign-out can happen on a route such as Settings with no watch controls mounted.
    onBrowserSessionChange(() => {
      states.clear();
      invalidateViewer();
      if (refreshWatchViews) {
        verifyViewer();
        refreshWatchViews();
      }
    });
  }
  // Writes and invalidations can outlive the route that displayed the heart.
  if (!watchChannel && typeof BroadcastChannel !== "undefined") {
    watchChannel = new BroadcastChannel("lotline:watch-change");
    watchChannel.onmessage = () => {
      watchRevision += 1;
      if (!watchRefreshPending) {
        watchRefreshTimer = setTimeout(() => {
          watchRefreshExpired = true;
          listeners.forEach((listener) => listener());
        }, feedbackDeadlineMs);
      }
      watchRefreshPending = true;
      refreshAfterWatchChange();
    };
  }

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
  window.addEventListener("pagehide", hideBeforeFreeze);
  window.addEventListener("pageshow", verifyAfterRestore);
  return () => {
    refreshWatchViews = undefined;
    window.removeEventListener("focus", verifyOnFocus);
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

export function WatchButton({ accountId, id, title, watched, snapshot, showSharedError = false, media }: {
  accountId: number;
  id: number;
  title: string;
  watched: boolean;
  snapshot: string;
  showSharedError?: boolean;
  media?: ReactNode;
}) {
  const router = useRouter();
  const key = `${accountId}/${id}`;
  const state = useSyncExternalStore(subscribe, () => states.get(key), serverSnapshot);
  const viewer = useSyncExternalStore(subscribe, () => verifiedAccount, serverSnapshot);
  const refreshing = useSyncExternalStore(subscribe, () => watchRefreshPending, serverSnapshot);
  // Views displayed during a write can hold a server snapshot from before it committed.
  // Apply the confirmation to those views while fresh reads supply their own state.
  const watching = state && (state.pending || state.snapshots.has(snapshot)) ? state.watching : watched;
  const pending = state?.pending ?? false;
  const view = useId();
  const [attempts, setAttempts] = useState<readonly string[]>([]);
  const failedHere = useSyncExternalStore(subscribe, () =>
    attempts.some((attempt) => states.get(attempt)?.failedBy === view), serverSnapshot);
  const error = failedHere || (showSharedError && state?.failedBy !== undefined);

  useLayoutEffect(() => {
    const active = states.get(key);
    if (active?.pending) active.snapshots.add(snapshot);
  }, [key, snapshot, pending]);

  async function toggle(readOnly = false) {
    if (verifiedAccount !== accountId || watchRefreshPending || states.get(key)?.pending) return;
    const sessionRevision = browserSessionRevision();
    const revision = watchRevision;
    let writing: WatchState = { watching, pending: true, snapshots: new Set([snapshot]) };
    const isCurrentSession = () => {
      if (states.get(key) !== writing) return false;
      if (sessionRevision === browserSessionRevision()) return true;
      publish(key, undefined);
      return false;
    };
    publish(key, writing);
    setAttempts((previous) => previous.includes(key) ? previous : [...previous, key]);
    let saved: boolean | undefined;
    let failedBy: string | undefined;
    if (!readOnly) {
      const deadline = setTimeout(() => {
        if (!isCurrentSession()) return;
        writing = { ...writing, failedBy: view };
        publish(key, writing);
      }, feedbackDeadlineMs);
      try {
        const confirmed = await setAuctionWatch(id, accountId, !watching);
        saved = confirmed.watching;
      } catch {
        // A lost response can follow a committed write.
        failedBy = view;
      } finally {
        clearTimeout(deadline);
      }
      if (!isCurrentSession()) return;
      if (failedBy) {
        writing = { ...writing, failedBy };
        publish(key, writing);
      }
      watchChannel?.postMessage(null);
    }
    if (saved === undefined || revision !== watchRevision) {
      // A concurrent change can supersede the write response. Keep the heart
      // disabled until a read that spans no further invalidation has finished.
      const deadline = AbortSignal.timeout(feedbackDeadlineMs);
      try {
        let readRevision: number;
        do {
          readRevision = watchRevision;
          const list = await readBrowserWatchlist(accountId, deadline);
          if (!isCurrentSession()) return;
          saved = list.items.some((lot) => lot.auction_id === id);
        } while (readRevision !== watchRevision);
      } catch (error) {
        if (!isCurrentSession()) return;
        if (error instanceof ApiRequestError && (error.status === 401 || error.status === 409)) {
          states.clear();
          invalidateViewer();
          verifyViewer();
          router.refresh();
          return;
        }
        saved = undefined;
        failedBy = view;
      }
    }
    publish(key, {
      watching: saved ?? watching, pending: false, snapshots: writing.snapshots, needsRead: saved === undefined, failedBy,
    });
    router.refresh();
  }

  const busy = pending || refreshing;
  const button = viewer === accountId && (
    <button type="button" className="watch icon-button" aria-label={`${watching ? "Unwatch" : "Watch"} ${title}`}
      aria-pressed={watching} aria-busy={busy} disabled={busy || state?.needsRead} onClick={() => void toggle()}>
      <Heart />
    </button>
  );
  const feedback = viewer === accountId && (error || state?.needsRead) && (
    <>
      {error && <p className="note warn" role="alert">{retryMessage}</p>}
      {state?.needsRead && (
        <button type="button" className="button" disabled={busy} onClick={() => void toggle(true)}>Retry watch status</button>
      )}
    </>
  );

  return (
    <>
      {media ? <div className="media">{media}{button}</div> : button}
      {media && feedback ? <div className="card-copy">{feedback}</div> : feedback}
    </>
  );
}
