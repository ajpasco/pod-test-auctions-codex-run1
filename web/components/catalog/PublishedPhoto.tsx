"use client";

import { useCallback, useEffect, useState } from "react";
import { retryMessage } from "../../lib/api";
import styles from "./published-photo.module.css";

export function PublishedPhoto({ src, title }: { src: string; title: string }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">("loading");
  const url = attempt ? `${src}?retry=${attempt}` : src;

  const finish = useCallback((result: "loaded" | "failed") => {
    setStatus((current) => current === "loading" ? result : current);
  }, []);

  const checkComplete = useCallback((image: HTMLImageElement | null) => {
    // An image in the server-rendered markup may finish before hydration.
    if (image?.complete) finish(image.naturalWidth > 0 ? "loaded" : "failed");
  }, [finish]);

  useEffect(() => {
    if (status !== "loading") return;
    const timeout = window.setTimeout(() => finish("failed"), 10_000);
    return () => window.clearTimeout(timeout);
  }, [attempt, status, finish]);

  const loading = status === "loading";
  const showRetry = status === "failed" || attempt > 0;
  return (
    <>
      {status !== "loaded" && (
        <div className={showRetry ? `${styles.feedback} ${styles.retry}` : styles.feedback}>
          {loading ? (
            <p key="loading" className="muted" role="status">Loading photo…</p>
          ) : (
            <p key="error" role="alert">{retryMessage}</p>
          )}
          {showRetry && (
            <button type="button" aria-disabled={loading} onClick={() => {
              if (loading) return;
              setAttempt((current) => current + 1);
              setStatus("loading");
            }}>Retry photo</button>
          )}
        </div>
      )}
      {status !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element -- the published endpoint serves a pre-sized WebP.
        <img ref={checkComplete} src={url} alt={title} hidden={loading} className={loading ? styles.pending : undefined}
          onLoad={() => finish("loaded")} onError={() => finish("failed")} />
      )}
    </>
  );
}
