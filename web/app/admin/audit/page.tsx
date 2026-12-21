import { notFound } from "next/navigation";
import { AuditLog } from "../../../components/admin/AuditLog";
import { AccountBar } from "../../../components/auth/AccountBar";
import { ApiRequestError, readAccount, readAdminActions } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { currentSession } from "../../../lib/session";
import { AuditRetry } from "./AuditRetry";

export default async function AdminAuditPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const token = await currentSession();
  if (!token) notFound();

  const { page: value } = await searchParams;
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  const page = parsed >= 1 && parsed <= 2_147_483_647 ? parsed : 1;
  const { apiUrl } = webSettings();

  const [account, audit] = await Promise.allSettled([
    readAccount(apiUrl, token),
    readAdminActions(apiUrl, token, page),
  ]);
  if (
    (account.status === "fulfilled" && !account.value?.is_admin)
    || (audit.status === "rejected" && audit.reason instanceof ApiRequestError
      && (audit.reason.status === 401 || audit.reason.status === 403))
  ) notFound();

  const admin = account.status === "fulfilled" ? account.value : null;
  const initials = admin?.display_name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toUpperCase();

  return (
    <main>
      <section className="page" aria-label="Admin log">
        <AccountBar signedIn adminInitials={initials} canInvite={!!admin} auditCurrent />
        {audit.status === "fulfilled" ? <AuditLog {...audit.value} /> : <AuditRetry />}
      </section>
    </main>
  );
}
