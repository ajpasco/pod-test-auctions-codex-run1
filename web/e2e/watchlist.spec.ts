import { expect, test } from "@playwright/test";

test("Browse, featured, detail and Watchlist show the same confirmed state", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);

  const title = "1989 Porsche 911 Turbo";
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const heart = card.getByRole("button", { name: `Watch ${title}`, exact: true });
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  const target = await heart.boundingBox();
  expect(target?.width).toBeGreaterThanOrEqual(44);
  expect(target?.height).toBeGreaterThanOrEqual(44);

  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  let writes = 0;
  await page.route("**/api/account/watchlist/*", async (route) => {
    if (route.request().method() === "PUT") {
      writes += 1;
      await delayed;
    }
    await route.continue();
  });
  try {
    await heart.click();
    await expect(featured.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeDisabled();
    await expect(page).toHaveURL(/\/browse$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(card.getByRole("button", { name: `Unwatch ${title}` })).toHaveAttribute("aria-pressed", "true");
  await expect(featured.getByRole("button", { name: `Unwatch ${title}` })).toHaveAttribute("aria-pressed", "true");
  expect(writes).toBe(1);

  await card.getByRole("link", { name: title }).click();
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog.getByRole("button", { name: `Unwatch ${title}` })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: `Unwatch ${title}` })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Watchlist", exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Watchlist" })).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.reload();
  const unwatch = page.getByRole("button", { name: `Unwatch ${title}` });
  await expect(unwatch).toHaveAttribute("aria-pressed", "true");
  await page.route("**/api/account/watchlist/*", (route) => route.fulfill({
    status: 503, json: { code: "database_unavailable" },
  }), { times: 1 });
  await unwatch.click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(unwatch).toHaveAttribute("aria-pressed", "true");
  await unwatch.click();
  await expect(page.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
  await page.getByRole("link", { name: "Browse auctions" }).click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
});
