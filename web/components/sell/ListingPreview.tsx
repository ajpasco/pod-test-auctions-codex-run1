"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  ApiRequestError, draftPhotoUrl, publishSellerDraft, readDraftPhotoDataUrl, retryMessage,
  type DraftDetails, type PublishedListing,
} from "../../lib/api";
import { formatDate, formatUsd } from "../../lib/format";
import { LotLayout } from "../lots/LotLayout";
import { DraftPhotoFrame, DraftPhotoRetry } from "./PhotoPicker";

const photoVariants = ["thumbnail", "preview"] as const;
type PhotoVariant = (typeof photoVariants)[number];

const desktopPhotoQuery = "(min-width: 741px)";

function subscribeToDesktopPhotoWidth(listener: () => void) {
  const media = window.matchMedia(desktopPhotoQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function isDesktopPhotoWidth() {
  return window.matchMedia(desktopPhotoQuery).matches;
}

function PreviewPhoto({ id, number, desktop, retained, showRetained, onRetained, onDenied }: {
  id: string;
  number: number;
  desktop: boolean;
  retained?: string;
  showRetained: boolean;
  onRetained: (id: string, url: string) => void;
  onDenied: (error: unknown) => boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [retentionFailed, setRetentionFailed] = useState(false);
  const [available, setAvailable] = useState<Partial<Record<PhotoVariant, boolean>>>({});
  const [reviewFailed, setReviewFailed] = useState(false);

  useEffect(() => {
    if (showRetained) return;
    const lifetime = new AbortController();
    const deadline = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);

    void Promise.any(photoVariants.map(async (variant) => {
      try {
        const url = await readDraftPhotoDataUrl(id, variant, deadline);
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!deadline.aborted) setAvailable((current) => ({ ...current, [variant]: true }));
        return url;
      } catch (error) {
        if (!lifetime.signal.aborted && onDenied(error)) lifetime.abort();
        throw error;
      }
    })).then((url) => {
      if (!lifetime.signal.aborted) onRetained(id, url);
    }, () => {
      if (!lifetime.signal.aborted) setRetentionFailed(true);
    });

    return () => lifetime.abort();
  }, [id, attempt, showRetained, onRetained, onDenied]);

  if (showRetained && retained) return <DraftPhotoFrame key="publication" number={number} src={retained} />;
  if (retentionFailed) {
    return <DraftPhotoRetry number={number} onRetry={() => {
      setRetentionFailed(false);
      setReviewFailed(false);
      setAttempt((current) => current + 1);
    }} />;
  }
  if (reviewFailed && !retained) return <p className="note" role="status">Loading photo {number}…</p>;

  const query = attempt ? `?retry=${attempt}` : "";
  const useDesktop = desktop && available.preview && !reviewFailed;
  const fallback = !available.thumbnail || reviewFailed ? retained : undefined;
  const srcSet = useDesktop ? draftPhotoUrl(id, "preview") + query : fallback;
  // Give each source its own image so switching sizes cannot interrupt its decode.
  const source = useDesktop ? "preview" : fallback ? "retained" : "thumbnail";
  return <DraftPhotoFrame key={source} number={number} src={draftPhotoUrl(id, "thumbnail") + query}
    srcSet={srcSet} onError={() => setReviewFailed(true)} />;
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
  const [retainedPhotos, setRetainedPhotos] = useState<Partial<Record<string, string>>>({});
  const [showRetained, setShowRetained] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const desktop = useSyncExternalStore(subscribeToDesktopPhotoWidth, isDesktopPhotoWidth, () => false);
  const photosReady = details.photo_ids.every((id) => retainedPhotos[id] !== undefined);

  const retainPhoto = useCallback((id: string, url: string) => {
    setRetainedPhotos((current) => ({ ...current, [id]: url }));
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
              <PreviewPhoto id={id} key={id} number={index + 1} desktop={desktop} retained={retainedPhotos[id]}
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
