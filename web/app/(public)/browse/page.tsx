import { Catalog } from "../../../components/catalog/Catalog";

export default async function Browse({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page: value } = await searchParams;
  const page = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  return <Catalog page={page >= 1 && page <= 2_147_483_647 ? page : 1} />;
}
