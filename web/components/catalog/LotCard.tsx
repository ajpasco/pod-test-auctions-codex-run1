import Link from "next/link";
import type { PublicLotCard } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { signInForLot } from "../../lib/session";
import { LocalTime } from "../LocalTime";
import { Heart, WatchButton } from "../watch/WatchButton";
import { LotLink } from "../lots/LotLink";
import { LotCountdown } from "./CatalogClock";
import { LotPhoto } from "./LotPhoto";

export function LotCard({ lot, guestWatch = false, accountId, snapshot, watched = false, showSharedError = false }: {
  lot: PublicLotCard;
  guestWatch?: boolean;
  accountId?: number;
  snapshot?: string;
  watched?: boolean;
  showSharedError?: boolean;
}) {
  const status = { scheduled: "Scheduled", sold: "Sold", unsold: "Unsold", cancelled: "Cancelled" } as const;
  const label = lot.status === "live" ? undefined : status[lot.status];
  const media = (
    <>
      <LotPhoto src={lot.photo_url} title={lot.title} />
      {guestWatch && (
        <Link className="button watch icon-button" href={signInForLot(String(lot.auction_id), "watch")}
          aria-label={`Sign in to watch ${lot.title}`} prefetch={false}>
          <Heart />
        </Link>
      )}
      {label ? <span className="countdown">{label}</span> : <LotCountdown end={lot.effective_end_at} />}
    </>
  );
  return (
    <article className="card catalog-card">
      {accountId !== undefined && snapshot ? (
        <WatchButton accountId={accountId} id={lot.auction_id} title={lot.title} watched={watched}
          snapshot={snapshot} media={media} showSharedError={showSharedError} />
      ) : <div className="media">{media}</div>}
      <div className="card-copy">
        <h3><LotLink id={lot.auction_id}>{lot.title}</LotLink></h3>
        <p>
          <strong>{formatUsd(lot.price_cents)}</strong>
          {lot.status === "sold" && " final price"}
          {lot.status === "unsold" && " starting price"}
        </p>
        {lot.status === "scheduled" ? (
          <p className="muted">Starts <LocalTime instant={lot.starts_at} /></p>
        ) : (
          <p className="muted">{lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}</p>
        )}
      </div>
    </article>
  );
}
