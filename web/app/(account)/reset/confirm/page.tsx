"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ResetForm } from "../../../../components/auth/ResetForm";

const subscribe = () => () => {};

function readToken(): string {
  const tokens = new URLSearchParams(window.location.hash.slice(1)).getAll("token");
  return tokens.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(tokens[0]) ? tokens[0] : "";
}

function ConfirmReset() {
  // Keep the current form after it clears a successfully used fragment with replaceState.
  const [token, setToken] = useState(readToken);
  useEffect(() => {
    const onHashChange = () => setToken(readToken());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  return <ResetForm key={token} token={token} />;
}

export default function ConfirmResetPage() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  if (ready) return <ConfirmReset />;
  return (
    <div className="panel">
      <h1>Choose a new password</h1>
      <p role="status">Checking reset link…</p>
    </div>
  );
}
