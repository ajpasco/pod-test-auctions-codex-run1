"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { retryMessage } from "../../lib/api";

export function LotRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div aria-busy={pending}>
      <h1>Lot temporarily unavailable</h1>
      <p role="alert" className="note warn">{retryMessage}</p>
      <button type="button" className="primary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
        {pending ? "Loading lot…" : "Retry lot"}
      </button>
    </div>
  );
}
