"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  ApiRequestError, browserSessionRevision, clearLegacyWatchStorage, onBrowserSessionChange, readBrowserAccount,
  readBrowserWatchlist, retryMessage, setAuctionWatch, watchReloadRecoveryKey,
} from "../../lib/api";

type WatchOperation = { id: string; watching: boolean };
type WatchState = {
  watching?: boolean;
  snapshots: Set<string>;
  pendingSnapshots?: Set<string>;
  operation?: WatchOperation;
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
const watchRefreshers = new Map<string, { refresh: () => void; detail: boolean }>();
let refreshOwner: string | undefined;
let stopSync: (() => void) | undefined;
let refreshWatchViews: (() => void) | undefined;
let observingSession = false;
let verification: AbortController | undefined;
let watchChannel: BroadcastChannel | undefined;
let watchRevision = 0;
let watchRefreshPending = false;
let watchRefreshBlocksWrites = false;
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

type ReloadRecovery = {
  accountId: number;
  sessionRevision: string | null;
  expires: number;
  writes: { key: string; operation: string; watching: boolean }[];
};

function reloadWatchViews(accountId: number) {
  const writes = [...states].flatMap(([key, state]) =>
    key.startsWith(`${accountId}/`) && state.operation
      // Keep the recovery record's pre-write boolean for reloads across deployments.
      ? [{ key, operation: state.operation.id, watching: !state.operation.watching }]
      : []);
  if (writes.length) {
    const recovery: ReloadRecovery = {
      accountId, writes, sessionRevision: browserSessionRevision(), expires: Date.now() + 60_000,
    };
    try {
      window.sessionStorage.setItem(watchReloadRecoveryKey, JSON.stringify(recovery));
    } catch {
      // Storage may be disabled. Reload still reads the account's committed state.
    }
  }
  window.location.reload();
}

function restoreWatchWrites(accountId: number | null, sessionRevision: string | null) {
  try {
    const stored = window.sessionStorage.getItem(watchReloadRecoveryKey);
    if (!stored) return;
    window.sessionStorage.removeItem(watchReloadRecoveryKey);
    const recovery = JSON.parse(stored) as ReloadRecovery;
    if (recovery?.accountId !== accountId || recovery.sessionRevision !== sessionRevision ||
        !(recovery.expires > Date.now()) || !Array.isArray(recovery.writes)) return;
    for (const write of recovery.writes) {
      if (!write?.key?.startsWith(`${accountId}/`) || typeof write.operation !== "string" ||
          typeof write.watching !== "boolean" || states.has(write.key)) continue;
      states.set(write.key, {
        operation: { id: write.operation, watching: !write.watching }, pendingSnapshots: new Set(),
        snapshots: new Set(), failedBy: watchReloadRecoveryKey,
      });
    }
  } catch {
    // An unavailable or invalid recovery record has no effect on the server snapshot.
  }
}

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
      restoreWatchWrites(accountId, revision);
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

export function WatchSync({ accountId, detail = false }: { accountId: number; detail?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [refreshing, startTransition] = useTransition();
  const viewer = useSyncExternalStore(subscribe, () => verifiedAccount, serverSnapshot);
  const refreshExpired = useSyncExternalStore(subscribe, () => {
    if (!watchRefreshExpired) return false;
    // Browse can remain mounted behind a modal lot detail.
    const detailId = [...watchRefreshers].find(([, view]) => view.detail)?.[0];
    return (detailId ?? refreshOwner) === id;
  }, serverSnapshot);
  useEffect(() => {
    if ((typeof viewer === "number" || viewer === null) && viewer !== accountId) router.refresh();
  }, [accountId, router, viewer]);
  useLayoutEffect(() => {
    if (!refreshing && refreshOwner === id) {
      refreshOwner = undefined;
      watchRefreshPending = false;
      watchRefreshBlocksWrites = false;
      watchRefreshExpired = false;
      clearTimeout(watchRefreshTimer);
      listeners.forEach((listener) => listener());
    }
  }, [id, refreshing]);
  useLayoutEffect(() => {
    watchRefreshers.set(id, { refresh: () => startTransition(() => router.refresh()), detail });
    if (!stopSync) stopSync = startWatchSync(() => router.refresh());
    // Session verification can temporarily remove every WatchSync on the page.
    if (watchRefreshPending && refreshOwner === undefined) refreshAfterWatchChange();
    else if (watchRefreshExpired) listeners.forEach((listener) => listener());
    return () => {
      watchRefreshers.delete(id);
      if (watchRefreshers.size) {
        if (refreshOwner === id) refreshAfterWatchChange();
        else if (watchRefreshExpired) listeners.forEach((listener) => listener());
        return;
      }
      refreshOwner = undefined;
      stopSync?.();
      stopSync = undefined;
      invalidateViewer();
    };
  }, [detail, id, router, startTransition]);

  if (viewer === accountId && refreshExpired) {
    return (
      <div className="panel">
        <p className="note warn" role="alert">{retryMessage}</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => reloadWatchViews(accountId)}>
            Retry watch refresh
          </button>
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
  if (!watchRefreshPending) {
    watchRefreshPending = true;
    watchRefreshTimer = setTimeout(() => {
      watchRefreshExpired = true;
      listeners.forEach((listener) => listener());
    }, feedbackDeadlineMs);
  }
  const next = watchRefreshers.entries().next().value;
  if (!next) return;
  const [id, { refresh }] = next;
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
      // The broadcast carries no lot ID, so every displayed heart awaits the refresh.
      watchRefreshBlocksWrites = true;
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
  const refreshing = useSyncExternalStore(subscribe, () => watchRefreshBlocksWrites, serverSnapshot);
  // Only a confirmed result can override its known server snapshots.
  // A fresh read can reflect a committed write before the response arrives.
  const watching = state?.snapshots.has(snapshot) ? state.watching ?? watched : watched;
  const pending = state?.pendingSnapshots !== undefined;
  const view = useId();
  const [attempts, setAttempts] = useState<readonly string[]>([]);
  const failedHere = useSyncExternalStore(subscribe, () =>
    attempts.some((attempt) => states.get(attempt)?.failedBy === view), serverSnapshot);
  const error = failedHere || (showSharedError && state?.failedBy !== undefined);

  useLayoutEffect(() => {
    states.get(key)?.pendingSnapshots?.add(snapshot);
  }, [key, snapshot, pending]);

  async function toggle(action: "write" | "replay" | "read" = "write") {
    const previous = states.get(key);
    const replay = action === "replay";
    if (verifiedAccount !== accountId) return;
    if (replay ? !previous?.operation || !previous.failedBy : previous?.pendingSnapshots || watchRefreshBlocksWrites) return;
    const sessionRevision = browserSessionRevision();
    const revision = watchRevision;
    const operation = action === "read" ? undefined
      : previous?.operation ?? { id: crypto.randomUUID(), watching: !watching };
    const pendingSnapshots = new Set(replay ? previous?.pendingSnapshots : undefined);
    pendingSnapshots.add(snapshot);
    let writing: WatchState = {
      watching: previous?.watching, snapshots: previous?.snapshots ?? new Set(), pendingSnapshots, operation,
    };
    const isCurrentSession = (current: WatchState | undefined) => {
      if (!current || states.get(key) !== current) return false;
      if (sessionRevision === browserSessionRevision()) return true;
      publish(key, undefined);
      return false;
    };
    const isCurrentAttempt = () => isCurrentSession(writing);
    publish(key, writing);
    setAttempts((previous) => previous.includes(key) ? previous : [...previous, key]);
    let saved: boolean | undefined;
    let failedBy: string | undefined;
    let reconcile = replay;
    function verifyChangedSession(error: unknown) {
      if (!(error instanceof ApiRequestError) || (error.status !== 401 && error.code !== "watch_account_changed")) {
        return false;
      }
      states.clear();
      invalidateViewer();
      verifyViewer();
      router.refresh();
      return true;
    }
    if (operation) {
      const deadline = setTimeout(() => {
        if (!isCurrentAttempt()) return;
        writing = { ...writing, failedBy: view };
        publish(key, writing);
      }, feedbackDeadlineMs);
      const submit = async () => {
        const confirmation = await setAuctionWatch(id, accountId, operation.watching, operation.id,
          AbortSignal.timeout(replay ? feedbackDeadlineMs : 2 * feedbackDeadlineMs));
        saved = confirmation.watching;
      };
      try {
        await submit();
      } catch (error) {
        if (!isCurrentAttempt() || verifyChangedSession(error)) return;
        failedBy = view;
        // These responses reject the first attempt before the mutation starts.
        const rejected = !replay && error instanceof ApiRequestError &&
          ["database_unavailable", "origin_refused", "invalid_input", "not_found"].includes(error.code);
        if (!rejected) {
          reconcile = true;
          if (!replay && !writing.failedBy) {
            try {
              await submit();
            } catch (retryError) {
              if (!isCurrentAttempt() || verifyChangedSession(retryError)) return;
            }
          }
          if (!isCurrentAttempt()) return;
          if (saved === undefined) {
            publish(key, { ...writing, failedBy });
            return;
          }
        }
      } finally {
        clearTimeout(deadline);
      }
      if (saved !== undefined) {
        // Either request can confirm this operation. Claim it before reconciliation
        // so another response cannot publish a competing result.
        const active = states.get(key);
        if (active?.operation !== operation || !isCurrentSession(active)) return;
        reconcile ||= active !== writing;
        writing = { ...active, operation: undefined, failedBy };
        publish(key, writing);
        watchChannel?.postMessage(null);
      } else if (!isCurrentAttempt()) {
        return;
      }
    }
    const visibleSnapshots = writing.pendingSnapshots ?? pendingSnapshots;
    if (saved === undefined || reconcile || revision !== watchRevision || visibleSnapshots.size > 1) {
      // A concurrent write or a snapshot mounted during the write can be newer
      // than its response. Keep the heart disabled until the account is read.
      const deadline = AbortSignal.timeout(feedbackDeadlineMs);
      try {
        let readRevision: number;
        let snapshotCount: number;
        do {
          readRevision = watchRevision;
          snapshotCount = visibleSnapshots.size;
          const list = await readBrowserWatchlist(accountId, deadline);
          if (!isCurrentAttempt()) return;
          saved = list.items.some((lot) => lot.auction_id === id);
        } while (readRevision !== watchRevision || snapshotCount !== visibleSnapshots.size);
      } catch (error) {
        if (!isCurrentAttempt()) return;
        if (verifyChangedSession(error)) return;
        saved = undefined;
        failedBy = view;
      }
    }
    publish(key, {
      watching: saved ?? writing.watching,
      snapshots: saved === undefined ? writing.snapshots : visibleSnapshots,
      needsRead: saved === undefined,
      failedBy,
    });
    if (watchRefreshers.size) refreshAfterWatchChange();
    else router.refresh();
  }

  const busy = pending || refreshing;
  const button = viewer === accountId && (
    <button type="button" className="watch icon-button" aria-label={`${watching ? "Unwatch" : "Watch"} ${title}`}
      aria-pressed={watching} aria-busy={busy} disabled={busy || state?.needsRead} onClick={() => void toggle()}>
      <Heart />
    </button>
  );
  const retryWrite = Boolean(state?.operation && state.failedBy);
  const feedback = viewer === accountId && (error || state?.needsRead || retryWrite) && (
    <>
      {error && <p className="note warn" role="alert">{retryMessage}</p>}
      {(retryWrite || state?.needsRead) && (
        <button type="button" className="button" disabled={!retryWrite && busy}
          onClick={() => void toggle(retryWrite ? "replay" : "read")}>Retry watch status</button>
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
