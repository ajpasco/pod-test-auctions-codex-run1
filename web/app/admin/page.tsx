import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountBar } from "../../components/auth/AccountBar";
import { CatalogRetry } from "../../components/catalog/CatalogRetry";
import { currentAccount } from "../../lib/session";

export default async function AdminPage() {
  const account = await currentAccount().catch(() => "unavailable" as const);
  if (account !== "unavailable" && !account?.is_admin) notFound();

  return (
    <main>
      <section className="page" aria-label="Marketplace admin">
        <AccountBar signedIn />
        {account === "unavailable" ? <CatalogRetry accountOnly /> : (
          <div className="panel">
            <h1>Marketplace admin</h1>
            <div className="actions">
              <Link className="button primary" href="/admin/invite">Invite a user</Link>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Read the private audit log through a fresh document request. */}
              <a className="button" href="/admin/audit">Admin log</a>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
