import { redirect } from "next/navigation";
import { EmailPreferences } from "../../../components/account/EmailPreferences";
import { SignOutButton } from "../../../components/auth/SignOutButton";
import { ApiRequestError, readAccount, readEmailSettings, retryMessage } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { featureMenu } from "../../../lib/features";
import { currentSession } from "../../../lib/session";
import { SettingsDocument } from "./SettingsDocument";

const settingsNavigation = ["/browse", "/my-bids", "/watchlist", "/verify", "/my-listings", "/sell", "/settings"];

async function loadSettings(session: string) {
  const { apiUrl } = webSettings();
  try {
    const [account, preferences] = await Promise.all([
      readAccount(apiUrl, session),
      readEmailSettings(apiUrl, session),
    ]);
    return account ? { account, preferences } : null;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    return undefined;
  }
}

export default async function SettingsPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");

  const settings = await loadSettings(session);
  if (settings === null) redirect("/sign-in");

  const initials = settings?.account.display_name.trim().split(/\s+/u).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toLocaleUpperCase();
  // Document navigation keeps the history entry out of the client router cache.
  const links = settingsNavigation.map((path) => {
    const feature = featureMenu.find(({ href }) => href === path);
    if (!feature) return null;
    const label = path === "/verify" ? "Verify a bid" : feature.label;
    return feature.enabled ? (
      <a key={path} href={path} aria-current={path === "/settings" ? "page" : undefined}>{label}</a>
    ) : (
      <a key={path} role="link" aria-disabled="true">{label}</a>
    );
  });
  return (
    <SettingsDocument>
      <section className="page" aria-label="Account settings">
        <header className="bar">
          <a className="wordmark" href="/browse">Lotline</a>
          <nav aria-label="Marketplace">{links}</nav>
          <details>
            <summary>Menu</summary>
            <nav aria-label="Mobile marketplace">{links}</nav>
          </details>
          {initials && <a className="profile" href="/settings" aria-label="Account settings" aria-current="page">{initials}</a>}
        </header>
        {settings ? (
          <EmailPreferences
            key={settings.preferences.expectedAccount}
            account={settings.account}
            initials={initials ?? ""}
            initial={settings.preferences.choices}
            expectedAccount={settings.preferences.expectedAccount}
          />
        ) : (
          <div className="panel">
            <h1>Account settings</h1>
            <p className="note warn" role="alert">{retryMessage}</p>
            <div className="actions">
              <a className="button primary" href="/settings">Retry settings</a>
              <SignOutButton />
            </div>
          </div>
        )}
      </section>
    </SettingsDocument>
  );
}
