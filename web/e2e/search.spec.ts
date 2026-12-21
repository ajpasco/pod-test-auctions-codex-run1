import { expect, test } from "@playwright/test";

test("search, sort and page results, then clear back to Browse", async ({ page }) => {
  await page.goto("/browse");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Search lots (optional)").fill("sample live catalog");
  await page.getByLabel("Sort", { exact: true }).selectOption("price_high");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const cards = page.locator(".catalog-card");
  await expect(cards.first()).toContainText("1989 Porsche 911 Turbo");
  await expect(cards).toHaveCount(24);
  await expect(page.getByRole("region", { name: "Featured auctions" })).toHaveCount(0);
  const ids = () => cards.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const first = await ids();
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(cards).toHaveCount(4);
  expect((await ids()).filter((id) => first.includes(id))).toEqual([]);
  await expect(page.getByLabel("Search lots (optional)")).toHaveValue("sample live catalog");
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await expect(page.getByRole("region", { name: "Featured auctions" })).toBeVisible();
});

test("validation preserves the current results, draft, and control alignment", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/browse?query=Porsche");
  const search = page.getByLabel("Search lots (optional)");
  const min = page.getByLabel("Min price (optional)");
  const max = page.getByLabel("Max price (optional)");
  const apply = page.getByRole("button", { name: "Apply filters" });
  const before = await apply.boundingBox();
  await search.fill("x".repeat(101));
  await min.fill("1.234");
  await apply.click();
  await expect(page.getByText("Use 100 characters or fewer", { exact: true })).toBeVisible();
  await expect(page.getByText("Enter a valid USD price", { exact: true })).toBeVisible();
  await expect(search).toHaveValue("x".repeat(101));
  await expect(min).toHaveValue("1.234");
  await search.fill("Porsche");
  await min.fill("3000");
  await max.fill("2600");
  await apply.click();
  await expect(page.getByText("Enter a maximum at least as high as the minimum", { exact: true })).toBeVisible();
  await expect(min).toHaveValue("3000");
  await expect(max).toHaveValue("2600");
  await expect(page).toHaveURL(/query=Porsche$/);
  await expect(page.locator(".catalog-card")).toContainText("1989 Porsche 911 Turbo");
  expect(await apply.boundingBox()).toEqual(before);
  await search.fill("no such auction");
  await min.fill("");
  await max.fill("");
  await apply.click();
  await expect(page.getByText("No auctions match. Try fewer words or another category.")).toBeVisible();
  expect(await apply.boundingBox()).toEqual(before);
});

