import { Catalog } from "../../components/catalog/Catalog";
import { SampleForm } from "../../components/SampleForm";
import { webSettings } from "../../lib/env";

export default function Home() {
  return (
    <Catalog page={1}>
      {!webSettings().hosted && (
        <div className="baseline">
          <h2>Lotline</h2>
          <SampleForm />
        </div>
      )}
    </Catalog>
  );
}
