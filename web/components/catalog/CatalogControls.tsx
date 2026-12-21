"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type ComponentProps, type FormEvent } from "react";
import { AccountBar } from "../auth/AccountBar";
import { catalogHref, categories, readFilters, sorts, validateFilters, views, type FilterErrors, type Filters } from "./search";
import styles from "./CatalogControls.module.css";

type FieldName = keyof FilterErrors;

function SearchField({ name, label, value, error }: {
  name: FieldName;
  label: string;
  value: string;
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
        defaultValue={value}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-message`}
      />
      <small id={`${id}-message`} className={error ? "error" : undefined} role={error ? "alert" : undefined}>
        {error || (textSearch ? "Up to 100 characters." : "$0–$999,999,999.99 USD, up to two decimals.")}
      </small>
    </div>
  );
}

export function CatalogControls({ account, filters, applied, initialErrors }: {
  account: ComponentProps<typeof AccountBar>;
  filters: Filters;
  applied: Filters;
  initialErrors: FilterErrors;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState(initialErrors);
  const [open, setOpen] = useState(Object.keys(initialErrors).length > 0);
  const [pending, startTransition] = useTransition();
  const formId = useId();
  const categoryId = useId();
  const sortId = useId();
  const form = useRef<HTMLFormElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const next = readFilters((name) => String(fields.get(name) ?? ""));
    const { errors: fieldErrors } = validateFilters(next);
    setErrors(fieldErrors);
    const firstError = Object.keys(fieldErrors)[0];
    if (firstError) {
      (event.currentTarget.elements.namedItem(firstError) as HTMLInputElement | null)?.focus();
      return;
    }
    startTransition(() => router.push(catalogHref(next), { scroll: false }));
  }

  return (
    <>
      <AccountBar {...account} catalogTools={
        <button className={`icon-button ${styles.toggle}`} type="button" ref={toggle}
          aria-label="Search and filters" aria-expanded={open} aria-controls={formId}
          onClick={() => {
            setOpen(!open);
            if (!open) requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus());
          }}
        >
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
          </svg>
        </button>
      } />
      <form className={`toolbar ${styles.form}`} data-open={open} id={formId} ref={form}
        action="/browse" onSubmit={apply} aria-busy={pending}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open && toggle.current?.getClientRects().length) {
            setOpen(false);
            toggle.current.focus();
          }
        }}
      >
        <input type="hidden" name="view" value={filters.view} />
        <SearchField name="query" label="Search lots (optional)" value={filters.query} error={errors.query} />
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
