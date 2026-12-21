"use client";

import { useEffect, useRef, useState } from "react";
import { retryMessage, signOut } from "../../lib/api";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    function refreshRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", refreshRestoredPage);
    return () => window.removeEventListener("pageshow", refreshRestoredPage);
  }, []);

  async function handleSignOut() {
    if (running.current) return;
    running.current = true;
    setError(false);
    setPending(true);
    try {
      await signOut();
      // A full navigation discards this tab's account-bound client state.
      window.location.replace("/browse");
    } catch {
      setError(true);
      setPending(false);
      running.current = false;
    }
  }

  return (
    <div>
      <button type="button" disabled={pending} aria-busy={pending} onClick={handleSignOut}>
        Sign out
      </button>
      {pending && <p role="status">Signing out…</p>}
      {error && <p className="note warn" role="alert">{retryMessage}</p>}
    </div>
  );
}
