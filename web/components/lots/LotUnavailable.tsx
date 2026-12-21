import Link from "next/link";

export function LotUnavailable({ overlay = false }: { overlay?: boolean }) {
  return (
    <>
      <h1>Lot unavailable</h1>
      <p>This lot could not be found.</p>
      {!overlay && <Link className="button" href="/browse">Back to Browse</Link>}
    </>
  );
}
