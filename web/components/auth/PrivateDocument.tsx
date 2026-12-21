"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import styles from "./private-document.module.css";

export function PrivateDocument({ children }: { children: ReactNode }) {
  const content = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const page = content.current;
    if (!page) return;

    // Keep private content hidden while a restored document checks the current session.
    const hideBeforeFreeze = (event: PageTransitionEvent) => {
      if (event.persisted) page.hidden = true;
    };

    function recheckSessionOnRestore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }

    window.addEventListener("pagehide", hideBeforeFreeze);
    window.addEventListener("pageshow", recheckSessionOnRestore);
    return () => {
      window.removeEventListener("pagehide", hideBeforeFreeze);
      window.removeEventListener("pageshow", recheckSessionOnRestore);
    };
  }, []);

  return <main className={styles.document} ref={content}>{children}</main>;
}
