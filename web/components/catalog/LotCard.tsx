import type { PublicLotCard } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { LocalTime } from "../LocalTime";
import { LotLink } from "../lots/LotLink";
import { LotCountdown } from "./CatalogClock";
import { LotPhoto } from "./LotPhoto";

export function LotCard({ lot }: { lot: PublicLotCard }) {
  const status = { scheduled: "Scheduled", sold: "Sold", unsold: "Unsold", cancelled: "Cancelled" } as const;
  const label = lot.status === "live" ? undefined : status[lot.status];
  return (
    <article className="card catalog-card">
      <div className="media">
        <LotPhoto src={lot.photo_url} title={lot.title} />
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
