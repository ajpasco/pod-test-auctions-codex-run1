import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { featureMenu } from "../lib/features";
import type { operations } from "../lib/api.generated";

const contracts: Record<string, keyof operations> = {
  "/browse": "browseListings",
  "/lots/1001": "getAuction",
  "/profiles/1001": "getProfile",
  "/verify": "getReceipt",
  "/sign-in": "signIn",
  "/join": "registerAccount",
  "/reset": "requestPasswordReset",
  "/reset/confirm": "resetPassword",
  "/settings": "updateSettings",
  "/watchlist": "getWatchlist",
  "/my-bids": "getMyBids",
  "/orders/1001": "getOrder",
  "/sell": "createListing",
  "/my-listings": "getMyListings",
  "/admin": "getAdminActions",
  "/admin/invite": "createInvite",
  "/admin/audit": "getAdminActions",
};

test("feature menu entries have registered pages and generated API operations", async ({ request }) => {
  const manifest: Record<string, string> = JSON.parse(
    readFileSync(".next/server/app-paths-manifest.json", "utf8"),
  );
  for (const [path, operation] of Object.entries(contracts)) {
    const template = path.replace(/\/1001$/, "/[id]");
    const entry = featureMenu.find(({ href }) => href === template);
    expect(Object.keys(manifest).some((page) =>
      page.replace(/\/\([^/]+\)/g, "") === `${template}/page`,
    )).toBe(true);
    expect(entry?.operation).toBe(operation);
    const response = await request.get(path);
    expect([200, 401, 403, 404]).toContain(response.status());
  }
});
