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
          <h1>Sell an item</h1>
          <p className="note warn">Confirm your email before bidding or selling</p>
        </div>
      </section>
    </main>
  );
}
