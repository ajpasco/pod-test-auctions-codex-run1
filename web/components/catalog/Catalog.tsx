import Link from "next/link";
import type { ReactNode } from "react";
import { browseListings } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { CatalogClock } from "./CatalogClock";
import { CatalogRetry } from "./CatalogRetry";
import { FeaturedLots } from "./FeaturedLots";
import { LotCard } from "./LotCard";

function pageUrl(page: number) {
  return page === 1 ? "/browse" : `/browse?page=${page}`;
}

async function loadPage(page: number) {
  try {
    const data = await browseListings(webSettings().apiUrl, page);
    return { data, renderedAt: Math.floor(Date.now() / 1000) };
  } catch {
    return null;
  }
}

export async function Catalog({ page, children }: { page: number; children?: ReactNode }) {
  const catalog = await loadPage(page);
  const data = catalog?.data;
  return (
    <main>
      <section className="page catalog-page" aria-label="Browse">
        <header className="bar">
          <Link className="wordmark" href="/browse">Lotline</Link>
          <nav aria-label="Catalog navigation">
            <Link href="/browse" aria-current={page === 1 ? "page" : undefined}>Browse</Link>
          </nav>
        </header>
        {catalog && data ? (
          <CatalogClock renderedAt={catalog.renderedAt}>
            {page === 1 && <FeaturedLots lots={data.featured ?? []} />}
            <div className="catalog-heading">
              <h1>{page > 1 ? `Live auctions · Page ${page}` : "Live auctions"}</h1>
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
          </CatalogClock>
        ) : <CatalogRetry />}
      </section>
      {children}
    </main>
  );
}
