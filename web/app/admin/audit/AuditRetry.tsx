"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { retryMessage } from "../../../lib/api";

export function AuditRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="panel" aria-busy={pending}>
      <h1>Admin log</h1>
      <p className="note warn" role="alert">{retryMessage}</p>
      <div className="actions">
        <button className="primary" type="button" disabled={pending}
          onClick={() => startTransition(() => router.refresh())}>
          {pending ? "Loading admin log…" : "Retry"}
        </button>
      </div>
    </div>
  );
}