test("collapsed phone filters keep all views and the first live names and prices visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  const views = page.getByRole("navigation", { name: "Auction views" });
  for (const name of ["Live", "Ending soon", "Scheduled", "Closed"]) {
    const link = views.getByRole("link", { name, exact: true });
    await expect(link).toBeInViewport({ ratio: 1 });
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByLabel("Search lots (optional)")).toBeHidden();
  const first = page.locator(".catalog-card").first();
  await expect(first.getByRole("heading")).toBeInViewport();
  await expect(first.locator("strong")).toBeInViewport();
  await views.getByRole("link", { name: "Ending soon" }).click();
  await expect(page.getByRole("heading", { name: "Ending soon", exact: true })).toBeVisible();
  await expect(first).toContainText("Leica M6 Classic");
  await views.getByRole("link", { name: "Scheduled" }).click();
  await expect(first).toContainText("Sample Porsche 911");
  await views.getByRole("link", { name: "Closed" }).click();
  await expect(page.getByRole("region", { name: "Featured auctions" })).toHaveCount(0);
  await expect(first).toContainText("Sample Technics turntable");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("phone price errors and empty results preserve expanded control alignment", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse?query=Porsche");
  const toggle = page.getByRole("button", { name: "Search and filters" });
  const search = page.getByLabel("Search lots (optional)");
  const min = page.getByLabel("Min price (optional)");
  const max = page.getByLabel("Max price (optional)");
  const sort = page.getByLabel("Sort", { exact: true });
  const apply = page.getByRole("button", { name: "Apply filters" });
  const clear = page.getByRole("link", { name: "Clear filters" });
  const positions = () => Promise.all([search, min, max, sort, apply, clear].map((control) => control.boundingBox()));

  await toggle.click();
  await expect(search).toBeFocused();
  const before = await positions();
  await min.fill("3000");
  await max.fill("2600");
  await apply.click();
  await expect(page.getByText("Enter a maximum at least as high as the minimum", { exact: true })).toBeVisible();
  await expect(max).toBeFocused();
  await expect(apply).toBeInViewport({ ratio: 1 });
  await expect(clear).toBeInViewport({ ratio: 1 });
  expect(await positions()).toEqual(before);
  await expect(page.locator(".catalog-card")).toContainText("1989 Porsche 911 Turbo");

  await search.fill("no such auction");
  await min.fill("");
  await max.fill("");
  await apply.click();
  await expect(page.getByText("No auctions match. Try fewer words or another category.")).toBeVisible();
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  expect(await positions()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("desktop Live has header search and collapsed filters beside the heading", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/browse");
  const headerSearch = page.locator("header").getByRole("searchbox");
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const heading = page.getByRole("heading", { name: "Live auctions" });
  const sort = page.getByLabel("Sort", { exact: true });
  await expect(headerSearch).toBeVisible();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  await expect(sort).toBeHidden();
  expect(await heading.evaluate((element) => element.parentElement?.classList.contains("catalog-heading"))).toBe(true);
  expect((await featured.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
  expect((await page.locator(".catalog-card").first().boundingBox())!.y).toBeGreaterThan((await filters.boundingBox())!.y);

  await filters.click();
  await sort.selectOption("newest");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/sort=newest$/);
  await expect(featured).toBeVisible();
  await headerSearch.fill("Porsche");
  await headerSearch.press("Enter");
  await expect(page).toHaveURL(/query=Porsche/);
  await expect(featured).toHaveCount(0);
  await expect(page.locator(".catalog-card")).toContainText("1989 Porsche 911 Turbo");
});

test("phone heading has a separate Filters control with keyboard dismissal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  const heading = page.locator(".catalog-heading");
  const filters = heading.getByRole("button", { name: "Filters", exact: true });
  const shortcut = page.locator("header").getByRole("button", { name: "Search and filters" });
  const search = page.getByLabel("Search lots (optional)");
  await expect(heading.getByRole("heading", { name: "Live auctions" })).toBeVisible();
  await expect(filters).toBeInViewport({ ratio: 1 });
  expect((await filters.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(shortcut).toBeVisible();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  await filters.click();
  await expect(filters).toHaveAttribute("aria-expanded", "true");
  await expect(shortcut).toHaveAttribute("aria-expanded", "true");
  await search.press("Escape");
  await expect(search).toBeHidden();
  await expect(filters).toBeFocused();
  await shortcut.click();
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(shortcut).toBeFocused();
});

test("collapsed desktop search shows progress in the header until results arrive", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/browse");
  const header = page.locator("header");
  const search = header.getByRole("searchbox");
  const progress = header.getByRole("status");
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await expect(filters).toHaveAttribute("aria-expanded", "false");

  let releaseSearch!: () => void;
  const searchResponse = new Promise<void>((resolve) => { releaseSearch = resolve; });
  await page.route((url) => url.pathname === "/browse" && url.searchParams.get("query") === "Porsche", async (route) => {
    await searchResponse;
    await route.continue();
  });
  await search.fill("Porsche");
  try {
    await search.press("Enter");
    await expect(progress).toHaveText("Searching…");
    await expect(progress).toBeVisible();
    await expect(page.getByLabel("Search lots (optional)")).toBeHidden();
    await expect(search).toHaveAttribute("readonly", "");
  } finally {
    releaseSearch();
  }
  await expect(page.locator(".catalog-card")).toHaveCount(1);
  await expect(page.locator(".catalog-card")).toContainText("1989 Porsche 911 Turbo");
  await expect(header.getByText("Searching…", { exact: true })).toBeHidden();
  await expect(search).toBeEditable();
});

test("closed cards distinguish final and starting prices on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse?view=closed");
  const cards = page.locator(".catalog-card");
  const sold = cards.filter({ has: page.getByRole("heading", { name: "Sample Technics turntable" }) });
  const unsold = cards.filter({ has: page.getByRole("heading", { name: "Sample walnut lounge chair" }) });
  await expect(sold.getByText("$845.00 final price", { exact: true })).toBeInViewport();
  await expect(unsold.getByText("$800.00 starting price", { exact: true })).toBeInViewport();
});

test("expanded filters preserve the submitted draft while results load", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/browse");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const search = page.getByLabel("Search lots (optional)");
  const category = page.getByLabel("Category (optional)");
  const min = page.getByLabel("Min price (optional)");
  const max = page.getByLabel("Max price (optional)");
  const sort = page.getByLabel("Sort", { exact: true });
  const apply = page.getByRole("button", { name: "Apply filters" });
  const clear = page.getByRole("link", { name: "Clear filters" });
  await search.fill("Porsche");
  await category.selectOption("Cars");
  await min.fill("100");
  await max.fill("999999999.99");
  await sort.selectOption("price_high");

  let releaseSearch!: () => void;
  const searchResponse = new Promise<void>((resolve) => { releaseSearch = resolve; });
  await page.route((url) => url.pathname === "/browse" && url.searchParams.get("query") === "Porsche", async (route) => {
    await searchResponse;
    await route.continue();
  });
  try {
    await apply.click();
    await expect(page.getByRole("button", { name: "Applying…" })).toBeDisabled();
    for (const field of [search, category, min, max, sort]) {
      await expect(field).not.toBeEditable();
    }
    await expect(clear).toBeDisabled();
  } finally {
    releaseSearch();
  }
  await expect(page.locator(".catalog-card")).toHaveCount(1);
  await expect(page.locator(".catalog-card")).toContainText("1989 Porsche 911 Turbo");
  for (const [field, value] of [
    [search, "Porsche"], [category, "Cars"], [min, "100"], [max, "999999999.99"], [sort, "price_high"],
  ] as const) {
    await expect(field).toBeEditable();
    await expect(field).toHaveValue(value);
  }
  await expect(clear).toBeEnabled();
});

