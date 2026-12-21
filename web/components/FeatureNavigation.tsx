import Link from "next/link";
import { featureMenu } from "../lib/features";

export function FeatureNavigation() {
  const links = featureMenu.filter((feature) => feature.enabled && feature.navigation);
  if (links.length === 0) return null;
  return (
    <nav aria-label="Marketplace">
      {links.map(({ href, label }) => (
        <Link key={href} href={href}>{label}</Link>
      ))}
    </nav>
  );
}
