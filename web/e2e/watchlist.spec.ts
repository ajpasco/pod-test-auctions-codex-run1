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

async function signIn(page: import("@playwright/test").Page, account: "seller" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${account}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("Watchlist hides saved lots during an unavailable session check and on history restore", async ({ page, context }) => {
  await signIn(page, "bidder");
  await page.goto("/watchlist");
  const cards = page.locator(".catalog-card");
  await expect(cards).toHaveCount(2);
  const oldTitle = await cards.first().getByRole("link").innerText();

  // Chromium defaults disable the actual back-forward cache.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(page.getByRole("link", { name: oldTitle, exact: true })).toBeHidden();
  const restored = page.waitForRequest((request) => request.isNavigationRequest() &&
    new URL(request.url()).pathname === "/watchlist");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await restored;
  await expect(cards).toHaveCount(2);

  await page.route("**/api/account", (route) => route.fulfill({ status: 503 }));
  // Hold an App Router refresh so the test observes the old document in its own right.
  let release!: () => void;
  const stalled = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === "/watchlist" && url.searchParams.has("_rsc"), async (route) => {
    await stalled;
    await route.continue();
  });
  try {
    const other = await context.newPage();
    await signIn(other, "seller");
    await expect(page.getByRole("link", { name: oldTitle, exact: true })).toBeHidden();
    await expect(page.locator("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
});

test("a delayed watch response cannot overwrite a newer unwatch in another tab", async ({ page, context }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const toggle = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  const other = await context.newPage();
  let committed!: () => void;
  let release!: () => void;
  const saved = new Promise<void>((resolve) => { committed = resolve; });
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    const request = route.request();
    const response = await context.request.put(request.url(), { headers: await request.allHeaders() });
    expect(response.ok()).toBe(true);
    committed();
    await delayed;
    await route.fulfill({ response });
  }, { times: 1 });

  try {
    await toggle.click();
    await saved;
    await other.goto("/watchlist");
    await other.getByRole("button", { name: `Unwatch ${title}` }).click();
    await expect(other.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
  } finally {
    release();
  }
  await expect(toggle).toBeEnabled();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("keyboard focus moves to another saved lot and then to Browse after unwatching", async ({ page }) => {
  await signIn(page, "bidder");
  await page.goto("/watchlist");
  const hearts = page.getByRole("button", { name: /^Unwatch / });
  await expect(hearts).toHaveCount(2);
  const links = await page.locator(".catalog-card h3 a").evaluateAll((lots) => lots.map((lot) => lot.getAttribute("href")!));
  try {
    await hearts.first().focus();
    await page.keyboard.press("Enter");
    await expect(hearts).toHaveCount(1);
    await expect(hearts.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Browse auctions" })).toBeFocused();
  } finally {
    for (const href of links) {
      await page.goto(href);
      const watch = page.getByRole("button", { name: /^Watch / });
      if (await watch.count()) {
        await watch.click();
        await expect(page.getByRole("button", { name: /^Unwatch / })).toHaveAttribute("aria-pressed", "true");
      }
    }
  }
});
