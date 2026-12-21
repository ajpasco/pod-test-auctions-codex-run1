"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { AccountBar } from "../auth/AccountBar";
import { catalogHref, categories, readFilters, sorts, validateFilters, views, type FilterErrors, type Filters } from "./search";
import styles from "./CatalogControls.module.css";

type FieldName = keyof FilterErrors;

function SearchField({ name, label, value, onChange, error }: {
  name: FieldName;
  label: string;
  value: string;
  onChange?: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  const textSearch = name === "query";
  return (
    <div className={`field ${styles.field}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={textSearch ? "search" : "text"}
        inputMode={textSearch ? "search" : "decimal"}
        placeholder={textSearch ? "Search auctions" : undefined}
        defaultValue={onChange ? undefined : value}
        value={onChange ? value : undefined}
        onChange={onChange && ((event) => onChange(event.currentTarget.value))}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-message`}
      />
      <small id={`${id}-message`} className={error ? "error" : undefined} role={error ? "alert" : undefined}>
        {error || (textSearch ? "Up to 100 characters." : "$0–$999,999,999.99 USD, up to two decimals.")}
      </small>
    </div>
  );
}

export function CatalogControls({ account, filters, applied, initialErrors, heading, beforeHeading }: {
  account: ComponentProps<typeof AccountBar>;
  filters: Filters;
  applied: Filters;
  initialErrors: FilterErrors;
  heading?: string;
  beforeHeading?: ReactNode;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState(initialErrors);
  const [query, setQuery] = useState(filters.query);
  const [open, setOpen] = useState<boolean | null>(null);
  const invalid = Object.keys(initialErrors).length > 0;
  const mobileOpen = open ?? invalid;
  const desktopOpen = open ?? (invalid || Boolean(filters.query || filters.category || filters.minPrice || filters.maxPrice));
  const [pending, startTransition] = useTransition();
  const formId = useId();
  const headerSearchId = useId();
  const categoryId = useId();
  const sortId = useId();
  const form = useRef<HTMLFormElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const desktopToggle = useRef<HTMLButtonElement>(null);
  const filterOpener = useRef<HTMLButtonElement>(null);

  function toggleFilters(expanded: boolean, button: HTMLButtonElement) {
    setOpen(!expanded);
    if (!expanded) filterOpener.current = button;
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const next = readFilters((name) => String(fields.get(name) ?? ""));
    const { errors: fieldErrors } = validateFilters(next);
    setErrors(fieldErrors);
    const firstError = Object.keys(fieldErrors)[0];
    if (firstError) {
      setOpen(true);
      requestAnimationFrame(() => {
        (form.current?.elements.namedItem(firstError) as HTMLInputElement | null)?.focus();
      });
      return;
    }
    startTransition(() => router.push(catalogHref(next), { scroll: false }));
  }

  return (
    <>
      <AccountBar {...account} catalogTools={
        <>
          <form className={`catalog-search field ${styles.headerSearch}`} role="search"
            onSubmit={(event) => {
              event.preventDefault();
              form.current?.requestSubmit();
            }}>
            <label htmlFor={headerSearchId}>Search auctions (optional)</label>
            <input id={headerSearchId} type="search" placeholder="Search auctions" title="Up to 100 characters"
              value={query} readOnly={pending} onChange={(event) => setQuery(event.currentTarget.value)} />
            <small role="status" className={pending ? undefined : "sr-only"}>
              {pending ? "Searching…" : ""}
            </small>
          </form>
          <button className={`icon-button ${styles.mobileToggle}`} type="button" ref={mobileToggle}
            aria-label="Search and filters" aria-expanded={mobileOpen} aria-controls={formId}
            onClick={(event) => {
              toggleFilters(mobileOpen, event.currentTarget);
              if (!mobileOpen) requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus());
            }}
          >
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
            </svg>
          </button>
        </>
      } />
      {beforeHeading}
      <div className="catalog-heading">
        {heading && <h2>{heading}</h2>}
        <button className={styles.desktopToggle} type="button" ref={desktopToggle}
          aria-expanded={desktopOpen} aria-controls={formId}
          onClick={(event) => toggleFilters(desktopOpen, event.currentTarget)}>Filters</button>
        <button className={styles.phoneFilterToggle} type="button"
          aria-expanded={mobileOpen} aria-controls={formId}
          onClick={(event) => toggleFilters(mobileOpen, event.currentTarget)}>Filters</button>
      </div>
      <form className={`toolbar ${styles.form}`} data-desktop-open={desktopOpen} data-mobile-open={mobileOpen}
        id={formId} ref={form}
        action="/browse" onSubmit={apply} aria-busy={pending}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            const opener = filterOpener.current;
            const fallback = mobileToggle.current?.getClientRects().length ? mobileToggle : desktopToggle;
            (opener?.getClientRects().length ? opener : fallback.current)?.focus();
          }
        }}
      >
        <input type="hidden" name="view" value={filters.view} />
        <SearchField name="query" label="Search lots (optional)" value={query} onChange={setQuery} error={errors.query} />
        <div className={`field ${styles.field}`}>
          <label htmlFor={categoryId}>Category (optional)</label>
          <select id={categoryId} name="category" defaultValue={filters.category}>
            <option value="">All categories</option>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </div>
        <SearchField name="minPrice" label="Min price (optional)" value={filters.minPrice} error={errors.minPrice} />
        <SearchField name="maxPrice" label="Max price (optional)" value={filters.maxPrice} error={errors.maxPrice} />
        <div className={`field ${styles.field}`}>
          <label htmlFor={sortId}>Sort</label>
          <select id={sortId} name="sort" defaultValue={filters.sort}>
            {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className={`actions ${styles.actions}`}>
          <button className="primary" type="submit" disabled={pending}>{pending ? "Applying…" : "Apply filters"}</button>
          <Link className="button" href="/browse" onClick={() => {
            form.current?.reset();
            setQuery("");
            setErrors({});
            setOpen(false);
          }}>Clear filters</Link>
        </div>
      </form>
      <nav className={`actions catalog-status ${styles.views}`} aria-label="Auction views">
        {Object.entries(views).map(([view, label]) => (
          <Link key={view} className={view === filters.view ? "button primary" : "button"}
            href={catalogHref({ ...applied, view: view as Filters["view"] })}
            aria-current={view === filters.view ? "page" : undefined} prefetch={false}>
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
