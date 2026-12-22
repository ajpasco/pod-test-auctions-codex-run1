"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  ApiRequestError, checkPasswordReset, requestPasswordReset, resetPassword, retryMessage,
} from "../../lib/api";

const fieldMessages: Record<string, string> = {
  email_required: "Enter your email",
  email_invalid: "Enter a valid email address",
  password_required: "Enter a password",
  password_length: "Use 12–128 characters",
  password_repeat_required: "Repeat your password",
  password_mismatch: "Passwords must match",
};

type Phase = "form" | "checking" | "checkFailed" | "unavailable" | "sent" | "saved";
type Field = "email" | "password" | "repeat_password";
const emailFields = [{ name: "email", label: "Email" }] as const;
const passwordFields = [
  { name: "password", label: "New password" },
  { name: "repeat_password", label: "Repeat new password" },
] as const;

const subscribe = () => () => {};

export function ResetForm({ token }: { token?: string }) {
  const requesting = token === undefined;
  // Inputs must wait for the client submit handler on the server-rendered page.
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [phase, setPhase] = useState<Phase>(requesting ? "form" : token ? "checking" : "unavailable");
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; field?: Field }>();
  const running = useRef(false);

  useEffect(() => {
    if (!token) return;
    const lifetime = new AbortController();
    checkPasswordReset({ token }, lifetime.signal).then(
      () => {
        if (!lifetime.signal.aborted) setPhase("form");
      },
      (problem: unknown) => {
        if (lifetime.signal.aborted) return;
        setPhase(problem instanceof ApiRequestError && problem.code === "reset_unavailable"
          ? "unavailable" : "checkFailed");
      },
    );
    return () => lifetime.abort();
  }, [token, checkAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    running.current = true;
    setPending(true);
    setError(undefined);
    try {
      if (token === undefined) {
        await requestPasswordReset({ email: String(data.get("email") ?? "") });
        setPhase("sent");
      } else {
        await resetPassword({
          token,
          password: String(data.get("password") ?? ""),
          repeat_password: String(data.get("repeat_password") ?? ""),
        });
        window.history.replaceState(null, "", window.location.pathname);
        setPhase("saved");
      }
    } catch (problem) {
      if (problem instanceof ApiRequestError) {
        if (problem.code === "reset_unavailable") {
          setPhase("unavailable");
          return;
        }
        const field = problem.field;
        const message = fieldMessages[problem.code];
        if (message && (field === "email" || field === "password" || field === "repeat_password")) {
          setError({ field, message });
          const input = form.elements.namedItem(field);
          if (input instanceof HTMLInputElement) input.focus();
          return;
        }
      }
      setError({ message: retryMessage });
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  const heading = requesting ? "Reset your password" : "Choose a new password";

  if (phase === "sent") {
    return (
      <div className="panel" role="status">
        <h1>Check your inbox</h1>
        <p className="note">If an account exists for this email, we sent a reset link.</p>
      </div>
    );
  }

  if (phase === "saved" || phase === "unavailable") {
    const saved = phase === "saved";
    return (
      <div className="panel">
        <h1>{saved ? "Password reset" : "Reset link unavailable"}</h1>
        <p className={saved ? "note" : "note warn"} role={saved ? "status" : "alert"}>
          {saved ? "Sign in with your new password." : "This reset link is unavailable. Request a new one."}
        </p>
        <div className="actions">
          <Link className="button primary" href={saved ? "/sign-in" : "/reset"}>
            {saved ? "Sign in" : "Request a new reset link"}
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "checking" || phase === "checkFailed") {
    return (
      <div className="panel">
        <h1>{heading}</h1>
        {phase === "checking" ? <p role="status">Checking reset link…</p> : (
          <>
            <p className="note warn" role="alert">{retryMessage}</p>
            <div className="actions">
              <button className="primary" type="button" onClick={() => {
                setPhase("checking");
                setCheckAttempt((attempt) => attempt + 1);
              }}>Retry</button>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="panel">
      <h1>{heading}</h1>
      {error && !error.field && <p className="note warn" role="alert">{error.message}</p>}
      <form className="reset-form" method="post" noValidate onSubmit={submit} aria-busy={pending}>
        {(requesting ? emailFields : passwordFields).map(({ name, label }) => {
          const email = name === "email";
          const id = `reset-${name}`;
          const invalid = error?.field === name;
          return (
            <div className="field" key={name}>
              <label htmlFor={id}>{label}</label>
              <input
                id={id} name={name} type={email ? "email" : "password"}
                autoComplete={email ? "username" : "new-password"}
                maxLength={email ? 254 : undefined}
                minLength={email ? undefined : 12}
                required disabled={!ready} readOnly={pending} aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-hint ${id}-error` : `${id}-hint`}
              />
              <small id={`${id}-hint`}>{email ? "Use an email address up to 254 characters." : "12–128 characters."}</small>
              {invalid && <small className="error" role="alert" id={`${id}-error`}>{error.message}</small>}
            </div>
          );
        })}
        <div className="actions">
          <button className={pending ? "primary pending" : "primary"} type="submit" disabled={!ready || pending}>
            {requesting ? (pending ? "Sending…" : "Send reset link") : (pending ? "Saving…" : "Save password")}
          </button>
        </div>
      </form>
    </div>
  );
}
