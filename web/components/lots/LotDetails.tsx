import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { readPublicLot } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { formatUsd } from "../../lib/format";
import { currentAccount, isLotId, signInForLot } from "../../lib/session";
import { AccountBar } from "../auth/AccountBar";
import { SellFromAuction } from "../auth/ConfirmationAuctionLinks";
import { CatalogClock, LotCountdown } from "../catalog/CatalogClock";
import { LocalTime } from "../LocalTime";
import { currentWatchlist } from "../watch/read";
import { WatchButton, WatchSync } from "../watch/WatchButton";
import { LotDialog } from "./LotDialog";
import { LotGallery } from "./LotGallery";
import { LotLayout } from "./LotLayout";
import { LotRetry } from "./LotRetry";
import { LotUnavailable } from "./LotUnavailable";
import styles from "./lot.module.css";

const statusLabels = {
  scheduled: "Scheduled",
  live: "Live",
  sold: "Sold",
  unsold: "Unsold",
  cancelled: "Cancelled",
} as const;

export type LotPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ intent?: string | string[] }>;
};

export async function LotDetails({ params, searchParams, overlay = false }: LotPageProps & { overlay?: boolean }) {
  const { id } = await params;
  const [lot, account, { intent }] = await Promise.all([
    isLotId(id) ? readPublicLot(webSettings().apiUrl, id).catch(() => "failed" as const) : null,
    currentAccount().catch(() => "failed" as const),
    searchParams,
  ]);
  if (!lot && !overlay) notFound();

  const live = Boolean(lot && lot !== "failed" && lot.status === "live" &&
    Date.parse(lot.effective_end_at) > Date.parse(lot.observed_at));
  const unconfirmed = live && account && account !== "failed" && !account.email_confirmed ? account : null;
  const showConfirmation = !overlay && intent === "bid" && unconfirmed;
  const confirmationTitle = "Confirm your email to bid";
  const header = (
    <AccountBar signedIn={account === "failed" ? null : account !== null} showWatchlist={!showConfirmation}
      confirmationDisplayName={showConfirmation ? showConfirmation.display_name : undefined}
      sellLink={showConfirmation && <SellFromAuction lotId={id} bidIntent navigation />}
    />
  );
  const content = lot === "failed" ? <LotRetry /> : lot === null ? <LotUnavailable overlay /> : showConfirmation ? (
    <>
      <h1>{confirmationTitle}</h1>
      <p className="wrap-text">{lot.title} · {formatUsd(lot.price_cents)}</p>
      <p className="note">Confirm your email before bidding or selling.</p>
      <div className="actions">
        <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
        <SellFromAuction lotId={id} bidIntent />
      </div>
    </>
  ) : (
    <LotContent key={id} lot={lot} live={live} id={id} account={account} intent={intent} overlay={overlay} header={header} />
  );
  if (overlay) {
    return (
      <LotDialog id={id} header={header} label={lot && lot !== "failed" ? lot.title : "Lot details"}>
        {content}
      </LotDialog>
    );
  }
  return (
    <main>
      <section className={`page ${styles.direct}`} aria-label={showConfirmation ? confirmationTitle : "Lot details"}>
        {header}
        <div className="panel">{content}</div>
      </section>
    </main>
  );
}

