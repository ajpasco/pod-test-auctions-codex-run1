import { AccountBar } from "../../../components/auth/AccountBar";
import { readLiveLots } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { formatUsd } from "../../../lib/format";
import { currentAccount } from "../../../lib/session";

export default async function BrowsePage() {
  const [account, lots] = await Promise.all([currentAccount(), readLiveLots(webSettings().apiUrl)]);
  return (
    <main>
      <section className="page" aria-label="Browse">
        <AccountBar signedIn={account !== null} />
        <h1>Browse</h1>
        {lots.items.length === 0 && <p className="muted">No live auctions.</p>}
        <div className="grid">
          {lots.items.map((lot) => (
            <article className="card catalog-card" key={lot.auction_id}>
              {lot.photo_url && (
                <figure className="art photo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- approved SVGs are served as-is. */}
                  <img src={lot.photo_url} alt="" />
                </figure>
              )}
              <div className="card-copy">
                <h3><a href={`/lots/${lot.auction_id}`}>{lot.title}</a></h3>
                <p><strong>{formatUsd(lot.price_cents)}</strong></p>
                <p className="muted">{lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
