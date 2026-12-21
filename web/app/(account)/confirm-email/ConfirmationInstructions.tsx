"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AccountBar } from "../../../components/auth/AccountBar";
import { type Account, readBrowserAccount, reissueConfirmation, retryMessage } from "../../../lib/api";

export function ConfirmationInstructions() {
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reissue, setReissue] = useState<"ready" | "pending" | "done" | "retry">("ready");
  const submitting = useRef(false);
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
      if (document.visibilityState === "hidden" || !document.hasFocus()) return;
      const check = new AbortController();
      pending = check;
      void readBrowserAccount(check.signal).then(
        (current) => {
          if (check.signal.aborted) return;
          flushSync(() => {
            setAccount(current);
            setFailed(false);
            setChecked(true);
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
    window.addEventListener("blur", hideAddress);
    window.addEventListener("focus", checkAccount);
    window.addEventListener("pagehide", hideAddress);
    window.addEventListener("pageshow", checkAccount);
    window.addEventListener("popstate", checkAccount);
    return () => {
      hideAddress();
      document.removeEventListener("visibilitychange", checkAccount);
      window.removeEventListener("blur", hideAddress);
      window.removeEventListener("focus", checkAccount);
      window.removeEventListener("pagehide", hideAddress);
      window.removeEventListener("pageshow", checkAccount);
      window.removeEventListener("popstate", checkAccount);
    };
  }, [attempt]);

  async function requestConfirmation() {
    if (submitting.current) return;
    submitting.current = true;
    setReissue("pending");
    try {
      await reissueConfirmation();
      setReissue("done");
    } catch {
      setReissue("retry");
    } finally {
      submitting.current = false;
    }
  }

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
          {(failed || reissue === "retry") && <p className="note warn" role="alert">{retryMessage}</p>}
          {reissue === "done" && <p className="note" role="status">Check your inbox for your current confirmation link.</p>}
          <div className="actions">
            {failed && <button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button>}
            {checked && !failed && !account && <Link className="button primary" href="/sign-in?intent=confirm-email">Sign in to request a new link</Link>}
            {account && !account.email_confirmed && reissue !== "done" && (
              <button type="button" className="primary" onClick={requestConfirmation} disabled={reissue === "pending"}>
                {reissue === "pending" ? "Requesting…" : "Request a new link"}
              </button>
            )}
            <Link className="button" href="/browse">Browse lots</Link>
            {account && !account.email_confirmed && <Link className="button" href="/sell">Sell an item</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}
