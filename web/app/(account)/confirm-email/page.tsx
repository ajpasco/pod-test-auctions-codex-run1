import Link from "next/link";
import { AccountBar } from "../../../components/auth/AccountBar";
import { currentAccount } from "../../../lib/session";
import { ConfirmEmailButton } from "./ConfirmEmailButton";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const account = token === undefined ? await currentAccount() : null;
  const available = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
  return (
    <main>
      <section className="page" aria-label="Confirm your email">
        <AccountBar signedIn={account !== null} />
        <div className="panel">
          <h1>Confirm your email</h1>
          {available ? <ConfirmEmailButton token={token} /> : token !== undefined ? (
            <p className="note warn">This confirmation link is unavailable.</p>
          ) : account?.email_confirmed ? (
            <p className="note">Your email is confirmed.</p>
          ) : (
            <p className="note">
              {account ? <>Open the link we sent to {account.email}. </> : "Open the link in your confirmation email. "}
              Confirm your email before bidding or selling.
            </p>
          )}
          {token === undefined && (
            <div className="actions">
              <Link className="button" href="/browse">Browse lots</Link>
              {account && !account.email_confirmed && <Link className="button" href="/sell">Sell an item</Link>}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
