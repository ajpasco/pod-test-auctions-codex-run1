import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccount } from "../../../lib/session";
import { AccountBar } from "../../../components/auth/AccountBar";
import { CatalogClock } from "../../../components/catalog/CatalogClock";
import { CatalogRetry } from "../../../components/catalog/CatalogRetry";
import { LotCard } from "../../../components/catalog/LotCard";
import { WatchSync } from "../../../components/watch/WatchButton";
import { currentWatchlist } from "../../../components/watch/read";
import styles from "./watchlist.module.css";

export default async function WatchlistPage() {
  const account = await currentAccount().catch(() => "failed" as const);
  if (!account) redirect("/sign-in");

  const watchlist = account === "failed" ? null : await currentWatchlist().catch(() => null);
  const items = watchlist?.items ?? [];
  return (
    <main>
      <section className="page" aria-label="Watchlist">
        {account !== "failed" && <WatchSync />}
        <AccountBar signedIn={account === "failed" ? null : true} watchlistCurrent />
        <div className={`panel ${styles.panel}`}>
          <h1>{watchlist && !items.length ? "Empty watchlist" : "Watchlist"}</h1>
          {!watchlist ? <CatalogRetry accountOnly /> : (
            <>
              {items.length ? (
                <CatalogClock>
                  <div className={`grid ${styles.cards}`}>
                    {items.map((lot) => (
                      <LotCard key={lot.auction_id} lot={lot} accountId={account === "failed" ? undefined : account.id}
                        watched />
                    ))}
                  </div>
                </CatalogClock>
              ) : <p className="note">You aren’t watching any auctions yet.</p>}
              <div className="actions">
                <Link className={items.length ? "button" : "button primary"} href="/browse">Browse auctions</Link>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
