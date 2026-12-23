"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  ApiRequestError, draftPhotoUrl, publishSellerDraft, readDraftPhotoDataUrl, retryMessage,
  type DraftDetails, type PublishedListing,
} from "../../lib/api";
import { formatDate, formatUsd } from "../../lib/format";
import { LotLayout } from "../lots/LotLayout";
import { DraftPhotoFrame, DraftPhotoRetry } from "./PhotoPicker";

const photoVariants = ["thumbnail", "preview"] as const;
type RetainedPhoto = { variant: (typeof photoVariants)[number]; url: string };

function PreviewPhoto({ id, number, retained, showRetained, onRetained, onDenied }: {
  id: string;
  number: number;
  retained?: RetainedPhoto;
  showRetained: boolean;
  onRetained: (id: string, photo: RetainedPhoto) => void;
  onDenied: (error: unknown) => boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [retentionFailed, setRetentionFailed] = useState(false);
  const [reviewFailures, setReviewFailures] = useState(0);

  useEffect(() => {
    if (retained) return;
    const lifetime = new AbortController();
    const deadline = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);

    void Promise.any(photoVariants.map(async (variant) => {
      try {
        const url = await readDraftPhotoDataUrl(id, variant, deadline);
        const image = new Image();
        image.src = url;
        await image.decode();
        return { variant, url };
      } catch (error) {
        if (!lifetime.signal.aborted && onDenied(error)) lifetime.abort();
        throw error;
      }
    })).then((photo) => {
      if (!lifetime.signal.aborted) onRetained(id, photo);
    }, () => {
      if (!lifetime.signal.aborted) setRetentionFailed(true);
    }).finally(() => lifetime.abort());

    return () => lifetime.abort();
  }, [id, attempt, retained, onRetained, onDenied]);

  if (showRetained && retained) return <DraftPhotoFrame number={number} src={retained.url} />;
  if (retentionFailed || reviewFailures > 1) {
    return <DraftPhotoRetry number={number} onRetry={() => {
      setRetentionFailed(false);
      setReviewFailures(0);
      setAttempt((current) => current + 1);
    }} />;
  }

  const query = attempt ? `?retry=${attempt}` : "";
  const onError = () => setReviewFailures((current) => current + 1);
  if (reviewFailures) {
    return retained
      ? <DraftPhotoFrame key="fallback" number={number} src={draftPhotoUrl(id, retained.variant) + query} onError={onError} />
      : <p className="note" role="status">Loading photo {number}…</p>;
  }

  return <DraftPhotoFrame number={number} src={draftPhotoUrl(id, "thumbnail") + query}
    preview={draftPhotoUrl(id, "preview") + query} onError={onError} />;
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
  const [retainedPhotos, setRetainedPhotos] = useState<Partial<Record<string, RetainedPhoto>>>({});
  const [showRetained, setShowRetained] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const photosReady = details.photo_ids.every((id) => retainedPhotos[id] !== undefined);

  const retainPhoto = useCallback((id: string, photo: RetainedPhoto) => {
    setRetainedPhotos((current) => ({ ...current, [id]: photo }));
  }, []);

  useEffect(() => {
    heading.current?.focus();
  }, [published]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || stale || !photosReady) return;
    inFlight.current = true;
    // The server consumes the private URLs as soon as publication commits.
    flushSync(() => {
      setShowRetained(true);
      setPending(true);
      setFailure("");
    });
    try {
      setPublished(await publishSellerDraft(seller, version));
      setRetainedPhotos({});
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
              <PreviewPhoto id={id} key={id} number={index + 1} retained={retainedPhotos[id]}
                showRetained={showRetained} onRetained={retainPhoto} onDenied={onDenied} />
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
          <button type="submit" className="primary" disabled={pending || stale || !photosReady}>
            {pending ? "Publishing…" : "Publish listing"}
          </button>
        </div>
      </form>
    </div>
  );
}
