import { AccountBar } from "../../../components/auth/AccountBar";
import { ConfirmEmailButton } from "./ConfirmEmailButton";
import { ConfirmationInstructions } from "./ConfirmationInstructions";

export const metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  if (token === undefined) return <ConfirmationInstructions />;
  const available = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
  return (
    <main>
      <section className="page" aria-label="Confirm your email">
        <AccountBar signedIn={false} />
        <div className="panel">
          <h1>Confirm your email</h1>
          {available ? <ConfirmEmailButton token={token} /> : (
            <p className="note warn">This confirmation link is unavailable.</p>
          )}
        </div>
      </section>
    </main>
  );
}
