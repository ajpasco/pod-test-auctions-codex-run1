import { notFound } from "next/navigation";
import { InviteForm } from "../../../components/admin/InviteForm";
import { AccountBar } from "../../../components/auth/AccountBar";
import { CatalogRetry } from "../../../components/catalog/CatalogRetry";
import { currentAccount } from "../../../lib/session";

export default async function AdminInvitePage() {
  const account = await currentAccount().catch(() => "unavailable" as const);

  if (account === "unavailable") {
    return (
      <main>
        <section className="page" aria-label="Invite a user">
          <AccountBar signedIn />
          <CatalogRetry accountOnly />
        </section>
      </main>
    );
  }
  if (!account?.is_admin) notFound();

  return (
    <InviteForm key={account.id} accountId={account.id} adminInitials={account.display_name.trim().split(/\s+/).slice(0, 2)
      .map((word) => Array.from(word)[0]).join("").toUpperCase()} />
  );
}
