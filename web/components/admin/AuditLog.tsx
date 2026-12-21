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

export function AuditLog({ items, newer_than: newer, older_than: older }: AuditPage) {
  return (
    <div className="panel">
      <h1>Admin log</h1>
      {items.length === 0 ? <p>No actions on this page.</p> : (
        <ul className="rows">
          {items.map((entry) => {
            const target = `${targetLabels[entry.target_kind] ?? entry.target_kind} #${entry.target_id}`;
            const showTargetId = entry.target_kind === "invite" || entry.target_kind === "listing"
              || entry.target_kind === "rating";
            return (
              <li key={entry.id}>
                <div className="row">
                  <div>
                    <strong>{entry.action === "invite" && entry.outcome === "queued"
                      ? "Invite queued"
                      : (actionLabels[entry.action] ?? entry.action)}</strong>
                    <small>
                      <LocalTime instant={entry.created_at} /> · {entry.target_label ?? target}
                      {entry.target_label && showTargetId && ` · ${target}`}
                    </small>
                    <small>
                      {entry.actor_name ?? `Admin #${entry.admin_id}`} · {outcomeLabels[entry.outcome] ?? entry.outcome}
                    </small>
                    {entry.reason && <small>{entry.reason}</small>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(newer || older) && (
        <nav className="actions pagination" aria-label="Admin log pages">
          {newer && <a className="button" rel="prev" href={`/admin/audit?newer_than=${newer}`}>Previous page</a>}
          {older && <a className="button" rel="next" href={`/admin/audit?older_than=${older}`}>Next page</a>}
        </nav>
      )}
    </div>
  );
}
