import Link from "next/link";
import FeatureUnavailable from "../../../components/FeatureUnavailable";
import { AccountBar } from "../../../components/auth/AccountBar";
import { currentAccount } from "../../../lib/session";

export default async function SellPage() {
  const account = await currentAccount();
  if (!account || account.email_confirmed) return <FeatureUnavailable />;
  return (
    <main>
      <section className="page" aria-label="Sell">
        <AccountBar signedIn />
        <div className="panel">
          <h1>Confirm your email to sell</h1>
          <p>Create a listing</p>
          <p className="note">Confirm your email before bidding or selling.</p>
          <div className="actions">
            <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
            <Link className="button" href="/browse">Browse lots</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
