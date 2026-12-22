"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiRequestError, onBrowserSessionChange, readSellerDraft, retryMessage, saveSellerDraft,
  type DraftDetails,
} from "../../lib/api";
import { dateTimeInput, formatDate, formatUsd, localStartChoices, usdInput } from "../../lib/format";
import { DraftImage, PhotoPicker, photoLimitMessage, type PhotoSelection } from "./PhotoPicker";

const categories = ["Cars", "Watches", "Furniture", "Cameras", "Audio", "Other"] as const;
const durations = [1, 3, 5, 7] as const;

const messages = {
  title: "Enter a title of up to 80 characters",
  description: "Enter a description of up to 2,000 characters",
  category: "Choose a category",
  starting_price_cents: "Enter $1.00–$10,000.00 with up to two decimal places",
  duration_days: "Choose 1, 3, 5 or 7 days",
  starts_at: "Choose now or a date and time within the next 7 days",
  photo_ids: photoLimitMessage,
};

type FieldName = keyof typeof messages;
type Errors = Partial<Record<FieldName, string>>;
type Values = {
  title: string;
  description: string;
  category: string;
  price: string;
  duration: string;
  start: string;
  scheduled: string;
  instant: string;
};

const empty: Values = {
  title: "", description: "", category: "", price: "", duration: "",
  start: "", scheduled: "", instant: "",
};

const validationFields: Record<keyof Values, FieldName> = {
  title: "title", description: "description", category: "category",
  price: "starting_price_cents", duration: "duration_days",
  start: "starts_at", scheduled: "starts_at", instant: "starts_at",
};

function hasValidPhotos(photos: PhotoSelection[]) {
  return photos.length >= 1 && photos.length <= 8 && photos.every(({ status }) => status === "ready");
}

function valuesFrom(details: DraftDetails | null): Values {
  if (!details) return empty;
  return {
    title: details.title,
    description: details.description,
    category: details.category,
    price: usdInput(details.starting_price_cents),
    duration: String(details.duration_days),
    start: details.starts_at ? "scheduled" : "now",
    scheduled: details.starts_at ? dateTimeInput(details.starts_at) : "",
    instant: details.starts_at ? new Date(details.starts_at).toISOString() : "",
  };
}

function Field({ id, label, hint, error, children }: {
  id: FieldName; label: string; hint: string; error?: string; children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      <small id={`${id}-hint`}>{hint}</small>
      {error && <small id={`${id}-error`} role="alert" className="error">{error}</small>}
    </div>
  );
}

