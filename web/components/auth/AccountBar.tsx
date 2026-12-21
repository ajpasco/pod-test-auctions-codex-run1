import Link from "next/link";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn, catalogPage, adminInitials, canInvite = false, onInvite }: {
  signedIn: boolean;
  catalogPage?: number;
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
          {/* Load private settings through a fresh document request. */}
          {signedIn && <a href="/settings">Account settings</a>}
        </>
      )}
      {canInvite && <Link href="/admin/invite" onNavigate={onInvite && ((event) => {
        event.preventDefault();
        onInvite();
      })}>Invite a user</Link>}
      {!signedIn && <Link href="/sign-in">Sign in</Link>}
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
      {admin ? (
        <Link className="profile" href="/admin" aria-label="Account settings">{adminInitials}</Link>
      ) : signedIn && <SignOutButton />}
    </header>
  );
}
