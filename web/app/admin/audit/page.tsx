import { notFound } from "next/navigation";
import { PrivateDocument } from "../../../components/auth/PrivateDocument";
import { AuditLog } from "../../../components/admin/AuditLog";
import { AccountBar } from "../../../components/auth/AccountBar";
import { ApiRequestError, readAccount, readAdminActions } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { currentSession } from "../../../lib/session";
import { AuditRetry } from "./AuditRetry";

export default async function AdminAuditPage({ searchParams }: {
  searchParams: Promise<{ older_than?: string | string[]; newer_than?: string | string[] }>;
}) {
  const token = await currentSession();
  if (!token) notFound();

  const query = new URLSearchParams();
  const { older_than: older, newer_than: newer } = await searchParams;
  if (typeof older === "string") query.set("older_than", older);
  if (typeof newer === "string") query.set("newer_than", newer);
  const { apiUrl } = webSettings();

  const [account, audit] = await Promise.allSettled([
    readAccount(apiUrl, token),
    readAdminActions(apiUrl, token, query),
  ]);
  if (
    (account.status === "fulfilled" && !account.value?.is_admin)
    || (audit.status === "rejected" && audit.reason instanceof ApiRequestError
      && [401, 403, 422].includes(audit.reason.status))
  ) notFound();

  const admin = account.status === "fulfilled" ? account.value : null;
  const initials = admin?.display_name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toUpperCase();

  if (!admin) {
    return (
      <main>
        <section className="page" aria-label="Admin log">
          <AuditRetry />
        </section>
      </main>
    );
  }

  return (
    <PrivateDocument key={admin.id} accountId={admin.id} adminPage="admin log">
      <section className="page" aria-label="Admin log">
        <AccountBar signedIn adminInitials={initials} canInvite auditCurrent />
        {audit.status === "fulfilled" ? <AuditLog {...audit.value} /> : <AuditRetry />}
      </section>
    </PrivateDocument>
  );
}
