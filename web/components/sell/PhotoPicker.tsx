"use client";

import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  ApiRequestError, completeDraftPhoto, draftPhotoUrl, readDraftPhoto, removeDraftPhoto, retryMessage, uploadDraftPhoto,
  type DraftPhoto,
} from "../../lib/api";

export const photoLimitMessage = "Add 1–8 photos";
const formatMessage = "Use JPEG, PNG or HEIC, up to 10 MB each";
const acceptPhotos = "image/jpeg,image/png,image/heic,.jpg,.jpeg,.png,.heic";

export type PhotoSelection = {
  id: string;
  status: DraftPhoto["status"] | "retry" | "reselect";
  file?: File;
  name?: string;
};

function mediaType(file: File): string {
  if (["image/jpeg", "image/png", "image/heic"].includes(file.type)) return file.type;
  if (file.type === "image/heif") return "image/heic";
  if (!file.type) {
    if (/\.jpe?g$/iu.test(file.name)) return "image/jpeg";
    if (/\.png$/iu.test(file.name)) return "image/png";
    if (/\.heic$/iu.test(file.name)) return "image/heic";
  }
  return "";
}

function isSupported(file: File) {
  return Boolean(mediaType(file)) && file.size > 0 && file.size <= 10_000_000;
}

function uploadMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === "invalid_photo") return formatMessage;
    if (error.code === "invalid_photos") return photoLimitMessage;
  }
  return retryMessage;
}

export type DraftImageSources = { preview: string; thumbnail: string };

export function DraftImage({
  id, number, variant, sources,
}: { id: string; number: number; variant: "preview" | "thumbnail"; sources?: DraftImageSources }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const query = attempt ? `?retry=${attempt}` : "";
  const thumbnail = sources?.thumbnail ?? draftPhotoUrl(id, "thumbnail") + query;
  const preview = sources?.preview ?? draftPhotoUrl(id, "preview") + query;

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
        {variant === "preview" && <source media="(min-width: 741px)" srcSet={preview} />}
        {/* Private endpoint serves pre-sized WebP variants. */}
        <img src={thumbnail} alt={`Photo ${number}`} onError={() => setFailed(true)} />
      </picture>
    </figure>
  );
}

