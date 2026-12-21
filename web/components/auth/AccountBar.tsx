import Link from "next/link";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn, catalogPage, adminInitials, canInvite = false, auditCurrent = false, onInvite }: {
  signedIn: boolean | null;
  catalogPage?: number;
  adminInitials?: string;
  canInvite?: boolean;
  auditCurrent?: boolean;
  onInvite?: () => void;
}) {
  const admin = adminInitials !== undefined;
  // Leaving the audit page through a document navigation lets Back recheck the session.
  const NavigationLink = auditCurrent ? "a" : Link;
  const links = (
    <>
      {admin ? <NavigationLink href="/admin">Admin</NavigationLink> : (
        <>
          <NavigationLink href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</NavigationLink>
          {verificationEnabled && <NavigationLink href="/verify">Verify a bid</NavigationLink>}
          {signedIn && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- Load private settings through a fresh document request.
            <a href="/settings">Account settings</a>
          )}
        </>
      )}
      {canInvite && (onInvite ? (
        <Link href="/admin/invite" onNavigate={(event) => {
          event.preventDefault();
          onInvite();
        }}>Invite a user</Link>
      ) : <NavigationLink href="/admin/invite">{auditCurrent ? "Invite" : "Invite a user"}</NavigationLink>)}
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
        <NavigationLink className="profile" href="/admin" aria-label="Account settings">{adminInitials}</NavigationLink>
      ) : signedIn && <SignOutButton />}
    </header>
  );
}
