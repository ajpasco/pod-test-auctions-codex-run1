import { AccountBar } from "../../../components/auth/AccountBar";
import { SignInForm } from "../../../components/auth/SignInForm";
import { currentAccount, signInDestination } from "../../../lib/session";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ lot?: string | string[]; intent?: string | string[] }>;
}) {
  const [{ lot, intent }, account] = await Promise.all([searchParams, currentAccount()]);
  return (
    <main>
      <section className="page" aria-label="Sign in">
        <AccountBar signedIn={account !== null} />
        <SignInForm destination={signInDestination(lot, intent)} />
      </section>
    </main>
  );
}
