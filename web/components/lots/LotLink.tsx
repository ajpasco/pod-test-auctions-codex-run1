"use client";

import Link, { useLinkStatus } from "next/link";
import { useId, useRef } from "react";
import styles from "./lot.module.css";

let openingLink: HTMLAnchorElement | null = null;

export function lotOpener(href: string) {
  if (openingLink?.getAttribute("href") === href && openingLink.isConnected) return openingLink;
  return document.activeElement;
}

function LotLinkStatus() {
  const { pending } = useLinkStatus();
  return <span className={styles.linkStatus} role="status">{pending && " Loading lot…"}</span>;
}

export function LotLink({ id, children, className }: {
  id: number;
  children: string;
  className?: string;
}) {
  const link = useRef<HTMLAnchorElement>(null);
  const labelId = useId();
  return (
    <Link ref={link} scroll={false} prefetch={false} href={`/lots/${id}`} className={className}
      aria-labelledby={labelId} onNavigate={() => { openingLink = link.current; }}>
      <span id={labelId}>{children}</span>
      <LotLinkStatus />
    </Link>
  );
}
