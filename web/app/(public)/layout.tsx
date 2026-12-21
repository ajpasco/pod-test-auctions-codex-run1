import type { ReactNode } from "react";

export default function PublicLayout({ children, lot }: { children: ReactNode; lot: ReactNode }) {
  return <>{children}{lot}</>;
}
