import type { CatalogQuery } from "../../lib/api";

export const views = {
  live: "Live",
  ending_soon: "Ending soon",
  scheduled: "Scheduled",
  closed: "Closed",
} satisfies Record<NonNullable<CatalogQuery["view"]>, string>;

export const sorts = {
  ending_soon: "Ending soonest",
  newest: "Newest",
  most_bids: "Most bids",
  price_low: "Lowest price",
  price_high: "Highest price",
} satisfies Record<NonNullable<CatalogQuery["sort"]>, string>;

export const categories = ["Cars", "Watches", "Furniture", "Cameras", "Audio", "Other"] as const satisfies readonly NonNullable<CatalogQuery["category"]>[];

export type Filters = {
  view: keyof typeof views;
  sort: keyof typeof sorts;
  query: string;
  category: NonNullable<CatalogQuery["category"]> | "";
  minPrice: string;
  maxPrice: string;
};

export type FilterErrors = Partial<Record<"query" | "minPrice" | "maxPrice", string>>;

export function readFilters(get: (name: string) => string): Filters {
  const view = get("view") as Filters["view"];
  const sort = get("sort") as Filters["sort"];
  const category = get("category") as Filters["category"];
  return {
    view: Object.hasOwn(views, view) ? view : "live",
    sort: Object.hasOwn(sorts, sort) ? sort : "ending_soon",
    category: category !== "" && categories.includes(category) ? category : "",
    query: get("query"),
    minPrice: get("minPrice"),
    maxPrice: get("maxPrice"),
  };
}

function usdCents(input: string) {
  const value = input.trim();
  if (!value) return undefined;
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value)) return NaN;
  const [dollars, cents = ""] = value.split(".");
  const amount = Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
  return amount <= 99_999_999_999 ? amount : NaN;
}

export function validateFilters(filters: Filters) {
  const min = usdCents(filters.minPrice);
  const max = usdCents(filters.maxPrice);
  const errors: FilterErrors = {};
  if ([...filters.query].length > 100) errors.query = "Use 100 characters or fewer";
  if (Number.isNaN(min)) errors.minPrice = "Enter a valid USD price";
  if (Number.isNaN(max)) errors.maxPrice = "Enter a valid USD price";
  if (min !== undefined && max !== undefined && min > max) {
    errors.maxPrice = "Enter a maximum at least as high as the minimum";
  }
  const query: CatalogQuery = {
    view: filters.view === "live" ? undefined : filters.view,
    sort: filters.sort === "ending_soon" ? undefined : filters.sort,
    query: filters.query.trim() || undefined,
    category: filters.category || undefined,
    min_price_cents: min,
    max_price_cents: max,
  };
  return { errors, query };
}

export function catalogHref(filters: Filters, page = 1) {
  const params = new URLSearchParams();
  if (filters.view !== "live") params.set("view", filters.view);
  if (filters.query.trim()) params.set("query", filters.query.trim());
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice.trim()) params.set("minPrice", filters.minPrice.trim());
  if (filters.maxPrice.trim()) params.set("maxPrice", filters.maxPrice.trim());
  if (filters.sort !== "ending_soon") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/browse?${search}` : "/browse";
}
