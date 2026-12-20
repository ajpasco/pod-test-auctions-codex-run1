import { SampleForm } from "../components/SampleForm";
import { webSettings } from "../lib/env";

export default function Home() {
  const { hosted } = webSettings();
  return (
    <main className="baseline">
      <h1>Lotline</h1>
      {!hosted && <SampleForm />}
    </main>
  );
}
