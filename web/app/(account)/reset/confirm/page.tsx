import { ResetForm } from "../../../../components/auth/ResetForm";

export default async function ConfirmResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const value = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : "";
  return <ResetForm key={value} token={value} />;
}
