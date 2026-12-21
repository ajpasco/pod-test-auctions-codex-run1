import Link from "next/link";
import type { components } from "../../lib/api.generated";
import { LocalTime } from "../LocalTime";

type AuditPage = components["schemas"]["AdminAuditPage"];

const actionLabels: Readonly<Record<string, string>> = {
  invite: "Invite sent",
  remove_listing: "Listing removed",
  suspend_account: "Account suspended",
  restore_account: "Account restored",
  remove_rating: "Rating removed",
};

const targetLabels: Readonly<Record<string, string>> = {
  invite: "Invitation",
  listing: "Listing",
  account: "Account",
  rating: "Rating",
};

const outcomeLabels: Readonly<Record<string, string>> = {
  queued: "Queued for delivery",
  created: "Created",
  cancelled: "Cancelled",
  suspended: "Suspended",
  restored: "Restored",
  removed: "Removed",
};

function pageUrl(page: number) {
  return page === 1 ? "/admin/audit" : `/admin/audit?page=${page}`;
}

export function AuditLog({ items, page, has_more: hasMore }: AuditPage) {
  return (
    <div className="panel">
      <h1>Admin log</h1>
      {items.length === 0 ? <p>No actions on this page.</p> : (
        <ul className="rows">
          {items.map((entry) => (
            <li key={entry.id}>
              <div className="row">
                <div>
                  <strong>{entry.action === "invite" && entry.outcome === "queued"
                    ? "Invite queued"
                    : (actionLabels[entry.action] ?? entry.action)}</strong>
                  <small>
                    <LocalTime instant={entry.created_at} /> · {entry.target_label
                      ?? `${targetLabels[entry.target_kind] ?? entry.target_kind} #${entry.target_id}`}
                  </small>
                  <small>
                    {entry.actor_name ?? `Admin #${entry.admin_id}`} · {outcomeLabels[entry.outcome] ?? entry.outcome}
                  </small>
                  {entry.reason && <small>{entry.reason}</small>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || hasMore) && (
        <nav className="actions pagination" aria-label="Admin log pages">
          {page > 1 && <Link className="button" rel="prev" href={pageUrl(page - 1)} prefetch={false}>Previous page</Link>}
          {hasMore && <Link className="button" rel="next" href={pageUrl(page + 1)} prefetch={false}>Next page</Link>}
        </nav>
      )}
    </div>
  );
}
