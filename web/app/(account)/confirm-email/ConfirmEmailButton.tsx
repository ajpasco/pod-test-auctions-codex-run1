"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ApiRequestError, confirmEmail, retryMessage } from "../../../lib/api";

export function ConfirmationUnavailable() {
  return (
    <>
      <p className="note warn" role="alert">This confirmation link is unavailable.</p>
      <div className="actions">
        <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
      </div>
    </>
  );
}

export function ConfirmEmailButton({ token }: { token: string }) {
  const [state, setState] = useState<"ready" | "pending" | "retry" | "unavailable">("ready");
  const submitting = useRef(false);

  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setState("pending");
    try {
      await confirmEmail(token);
      window.location.replace("/browse");
    } catch (problem) {
      setState(problem instanceof ApiRequestError && problem.code === "confirmation_unavailable"
        ? "unavailable"
        : "retry");
      submitting.current = false;
    }
  }

  if (state === "unavailable") {
    return <ConfirmationUnavailable />;
  }
  return (
    <>
      <p className="note">Confirm this email address to finish setting up bidding and selling.</p>
      {state === "retry" && <p className="note warn" role="alert">{retryMessage}</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={submit} disabled={state === "pending"}>
          {state === "pending" ? "Confirming…" : state === "retry" ? "Try again" : "Confirm email"}
        </button>
      </div>
    </>
  );
}
