"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  ApiRequestError, completeDraftPhoto, draftPhotoUrl, readDraftPhoto, removeDraftPhoto, retryMessage, uploadDraftPhoto,
  type DraftPhoto,
} from "../../lib/api";

export const photoLimitMessage = "Add 1–8 photos";
const formatMessage = "Use JPEG, PNG or HEIC, up to 10 MB each";

export type PhotoSelection = {
  id: string;
  status: DraftPhoto["status"] | "retry";
  file?: File;
};

function mediaType(file: File): string {
  if (["image/jpeg", "image/png", "image/heic"].includes(file.type)) return file.type;
  if (file.type === "image/heif" || (!file.type && /\.heic$/iu.test(file.name))) return "image/heic";
  return "";
}

function uploadMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === "invalid_photo") return formatMessage;
    if (error.code === "invalid_photos") return photoLimitMessage;
  }
  return retryMessage;
}

export function DraftImage({
  id, number, variant,
}: { id: string; number: number; variant: "preview" | "thumbnail" }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const thumbnail = draftPhotoUrl(id, "thumbnail");
  const preview = draftPhotoUrl(id, "preview");
  const query = attempt ? `?retry=${attempt}` : "";

  if (failed) {
    return (
      <div className="note">
        <p role="alert">{retryMessage}</p>
        <button type="button" onClick={() => { setAttempt(attempt + 1); setFailed(false); }}>
          Retry loading photo {number}
        </button>
      </div>
    );
  }

  return (
    <figure className="art photo">
      <picture className="draft-photo photo">
        {variant === "preview" && <source media="(min-width: 741px)" srcSet={preview + query} />}
        {/* Private endpoint serves pre-sized WebP variants. */}
        <img src={thumbnail + query} alt={`Photo ${number}`} onError={() => setFailed(true)} />
      </picture>
    </figure>
  );
}

export function PhotoPicker({
  seller, photos, setPhotos, busy, setBusy, disabled, error, onAccessDenial,
}: {
  seller: number;
  photos: PhotoSelection[];
  setPhotos: (photos: PhotoSelection[]) => void;
  busy: boolean;
  setBusy: (pending: boolean) => void;
  disabled: boolean;
  error?: string;
  onAccessDenial: (error: unknown) => boolean;
}) {
  const [messages, setMessages] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const pendingAction = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const removalTrigger = useRef<HTMLButtonElement>(null);
  const keepPhoto = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (confirming) keepPhoto.current?.focus();
  }, [confirming]);

  async function process(selected: PhotoSelection[], queue: PhotoSelection[], initial: string[]) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    setPhotos(selected);
    setMessages(initial);
    let current = selected;
    function report(message: string) {
      setMessages((old) => old.includes(message) ? old : [...old, message]);
    }
    try {
      for (const photo of queue) {
        let result: DraftPhoto | undefined;
        try {
          result = photo.file
            ? await uploadDraftPhoto(seller, photo.id, photo.file, mediaType(photo.file))
            : await completeDraftPhoto(seller, photo.id);
          const deadline = AbortSignal.timeout(10_000);
          while (result.status === "pending" || result.status === "uploading") {
            await new Promise((resolve) => setTimeout(resolve, 300));
            result = await readDraftPhoto(photo.id, deadline);
          }
          if (result.status === "rejected") {
            report(formatMessage);
            current = current.filter(({ id }) => id !== photo.id);
          } else {
            const ready = result;
            current = current.map((item) => item.id === photo.id ? ready : item);
          }
        } catch (failure) {
          if (onAccessDenial(failure)) return;
          const message = uploadMessage(failure);
          report(message);
          current = message === retryMessage
            ? current.map((item) => item.id === photo.id ? { ...photo, status: "retry" } : item)
            : current.filter(({ id }) => id !== photo.id);
        }
        setPhotos(current);
      }
    } finally {
      pendingAction.current = false;
      setBusy(false);
    }
  }

  function select(files: FileList) {
    const additions: PhotoSelection[] = [];
    const errors = new Set<string>();
    for (const file of files) {
      if (!mediaType(file) || !file.size || file.size > 10_000_000) {
        errors.add(formatMessage);
      } else if (photos.length + additions.length >= 8) {
        errors.add(photoLimitMessage);
      } else {
        additions.push({ id: crypto.randomUUID(), status: "pending", file });
      }
    }
    void process([...photos, ...additions], additions, [...errors]);
  }

  async function remove(id: string) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    try {
      await removeDraftPhoto(seller, id);
      setPhotos(photos.filter((photo) => photo.id !== id));
      setConfirming(null);
      requestAnimationFrame(() => photoInput.current?.focus());
    } catch (failure) {
      if (!onAccessDenial(failure)) setMessages([uploadMessage(failure)]);
    } finally {
      pendingAction.current = false;
      setBusy(false);
    }
  }

  const errors = [...new Set([...messages, ...(error ? [error] : [])])];
  return (
    <div className="field">
      <label htmlFor="listing-photos">Photos</label>
      <input ref={photoInput} id="listing-photos" type="file" accept="image/jpeg,image/png,image/heic,.heic" multiple
        disabled={disabled || busy || confirming !== null} aria-invalid={errors.length > 0}
        aria-describedby="listing-photo-hint listing-photo-errors"
        onChange={(event) => {
          if (event.currentTarget.files) select(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
      <small id="listing-photo-hint">1–8 JPEG, PNG or HEIC photos, up to 10 MB each.</small>
      <div id="listing-photo-errors" aria-live="polite">
        {errors.map((message) => <small key={message} className="error">{message}</small>)}
      </div>
      <ol className="draft-photos">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            {photo.status === "ready" ? (
              <DraftImage id={photo.id} number={index + 1} variant="thumbnail" />
            ) : <p role="status">{photo.file?.name ?? `Photo ${index + 1}`} · {busy ? "Checking…" : "Check photo"}</p>}
            <div className="actions">
              {photo.status !== "ready" && !busy && (
                <button type="button" disabled={disabled || confirming !== null}
                  onClick={() => void process(photos, [photo], [])}>
                  Retry photo {index + 1}
                </button>
              )}
              <button type="button" disabled={disabled || busy} aria-expanded={confirming === photo.id}
                onClick={(event) => {
                  removalTrigger.current = event.currentTarget;
                  setConfirming(photo.id);
                }}>
                Remove photo {index + 1}
              </button>
            </div>
            {confirming === photo.id && (
              <div className="note" role="group" aria-labelledby={`remove-photo-${photo.id}`}>
                <p id={`remove-photo-${photo.id}`}>Permanently remove photo {index + 1}?</p>
                <div className="actions">
                  <button ref={keepPhoto} type="button" disabled={disabled || busy} onClick={() => {
                    setConfirming(null);
                    removalTrigger.current?.focus();
                  }}>Keep photo</button>
                  <button type="button" disabled={disabled || busy} onClick={() => void remove(photo.id)}>
                    {busy ? "Removing…" : "Confirm removal"}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
