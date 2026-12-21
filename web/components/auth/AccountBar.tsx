import Link from "next/link";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn, catalogPage }: { signedIn: boolean; catalogPage?: number }) {
  const links = (
    <>
      <Link href="/browse" aria-current={catalogPage === 1 ? "page" : undefined}>Browse</Link>
      {verificationEnabled && <Link href="/verify">Verify a bid</Link>}
      {signedIn
        // Load private settings through a fresh document request.
        ? <a href="/settings">Account settings</a>
        : <Link href="/sign-in">Sign in</Link>}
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
