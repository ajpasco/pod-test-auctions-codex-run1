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

  if (status === "failed") {
    return (
      <div className={styles.feedback}>
        <p role="alert">{retryMessage}</p>
        <button type="button" onClick={() => {
          setAttempt((current) => current + 1);
          setStatus("loading");
        }}>Retry photo</button>
      </div>
    );
  }

  const loading = status === "loading";
  return (
    <>
      {loading && <span className={`muted ${styles.feedback}`} role="status">Loading photo…</span>}
      {/* eslint-disable-next-line @next/next/no-img-element -- the published endpoint serves a pre-sized WebP. */}
      <img ref={checkComplete} src={url} alt={title} hidden={loading} className={loading ? styles.pending : undefined}
        onLoad={() => finish("loaded")} onError={() => finish("failed")} />
    </>
  );
}
