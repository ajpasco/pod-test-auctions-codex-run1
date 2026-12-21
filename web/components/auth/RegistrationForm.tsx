"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiRequestError, checkInvitation, registerAccount, retryMessage } from "../../lib/api";

const nameHint = "2–30 letters, numbers or spaces.";
const passwordHint = "12–128 characters.";
const fields = [
  { name: "display_name", label: "Display name", type: "text", autoComplete: "nickname", hint: nameHint },
  { name: "email", label: "Email", type: "email", autoComplete: "username", hint: "Use an email address up to 254 characters." },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: passwordHint },
  { name: "repeat_password", label: "Repeat password", type: "password", autoComplete: "new-password", hint: passwordHint },
] as const;

const invalidInviteMessage = "This invite is unavailable. Ask for a new invite.";
const fieldMessages: Record<string, string> = {
  name_required: "Enter a display name",
  name_invalid: "Use 2–30 letters, numbers or spaces",
  name_taken: "This display name is taken",
  email_required: "Enter your email",
  email_invalid: "Enter a valid email address",
  email_mismatch: "Use the email on your invitation",
  email_registered: "This email is already registered",
  password_required: "Enter a password",
  password_length: "Use 12–128 characters",
  password_repeat_required: "Repeat your password",
  password_mismatch: "Passwords must match",
};

export function RegistrationForm({ invite }: { invite: string }) {
  const [inviteState, setInviteState] = useState(invite ? "checking" : "unavailable");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);
  const errorHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!invite) return;
    const controller = new AbortController();
    checkInvitation(invite, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]))
      .then(() => {
        if (!controller.signal.aborted) setInviteState("available");
      })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        setInviteState(problem instanceof ApiRequestError && problem.code === "invite_unavailable"
          ? "unavailable"
          : "retry");
      });
    return () => controller.abort();
  }, [invite, attempt]);

  useEffect(() => {
    if (inviteState === "unavailable") errorHeading.current?.focus();
  }, [inviteState]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    submitting.current = true;
    setPending(true);
    setFieldErrors({});
    setFailed(false);
    try {
      await registerAccount({
        invite_token: invite,
        display_name: String(values.get("display_name")),
        email: String(values.get("email")),
        password: String(values.get("password")),
        repeat_password: String(values.get("repeat_password")),
      });
      window.location.replace("/confirm-email");
    } catch (problem) {
      if (problem instanceof ApiRequestError && problem.code === "invite_unavailable") {
        setInviteState("unavailable");
      } else {
        const errors: Record<string, string> = {};
        if (problem instanceof ApiRequestError) {
          for (const { field, code } of [problem, ...problem.additionalErrors]) {
            if (field && Object.hasOwn(fieldMessages, code)) errors[field] = fieldMessages[code];
          }
        }
        const firstField = fields.find(({ name }) => errors[name]);
        if (firstField) {
          setFieldErrors(errors);
          const input = form.elements.namedItem(firstField.name);
          if (input instanceof HTMLInputElement) input.focus();
        } else {
          setFailed(true);
        }
      }
      submitting.current = false;
      setPending(false);
    }
  }

  if (inviteState === "unavailable") {
    return (
      <div className="panel">
        <h1 ref={errorHeading} tabIndex={-1}>Invite unavailable</h1>
        <p className="note warn" role="alert">{invalidInviteMessage}</p>
      </div>
    );
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return (
    <div className="panel">
      <h1>{hasFieldErrors ? "Registration error" : "Join Lotline"}</h1>
      {inviteState === "checking" && <p role="status">Checking your invitation…</p>}
      {inviteState === "retry" && (
        <>
          <p className="note warn" role="alert">{retryMessage}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => {
              setInviteState("checking");
              setAttempt(attempt + 1);
            }}>Try again</button>
          </div>
        </>
      )}
      {inviteState === "available" && (
        <form className="registration-form" method="post" noValidate onSubmit={submit} aria-busy={pending}>
          {failed && <p className="note warn" role="alert">{retryMessage}</p>}
          {fields.map(({ name, label, type, autoComplete, hint }) => {
            const message = fieldErrors[name];
            return (
              <div className="field" key={name}>
                <label htmlFor={name}>{label}</label>
                <input
                  id={name}
                  name={name}
                  type={type}
                  autoComplete={autoComplete}
                  required
                  readOnly={pending}
                  aria-invalid={Boolean(message)}
                  aria-describedby={`${name}-hint${message ? ` ${name}-error` : ""}`}
                />
                <small id={`${name}-hint`}>{hint}</small>
                {message && <small id={`${name}-error`} className="error" role="alert">{message}</small>}
              </div>
            );
          })}
          <div className="actions">
            <button type="submit" className={pending ? "primary pending" : "primary"} disabled={pending}>
              {pending ? "Creating account…" : failed || hasFieldErrors ? "Try again" : "Create account"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
