"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  ApiRequestError, draftPhotoUrl, publishSellerDraft, readDraftPhotoDataUrl, retryMessage,
  type DraftDetails, type PublishedListing,
} from "../../lib/api";
import { formatDate, formatUsd } from "../../lib/format";
import { LotLayout } from "../lots/LotLayout";
import { DraftPhotoFrame, DraftPhotoRetry } from "./PhotoPicker";

const photoVariants = ["thumbnail", "preview"] as const;

const desktopPhotoQuery = "(min-width: 741px)";

function subscribeToDesktopPhotoWidth(listener: () => void) {
  const media = window.matchMedia(desktopPhotoQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function isDesktopPhotoWidth() {
  return window.matchMedia(desktopPhotoQuery).matches;
}

function reviewImage(number: number, thumbnail: string, source?: string) {
  const image = new Image();
  image.alt = `Photo ${number}`;
  if (source) image.srcset = source;
  image.src = thumbnail;
  return image;
}

function ReviewPhotoFrame({ number, thumbnail, desktopSource, retained }: {
  number: number;
  thumbnail: string;
  desktopSource?: string;
  retained?: string;
}) {
  const picture = useRef<HTMLPictureElement>(null);
  const thumbnailImage = useRef<HTMLImageElement>(null);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);

  useLayoutEffect(() => {
    const frame = picture.current!;
    const image = reviewImage(number, thumbnail);
    image.onerror = () => {
      if (frame.firstElementChild === image) setThumbnailFailed(true);
    };
    thumbnailImage.current = image;
    frame.replaceChildren(image);
    return () => { image.onerror = null; };
  }, [number, thumbnail]);

  useLayoutEffect(() => {
    const frame = picture.current!;
    const image = desktopSource ? reviewImage(number, thumbnail, desktopSource) : thumbnailImage.current!;
    let active = true;
    // Move the decoded element into view without re-requesting its private source.
    void image.decode().then(() => {
      if (active && frame.firstElementChild !== image) {
        frame.replaceChildren(image);
        setThumbnailFailed(false);
      }
    }, () => {});
    return () => { active = false; };
  }, [number, thumbnail, desktopSource]);

  useLayoutEffect(() => {
    if (!retained) return;
    const frame = picture.current!;
    const image = reviewImage(number, thumbnail, retained);
    let active = true;
    void image.decode().then(() => {
      const current = frame.firstElementChild as HTMLImageElement;
      if (active && (!current.complete || !current.naturalWidth)) {
        frame.replaceChildren(image);
        setThumbnailFailed(false);
      }
    }, () => {});
    return () => { active = false; };
  }, [number, thumbnail, retained]);

  return (
    <>
      <figure className="art photo" style={thumbnailFailed ? { display: "none" } : undefined}>
        <picture ref={picture} className="draft-photo photo" />
      </figure>
      {thumbnailFailed && <p className="note" role="status">Loading photo {number}…</p>}
    </>
  );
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
  const [desktopAvailable, setDesktopAvailable] = useState(false);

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
        if (!deadline.aborted && variant === "preview") setDesktopAvailable(true);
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

  if (showRetained && retained) return <DraftPhotoFrame number={number} src={retained} />;
  if (retentionFailed) {
    return <DraftPhotoRetry number={number} onRetry={() => {
      setRetentionFailed(false);
      setDesktopAvailable(false);
      setAttempt((current) => current + 1);
    }} />;
  }

  const query = attempt ? `?retry=${attempt}` : "";
  return <ReviewPhotoFrame number={number} thumbnail={draftPhotoUrl(id, "thumbnail") + query}
    desktopSource={desktop && desktopAvailable ? draftPhotoUrl(id, "preview") + query : undefined}
    retained={retained} />;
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
