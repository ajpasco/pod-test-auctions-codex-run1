import { LotUnavailable } from "../../../../components/lots/LotUnavailable";

export default function MissingLot() {
  return (
    <main>
      <section className="page" aria-label="Lot details">
        <LotUnavailable />
      </section>
    </main>
  );
}
