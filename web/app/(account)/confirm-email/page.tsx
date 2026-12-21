import { AccountBar } from "../../../components/auth/AccountBar";
import { browseListings } from "../../../lib/api";
import { webSettings } from "../../../lib/env";
import { ConfirmEmailButton, ConfirmationUnavailable } from "./ConfirmEmailButton";
import { ConfirmationInstructions } from "./ConfirmationInstructions";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  if (token === undefined) {
    const catalog = await browseListings(webSettings().apiUrl, 1).catch(() => null);
    const auction = catalog?.items[0];
    return (
      <ConfirmationInstructions
        auction={auction && { id: auction.auction_id, title: auction.title }}
        catalogFailed={catalog === null}
      />
    );
  }
  const available = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
  return (
    <main>
      <section className="page" aria-label="Confirm your email">
        <AccountBar signedIn={false} />
        <div className="panel">
          <h1>Confirm your email</h1>
          {available ? <ConfirmEmailButton token={token} /> : (
            <ConfirmationUnavailable />
          )}
        </div>
      </section>
    </main>
  );
}
