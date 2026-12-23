import { redirect } from "next/navigation";
import { isEligibleToSell } from "../../../lib/features";
import { currentAccount } from "../../../lib/session";
import { AccountBar } from "../../../components/auth/AccountBar";
import { PrivateDocument } from "../../../components/auth/PrivateDocument";
import { CatalogClock } from "../../../components/catalog/CatalogClock";
import { CatalogRetry } from "../../../components/catalog/CatalogRetry";
import { LotCard } from "../../../components/catalog/LotCard";
import { WatchSync } from "../../../components/watch/WatchButton";
import { currentWatchlist } from "../../../components/watch/read";
import { WatchlistPanel } from "./WatchlistPanel";
import styles from "./watchlist.module.css";

function UnavailableWatchlist() {
  return (
    <div className={`panel ${styles.panel}`}>
      <h1>Watchlist</h1>
      <CatalogRetry accountOnly />
    </div>
  );
}

export default async function WatchlistPage() {
  const account = await currentAccount().catch(() => "failed" as const);
  if (!account) redirect("/sign-in");
  if (account === "failed") return (
    <main>
      <section className="page" aria-label="Watchlist">
        <AccountBar signedIn={null} watchlistCurrent />
        <UnavailableWatchlist />
      </section>
    </main>
  );

  const watchlist = await currentWatchlist().catch(() => null);
  return (
    <PrivateDocument key={account.id} accountId={account.id} reloadOnAccountChange>
      <section className="page" aria-label="Watchlist">
        <AccountBar signedIn watchlistCurrent showSell={isEligibleToSell(account)} />
        {!watchlist ? <UnavailableWatchlist /> : (
          <>
            <WatchSync accountId={account.id} />
            <WatchlistPanel empty={!watchlist.items.length}>
              {watchlist.items.length ? (
                <CatalogClock>
                  <div className={`grid ${styles.cards}`}>
                    {watchlist.items.map((lot) => (
                      <LotCard key={lot.auction_id} lot={lot} accountId={account.id} snapshot={watchlist.snapshot}
                        watched showSharedError />
                    ))}
                  </div>
                </CatalogClock>
              ) : <p className="note">You aren’t watching any auctions yet.</p>}
            </WatchlistPanel>
          </>
        )}
      </section>
    </PrivateDocument>
  );
}
