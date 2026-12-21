"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { browserSessionRevision, onBrowserSessionChange, readBrowserAccount, retryMessage } from "../../lib/api";
import styles from "./private-document.module.css";

type Access = "verified" | "checking" | "expired" | "changed" | "failed";

export function PrivateDocument({ children, accountId, adminOnly = false, saveDenial }: {
  children: ReactNode;
  accountId: number;
  adminOnly?: boolean;
  saveDenial?: "expired" | "changed";
}) {
  const content = useRef<HTMLElement>(null);
  const checkAccess = useRef<() => void>(null);
  const [access, setAccess] = useState<Access>("verified");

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
      page.hidden = true;
      setAccess("checking");

      const finish = (result: Access) => {
        if (check.signal.aborted || revision !== browserSessionRevision()) return;
        page.hidden = result !== "verified";
        setAccess(result);
      };

      void readBrowserAccount(check.signal).then(
        (account) => finish(!account ? "expired" :
          account.id !== accountId || (adminOnly && !account.is_admin) ? "changed" : "verified"),
        () => finish("failed"),
      );
    };

    const hideBeforeFreeze = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      frozen = true;
      pending?.abort();
      page.hidden = true;
    };

    const recheckSessionOnRestore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };

    const recheckOnVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };

    checkAccess.current = recheck;
    const stopWatching = onBrowserSessionChange(recheck);
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheckOnVisibility);
    window.addEventListener("pagehide", hideBeforeFreeze);
    window.addEventListener("pageshow", recheckSessionOnRestore);
    recheck();
    return () => {
      pending?.abort();
      checkAccess.current = null;
      stopWatching();
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheckOnVisibility);
      window.removeEventListener("pagehide", hideBeforeFreeze);
      window.removeEventListener("pageshow", recheckSessionOnRestore);
    };
  }, [accountId, adminOnly]);

  useLayoutEffect(() => {
    if (saveDenial) checkAccess.current?.();
  }, [saveDenial]);

  const message = {
    verified: "",
    checking: "Checking your session…",
    expired: "Your session expired. Sign in to the same account, then return here to continue.",
    changed: adminOnly
      ? "You don’t have access to this admin log."
      : "Your signed-in account changed. Reopen settings and try again.",
    failed: retryMessage,
  }[access];

  return (
    <>
      <main className={styles.document} ref={content}>
        {(access === "verified" || access === "checking") && children}
      </main>
      {access !== "verified" && (
        <section className="page">
          <div className="panel">
            <p className="note" role={access === "checking" ? "status" : "alert"}>{message}</p>
            {(access === "expired" || access === "changed") && (
              <div className="actions">
                <a className="button" href="/sign-in" target="_blank" rel="noopener">
                  Sign in again (opens in a new tab)
                </a>
              </div>
            )}
            {access === "failed" && (
              <button className="button" type="button" onClick={() => checkAccess.current?.()}>Retry</button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
