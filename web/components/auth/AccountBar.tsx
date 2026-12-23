import Link from "next/link";
import type { ReactNode } from "react";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({
  signedIn, showWatchlist = false, watchlistCurrent = false, catalogPage, catalogTools, catalogDisplayName, adminInitials,
  confirmationDisplayName, sellLink, showSell = false, sellerNavigation = false, canInvite = false, auditCurrent = false, onInvite,
  inviteLabel = auditCurrent ? "Invite" : "Invite a user",
}: {
  signedIn: boolean | null;
  showWatchlist?: boolean;
  watchlistCurrent?: boolean;
  catalogPage?: number;
  catalogTools?: ReactNode;
  catalogDisplayName?: string;
  adminInitials?: string;
  confirmationDisplayName?: string;
  sellLink?: ReactNode;
  showSell?: boolean;
  sellerNavigation?: boolean;
  canInvite?: boolean;
  auditCurrent?: boolean;
  onInvite?: () => void;
  inviteLabel?: string;
}) {
  const admin = adminInitials !== undefined;
  // Leaving the audit page through a document navigation lets Back recheck the session.
  const NavigationLink = auditCurrent ? "a" : Link;
  const confirmation = confirmationDisplayName !== undefined;
  const catalogAccount = catalogDisplayName !== undefined;
  const initials = (catalogDisplayName ?? confirmationDisplayName)?.trim().split(/\s+/u).slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase()).join("");
  const links = (
    <>
      {admin ? <NavigationLink href="/admin">Admin</NavigationLink> : (
        <>
          <NavigationLink href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</NavigationLink>
          {signedIn && (showWatchlist || watchlistCurrent) && (
            <Link href="/watchlist" prefetch={false} aria-current={watchlistCurrent ? "page" : undefined}>Watchlist</Link>
          )}
          {sellerNavigation && (
            <Link href="/my-listings" prefetch={false}>My listings</Link>
          )}
          {(confirmation || catalogAccount || showSell) && (sellLink ?? <Link href="/sell">Sell</Link>)}
          {!confirmation && verificationEnabled && <NavigationLink href="/verify">Verify a bid</NavigationLink>}
          {initials === undefined && signedIn && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load private settings through a fresh document request.
            <a href="/settings">Account settings</a>
          )}
        </>
      )}
      {canInvite && (onInvite ? (
        <Link href="/admin/invite" onNavigate={(event) => {
          event.preventDefault();
          onInvite();
        }}>{inviteLabel}</Link>
      ) : <NavigationLink href="/admin/invite">{inviteLabel}</NavigationLink>)}
      {admin && (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load the private audit log through a fresh document request.
        <a href="/admin/audit" aria-current={auditCurrent ? "page" : undefined}>Admin log</a>
      )}
      {signedIn === false && <NavigationLink href="/sign-in">Sign in</NavigationLink>}
    </>
  );

  return (
    <header className="bar">
      <NavigationLink className="wordmark" href={admin ? "/admin" : "/browse"}>Lotline</NavigationLink>
      {catalogPage === undefined || catalogAccount ? (
        <>
          <nav aria-label={catalogPage === undefined ? "Marketplace" : "Catalog navigation"}>{links}</nav>
          <details>
            <summary>Menu</summary>
            <nav aria-label="Mobile marketplace">{links}</nav>
          </details>
        </>
      ) : (
        <div><nav aria-label="Catalog navigation">{links}</nav></div>
      )}
      {catalogTools}
      {admin ? (
        <NavigationLink className="profile" href="/admin" aria-label="Account settings">{adminInitials}</NavigationLink>
      ) : initials !== undefined ? (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load private settings through a fresh document request.
        <a className="profile" href="/settings" aria-label="Account settings">{initials}</a>
      ) : signedIn && <SignOutButton />}
    </header>
  );
}
