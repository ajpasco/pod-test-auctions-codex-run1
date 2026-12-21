import { Catalog } from "../../../components/catalog/Catalog";

import { readFilters } from "../../../components/catalog/search";

export default async function Browse({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const value = params.page;
  const filters = readFilters((key) => typeof params[key] === "string" ? params[key] : "");
  const page = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  return <Catalog filters={filters} page={page >= 1 && page <= 2_147_483_647 ? page : 1} />;
}
