import Link from "next/link";
import type { ReactNode } from "react";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn, catalogPage, catalogTools, adminInitials, canInvite = false, onInvite }: {
  signedIn: boolean | null;
  catalogPage?: number;
  catalogTools?: ReactNode;
  adminInitials?: string;
  canInvite?: boolean;
  onInvite?: () => void;
}) {
  const admin = adminInitials !== undefined;
  const links = (
    <>
      {admin ? <Link href="/admin">Admin</Link> : (
        <>
          <Link href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</Link>
          {verificationEnabled && <Link href="/verify">Verify a bid</Link>}
          {signedIn && (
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
      {catalogPage === undefined ? (
        <>
          <nav aria-label="Marketplace">{links}</nav>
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
      ) : signedIn && <SignOutButton />}
    </header>
  );
}
