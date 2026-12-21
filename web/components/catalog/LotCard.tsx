import type { PublicLotCard } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { LotLink } from "../lots/LotLink";
import { LotCountdown } from "./CatalogClock";
import { LotPhoto } from "./LotPhoto";

export function LotCard({ lot }: { lot: PublicLotCard }) {
  return (
    <article className="card catalog-card">
      <div className="media">
        <LotPhoto src={lot.photo_url} title={lot.title} />
        <LotCountdown end={lot.effective_end_at} />
      </div>
      <div className="card-copy">
        <h3><LotLink id={lot.auction_id}>{lot.title}</LotLink></h3>
        <p><strong>{formatUsd(lot.price_cents)}</strong></p>
        <p className="muted">{lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}</p>
      </div>
    </article>
  );
}