for (const width of [1280, 390]) {
  test(`camera search keeps its result and context with filters collapsed at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/browse?query=camera&category=Cameras&maxPrice=2600");
    const heading = page.getByRole("heading", { name: /Cameras up to \$2,600\.00.*camera/ });
    const filters = page.getByRole("button", { name: "Filters", exact: true });
    if (await filters.getAttribute("aria-expanded") === "true") await filters.click();
    await expect(heading).toBeInViewport();
    await expect(page.getByLabel("Search lots (optional)")).toBeHidden();
    const card = page.locator(".catalog-card").filter({ has: page.getByRole("heading", { name: "Hasselblad 500C/M", exact: true }) });
    await expect(card.getByText("$2,425.00")).toBeInViewport();
    await expect(page.getByRole("region", { name: "Featured auctions" })).toHaveCount(0);

    const lotLink = card.getByRole("link", { name: "Hasselblad 500C/M", exact: true });
    await lotLink.click();
    const dialog = page.getByRole("dialog");
    const label = (await dialog.getByText(/Lot \d+ · Cameras/).innerText()).match(/Lot \d+/)![0];
    await page.goto(`/browse?query=${encodeURIComponent(label)}`);
    await expect(page.locator(".catalog-card")).toHaveCount(1);
    await expect(card).toBeVisible();
  });

  test(`closed guest watch action is distinct from opening the lot at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/browse?view=closed");
    const lot = "Sample Technics turntable";
    const card = page.locator(".catalog-card").filter({ has: page.getByRole("heading", { name: lot }) });
    const openLot = card.getByRole("link", { name: lot, exact: true });
    const lotPath = (await openLot.getAttribute("href"))!;
    const signIn = card.getByRole("link", { name: `Sign in to watch ${lot}` });
    await expect(signIn).toBeVisible();
    expect(await signIn.getAttribute("aria-pressed")).toBeNull();
    const target = await signIn.boundingBox();
    expect(target?.width).toBeGreaterThanOrEqual(44);
    expect(target?.height).toBeGreaterThanOrEqual(44);

    if (width === 390) {
      await signIn.focus();
      await page.keyboard.press("Tab");
      await expect(openLot).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(signIn).toBeFocused();
      await page.keyboard.press("Enter");
    } else {
      await openLot.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.goto("/browse?view=closed");
      await signIn.click();
    }
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?lot=${lotPath.split("/").at(-1)}&intent=watch$`));
    await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
    await page.getByLabel("Password").fill("Lotline sample account 2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`${lotPath}$`));
    await expect(page.getByRole("heading", { name: lot })).toBeVisible();
  });
}

test("watch sign-in validates the lot return destination", async ({ page }) => {
  await page.goto("/sign-in?lot=invalid&intent=watch");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
});

for (const { name, param, heading, width } of [
  { name: "Scheduled", param: "view", heading: "Scheduled auctions", width: 390 },
  { name: "Next page", param: "page", heading: "Live auctions · Page 2", width: 1280 },
]) {
  test(`${name} shows loading feedback before the catalog updates`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/browse");
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route((url) => url.pathname === "/browse" && url.searchParams.has(param), async (route) => {
      await promise;
      await route.continue();
    });
    const link = page.getByRole("link", { name, exact: true });
    try {
      await link.click();
      await expect(page.getByText("Loading auctions…", { exact: true })).toBeInViewport();
      await expect(page.getByRole("heading", { name: "Live auctions", exact: true })).toBeVisible();
    } finally {
      resolve();
    }
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page.getByText("Loading auctions…", { exact: true })).toBeHidden();
  });
}

test("signed-in Browse keeps the account and active search across pagination and validation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto("/browse?query=sample+live+catalog");
  await expect(page.locator(".catalog-card")).toHaveCount(24);
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page.locator(".catalog-card")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Search lots (optional)")).toHaveValue("sample live catalog");
  await page.getByLabel("Min price (optional)").fill("-1");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("Enter a valid USD price", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/page=2$/);
  await expect(page.locator(".catalog-card")).toHaveCount(4);
});

for (const width of [1280, 390]) {
  for (const view of ["ending_soon", "scheduled"]) {
    test(`guest cards in ${view} offer sign-in at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/browse?view=${view}`);
      const card = page.locator(".catalog-card").first();
      const lot = card.getByRole("heading").getByRole("link");
      const lotPath = (await lot.getAttribute("href"))!;
      const watch = card.getByRole("link", { name: `Sign in to watch ${await lot.innerText()}` });
      await expect(watch).toBeInViewport();
      await expect(watch).toHaveAttribute("href", `/sign-in?lot=${lotPath.split("/").at(-1)}&intent=watch`);
      expect(await watch.getAttribute("aria-pressed")).toBeNull();
    });
  }
}

test("phone filters can collapse while search progress stays visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse?view=ending_soon");
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await filters.click();
  await page.getByLabel("Search lots (optional)").fill("Hasselblad");
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route((url) => url.pathname === "/browse" && url.searchParams.get("query") === "Hasselblad", async (route) => {
    await promise;
    await route.continue();
  });

  try {
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("button", { name: "Applying…" })).toBeDisabled();
    await filters.click();
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByLabel("Search lots (optional)")).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Searching…" })).toBeInViewport();
  } finally {
    resolve();
  }
  await expect(page.getByRole("heading", { name: /Search results.*Hasselblad/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Searching…" })).toBeHidden();
});
