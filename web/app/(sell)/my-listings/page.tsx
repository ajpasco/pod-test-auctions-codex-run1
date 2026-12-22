import Link from "next/link";
import { AccountBar } from "../../../components/auth/AccountBar";
import { PrivateDocument } from "../../../components/auth/PrivateDocument";
import { LocalTime } from "../../../components/LocalTime";
import { readMyListings, retryMessage } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { formatUsd } from "../../../lib/format";
import { currentAccount, currentSession } from "../../../lib/session";

const labels = {
  scheduled: "Scheduled",
  live: "Live",
  sold: "Sold",
  unsold: "Unsold",
  cancelled: "Cancelled",
} as const;

export default async function MyListingsPage() {
  const [account, session] = await Promise.all([currentAccount(), currentSession()]);
  if (!account || !session || !account.email_confirmed) {
    return (
      <main>
        <section className="page" aria-label="My listings">
          <AccountBar signedIn={Boolean(account)} />
          <div className="panel">
            <h1>{account ? "Confirm your email to sell" : "Sign in to see your listings"}</h1>
            {account
              ? <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
              : <Link className="button primary" href="/sign-in">Sign in</Link>}
          </div>
        </section>
      </main>
    );
  }

  const rows = await readMyListings(webSettings().apiUrl, session).catch(() => null);
  return (
    <PrivateDocument accountId={account.id} reloadOnAccountChange>
      <section className="page" aria-label="My listings">
        <AccountBar signedIn confirmationDisplayName={account.display_name} sellerNavigation />
        <div className="panel">
          <h1>My listings</h1>
          <div className="actions"><Link className="button primary" href="/sell">Sell an item</Link></div>
          {rows === null ? (
            <>
              <p className="note" role="alert">{retryMessage}</p>
              <a className="button" href="/my-listings">Retry</a>
            </>
          ) : rows.length === 0 ? <p>You haven’t published a listing yet.</p> : (
            <ul className="rows">
              {rows.map((row) => (
                <li key={row.id}>
                  <div className="row">
                    <div className="wrap-text">
                      <strong>{row.title}</strong>
                      <small>
                        {labels[row.status]} · {formatUsd(row.price_cents)}
                        {row.status === "live" && ` · ${row.bid_count} ${row.bid_count === 1 ? "bid" : "bids"}`}
                      </small>
                      {row.status === "scheduled" && <small>Starts <LocalTime instant={row.starts_at} /></small>}
                    </div>
                    <Link className="button" href={`/lots/${row.auction_id}`}>View listing</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </PrivateDocument>
  );
}
