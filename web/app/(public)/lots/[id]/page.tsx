import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountBar } from "../../../../components/auth/AccountBar";
import { LocalTime } from "../../../../components/LocalTime";
import { readPublicLot } from "../../../../lib/api";
import { webSettings } from "../../../../lib/env";
import { formatUsd } from "../../../../lib/format";
import { currentAccount, isLotId, signInForLot } from "../../../../lib/session";

const statusLabels = {
  scheduled: "Scheduled",
  live: "Live",
  sold: "Sold",
  unsold: "Unsold",
  cancelled: "Cancelled",
} as const;

export default async function LotPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ intent?: string | string[] }>;
}) {
  const { id } = await params;
  if (!isLotId(id)) notFound();

  const [lot, account, { intent }] = await Promise.all([
    readPublicLot(webSettings().apiUrl, id),
    currentAccount(),
    searchParams,
  ]);
  if (!lot) notFound();
  const live = lot.status === "live" && Date.parse(lot.effective_end_at) > Date.parse(lot.observed_at);
  const status = lot.status === "live" && !live ? "Closing" : statusLabels[lot.status];

  return (
    <main>
      <section className="page" aria-label="Lot details">
        <AccountBar signedIn={account !== null} />
        <div className="panel">
          <div className="lot listing-preview">
            {lot.photo_url && (
              <div className="lot-photo">
                <figure className="art photo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- approved SVGs are served as-is. */}
                  <img src={lot.photo_url} alt={lot.title} />
                </figure>
              </div>
            )}
            <div className="lot-bidding">
              <p className="caps">{lot.category}</p>
              <h1>{lot.title}</h1>
              <p className="money">{formatUsd(lot.price_cents)}</p>
              <p>
                <strong className={live ? "good" : undefined}>
                  {status}{lot.status === "live" && " at page load"}
                </strong>
                {" · "}{lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}
              </p>
              {live && (
                <>
                  <dl>
                    <dt>Bidding ends</dt>
                    <dd><LocalTime instant={lot.effective_end_at} /></dd>
                  </dl>
                  {!account && (
                    <div className="actions">
                      <Link className="button primary" href={signInForLot(id)}>Sign in to bid</Link>
                    </div>
                  )}
                  {account && intent === "bid" && (
                    <p className="note" role="status">
                      {account.email_confirmed
                        ? "You signed in to bid on this lot."
                        : "Confirm your email before bidding or selling"}
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="lot-description">
              <h2>Description</h2>
              <p>{lot.description}</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
