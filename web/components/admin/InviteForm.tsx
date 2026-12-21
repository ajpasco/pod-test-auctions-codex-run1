"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ApiRequestError, createInvite, retryMessage } from "../../lib/api";
import { AccountBar } from "../auth/AccountBar";
import { PrivateDocument } from "../auth/PrivateDocument";

const limitMessage = "Invite limit reached. Try again tomorrow.";

function focusResultHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function InviteForm({ accountId, adminInitials }: { accountId: number; adminInitials: string }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string>();
  const [saveDenial, setSaveDenial] = useState<"expired" | "changed">();
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const submission = useRef<{ address: string; id: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const limited = error === limitMessage;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || !input.current) return;

    const address = email.trim().toLowerCase();
    setSaveDenial(undefined);
    setError(undefined);
    setFieldError(undefined);
    if (!address || input.current.validity.typeMismatch || address.length > 254) {
      setFieldError(address ? "Enter a valid email address" : "Enter your email");
      input.current.focus();
      return;
    }

    running.current = true;
    setPending(true);
    try {
      if (submission.current?.address !== address) {
        submission.current = { address, id: crypto.randomUUID() };
      }
      const invite = await createInvite({
        email: address,
        submission_id: submission.current.id,
        expected_account_id: accountId,
      });
      submission.current = null;
      setSentTo(invite.email);
    } catch (problem) {
      if (problem instanceof ApiRequestError && problem.status === 401) {
        setSaveDenial("expired");
      } else if (problem instanceof ApiRequestError &&
        (problem.code === "invite_account_changed" || problem.code === "admin_required")) {
        setSaveDenial("changed");
      } else if (problem instanceof ApiRequestError && problem.field === "email") {
        setFieldError(problem.code === "email_registered"
          ? "This email is already registered"
          : "Enter a valid email address");
        input.current?.focus();
      } else if (problem instanceof ApiRequestError && problem.code === "invite_limit_reached") {
        setError(limitMessage);
      } else {
        setError(retryMessage);
      }
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return (
    <PrivateDocument accountId={accountId} adminPage="invitation page" saveDenial={saveDenial}>
      <section className="page" aria-label="Invite a user">
        <AccountBar
          signedIn
          adminInitials={adminInitials}
          canInvite
          inviteLabel={sentTo ? "Invite" : undefined}
          onInvite={limited ? () => setError(undefined) : undefined}
        />
        {sentTo && (
          <div className="panel">
            <h1 ref={focusResultHeading} tabIndex={-1}>Invite sent</h1>
            <p className="note good">{sentTo} can use the invite once in the next seven days.</p>
            <div className="actions">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Load the private log through a fresh document request. */}
              <a href="/admin/audit" className="button">View admin log</a>
              <button type="button" onClick={() => {
                setEmail("");
                setSentTo(undefined);
              }}>Send another invitation</button>
            </div>
          </div>
        )}
        {limited && (
          <div className="panel">
            <h1 ref={focusResultHeading} tabIndex={-1}>Daily invite limit reached</h1>
            <p className="note warn" role="alert">{limitMessage}</p>
            <div className="actions">
              <Link href="/admin" className="button">Return to admin</Link>
            </div>
          </div>
        )}
        {!sentTo && (
          <div className="panel" hidden={limited}>
            <h1>Invite a user</h1>
            {error && !limited && <p className="note warn" role="alert">{error}</p>}
            <form method="post" noValidate onSubmit={submit} aria-busy={pending}>
              <div className="field">
                <label htmlFor="invite-email">Email</label>
                <input
                  ref={input}
                  id="invite-email"
                  name="email"
                  type="email"
                  autoComplete="off"
                  maxLength={254}
                  required
                  readOnly={pending}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={!!fieldError}
                  aria-describedby={fieldError ? "invite-email-error invite-email-hint" : "invite-email-hint"}
                />
                {fieldError && <small className="error" role="alert" id="invite-email-error">{fieldError}</small>}
                <small id="invite-email-hint">Use an email address up to 254 characters.</small>
              </div>
              <div className="actions">
                <button className={pending ? "primary pending" : "primary"} type="submit" disabled={pending}>
                  {pending ? "Sending invitation…" : "Send invitation"}
                </button>
              </div>
            </form>
          </div>
        )}
      </section>
    </PrivateDocument>
  );
}
