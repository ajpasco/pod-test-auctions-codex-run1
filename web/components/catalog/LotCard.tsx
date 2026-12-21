import Link from "next/link";
import type { PublicLotCard } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { signInForLot } from "../../lib/session";
import { LocalTime } from "../LocalTime";
import { LotLink } from "../lots/LotLink";
import { LotCountdown } from "./CatalogClock";
import { LotPhoto } from "./LotPhoto";

export function LotCard({ lot, guestWatch }: { lot: PublicLotCard; guestWatch: boolean }) {
  const status = { scheduled: "Scheduled", sold: "Sold", unsold: "Unsold", cancelled: "Cancelled" } as const;
  const label = lot.status === "live" ? undefined : status[lot.status];
  return (
    <article className="card catalog-card">
      <div className="media">
        <LotPhoto src={lot.photo_url} title={lot.title} />
        {guestWatch && (
          <Link className="button watch icon-button" href={signInForLot(String(lot.auction_id), "watch")}
            aria-label={`Sign in to watch ${lot.title}`} prefetch={false}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.8 8.7c0 4.1-8.8 9.6-8.8 9.6s-8.8-5.5-8.8-9.6c0-4.1 5.2-6.5 8.8-2.1 3.6-4.4 8.8-2 8.8 2.1Z" />
            </svg>
          </Link>
        )}
        {label ? <span className="countdown">{label}</span> : <LotCountdown end={lot.effective_end_at} />}
      </div>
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
