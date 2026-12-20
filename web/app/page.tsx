import Link from "next/link";
import { SampleForm } from "../components/SampleForm";
import { webSettings } from "../lib/env";

export default function Home() {
  const { hosted } = webSettings();
  return (
    <main className="baseline">
      <h1>Lotline</h1>
      <nav aria-label="Marketplace" className="actions">
        <Link className="button" href="/browse">Browse</Link>
        <Link className="button" href="/sign-in">Sign in</Link>
      </nav>
      {!hosted && <SampleForm />}
    </main>
  );
}
