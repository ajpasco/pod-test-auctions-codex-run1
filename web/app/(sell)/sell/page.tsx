import Link from "next/link";
import FeatureUnavailable from "../../../components/FeatureUnavailable";
import { AccountBar } from "../../../components/auth/AccountBar";
import { currentAccount, isLotId } from "../../../lib/session";

export default async function SellPage({ searchParams }: {
  searchParams: Promise<{ lot?: string | string[] }>;
}) {
  const [account, { lot }] = await Promise.all([currentAccount(), searchParams]);
  if (!account || account.email_confirmed) return <FeatureUnavailable />;
  const auction = typeof lot === "string" && isLotId(lot) ? `/lots/${lot}` : null;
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
            {auction ? (
              // Open the standalone auction on return, outside Browse's intercepted lot dialog.
              <a className="button" href={auction}>Back to auction</a>
            ) : (
              <Link className="button" href="/browse">Browse lots</Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