export function PhotoPicker({
  seller, photos, setPhotos, busy, setBusy, disabled, error, onAccessDenial,
  messages, setMessages,
}: {
  seller: number;
  photos: PhotoSelection[];
  setPhotos: (photos: PhotoSelection[]) => void;
  busy: boolean;
  setBusy: (pending: boolean) => void;
  disabled: boolean;
  error?: string;
  onAccessDenial: (error: unknown) => boolean;
  messages: string[];
  setMessages: Dispatch<SetStateAction<string[]>>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const pendingAction = useRef(false);
  const waitingForSlot = useRef<PhotoSelection[]>([]);
  const photoInput = useRef<HTMLInputElement>(null);
  const removalTrigger = useRef<HTMLButtonElement>(null);
  const keepPhoto = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (confirming) keepPhoto.current?.focus();
  }, [confirming]);

  async function process(
    selected: PhotoSelection[], additions: PhotoSelection[], initial: string[], retry?: PhotoSelection,
  ) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    setMessages(initial);
    const queue = [...(retry ? [retry] : []), ...waitingForSlot.current, ...additions];
    waitingForSlot.current = [];
    let current = selected;
    function report(message: string) {
      setMessages((old) => old.includes(message) ? old : [...old, message]);
    }
    try {
      for (const [index, photo] of queue.entries()) {
        if (!current.some(({ id }) => id === photo.id)) {
          if (current.length >= 8) {
            if (current.every(({ status }) => status === "ready")) {
              report(photoLimitMessage);
            } else {
              waitingForSlot.current = queue.slice(index);
            }
            break;
          }
          current = [...current, photo];
          setPhotos(current);
        }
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
            const ready = { ...result, name: photo.file?.name ?? photo.name };
            current = current.map((item) => item.id === photo.id ? ready : item);
          }
        } catch (failure) {
          if (onAccessDenial(failure)) return;
          const message = uploadMessage(failure);
          if (failure instanceof ApiRequestError && failure.code === "upload_not_received" && !photo.file) {
            current = current.map((item) => item.id === photo.id ? { ...photo, status: "reselect" } : item);
          } else {
            report(message);
            if (photo.status === "reselect") {
              // A reservation can only accept the original size and media type.
              current = current.map((item) => item.id === photo.id ? { ...photo, file: undefined } : item);
            } else {
              current = message === retryMessage
                ? current.map((item) => item.id === photo.id ? { ...photo, status: "retry" } : item)
                : current.filter(({ id }) => id !== photo.id);
            }
          }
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
      if (!isSupported(file)) {
        errors.add(formatMessage);
      } else {
        additions.push({ id: crypto.randomUUID(), status: "pending", file });
      }
    }
    void process(photos, additions, [...errors]);
  }

  function reselect(photo: PhotoSelection, file: File) {
    if (isSupported(file)) void process(photos, [], [], { ...photo, file });
    else setMessages([formatMessage]);
  }

  async function remove(id: string) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    const remaining = photos.filter((photo) => photo.id !== id);
    try {
      await removeDraftPhoto(seller, id);
      setPhotos(remaining);
      if (remaining.length < 8) {
        setMessages((current) => current.filter((message) => message !== photoLimitMessage));
      }
      setConfirming(null);
    } catch (failure) {
      if (!onAccessDenial(failure)) setMessages([uploadMessage(failure)]);
      return;
    } finally {
      pendingAction.current = false;
      setBusy(false);
    }
    if (waitingForSlot.current.length) await process(remaining, [], []);
    requestAnimationFrame(() => photoInput.current?.focus());
  }

  const errors = [...new Set([...messages, ...(error ? [error] : [])])];
  const kept = photos.flatMap((photo, index) => photo.status === "ready" ? [photo.name ?? `Photo ${index + 1}`] : []);
  const retainedPhotos = kept.length === 1 ? "this photo" : "these photos";
  const mayContinue = kept.length === photos.length ? ` or continue with ${retainedPhotos}` : "";
  const keptHint = messages.includes(formatMessage) && kept.length > 0
    ? `Kept: ${kept.join(", ")}. Replace the rejected file${mayContinue}.`
    : null;
  return (
    <div className="field">
      <div className="field">
        <label htmlFor="listing-photos">Photos</label>
        <input ref={photoInput} id="listing-photos" type="file" accept={acceptPhotos} multiple
          disabled={disabled || busy || confirming !== null} aria-invalid={errors.length > 0}
          aria-describedby="listing-photo-hint listing-photo-errors"
          onChange={(event) => {
            if (event.currentTarget.files) select(event.currentTarget.files);
            event.currentTarget.value = "";
          }} />
        <small id="listing-photo-hint">1–8 JPEG, PNG or HEIC photos, up to 10 MB each.</small>
        <div className="field" id="listing-photo-errors" aria-live="polite">
          {errors.map((message) => <small key={message} className="error">{message}</small>)}
          {keptHint && <small>{keptHint}</small>}
        </div>
      </div>
      <ol className="draft-photos">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            {photo.status === "ready" ? (
              <DraftImage id={photo.id} number={index + 1} variant="thumbnail" />
            ) : photo.status === "reselect" ? (
              <label className="field">
                <span>Reselect file for photo {index + 1}</span>
                <input type="file" accept={acceptPhotos} disabled={disabled || busy || confirming !== null}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) reselect(photo, file);
                    event.currentTarget.value = "";
                  }} />
                <small role="status">{busy ? "Checking…" : "Choose the original file to finish uploading."}</small>
              </label>
            ) : <p role="status">{photo.file?.name ?? `Photo ${index + 1}`} · {busy ? "Checking…" : "Check photo"}</p>}
            <div className="actions">
              {photo.status !== "ready" && photo.status !== "reselect" && !busy && (
                <button type="button" disabled={disabled || confirming !== null}
                  onClick={() => void process(photos, [], [], photo)}>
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
