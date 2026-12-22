import type { Viewport } from "next";
import Link from "next/link";
import { AccountBar } from "../../../components/auth/AccountBar";
import { SellConfirmationReturn } from "../../../components/auth/ConfirmationAuctionLinks";
import ListingForm from "../../../components/sell/ListingForm";
import "./listing-form.css";
import { currentAccount } from "../../../lib/session";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function SellPage() {
  const account = await currentAccount();
  if (!account) {
    return (
      <main>
        <section className="page" aria-label="Sign in to sell">
          <AccountBar signedIn={false} />
          <div className="panel">
            <h1>Sign in to sell</h1>
            <Link className="button primary" href="/sign-in">Sign in</Link>
          </div>
        </section>
      </main>
    );
  }
  if (account.email_confirmed) {
    return (
      <main>
        <section className="page" aria-label="List an item">
          <AccountBar signedIn confirmationDisplayName={account.display_name} sellerNavigation />
          <ListingForm key={account.id} seller={account.id} />
        </section>
      </main>
    );
  }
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
