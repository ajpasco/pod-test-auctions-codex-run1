"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function CatalogNavigation({ label, className, links }: {
  label: string;
  className: string;
  links: { href: string; label: string; current?: boolean; rel?: "prev" | "next" }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <>
      <nav className={className} aria-label={label} aria-busy={pending}>
        {links.map((link) => (
          <Link key={link.href} className={link.current ? "button primary" : "button"}
            href={link.href} rel={link.rel} prefetch={false}
            aria-current={link.current ? "page" : undefined}
            aria-disabled={pending || undefined}
            onNavigate={(event) => {
              event.preventDefault();
              if (!pending && !link.current) startTransition(() => router.push(link.href));
            }}>
            {link.label}
          </Link>
        ))}
      </nav>
      <p role="status" className={pending ? "muted" : "sr-only"}>{pending && "Loading auctions…"}</p>
    </>
  );
}
