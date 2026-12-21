import Link from "next/link";
import type { ReactNode } from "react";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({
  signedIn, catalogPage, catalogTools, catalogDisplayName, adminInitials,
  confirmationDisplayName, sellLink, canInvite = false, onInvite,
}: {
  signedIn: boolean | null;
  catalogPage?: number;
  catalogTools?: ReactNode;
  catalogDisplayName?: string;
  adminInitials?: string;
  confirmationDisplayName?: string;
  sellLink?: ReactNode;
  canInvite?: boolean;
  onInvite?: () => void;
}) {
  const admin = adminInitials !== undefined;
  const confirmation = confirmationDisplayName !== undefined;
  const catalogAccount = catalogDisplayName !== undefined;
  const initials = (catalogDisplayName ?? confirmationDisplayName)?.trim().split(/\s+/u).slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase()).join("");
  const links = (
    <>
      {admin ? <Link href="/admin">Admin</Link> : (
        <>
          <Link href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</Link>
          {confirmation && (sellLink ?? <Link href="/sell">Sell</Link>)}
          {!confirmation && verificationEnabled && <Link href="/verify">Verify a bid</Link>}
          {initials === undefined && signedIn && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load private settings through a fresh document request.
            <a href="/settings">Account settings</a>
          )}
        </>
      )}
      {canInvite && <Link href="/admin/invite" onNavigate={onInvite && ((event) => {
        event.preventDefault();
        onInvite();
      })}>Invite a user</Link>}
      {signedIn === false && <Link href="/sign-in">Sign in</Link>}
    </>
  );

  return (
    <header className="bar">
      <Link className="wordmark" href={admin ? "/admin" : "/browse"}>Lotline</Link>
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
        <Link className="profile" href="/admin" aria-label="Account settings">{adminInitials}</Link>
      ) : initials !== undefined ? (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load private settings through a fresh document request.
        <a className="profile" href="/settings" aria-label="Account settings">{initials}</a>
      ) : signedIn && <SignOutButton />}
    </header>
  );
}
