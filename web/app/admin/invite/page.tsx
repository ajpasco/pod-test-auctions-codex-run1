import { notFound } from "next/navigation";
import { InviteForm } from "../../../components/admin/InviteForm";
import { AccountBar } from "../../../components/auth/AccountBar";
import { CatalogRetry } from "../../../components/catalog/CatalogRetry";
import { currentAccount } from "../../../lib/session";

export default async function AdminInvitePage() {
  const account = await currentAccount().catch(() => "unavailable" as const);
  if (account !== "unavailable" && !account?.is_admin) notFound();

  return (
    <main>
      <section className="page" aria-label="Invite a user">
        <AccountBar signedIn canInvite={account !== "unavailable"} />
        {account === "unavailable" ? <CatalogRetry accountOnly /> : <InviteForm />}
      </section>
    </main>
  );
}