export default function ListingForm({ seller }: { seller: number }) {
  const [values, setValues] = useState(empty);
  const [photos, setPhotos] = useState<PhotoSelection[]>([]);
  const [photoMessages, setPhotoMessages] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [load, setLoad] = useState<"loading" | "failed" | "ready">("loading");
  const [attempt, setAttempt] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<DraftDetails | null>(null);
  const [denial, setDenial] = useState<"sign-in" | "confirmation" | "changed" | null>(null);
  const [accessCheck, setAccessCheck] = useState<"verified" | "checking" | "failed">("verified");
  const accessRequest = useRef<AbortController | null>(null);
  const privateContent = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const editHeading = useRef<HTMLHeadingElement>(null);
  const returnedToEdit = useRef(false);

  const concealDraft = useCallback(() => {
    // Conceal the draft before the browser can paint a reactivated tab.
    if (privateContent.current) privateContent.current.hidden = true;
    accessRequest.current?.abort();
    accessRequest.current = null;
  }, []);

  const handleAccessDenial = useCallback((error: unknown) => {
    if (!(error instanceof ApiRequestError)) return false;
    const reason = error.status === 401 ? "sign-in"
      : error.code === "email_confirmation_required" ? "confirmation"
      : error.code === "draft_account_changed" ? "changed"
      : null;
    if (!reason) return false;
    concealDraft();
    setDenial(reason);
    setValues(empty);
    setPhotos([]);
    setPreview(null);
    return true;
  }, [concealDraft]);

  const recheck = useCallback(() => {
    if (denial || load !== "ready" || document.visibilityState !== "visible" || accessRequest.current) return;
    concealDraft();
    const pending = new AbortController();
    accessRequest.current = pending;
    setAccessCheck("checking");
    void readSellerDraft(seller, pending.signal).then(() => {
      if (pending.signal.aborted) return;
      if (privateContent.current) privateContent.current.hidden = false;
      setAccessCheck("verified");
    }).catch((error) => {
      if (!pending.signal.aborted && !handleAccessDenial(error)) setAccessCheck("failed");
    }).finally(() => {
      if (accessRequest.current === pending) accessRequest.current = null;
    });
  }, [concealDraft, denial, handleAccessDenial, load, seller]);

  useEffect(() => {
    const lifetime = new AbortController();
    readSellerDraft(seller, lifetime.signal).then((draft) => {
      if (lifetime.signal.aborted) return;
      setValues(valuesFrom(draft.details));
      // The snapshot already orders the saved photo IDs ahead of new selections.
      setPhotos(draft.photos);
      setLoad("ready");
    }).catch((error) => {
      if (!lifetime.signal.aborted && !handleAccessDenial(error)) setLoad("failed");
    });
    return () => lifetime.abort();
  }, [seller, attempt, handleAccessDenial]);

  useLayoutEffect(() => {
    if (denial) return;
    function reload() {
      concealDraft();
      window.location.reload();
    }
    function beforeFreeze(event: PageTransitionEvent) {
      if (event.persisted) concealDraft();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) reload();
    }
    function visibilityChanged() {
      if (document.visibilityState === "visible") recheck();
      else if (load === "ready") concealDraft();
    }
    const stopWatching = onBrowserSessionChange(reload);
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", beforeFreeze);
    window.addEventListener("pageshow", restore);
    return () => {
      accessRequest.current?.abort();
      accessRequest.current = null;
      stopWatching();
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", beforeFreeze);
      window.removeEventListener("pageshow", restore);
    };
  }, [concealDraft, denial, load, recheck]);

  useEffect(() => {
    if (preview) previewHeading.current?.focus();
    else if (returnedToEdit.current) editHeading.current?.focus();
    const viewport = window.visualViewport;
    const editForm = form.current;
    if (!viewport || !editForm) return;
    function resize() {
      editForm?.style.setProperty("--seller-viewport", `${viewport?.height}px`);
    }
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, [load, preview]);

  function change(key: keyof Values, value: string) {
    setValues((current) => ({
      ...current,
      [key]: value,
      ...(key === "scheduled" ? { instant: "" } : {}),
    }));
    clearError(validationFields[key]);
  }

  function clearError(field: FieldName) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function updatePhotos(next: PhotoSelection[]) {
    setPhotos(next);
    if (hasValidPhotos(next)) clearError("photo_ids");
  }

  function field(id: FieldName) {
    return {
      id,
      "aria-invalid": Boolean(errors[id]),
      "aria-describedby": `${id}-hint${errors[id] ? ` ${id}-error` : ""}`,
    };
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = Object.keys(next)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const control = document.getElementById(first === "photo_ids" ? "listing-photos" : first);
      if (!control) return;
      control.focus({ preventScroll: true });
      control.closest(".field")?.scrollIntoView({ block: "nearest" });
    });
  }

  const choices = localStartChoices(values.scheduled);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || photoBusy) return;
    setFailure("");
    const next: Errors = {};
    const title = values.title.trim();
    const description = values.description.trim();
    const category = categories.find((item) => item === values.category);
    const duration = durations.find((item) => String(item) === values.duration);
    const price = /^\d+(?:\.\d{1,2})?$/u.test(values.price) ? Math.round(Number(values.price) * 100) : 0;
    const scheduled = choices.length === 1 ? choices[0] : choices.find((instant) => instant === values.instant);
    if (!title || Array.from(title).length > 80) next.title = messages.title;
    if (!description || Array.from(description).length > 2000) next.description = messages.description;
    if (!category) next.category = messages.category;
    if (!hasValidPhotos(photos)) next.photo_ids = messages.photo_ids;
    if (price < 100 || price > 1_000_000) next.starting_price_cents = messages.starting_price_cents;
    if (!duration) next.duration_days = messages.duration_days;
    if (!values.start || (values.start === "scheduled" && !scheduled)) next.starts_at = messages.starts_at;
    showErrors(next);
    if (Object.keys(next).length || !category || !duration) return;

    setSaving(true);
    try {
      const saved = await saveSellerDraft(seller, {
        title, description, category, duration_days: duration,
        starting_price_cents: price,
        starts_at: values.start === "now" ? null : scheduled!,
        photo_ids: photos.map(({ id }) => id),
      });
      setPhotos(saved.photos.map((photo) => ({
        ...photo, name: photos.find(({ id }) => id === photo.id)?.name,
      })));
      setPhotoMessages([]);
      setPreview(saved.details);
    } catch (error) {
      if (handleAccessDenial(error)) return;
      if (error instanceof ApiRequestError && error.field && Object.hasOwn(messages, error.field)) {
        const id = error.field as FieldName;
        showErrors({ [id]: messages[id] });
      } else {
        setFailure(retryMessage);
      }
    } finally {
      setSaving(false);
    }
  }

  if (denial) {
    return (
      <div className="panel" key="access-denied">
        <h1>{denial === "sign-in" ? "Sign in to sell" : denial === "confirmation" ? "Confirm your email to sell" : "Your signed-in account changed"}</h1>
        {denial === "sign-in" && <Link className="button primary" href="/sign-in">Sign in</Link>}
        {denial === "confirmation" && (
          <>
            <p className="note">Confirm your email before bidding or selling.</p>
            <Link className="button primary" href="/confirm-email">View confirmation instructions</Link>
          </>
        )}
        {denial === "changed" && <button type="button" onClick={() => window.location.reload()}>Reopen Sell</button>}
      </div>
    );
  }

  if (load !== "ready") {
    return (
      <div>
        <div className="panel">
          <h1>List an item</h1>
          {load === "loading" ? <p role="status">Loading draft…</p> : (
            <>
              <p role="alert">{retryMessage}</p>
              <button type="button" onClick={() => { setLoad("loading"); setAttempt(attempt + 1); }}>Retry</button>
            </>
          )}
        </div>
      </div>
    );
  }

  const draftContent = (
    <>
      {!preview && <div className="panel">
        <h1 ref={editHeading} tabIndex={-1}>
          {photoMessages.length ? "Photo upload error" : Object.keys(errors).length ? "Listing form error" : "List an item"}
        </h1>
        <form ref={form} className="listing-form draft-form" noValidate onSubmit={submit}>
          <div className="actions listing-actions">
            <button className="primary" type="submit" disabled={saving || photoBusy}>
              {saving ? "Saving draft…" : "Preview listing"}
            </button>
          </div>
          <div className="draft-fields">
            {failure && <p className="error" role="alert">{failure}</p>}
            <Field id="title" label="Title" hint="Up to 80 characters." error={errors.title}>
              <input {...field("title")} required value={values.title} disabled={saving}
                onChange={(event) => change("title", event.target.value)} />
            </Field>
            <Field id="description" label="Description" hint="Up to 2,000 characters." error={errors.description}>
              <textarea {...field("description")} required value={values.description} disabled={saving}
                onChange={(event) => change("description", event.target.value)} />
            </Field>
            <Field id="category" label="Category" hint="Choose one category." error={errors.category}>
              <select {...field("category")} required value={values.category} disabled={saving}
                onChange={(event) => change("category", event.target.value)}>
                <option value="">Choose a category</option>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </Field>
            <PhotoPicker seller={seller} photos={photos} setPhotos={updatePhotos} busy={photoBusy}
              setBusy={setPhotoBusy} disabled={saving} error={errors.photo_ids} onAccessDenial={handleAccessDenial}
              messages={photoMessages} setMessages={setPhotoMessages} />
            <div className="spread">
              <Field id="starting_price_cents" label="Starting price (USD)"
                hint="$1.00–$10,000.00, up to two decimals." error={errors.starting_price_cents}>
                <input {...field("starting_price_cents")} required inputMode="decimal" value={values.price}
                  disabled={saving} onChange={(event) => change("price", event.target.value)} />
              </Field>
              <Field id="duration_days" label="Duration" hint="Choose 1, 3, 5 or 7 days." error={errors.duration_days}>
                <select {...field("duration_days")} required value={values.duration} disabled={saving}
                  onChange={(event) => change("duration", event.target.value)}>
                  <option value="">Choose duration</option>
                  {durations.map((duration) => (
                    <option key={duration} value={duration}>{duration} {duration === 1 ? "day" : "days"}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="field">
              <label htmlFor={values.start === "scheduled" ? "listing-start" : "starts_at"}>Start</label>
              <select id={values.start === "scheduled" ? "listing-start" : "starts_at"} required value={values.start}
                aria-describedby={values.start === "scheduled" ? "start-hint" : field("starts_at")["aria-describedby"]}
                aria-invalid={values.start !== "scheduled" && Boolean(errors.starts_at)}
                disabled={saving} onChange={(event) => change("start", event.target.value)}>
                <option value="">Choose a start</option>
                <option value="now">Now</option>
                <option value="scheduled">Scheduled</option>
              </select>
              <small id={values.start === "scheduled" ? "start-hint" : "starts_at-hint"}>
                Choose now or schedule within 7 days.
              </small>
              {values.start !== "scheduled" && errors.starts_at &&
                <small id="starts_at-error" className="error" role="alert">{errors.starts_at}</small>}
            </div>
            {values.start === "scheduled" && (
              <Field id="starts_at" label="Scheduled date and time"
                hint="Required for a scheduled start. Use your local time." error={errors.starts_at}>
                <input {...field("starts_at")} type="datetime-local" required value={values.scheduled}
                  disabled={saving} onChange={(event) => change("scheduled", event.target.value)} />
              </Field>
            )}
            {values.start === "scheduled" && choices.length > 1 && (
              <label className="field">
                <span>This local time occurs twice. Choose the start time.</span>
                <select required value={values.instant} disabled={saving}
                  onChange={(event) => change("instant", event.target.value)}>
                  <option value="">Choose a start time</option>
                  {choices.map((choice) => <option key={choice} value={choice}>{formatDate(choice)}</option>)}
                </select>
              </label>
            )}
          </div>
        </form>
      </div>}
      {preview && (
        <div className="panel seller-preview-panel">
          <h1 ref={previewHeading} tabIndex={-1}>Preview listing</h1>
          <div className="lot listing-preview">
            <div className="lot-photo">
              {preview.photo_ids.map((id, index) => (
                <DraftImage id={id} key={id} number={index + 1} variant="preview" />
              ))}
            </div>
            <div className="lot-bidding">
              <p className="caps">{preview.category}</p>
              <h2>{preview.title}</h2>
              <p className="money">{formatUsd(preview.starting_price_cents)}</p>
              <dl>
                <dt>Starts</dt><dd>{preview.starts_at ? formatDate(preview.starts_at) : "Now"}</dd>
                <dt>Duration</dt><dd>{preview.duration_days} {preview.duration_days === 1 ? "day" : "days"}</dd>
              </dl>
            </div>
            <div className="lot-description"><h2>Description</h2><p>{preview.description}</p></div>
          </div>
          <button type="button" onClick={() => { returnedToEdit.current = true; setPreview(null); }}>
            Edit listing
          </button>
        </div>
      )}
    </>
  );

  return (
    <>
      {accessCheck !== "verified" && (
        <div className="panel">
          <h1>List an item</h1>
          {accessCheck === "checking" ? <p role="status">Checking draft access…</p> : (
            <>
              <p role="alert">{retryMessage}</p>
              <button type="button" onClick={recheck}>Retry</button>
            </>
          )}
        </div>
      )}
      <div ref={privateContent}>{draftContent}</div>
    </>
  );
}
