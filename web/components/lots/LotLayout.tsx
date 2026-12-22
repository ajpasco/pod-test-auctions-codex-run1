import type { ReactNode } from "react";
import styles from "./lot.module.css";

export function LotLayout({ photos, description, byline, published = false, children }: {
  photos: ReactNode;
  description: string;
  byline?: string | null;
  published?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`lot listing-preview ${styles.detail}${published ? ` ${styles.published}` : ""}`}>
      {photos}
      <div className="lot-bidding">{children}</div>
      <div className="lot-description">
        <h2>Description</h2>
        <p className={styles.description}>{description}</p>
        {byline && <p className="muted wrap-text">Listed by {byline}</p>}
      </div>
    </div>
  );
}