async function LotContent({ lot, live, account, intent, id, overlay, header }: {
  lot: NonNullable<Awaited<ReturnType<typeof readPublicLot>>>;
  live: boolean;
  account: Awaited<ReturnType<typeof currentAccount>> | "failed";
  intent: string | string[] | undefined;
  id: string;
  overlay: boolean;
  header: ReactNode;
}) {
  const watchlist = account && account !== "failed"
    ? await currentWatchlist().catch(() => "failed" as const) : null;
  const status = lot.status;
  const publishedLive = live && lot.published_from_draft;
  const photos = <LotGallery photos={lot.photo_urls} title={lot.title} header={header} />;
  const watchControl = account && account !== "failed" && watchlist && watchlist !== "failed" && (
    <>
      <WatchSync accountId={account.id} detail />
      <div className="actions">
        <WatchButton accountId={account.id} id={lot.auction_id} title={lot.title}
          snapshot={watchlist.snapshot} watched={watchlist.items.some((item) => item.auction_id === lot.auction_id)}
          showSharedError />
      </div>
    </>
  );
  if (lot.published_from_draft && status === "scheduled") {
    return (
      <div className={styles.scheduled}>
        <h1 className="wrap-text">{lot.title}</h1>
        {photos}
        <dl>
          <dt>Status</dt><dd>Scheduled</dd>
          <dt>Starts</dt><dd><LocalTime instant={lot.starts_at} /></dd>
          <dt>Starting price</dt><dd>{formatUsd(lot.price_cents)}</dd>
        </dl>
        <p className="note">Bidding opens at the scheduled start.</p>
        <p className={styles.description}>{lot.description}</p>
        {watchControl}
        {(account === "failed" || watchlist === "failed") && <LotRetry account />}
      </div>
    );
  }

  const priceLabel = status === "sold" ? "Sold for"
    : status === "cancelled" ? "Price at cancellation"
    : status === "unsold" ? "Starting price"
    : lot.bid_count ? "Current bid" : "Starting price";
  const timing = status === "scheduled" ? { label: "Bidding opens", at: lot.starts_at }
    : status === "live" ? { label: "Bidding ends", at: lot.effective_end_at }
    : lot.closed_at ? { label: status === "cancelled" ? "Cancelled on" : "Closed", at: lot.closed_at }
    : null;
  return (
    <LotLayout
      photos={photos}
      description={lot.description}
      byline={publishedLive ? lot.seller_display_name : null}
      published={publishedLive}
    >
      {publishedLive ? <p className="caps">{lot.category}</p> : (
        <p className="caps">
          <strong className={live ? "good" : status === "cancelled" ? "warn" : undefined}>
            {statusLabels[status]}{status === "live" && " at page load"}
          </strong>
          {" · Lot "}{id}{" · "}{lot.category}
        </p>
      )}
      <h1>{lot.title}</h1>
      {!publishedLive && <p className="muted">{priceLabel}</p>}
      <p className="money">{formatUsd(lot.price_cents)}</p>
      <p>{publishedLive && <><strong className="good">Live</strong> · </>}
        {lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}</p>
      {status === "live" && !live && <p>Bidding has ended. The result is pending.</p>}
      {publishedLive && (
        <CatalogClock>
          <dl>
            <dt>Time left</dt>
            <dd><LotCountdown end={lot.effective_end_at} inline /></dd>
          </dl>
        </CatalogClock>
      )}
      {!publishedLive && overlay && live && (
        <div className={styles.countdown}>
          <CatalogClock><LotCountdown end={lot.effective_end_at} featured /></CatalogClock>
        </div>
      )}
      {!publishedLive && timing && (
        <dl>
          <dt>{timing.label}</dt>
          <dd><LocalTime instant={timing.at} /></dd>
        </dl>
      )}
      {status === "scheduled" && <p className="note">Bidding opens at the scheduled start.</p>}
      {status === "cancelled" && lot.cancellation_reason && <p className="note">{lot.cancellation_reason}</p>}
      {publishedLive && lot.bid_count === 0 && <p>Bidding is open at the starting price.</p>}
      {live && !account && (
        <div className="actions">
          <Link className="button primary" href={signInForLot(id)}>Sign in to bid</Link>
          {publishedLive && <Link className="button" href={signInForLot(id, "watch")}>Sign in to watch</Link>}
        </div>
      )}
      {account === "failed" && <LotRetry account />}
      {live && account && account !== "failed" && !account.email_confirmed && (
        <>
          {!overlay && <p className="note">Confirm your email before bidding or selling.</p>}
          <div className="actions">
            {/* Open the standalone gate from either the direct lot or Browse's dialog. */}
            <a className="button primary" href={`/lots/${id}?intent=bid`}>Bid on this lot</a>
            {!overlay && (
              <>
                <Link className="button" href="/confirm-email">View confirmation instructions</Link>
                <SellFromAuction lotId={id} />
              </>
            )}
          </div>
        </>
      )}
      {live && account && account !== "failed" && account.email_confirmed && intent === "bid" && (
        <p className="note" role="status">You signed in to bid on this lot.</p>
      )}
      {watchControl}
      {watchlist === "failed" && <LotRetry account />}
    </LotLayout>
  );
}
