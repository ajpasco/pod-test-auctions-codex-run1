import { redirect } from "next/navigation";
import { PrivateDocument } from "../../../components/auth/PrivateDocument";
import { EmailPreferences } from "../../../components/account/EmailPreferences";
import { SignOutButton } from "../../../components/auth/SignOutButton";
import { ApiRequestError, readAccount, readEmailSettings, retryMessage } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { featureMenu } from "../../../lib/features";
import { currentSession } from "../../../lib/session";
import { SettingsHeader } from "./SettingsHeader";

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
    if (!feature?.enabled) return null;
    const label = path === "/verify" ? "Verify a bid" : feature.label;
    return (
      <a key={path} href={path} aria-current={path === "/settings" ? "page" : undefined}>{label}</a>
    );
  });
  return (
    <PrivateDocument>
      <section className="page" aria-label="Account settings">
        {settings ? (
          <EmailPreferences
            key={settings.preferences.expectedAccount}
            account={settings.account}
            initials={initials ?? ""}
            initial={settings.preferences.choices}
            expectedAccount={settings.preferences.expectedAccount}
            links={links}
          />
        ) : (
          <>
            <SettingsHeader links={links} />
            <div className="panel">
              <h1>Account settings</h1>
              <p className="note warn" role="alert">{retryMessage}</p>
              <div className="actions">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Retry with a fresh document request. */}
                <a className="button primary" href="/settings">Retry settings</a>
                <SignOutButton />
              </div>
            </div>
          </>
        )}
      </section>
    </PrivateDocument>
  );
}
