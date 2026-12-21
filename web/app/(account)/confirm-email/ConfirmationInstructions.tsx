"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { AccountBar } from "../../../components/auth/AccountBar";
import { SellFromAuction } from "../../../components/auth/ConfirmationAuctionLinks";
import {
  type Account,
  browserSessionRevision,
  onBrowserSessionChange,
  readBrowserAccount,
  reissueConfirmation,
  retryMessage,
} from "../../../lib/api";

export function ConfirmationInstructions({ auction, catalogFailed }: {
  auction?: { id: number; title: string };
  catalogFailed: boolean;
}) {
  const router = useRouter();
  const [retryingCatalog, startCatalogRetry] = useTransition();
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reissue, setReissue] = useState<"ready" | "pending" | "done" | "retry">("ready");
  const submitting = useRef<AbortController | null>(null);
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
      const revision = browserSessionRevision();
      pending = check;
      void readBrowserAccount(check.signal).then(
        (current) => {
          if (check.signal.aborted || revision !== browserSessionRevision()) return;
          flushSync(() => {
            setAccount(current);
            setFailed(false);
            setChecked(true);
          });
          if (address) address.hidden = false;
        },
        () => {
          if (check.signal.aborted || revision !== browserSessionRevision()) return;
          setAccount(null);
          setFailed(true);
        },
      );
    }

    const stopWatchingSession = onBrowserSessionChange(() => {
      submitting.current?.abort();
      submitting.current = null;
      setAccount(null);
      setChecked(false);
      setFailed(false);
      setReissue("ready");
      checkAccount();
    });
    checkAccount();
    document.addEventListener("visibilitychange", checkAccount);
    window.addEventListener("blur", hideAddress);
    window.addEventListener("focus", checkAccount);
    window.addEventListener("pagehide", hideAddress);
    window.addEventListener("pageshow", checkAccount);
    window.addEventListener("popstate", checkAccount);
    return () => {
      hideAddress();
      stopWatchingSession();
      document.removeEventListener("visibilitychange", checkAccount);
      window.removeEventListener("blur", hideAddress);
      window.removeEventListener("focus", checkAccount);
      window.removeEventListener("pagehide", hideAddress);
      window.removeEventListener("pageshow", checkAccount);
      window.removeEventListener("popstate", checkAccount);
    };
  }, [attempt]);

  useLayoutEffect(() => () => submitting.current?.abort(), []);

  async function requestConfirmation() {
    if (submitting.current) return;
    const request = new AbortController();
    submitting.current = request;
    setReissue("pending");
    try {
      await reissueConfirmation(request.signal);
      if (!request.signal.aborted) setReissue("done");
    } catch {
      if (!request.signal.aborted) setReissue("retry");
    } finally {
      if (submitting.current === request) submitting.current = null;
    }
  }

  const unconfirmed = account !== null && !account.email_confirmed;
  const signInToRecover = checked && !failed && !account;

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
          {(failed || catalogFailed || reissue === "retry") && <p className="note warn" role="alert">{retryMessage}</p>}
          {reissue === "done" && <p className="note" role="status">Check your inbox for your current confirmation link.</p>}
          {(unconfirmed || signInToRecover) && (
            <p className="note" id="confirmation-replacement">
              We’ll send a replacement only after your current link expires.
            </p>
          )}
          <div className="actions">
            {failed && <button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button>}
            {catalogFailed && (
              <button type="button" disabled={retryingCatalog} onClick={() => startCatalogRetry(() => router.refresh())}>
                {retryingCatalog ? "Loading auctions…" : "Retry auctions"}
              </button>
            )}
            {signInToRecover && (
              <Link className="button primary" href="/sign-in?intent=confirm-email" aria-describedby="confirmation-replacement">
                Sign in to request a new link
              </Link>
            )}
            {unconfirmed && (
              <button
                type="button"
                className="primary"
                aria-describedby="confirmation-replacement"
                onClick={requestConfirmation}
                disabled={reissue === "pending"}
              >
                {reissue === "pending" ? "Requesting…" : "Request a new link"}
              </button>
            )}
            {unconfirmed && auction ? (
              // Open the standalone bid gate through a document navigation.
              <a className="button wrap-text" href={`/lots/${auction.id}?intent=bid`}>Open {auction.title}</a>
            ) : <Link className="button" href="/browse">Browse lots</Link>}
            {unconfirmed && (auction
              ? <SellFromAuction lotId={String(auction.id)} bidIntent />
              : <Link className="button" href="/sell">Sell an item</Link>)}
          </div>
        </div>
      </section>
    </main>
  );
}
