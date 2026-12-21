import Link from "next/link";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn, catalogPage, showAdmin = false, canInvite = false, onInvite }: {
  signedIn: boolean;
  catalogPage?: number;
  showAdmin?: boolean;
  canInvite?: boolean;
  onInvite?: () => void;
}) {
  const links = (
    <>
      <Link href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</Link>
      {verificationEnabled && <Link href="/verify">Verify a bid</Link>}
      {showAdmin && <Link href="/admin">Admin</Link>}
      {canInvite && <Link href="/admin/invite" onNavigate={onInvite && ((event) => {
        event.preventDefault();
        onInvite();
      })}>Invite a user</Link>}
      {!signedIn && <Link href="/sign-in">Sign in</Link>}
    </>
  );

  return (
    <header className="bar">
      <Link className="wordmark" href="/browse">Lotline</Link>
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
      {signedIn && <SignOutButton />}
    </header>
  );
}
