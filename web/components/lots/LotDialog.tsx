"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { lotOpener } from "./LotLink";
import styles from "./lot.module.css";

export function LotDialog({ children, header, id, label }: {
  children: ReactNode;
  header: ReactNode;
  id: string;
  label: string;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = lotOpener(`/lots/${id}`);
    dialog.showModal();
    closeButton.current?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) {
        requestAnimationFrame(() => {
          if (trigger.isConnected && !dialog.open) trigger.focus({ preventScroll: true });
        });
      }
    };
  }, [id]);

  function close() {
    router.back();
  }

  return (
    <dialog ref={ref} className={`lot-modal ${styles.dialog}`} aria-label={label} onCancel={(event) => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      close();
    }}>
      <div className={`lot-screen ${styles.mobileHeader}`}>{header}</div>
      <div className="lot-close">
        <button ref={closeButton} className="icon-button" type="button" onClick={close} aria-label="Close lot details">
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      {children}
    </dialog>
  );
}
