"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { retryMessage } from "../../lib/api";

export function CatalogRetry({ accountOnly = false }: { accountOnly?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="panel" aria-busy={pending}>
      <h2>{accountOnly ? "Account unavailable" : "Auctions unavailable"}</h2>
      <p className="note warn" role="alert">{retryMessage}</p>
      <div className="actions">
        <button type="button" className="primary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
          {accountOnly
            ? (pending ? "Loading account…" : "Retry account")
            : (pending ? "Loading auctions…" : "Retry Browse")}
        </button>
      </div>
    </div>
  );
}
