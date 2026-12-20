"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ApiRequestError, retryMessage, signIn } from "../../lib/api";
import { featureMenu } from "../../lib/features";

type FieldErrors = { email?: string; password?: string };
type SignInError = "invalid" | "paused" | "retry";

const messages: Record<SignInError, string> = {
  invalid: "Email or password is incorrect.",
  paused: "Too many attempts. Try again in 15 minutes.",
  retry: retryMessage,
};

const passwordResetEnabled = featureMenu.some(({ href, enabled }) => href === "/reset" && enabled);

export function SignInForm({ destination }: { destination: string }) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<SignInError>();
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || !emailInput.current || !passwordInput.current) return;

    const email = emailInput.current.value.trim();
    const password = passwordInput.current.value;
    const passwordLength = [...password].length;
    const newErrors: FieldErrors = {};
    if (!email) newErrors.email = "Enter your email";
    else if (emailInput.current.validity.typeMismatch || email.length > 254) {
      newErrors.email = "Enter a valid email address";
    }
    if (!password) newErrors.password = "Enter a password";
    else if (passwordLength < 12 || passwordLength > 128) {
      newErrors.password = "Use 12–128 characters";
    }
    setFieldErrors(newErrors);
    setError(undefined);
    if (newErrors.email || newErrors.password) {
      (newErrors.email ? emailInput.current : passwordInput.current).focus();
      return;
    }

    running.current = true;
    setPending(true);
    try {
      await signIn({ email, password });
      window.location.replace(destination);
    } catch (problem) {
      if (problem instanceof ApiRequestError && problem.code === "invalid_input") {
        if (problem.field === "email") {
          setFieldErrors({ email: "Enter a valid email address" });
          emailInput.current?.focus();
        } else if (problem.field === "password") {
          setFieldErrors({ password: "Use 12–128 characters" });
          passwordInput.current?.focus();
        } else {
          setError("retry");
        }
      } else if (problem instanceof ApiRequestError && problem.code === "invalid_credentials") {
        setError("invalid");
      } else if (problem instanceof ApiRequestError && problem.code === "sign_in_paused") {
        setError("paused");
      } else {
        setError("retry");
      }
      running.current = false;
      setPending(false);
    }
  }

  return (
    <div className="panel">
      <h1>{error === "paused" ? "Sign-in paused" : error === "invalid" ? "Sign-in error" : "Sign in"}</h1>
      {error && <p className="note warn" role="alert">{messages[error]}</p>}
      <form method="post" noValidate onSubmit={submit} aria-busy={pending}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            ref={emailInput}
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
            readOnly={pending}
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? "email-error email-hint" : "email-hint"}
          />
          {fieldErrors.email && <small className="error" role="alert" id="email-error">{fieldErrors.email}</small>}
          <small id="email-hint">Use an email address up to 254 characters.</small>
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            ref={passwordInput}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            readOnly={pending}
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "password-error password-hint" : "password-hint"}
          />
          {fieldErrors.password && <small className="error" role="alert" id="password-error">{fieldErrors.password}</small>}
          <small id="password-hint">12–128 characters.</small>
        </div>
        <div className="actions">
          <button className={pending ? "primary pending" : "primary"} type="submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </div>
      </form>
      {passwordResetEnabled && (
        <div className="actions">
          <Link className="button" href="/reset">{error === "paused" ? "Reset password" : "Forgot password?"}</Link>
        </div>
      )}
    </div>
  );
}
