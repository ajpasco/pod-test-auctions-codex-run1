"use client";

import { useRef, useState } from "react";
import { LotPhoto } from "../catalog/LotPhoto";
import styles from "./lot.module.css";

export function LotGallery({ photos, title }: { photos: string[]; title: string }) {
  const [index, setIndex] = useState(0);
  const zoom = useRef<HTMLDialogElement>(null);
  const selected = Math.min(index, photos.length - 1);
  const photo = photos[selected] ?? null;

  return (
    <div className="lot-photo">
      <div className={styles.photo}>
        <LotPhoto src={photo} title={title} />
        {photo && (
          <button type="button" className="icon-button lot-zoom" aria-label="Zoom photo" onClick={() => zoom.current?.showModal()}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M7 10.5h7m-3.5-3.5v7" />
            </svg>
          </button>
        )}
      </div>
      {photos.length > 1 && (
        <div className={`actions ${styles.photoControls}`}>
          <button type="button" className="icon-button" aria-label="Previous photo"
            onClick={() => setIndex((selected + photos.length - 1) % photos.length)}>‹</button>
          <span className="muted" role="status">Photo {selected + 1} of {photos.length}</span>
          <button type="button" className="icon-button" aria-label="Next photo"
            onClick={() => setIndex((selected + 1) % photos.length)}>›</button>
        </div>
      )}
      {photo && (
        <dialog ref={zoom} className={`lot-modal ${styles.dialog} ${styles.zoom}`} aria-label="Enlarged lot photo">
          <h2>{title} · Photo</h2>
          <LotPhoto src={photo} title={title} />
          <div className="actions">
            <button type="button" onClick={() => zoom.current?.close()}>Back to lot</button>
          </div>
        </dialog>
      )}
    </div>
  );
}
