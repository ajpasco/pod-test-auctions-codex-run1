import type { ReactNode } from "react";
import styles from "./lot.module.css";

export function LotLayout({ photos, description, children }: {
  photos: ReactNode;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className={`lot listing-preview ${styles.detail}`}>
      {photos}
      <div className="lot-bidding">{children}</div>
      <div className="lot-description">
        <h2>Description</h2>
        <p className={styles.description}>{description}</p>
      </div>
    </div>
  );
}
