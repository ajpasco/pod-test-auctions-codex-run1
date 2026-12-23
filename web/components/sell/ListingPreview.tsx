"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiRequestError, publishSellerDraft, readDraftPhotoDataUrl, retryMessage, type DraftDetails, type PublishedListing,
} from "../../lib/api";
import { formatDate, formatUsd } from "../../lib/format";
import { LotLayout } from "../lots/LotLayout";
import { DraftPhotoFrame, DraftPhotoRetry } from "./PhotoPicker";

const photoVariants = ["thumbnail", "preview"] as const;
type PhotoSources = Partial<Record<(typeof photoVariants)[number], string | null>>;

function PreviewPhoto({ id, number, onDenied }: {
  id: string;
  number: number;
  onDenied: (error: unknown) => boolean;
}) {
  const [sources, setSources] = useState<PhotoSources>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const lifetime = new AbortController();
    const deadline = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);

    // Retain each usable size as it loads. Publishing may consume the private URLs.
    for (const variant of photoVariants) {
      void readDraftPhotoDataUrl(id, variant, deadline).then(async (url) => {
        if (lifetime.signal.aborted) return;
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!lifetime.signal.aborted) {
          setSources((current) => ({ ...current, [variant]: url }));
        }
      }).catch((error) => {
        if (!lifetime.signal.aborted && !onDenied(error)) {
          setSources((current) => ({ ...current, [variant]: null }));
        }
      });
    }

    return () => lifetime.abort();
  }, [id, attempt, onDenied]);

  const src = sources.thumbnail ?? sources.preview;
  if (src) return <DraftPhotoFrame number={number} src={src} preview={sources.preview ?? undefined} />;

  if (sources.thumbnail === null && sources.preview === null) {
    return <DraftPhotoRetry number={number} onRetry={() => {
      setSources({});
      setAttempt((current) => current + 1);
    }} />;
  }

  return <p className="note" role="status">Loading photo {number}…</p>;
}

export function ListingPreview({ seller, details, version, onEdit, onRefreshDraft, onDenied }: {
  seller: number;
  details: DraftDetails;
  version: string;
  onEdit: (field?: string) => void;
  onRefreshDraft: () => void;
  onDenied: (error: unknown) => boolean;
}) {
  const [published, setPublished] = useState<PublishedListing | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [published]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || stale) return;
    inFlight.current = true;
    setPending(true);
    setFailure("");
    try {
      setPublished(await publishSellerDraft(seller, version));
    } catch (error) {
      if (onDenied(error)) return;
      if (error instanceof ApiRequestError) {
        if (error.field) {
          onEdit(error.field);
          return;
        }
        if (error.code === "draft_changed") {
          setStale(true);
          setFailure("This draft changed. Edit the listing and preview it again.");
          return;
        }
      }
      setFailure(retryMessage);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (published) {
    return (
      <div className="panel">
        <h1 ref={heading} tabIndex={-1}>Listing published</h1>
        <p className="note good wrap-text">{published.title} is {published.status === "live" ? "Live" : "Scheduled"}.</p>
        <div className="actions">
          <Link className="button" href="/my-listings" prefetch={false}>My listings</Link>
          <Link className="button" href={`/lots/${published.auction_id}`}>View listing</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="panel seller-preview-panel">
      <h1 ref={heading} tabIndex={-1}>Preview listing</h1>
      <LotLayout
        photos={
          <div className="lot-photo">
            {details.photo_ids.map((id, index) => (
              <PreviewPhoto id={id} key={id} number={index + 1} onDenied={onDenied} />
            ))}
          </div>
        }
        description={details.description}
      >
        <p className="caps">{details.category}</p>
        <h2 className="wrap-text">{details.title}</h2>
        <p className="money">{formatUsd(details.starting_price_cents)}</p>
        <dl>
          <dt>Starts</dt><dd>{details.starts_at ? formatDate(details.starts_at) : "Now"}</dd>
          <dt>Duration</dt><dd>{details.duration_days} {details.duration_days === 1 ? "day" : "days"}</dd>
        </dl>
      </LotLayout>
      <form onSubmit={submit}>
        {failure && <p className="note error" role="alert">{failure}</p>}
        <div className="actions">
          <button type="button" disabled={pending} onClick={stale ? onRefreshDraft : () => onEdit()}>
            Edit listing
          </button>
          <button type="submit" className="primary" disabled={pending || stale}>
            {pending ? "Publishing…" : "Publish listing"}
          </button>
        </div>
      </form>
    </div>
  );
}
