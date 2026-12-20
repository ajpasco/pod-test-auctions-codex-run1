"use client";

import Link from "next/link";
import { useState } from "react";
import type { PublicLotCard } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { LotCountdown } from "./CatalogClock";
import { LotPhoto } from "./LotPhoto";

const widePhoto = new Map([
  ["/design/placeholders/porsche.svg", "/design/placeholders/porsche-wide.svg"],
  ["/design/placeholders/rolex.svg", "/design/placeholders/rolex-wide.svg"],
  ["/design/placeholders/eames.svg", "/design/placeholders/eames-wide.svg"],
]);

export function FeaturedLots({ lots }: { lots: PublicLotCard[] }) {
  const [activeId, setActiveId] = useState(lots[0]?.auction_id);
  const index = Math.max(0, lots.findIndex((lot) => lot.auction_id === activeId));
  const lot = lots[index];
  if (!lot) return null;

  const photo = lot.photo_url ? widePhoto.get(lot.photo_url) ?? lot.photo_url : null;
  return (
    <div role="region" aria-label="Featured auctions" className="feature">
      <LotPhoto key={lot.auction_id} src={photo} title={lot.title} featured />
      <div className="feature-copy">
        <p className="muted caps">Featured auction</p>
        <h2 aria-live="polite">{lot.title}</h2>
        <div className="feature-stats">
          <span><small className="muted">{lot.bid_count ? "Current bid" : "Starting price"}</small><strong>{formatUsd(lot.price_cents)}</strong></span>
          <span><small className="muted">Ends in</small><strong><LotCountdown end={lot.effective_end_at} featured /></strong></span>
        </div>
        <div className="actions">
          <Link className="button primary" href={`/lots/${lot.auction_id}`} prefetch={false}>View auction</Link>
          {lots.length > 1 && (
            <div className="actions feature-arrows">
              {([-1, 1] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  className="icon-button"
                  aria-label={step === -1 ? "Previous featured lot" : "Next featured lot"}
                  onClick={() => setActiveId(lots[(index + step + lots.length) % lots.length].auction_id)}
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d={step === -1 ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
