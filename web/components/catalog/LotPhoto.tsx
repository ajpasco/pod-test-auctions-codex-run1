export function LotPhoto({ src, title, featured = false }: {
  src: string | null;
  title: string;
  featured?: boolean;
}) {
  return (
    <figure className={featured ? "art photo feature-art" : "art photo"}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- use the supplied media variant with the shared cover crop.
        <img src={src} alt={title} />
      ) : (
        <span className="muted">Photo unavailable</span>
      )}
    </figure>
  );
}
