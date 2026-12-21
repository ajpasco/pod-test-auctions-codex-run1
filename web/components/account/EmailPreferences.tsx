"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiRequestError, type Account, type EmailSettings, retryMessage, saveEmailSettings } from "../../lib/api";
import { PrivateDocument } from "../auth/PrivateDocument";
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
      setStatus("saved");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setStatus("expired");
        return;
      }
      if (error instanceof ApiRequestError && error.code === "settings_account_changed") {
        setStatus("changed");
        return;
      }
      setStatus("failed");
    } finally {
      saving.current = false;
    }
  }

  const pending = status === "pending";
  const saveDenial = status === "expired" || status === "changed" ? status : undefined;
  return (
    <PrivateDocument accountId={account.id} saveDenial={saveDenial}>
      {(verified, feedback) => (
        <section className="page" aria-label="Account settings">
          {verified && status === "saved" ? (
            <div data-private-content>
              <SettingsHeader links={links} initials={initials} />
              <div className="panel">
                <h1 tabIndex={-1} ref={confirmation}>Preferences saved</h1>
                <p className="note good" role="status">Your email preferences were updated.</p>
                <div className="actions">
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Reload the saved preferences from the server. */}
                  <a className="button" href="/settings">Back to settings</a>
                </div>
              </div>
            </div>
          ) : (
            <>
              {verified && <div data-private-content><SettingsHeader links={links} initials={initials} /></div>}
              <div className="panel">
                <h1>Account settings</h1>
                {verified && (
                  <p className={styles.identity} data-private-content>
                    <span className="profile" aria-hidden="true">{initials}</span>{" "}
                    {account.display_name} · {account.email}
                  </p>
                )}
                <h2 className={styles.formHeading} id="email-preferences">Email preferences</h2>
                <form onSubmit={handleSubmit} aria-labelledby="email-preferences" aria-busy={pending}>
                  {feedback}
                  {verified && (
                    <div data-private-content>
                      {options.map(([name, label]) => (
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
                      <p className="note">Won, sold, listing removed, unpaid-order and account access messages stay on.</p>
                      {status === "failed" && <p className="note warn" role="alert">{retryMessage}</p>}
                      <div className="actions">
                        <button className="primary" type="submit" disabled={pending}>
                          {pending ? "Saving…" : status === "changed" ? "Retry save" : "Save preferences"}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
                {verified && <div className="actions" data-private-content><SignOutButton /></div>}
              </div>
            </>
          )}
        </section>
      )}
    </PrivateDocument>
  );
}
