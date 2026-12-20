import Link from "next/link";
import { featureMenu } from "../../lib/features";
import { SignOutButton } from "./SignOutButton";

const verificationEnabled = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);

export function AccountBar({ signedIn }: { signedIn: boolean }) {
  const links = (
    <>
      <Link href="/browse">Browse</Link>
      {verificationEnabled && <Link href="/verify">Verify a bid</Link>}
      {!signedIn && <Link href="/sign-in">Sign in</Link>}
    </>
  );

  return (
    <header className="bar">
      <Link className="wordmark" href="/browse">Lotline</Link>
      <nav aria-label="Marketplace">{links}</nav>
      <details>
        <summary>Menu</summary>
        <nav aria-label="Mobile marketplace">{links}</nav>
      </details>
      {signedIn && <SignOutButton />}
    </header>
  );
}
