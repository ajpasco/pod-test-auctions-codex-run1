import Link from "next/link";
import FeatureUnavailable from "../../../components/FeatureUnavailable";
import { AccountBar } from "../../../components/auth/AccountBar";
import { SellConfirmationReturn } from "../../../components/auth/ConfirmationAuctionLinks";
import { currentAccount } from "../../../lib/session";

export default async function SellPage() {
  const account = await currentAccount();
  if (!account || account.email_confirmed) return <FeatureUnavailable />;
  return (
    <main>
      <section className="page" aria-label="Confirm your email to sell">
        <AccountBar signedIn confirmationDisplayName={account.display_name} />
        <div className="panel">
          <h1>Confirm your email to sell</h1>
          <p>Create a listing</p>
          <p className="note">Confirm your email before bidding or selling.</p>
          <div className="actions">
            <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
            <SellConfirmationReturn accountId={account.id} />
          </div>
        </div>
      </section>
    </main>
  );
}
