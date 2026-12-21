import { Fragment, type ReactNode } from "react";
import { browseListings, type CatalogQuery } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { formatUsd } from "../../lib/format";
import { currentAccount } from "../../lib/session";
import { WatchSync } from "../watch/WatchButton";
import { currentWatchlist } from "../watch/read";
import { SignOutButton } from "../auth/SignOutButton";
import { CatalogClock } from "./CatalogClock";
import { CatalogControls } from "./CatalogControls";
import { CatalogNavigation } from "./CatalogNavigation";
import { CatalogRetry } from "./CatalogRetry";
import { FeaturedLots } from "./FeaturedLots";
import { LotCard } from "./LotCard";
import { catalogHref, readFilters, validateFilters, views, type Filters } from "./search";

function catalogHeading(view: Filters["view"], query: CatalogQuery, isSearch: boolean) {
  const viewHeading = view === "ending_soon" ? views.ending_soon : `${views[view]} auctions`;
  if (!isSearch) return viewHeading;

  let heading = "Search results";
  if (view !== "live") heading += ` · ${viewHeading}`;
  else if (query.category && typeof query.max_price_cents === "number") {
    heading = `${query.category} up to ${formatUsd(query.max_price_cents)}`;
  }
  return query.query ? `${heading} · “${query.query}”` : heading;
}

async function loadPage(page: number, query: CatalogQuery) {
  try {
    return await browseListings(webSettings().apiUrl, page, query);
  } catch {
    return null;
  }
}

export async function Catalog({ page, filters = readFilters(() => ""), children }: {
  page: number;
  filters?: Filters;
  children?: ReactNode;
}) {
  const { errors, query } = validateFilters(filters);
  const invalid = Object.keys(errors).length > 0;
  const applied = invalid ? readFilters((key) => key === "view" ? filters.view : "") : filters;
  const [data, account] = await Promise.all([
    loadPage(page, invalid ? { view: applied.view } : query),
    currentAccount().catch(() => "unavailable" as const),
  ]);
  const viewer = account === "unavailable" ? null : account;
  const watchlist = viewer ? await currentWatchlist().catch(() => "unavailable" as const) : null;
  const watcher = viewer && watchlist && watchlist !== "unavailable"
    ? { accountId: viewer.id, watched: watchlist.items.map((lot) => lot.auction_id), snapshot: watchlist.snapshot } : undefined;

  const isSearch = !invalid && Boolean(query.query || query.category ||
    typeof query.min_price_cents === "number" || typeof query.max_price_cents === "number");
  const heading = catalogHeading(filters.view, query, isSearch);
  const guestWatch = account === null && (filters.view !== "live" || isSearch);
  const featured = page === 1 && !invalid ? data?.featured ?? [] : [];
  const timedView = filters.view === "live" || filters.view === "ending_soon";
  const Clock = timedView && (data?.items.length || featured.length) ? CatalogClock : Fragment;
  return (
    <main>
      <section className="page catalog-page" aria-label="Browse">
        <h1 className="sr-only">Browse</h1>
        {watcher && <WatchSync accountId={watcher.accountId} />}
        <Clock>
          <CatalogControls
            key={catalogHref(filters, page)}
            account={{
              signedIn: account === "unavailable" ? null : viewer !== null,
              canInvite: viewer?.is_admin,
              showWatchlist: true,
              catalogPage: page,
              catalogDisplayName: viewer?.display_name,
            }}
            filters={filters}
            applied={applied}
            initialErrors={errors}
            heading={data ? (page > 1 ? `${heading} · Page ${page}` : heading) : undefined}
            beforeHeading={<>
              {data && account === "unavailable" && <CatalogRetry accountOnly />}
              {watchlist === "unavailable" && <CatalogRetry accountOnly />}
              {featured.length > 0 && <FeaturedLots lots={featured} watcher={watcher} />}
            </>}
          />
          {data ? (
            <>
              {data.items.length === 0 ? (
                <p>No auctions match. Try fewer words or another category.</p>
              ) : (
                <div className="grid">{data.items.map((lot) => <LotCard key={lot.auction_id} lot={lot} guestWatch={guestWatch}
                  accountId={watcher?.accountId} snapshot={watcher?.snapshot} watched={watcher?.watched.includes(lot.auction_id)} />)}</div>
              )}
              {(page > 1 || data.has_more) && (
                <CatalogNavigation className="actions pagination" label="Catalog pages" links={[
                  ...(page > 1 ? [{ label: "Previous page", rel: "prev" as const, href: catalogHref(applied, page - 1) }] : []),
                  ...(data.has_more ? [{ label: "Next page", rel: "next" as const, href: catalogHref(applied, page + 1) }] : []),
                ]} />
              )}
            </>
          ) : <CatalogRetry />}
        </Clock>
        {viewer && <footer className="actions"><SignOutButton /></footer>}
      </section>
      {children}
    </main>
  );
}
