"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AccountBar } from "../../../components/auth/AccountBar";
import { type Account, readBrowserAccount, retryMessage } from "../../../lib/api";

export function ConfirmationInstructions() {
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const privateAddress = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const address = privateAddress.current;
    let pending: AbortController | undefined;

    function hideAddress() {
      pending?.abort();
      if (address) address.hidden = true;
    }

    function checkAccount() {
      hideAddress();
      if (document.visibilityState === "hidden") return;
      const check = new AbortController();
      pending = check;
      void readBrowserAccount(check.signal).then(
        (current) => {
          if (check.signal.aborted) return;
          flushSync(() => {
            setAccount(current);
            setFailed(false);
          });
          if (address) address.hidden = false;
        },
        () => {
          if (check.signal.aborted) return;
          setAccount(null);
          setFailed(true);
        },
      );
    }

    checkAccount();
    document.addEventListener("visibilitychange", checkAccount);
    window.addEventListener("pagehide", hideAddress);
    window.addEventListener("pageshow", checkAccount);
    window.addEventListener("popstate", checkAccount);
    return () => {
      hideAddress();
      document.removeEventListener("visibilitychange", checkAccount);
      window.removeEventListener("pagehide", hideAddress);
      window.removeEventListener("pageshow", checkAccount);
      window.removeEventListener("popstate", checkAccount);
    };
  }, [attempt]);

  return (
    <main>
      <section className="page" aria-label="Confirm your email">
        <AccountBar signedIn={account !== null} />
        <div className="panel">
          <h1>Confirm your email</h1>
          <p className="note">
            <span ref={privateAddress} hidden> {account && !account.email_confirmed && <>Open the link we sent to {account.email}. </>}</span>
            {account?.email_confirmed ? "Your email is confirmed." : "Confirm your email before bidding or selling."}
          </p>
          {failed && <p className="note warn" role="alert">{retryMessage}</p>}
          <div className="actions">
            {failed && <button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button>}
            <Link className="button" href="/browse">Browse lots</Link>
            {account && !account.email_confirmed && <Link className="button" href="/sell">Sell an item</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}
