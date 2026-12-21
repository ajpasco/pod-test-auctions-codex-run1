import { AccountBar } from "../../../components/auth/AccountBar";
import { RegistrationForm } from "../../../components/auth/RegistrationForm";

export const metadata = { title: "Join Lotline", robots: { index: false, follow: false } };

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const invite = typeof token === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(token) ? token : "";
  return (
    <main>
      <section className="page" aria-label="Join Lotline">
        <AccountBar signedIn={false} />
        <RegistrationForm key={invite} invite={invite} />
      </section>
    </main>
  );
}
