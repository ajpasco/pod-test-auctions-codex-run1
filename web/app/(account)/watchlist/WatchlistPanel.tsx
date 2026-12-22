"use client";

import Link from "next/link";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import styles from "./watchlist.module.css";

export function WatchlistPanel({ children, empty }: { children: ReactNode; empty: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const focusedHeart = useRef<HTMLButtonElement>(null);
  const browse = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    if (!focusedHeart.current || focusedHeart.current.isConnected) return;
    focusedHeart.current = null;
    if (document.activeElement !== document.body) return;

    const nextHeart = panel.current?.querySelector<HTMLButtonElement>("button.watch:not(:disabled)");
    (nextHeart ?? browse.current)?.focus();
  }, [children]);

  return (
    <div className={`panel ${styles.panel}`} ref={panel} onFocusCapture={({ target }) => {
      focusedHeart.current = target instanceof HTMLButtonElement && target.matches("button.watch") ? target : null;
    }}>
      <h1>{empty ? "Empty watchlist" : "Watchlist"}</h1>
      {children}
      <div className="actions">
        <Link ref={browse} className={empty ? "button primary" : "button"} href="/browse">Browse auctions</Link>
      </div>
    </div>
  );
}
