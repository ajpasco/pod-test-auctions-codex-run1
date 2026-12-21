import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { browseListings } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { currentAccount } from "../../lib/session";
import { AccountBar } from "../auth/AccountBar";
import { SignOutButton } from "../auth/SignOutButton";
import { CatalogClock } from "./CatalogClock";
import { CatalogRetry } from "./CatalogRetry";
import { FeaturedLots } from "./FeaturedLots";
import { LotCard } from "./LotCard";

function pageUrl(page: number) {
  return page === 1 ? "/browse" : `/browse?page=${page}`;
}

async function loadPage(page: number) {
  try {
    return await browseListings(webSettings().apiUrl, page);
  } catch {
    return null;
  }
}

export async function Catalog({ page, children }: { page: number; children?: ReactNode }) {
  const [data, account] = await Promise.all([
    loadPage(page),
    currentAccount().catch(() => "unavailable" as const),
  ]);
  const viewer = account === "unavailable" ? null : account;
  const featured = page === 1 ? data?.featured ?? [] : [];
  const Clock = data?.items.length || featured.length ? CatalogClock : Fragment;
  return (
    <main>
      <section className={data ? "page catalog-page" : "page"} aria-label="Browse">
        <AccountBar
          signedIn={account === "unavailable" ? null : viewer !== null}
          canInvite={viewer?.is_admin}
          catalogPage={data ? page : undefined}
          catalogDisplayName={viewer?.display_name}
        />
        <h1 className="sr-only">Browse</h1>
        {data && account === "unavailable" && <CatalogRetry accountOnly />}
        {data ? (
          <Clock>
            {featured.length > 0 && <FeaturedLots lots={featured} />}
            <div className="catalog-heading">
              <h2>{page > 1 ? `Live auctions · Page ${page}` : "Live auctions"}</h2>
              <span className="muted">Ending soonest</span>
            </div>
            {data.items.length === 0 ? (
              <p>No auctions match. Try fewer words or another category.</p>
            ) : (
              <div className="grid">{data.items.map((lot) => <LotCard key={lot.auction_id} lot={lot} />)}</div>
            )}
            {(page > 1 || data.has_more) && (
              <nav className="actions pagination" aria-label="Catalog pages">
                {page > 1 && <Link className="button" rel="prev" href={pageUrl(page - 1)} prefetch={false}>Previous page</Link>}
                {data.has_more && <Link className="button" rel="next" href={pageUrl(page + 1)} prefetch={false}>Next page</Link>}
              </nav>
            )}
          </Clock>
        ) : <CatalogRetry />}
        {viewer && <footer className="actions"><SignOutButton /></footer>}
      </section>
      {children}
    </main>
  );
}
