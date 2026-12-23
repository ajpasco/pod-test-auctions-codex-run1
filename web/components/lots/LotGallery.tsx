"use client";

import { useRef, useState, type ReactNode } from "react";
import { isPublishedPhotoUrl, LotPhoto } from "../catalog/LotPhoto";
import styles from "./lot.module.css";

export function LotGallery({ photos, title, header }: { photos: string[]; title: string; header: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const selected = Math.min(index, photos.length - 1);
  const photo = photos[selected] ?? null;
  const published = photo !== null && isPublishedPhotoUrl(photo);

  function centerZoom() {
    const frame = viewport.current;
    if (frame) {
      frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
      frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
    }
  }

  return (
    <div className="lot-photo">
      <div className={styles.photo}>
        <LotPhoto src={photo} title={title} />
        {photo && (
          <button ref={trigger} type="button" className="icon-button lot-zoom" aria-label="Zoom photo" onClick={() => {
            setZoomOpen(true);
            zoom.current?.showModal();
            centerZoom();
            back.current?.focus({ preventScroll: true });
          }}>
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
        <dialog ref={zoom} className={`lot-modal ${styles.dialog} ${styles.zoom}`} aria-label="Enlarged lot photo"
          onClose={() => {
            setZoomOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }}>
          {header}
          <h2>{title} · Photo</h2>
          <div ref={viewport} className={styles.zoomPhoto} role="region" aria-label="Photo inspection" tabIndex={0}
            onLoad={() => requestAnimationFrame(centerZoom)}>
            {(!published || zoomOpen) && <LotPhoto src={photo} title={title} />}
          </div>
          <div className="actions">
            <button ref={back} type="button" onClick={() => zoom.current?.close()}>Back to lot</button>
          </div>
        </dialog>
      )}
    </div>
  );
}
