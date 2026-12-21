import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { browseListings, type CatalogQuery } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { currentAccount } from "../../lib/session";
import { SignOutButton } from "../auth/SignOutButton";
import { CatalogClock } from "./CatalogClock";
import { CatalogControls } from "./CatalogControls";
import { CatalogRetry } from "./CatalogRetry";
import { FeaturedLots } from "./FeaturedLots";
import { LotCard } from "./LotCard";
import { catalogHref, readFilters, validateFilters, views, type Filters } from "./search";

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
  const heading = filters.view === "ending_soon" ? views.ending_soon : `${views[filters.view]} auctions`;
  const featured = page === 1 && !invalid ? data?.featured ?? [] : [];
  const timedView = filters.view === "live" || filters.view === "ending_soon";
  const Clock = timedView && (data?.items.length || featured.length) ? CatalogClock : Fragment;
  return (
    <main>
      <section className="page catalog-page" aria-label="Browse">
        <h1 className="sr-only">Browse</h1>
        <Clock>
          <CatalogControls
            key={catalogHref(filters, page)}
            account={{
              signedIn: account === "unavailable" ? null : viewer !== null,
              canInvite: viewer?.is_admin,
              catalogPage: page,
              catalogDisplayName: viewer?.display_name,
            }}
            filters={filters}
            applied={applied}
            initialErrors={errors}
            heading={data ? (page > 1 ? `${heading} · Page ${page}` : heading) : undefined}
            beforeHeading={<>
              {data && account === "unavailable" && <CatalogRetry accountOnly />}
              {featured.length > 0 && <FeaturedLots lots={featured} />}
            </>}
          />
          {data ? (
            <>
              {data.items.length === 0 ? (
                <p>No auctions match. Try fewer words or another category.</p>
              ) : (
                <div className="grid">{data.items.map((lot) => <LotCard key={lot.auction_id} lot={lot} />)}</div>
              )}
              {(page > 1 || data.has_more) && (
                <nav className="actions pagination" aria-label="Catalog pages">
                  {page > 1 && <Link className="button" rel="prev" href={catalogHref(applied, page - 1)} prefetch={false}>Previous page</Link>}
                  {data.has_more && <Link className="button" rel="next" href={catalogHref(applied, page + 1)} prefetch={false}>Next page</Link>}
                </nav>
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
