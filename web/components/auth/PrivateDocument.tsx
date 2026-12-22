"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { browserSessionRevision, onBrowserSessionChange, readBrowserAccount, retryMessage } from "../../lib/api";
import styles from "./private-document.module.css";

type Access = "verified" | "checking" | "expired" | "changed" | "failed";

export function PrivateDocument({ children, accountId, adminPage, saveDenial, reloadOnAccountChange }: {
  children: ReactNode | ((verified: boolean, feedback: ReactNode) => ReactNode);
  accountId: number;
  adminPage?: "admin log" | "invitation page";
  saveDenial?: "expired" | "changed";
  reloadOnAccountChange?: boolean;
}) {
  const content = useRef<HTMLElement>(null);
  const checkAccess = useRef<() => void>(null);
  const focusToRestore = useRef<{ element: HTMLElement; index: number } | null>(null);
  const [access, setAccess] = useState<Access>("checking");

  useLayoutEffect(() => {
    const page = content.current;
    if (!page) return;
    let pending: AbortController | undefined;
    let frozen = false;

    const recheck = () => {
      if (frozen) return;
      pending?.abort();
      const check = new AbortController();
      pending = check;
      const revision = browserSessionRevision();
      const active = document.activeElement;
      if (active instanceof HTMLElement && page.contains(active) && active.closest("[data-private-content]")) {
        const peers = page.querySelectorAll(`[data-private-content] ${active.localName}`);
        focusToRestore.current = { element: active, index: Array.from(peers).indexOf(active) };
      }
      page.dataset.verified = "false";
      setAccess("checking");

      const finish = (result: Access) => {
        if (check.signal.aborted || revision !== browserSessionRevision()) return;
        if (result !== "verified") focusToRestore.current = null;
        page.dataset.verified = String(result === "verified");
        setAccess(result);
      };

      void readBrowserAccount(check.signal).then(
        (account) => finish(!account ? "expired" :
          account.id !== accountId || (adminPage && !account.is_admin) ? "changed" : "verified"),
        () => finish("failed"),
      );
    };

    const hidePrivateContent = () => {
      frozen = true;
      pending?.abort();
      // Keep this attribute outside React so a queued render cannot reveal the cached page.
      page.dataset.verified = "false";
    };

    const hideBeforeFreeze = (event: PageTransitionEvent) => {
      if (event.persisted) hidePrivateContent();
    };

    const reloadOnRestore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      hidePrivateContent();
      window.location.reload();
    };

    const recheckOnVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };

    checkAccess.current = recheck;
    const stopWatching = onBrowserSessionChange(recheck);
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheckOnVisibility);
    window.addEventListener("pagehide", hideBeforeFreeze);
    window.addEventListener("pageshow", reloadOnRestore);
    recheck();
    return () => {
      pending?.abort();
      checkAccess.current = null;
      focusToRestore.current = null;
      stopWatching();
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheckOnVisibility);
      window.removeEventListener("pagehide", hideBeforeFreeze);
      window.removeEventListener("pageshow", reloadOnRestore);
    };
  }, [accountId, adminPage]);

  useLayoutEffect(() => {
    if (saveDenial) checkAccess.current?.();
  }, [saveDenial]);

  useLayoutEffect(() => {
    if (access !== "verified") return;
    const previous = focusToRestore.current;
    focusToRestore.current = null;
    const page = content.current;
    const active = document.activeElement;
    if (!previous || !page || (active !== document.body && !page.contains(active))) return;

    const control = page.querySelectorAll(`[data-private-content] ${previous.element.localName}`)[previous.index];
    if (!(control instanceof HTMLElement)) return;
    // Compare identity without styles and other attributes that can change during focus or rendering.
    const { element } = previous;
    if (control.id !== element.id || control.textContent !== element.textContent ||
      control.getAttribute("name") !== element.getAttribute("name") ||
      control.getAttribute("href") !== element.getAttribute("href")) return;

    const menu = control.closest("details");
    if (menu && element.closest("details")?.open) menu.open = true;
    control.focus({ preventScroll: true });
  }, [access]);

  const message = {
    verified: "",
    checking: "Checking your session…",
    expired: "Your session expired. Sign in to the same account, then return here to continue.",
    changed: adminPage
      ? `You don’t have access to this ${adminPage}.`
      : reloadOnAccountChange
        ? "Your signed-in account changed."
        : "Your signed-in account changed. Reopen settings and try again.",
    failed: retryMessage,
  }[access];

  const verified = access === "verified";
  const feedback = !verified && (
    <>
      <p className="note" role={access === "checking" ? "status" : "alert"}>{message}</p>
      {access === "changed" && reloadOnAccountChange && (
        <button className="button" type="button" onClick={() => window.location.reload()}>Reload page</button>
      )}
      {(access === "expired" || (access === "changed" && !reloadOnAccountChange)) && (
        <div className="actions">
          <a className="button" href="/sign-in" target="_blank" rel="noopener">
            Sign in again (opens in a new tab)
          </a>
        </div>
      )}
      {access === "failed" && (
        <button className="button" type="button" onClick={() => checkAccess.current?.()}>Retry</button>
      )}
    </>
  );

  return (
    <main className={styles.document} ref={content}>
      {typeof children === "function" ? children(verified, feedback) : (
        verified ? <div data-private-content>{children}</div> : (
          <section className="page">
            <div className="panel">{feedback}</div>
          </section>
        )
      )}
    </main>
  );
}
