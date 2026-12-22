import type { ReactNode } from "react";
import { AccountBar } from "../../../components/auth/AccountBar";

export default function ResetLayout({ children }: { children: ReactNode }) {
  return (
    <main>
      <section className="page" aria-label="Password reset">
        <AccountBar signedIn={false} />
        {children}
      </section>
    </main>
  );
}
