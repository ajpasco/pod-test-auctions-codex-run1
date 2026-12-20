"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { retryMessage } from "../../lib/api";

export function CatalogRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="panel" aria-busy={pending}>
      <h1>Auctions unavailable</h1>
      <p className="note warn" role="alert">{retryMessage}</p>
      <div className="actions">
        <button type="button" className="primary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
          {pending ? "Loading auctions…" : "Retry Browse"}
        </button>
      </div>
    </div>
  );
}
