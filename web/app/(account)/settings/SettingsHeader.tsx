import type { ReactNode } from "react";

export function SettingsHeader({ links, initials }: { links: ReactNode; initials?: string }) {
  return (
    <header className="bar">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Settings leaves via a document navigation so returning rechecks the session. */}
      <a className="wordmark" href="/browse">Lotline</a>
      <nav aria-label="Marketplace">{links}</nav>
      <details>
        <summary>Menu</summary>
        <nav aria-label="Mobile marketplace">{links}</nav>
      </details>
      {initials && (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- Reopen Settings with a fresh session read.
        <a className="profile" href="/settings" aria-label="Account settings" aria-current="page">{initials}</a>
      )}
    </header>
  );
}
