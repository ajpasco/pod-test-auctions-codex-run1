"use client";

import { useEffect } from "react";
import { retryMessage, sendClientError } from "../lib/api";

export default function PageError({ reset }: { reset: () => void }) {
  useEffect(() => { void sendClientError(); }, []);
  return (
    <main className="baseline">
      <p role="alert">{retryMessage}</p>
      <button className="button" onClick={reset}>Retry</button>
    </main>
  );
}
