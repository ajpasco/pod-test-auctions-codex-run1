"use client";

import { retryMessage } from "../lib/api";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="baseline">
      <p role="alert">{retryMessage}</p>
      <button className="button" onClick={reset}>Retry</button>
    </main>
  );
}
