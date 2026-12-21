import type { ReactNode } from "react";

export function SettingsHeader({ links, initials }: { links: ReactNode; initials?: string }) {
  return (
    <header className="bar">
      <a className="wordmark" href="/browse">Lotline</a>
      <nav aria-label="Marketplace">{links}</nav>
      <details>
        <summary>Menu</summary>
        <nav aria-label="Mobile marketplace">{links}</nav>
      </details>
      {initials && <a className="profile" href="/settings" aria-label="Account settings" aria-current="page">{initials}</a>}
    </header>
  );
}
