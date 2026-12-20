import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { FeatureNavigation } from "../components/FeatureNavigation";
import "./development.css";

export const metadata: Metadata = { title: "Lotline" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  await headers();
  return (
    <html lang="en">
      <head>
        {/* eslint-disable-next-line @next/next/no-css-tags -- public design assets retain their relative URLs. */}
        <link rel="stylesheet" href="/design/lotline.css" />
      </head>
      <body>
        <FeatureNavigation />
        {children}
      </body>
    </html>
  );
}
