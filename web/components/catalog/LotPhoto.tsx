import { isPublishedPhotoRoute } from "../../lib/api";
import { PublishedPhoto } from "./PublishedPhoto";

export function isPublishedPhotoUrl(src: string) {
  return src.startsWith("/api/") && isPublishedPhotoRoute(src.slice("/api/".length));
}

export function LotPhoto({ src, title, featured = false }: {
  src: string | null;
  title: string;
  featured?: boolean;
}) {
  return (
    <figure className={featured ? "art photo feature-art" : "art photo"}>
      {!src ? (
        <span className="muted">Photo unavailable</span>
      ) : isPublishedPhotoUrl(src) ? (
        <PublishedPhoto key={src} src={src} title={title} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- use the supplied media variant with the shared cover crop.
        <img src={src} alt={title} />
      )}
    </figure>
  );
}
