"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiRequestError, type Account, type EmailSettings, retryMessage, saveEmailSettings } from "../../lib/api";
import { SignOutButton } from "../auth/SignOutButton";
import { SettingsHeader } from "../../app/(account)/settings/SettingsHeader";
import styles from "../../app/(account)/settings/settings.module.css";

const options = [
  ["outbid", "Outbid"],
  ["ending_soon", "Ending within an hour"],
  ["lost", "Lost"],
  ["unsold", "Unsold"],
  ["payment_received", "Payment received"],
] as const satisfies ReadonlyArray<readonly [keyof EmailSettings, string]>;

export function EmailPreferences({ account, initials, initial, expectedAccount, links }: {
  account: Account;
  initials: string;
  initial: EmailSettings;
  expectedAccount: string;
  links: ReactNode;
}) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState<"idle" | "pending" | "failed" | "expired" | "changed" | "saved">("idle");
  const [accountChanged, setAccountChanged] = useState(false);
  const saving = useRef(false);
  const confirmation = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (status === "saved") confirmation.current?.focus();
  }, [status]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setStatus("pending");
    try {
      await saveEmailSettings(draft, expectedAccount);
      setAccountChanged(false);
      setStatus("saved");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setStatus("expired");
        return;
      }
      if (error instanceof ApiRequestError && error.code === "settings_account_changed") {
        setAccountChanged(true);
        setStatus("changed");
        return;
      }
      setStatus("failed");
    } finally {
      saving.current = false;
    }
  }

  if (status === "saved") {
    return (
      <>
        <SettingsHeader links={links} initials={initials} />
        <div className="panel">
          <h1 tabIndex={-1} ref={confirmation}>Preferences saved</h1>
          <p className="note good" role="status">Your email preferences were updated.</p>
          <div className="actions">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Reload the saved preferences from the server. */}
            <a className="button" href="/settings">Back to settings</a>
          </div>
        </div>
      </>
    );
  }

  const pending = status === "pending";
  return (
    <>
      <SettingsHeader links={links} initials={accountChanged ? undefined : initials} />
      <div className="panel">
        <h1>Account settings</h1>
        {!accountChanged && <p className={styles.identity}>
          <span className="profile" aria-hidden="true">{initials}</span>{" "}
          {account.display_name} · {account.email}
        </p>}
        <h2 className={styles.formHeading} id="email-preferences">Email preferences</h2>
        <form onSubmit={handleSubmit} aria-labelledby="email-preferences" aria-busy={pending}>
          {!accountChanged && options.map(([name, label]) => (
            <label className="check" key={name}>
              <input
                type="checkbox"
                checked={draft[name]}
                disabled={pending}
                onChange={(event) => setDraft({ ...draft, [name]: event.currentTarget.checked })}
              />
              {label}
            </label>
          ))}
          {!accountChanged && <p className="note">Won, sold, listing removed, unpaid-order and account access messages stay on.</p>}
          {status === "failed" && <p className="note warn" role="alert">{retryMessage}</p>}
          {status === "changed" && (
            <p className="note warn" role="alert">Your signed-in account changed. Reopen settings and try again.</p>
          )}
          {status === "expired" && (
            <p className="note warn" role="alert">
              Your session expired. Sign in to the same account, then return here to save your changes.
            </p>
          )}
          {accountChanged && (
            <p className="note">To save your draft, sign back into the original account in another tab, then retry here.</p>
          )}
          {(accountChanged || status === "expired") && (
            <div className="actions">
              <a className="button" href="/sign-in" target="_blank" rel="noopener">
                Sign in again (opens in a new tab)
              </a>
            </div>
          )}
          <div className="actions">
            <button className="primary" type="submit" disabled={pending}>
              {pending ? "Saving…" : accountChanged ? "Retry save" : "Save preferences"}
            </button>
          </div>
        </form>
        <div className="actions"><SignOutButton /></div>
      </div>
    </>
  );
}
