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

  const pagination = page.getByRole("navigation", { name: "Catalog pages" });
  await pagination.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByRole("heading", { name: "Live auctions · Page 2" })).toBeVisible();
  await expect(card).toHaveCount(0);
  await pagination.getByRole("link", { name: "Previous page" }).click();
  await expect(card.getByRole("button", { name: `Unwatch ${title}` })).toHaveAttribute("aria-pressed", "true");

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

async function signIn(page: import("@playwright/test").Page, account: "seller" | "bidder" | "admin") {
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
      const heart = page.getByRole("button", { name: /^(Watch|Unwatch) / });
      await expect(heart).toBeEnabled();
      if (await heart.getAttribute("aria-pressed") === "false") {
        await heart.click();
        await expect(page.getByRole("button", { name: /^Unwatch / })).toHaveAttribute("aria-pressed", "true");
      }
    }
  }
});

test("Browse and direct detail hide saved hearts while a different session is being verified", async ({ page, context }) => {
  await signIn(page, "bidder");
  const saved = await context.newPage();
  await saved.goto("/watchlist");
  const liveLot = saved.getByRole("link", { name: "Sample Leica camera", exact: true });
  const title = (await liveLot.innerText()).trim();
  const href = (await liveLot.getAttribute("href"))!;
  const detail = await context.newPage();
  await detail.goto(href);
  await page.goto(`/browse?query=${encodeURIComponent(title)}`);
  const filled = (tab: import("@playwright/test").Page) => tab.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  await expect(filled(page).first()).toBeVisible();
  await expect(filled(detail)).toBeVisible();

  let release!: () => void;
  const stalled = new Promise<void>((resolve) => { release = resolve; });
  const tabs = [page, detail];
  for (const tab of tabs) {
    await tab.route("**/api/account", async (route) => {
      await stalled;
      await route.continue();
    });
    await tab.route((url) => url.searchParams.has("_rsc"), async (route) => {
      await stalled;
      await route.continue();
    });
  }
  try {
    await signIn(saved, "seller");
    await expect(filled(page)).toHaveCount(0);
    await expect(filled(detail)).toHaveCount(0);
  } finally {
    release();
    await Promise.all(tabs.map((tab) => tab.unrouteAll({ behavior: "wait" })));
  }
  for (const tab of tabs) {
    const heart = tab.getByRole("button", { name: `Watch ${title}`, exact: true }).first();
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(heart).toBeEnabled();
  }
});

test("a lost unwatch response reconciles an already confirmed local watch", async ({ page, context }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  await card.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
  const filled = card.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  await expect(filled).toHaveAttribute("aria-pressed", "true");

  await page.route("**/api/account/watchlist/*", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    const request = route.request();
    const response = await context.request.delete(request.url(), { headers: await request.allHeaders() });
    expect(response.ok()).toBe(true);
    await route.abort();
  }, { times: 1 });
  await filled.click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(card.getByRole("button", { name: `Watch ${title}`, exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: `Watch ${title}`, exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("two saved cards share a row at 390 pixels with room for their controls and prices", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "bidder");
  await page.goto("/watchlist");
  const cards = page.locator(".catalog-card");
  await expect(cards).toHaveCount(2);
  const first = (await cards.first().boundingBox())!;
  const second = (await cards.last().boundingBox())!;
  expect(second.y).toBe(first.y);
  expect(second.x - (first.x + first.width)).toBeGreaterThanOrEqual(8);
  expect(second.x + second.width).toBeLessThanOrEqual(390);
  for (const card of await cards.all()) {
    const heart = (await card.getByRole("button", { name: /^Unwatch / }).boundingBox())!;
    expect(heart.width).toBeGreaterThanOrEqual(44);
    expect(heart.height).toBeGreaterThanOrEqual(44);
    await expect(card.locator(".card-copy strong")).toBeVisible();
  }
});

test("Back from Invite verifies the viewer before showing saved hearts", async ({ page, context }) => {
  await signIn(page, "admin");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const oldHeart = card.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  await card.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
  await expect(oldHeart).toBeVisible();
  await page.getByRole("link", { name: "Invite a user", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/invite$/);

  try {
    const other = await context.newPage();
    await signIn(other, "seller");
    // A cached Browse response can still contain the previous viewer’s saved state.
    await page.route("**/api/account", (route) => route.fulfill({ status: 503 }));
    await page.goBack();
    await expect(page).toHaveURL(/\/browse$/);
    await expect(card).toBeVisible();
    await expect(oldHeart).toHaveCount(0);
  } finally {
    await page.unrouteAll();
    await signIn(page, "admin");
    await oldHeart.click();
    await expect(card.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeVisible();
  }
});

test("a fresh Watchlist entry supersedes an unwatch confirmed on this device", async ({ page, browser }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const watch = card.getByRole("button", { name: `Watch ${title}`, exact: true });
  const unwatch = card.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  const device = await browser.newContext();
  try {
    await watch.click();
    await expect(unwatch).toHaveAttribute("aria-pressed", "true");
    const refreshed = page.waitForResponse((response) => new URL(response.url()).pathname === "/browse" &&
      response.request().headers()["rsc"] === "1");
    await unwatch.click();
    await refreshed;
    await expect(watch).toHaveAttribute("aria-pressed", "false");

    const remote = await device.newPage();
    await signIn(remote, "seller");
    const remoteCard = remote.locator(".catalog-card").filter({ has: remote.getByRole("link", { name: title }) });
    await remoteCard.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
    await expect(remoteCard.getByRole("button", { name: `Unwatch ${title}`, exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Watchlist", exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    const saved = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
    await expect(saved).toHaveAttribute("aria-pressed", "true");
  } finally {
    await device.close();
    await page.goto("/watchlist");
    const saved = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
    await expect(page.getByRole("heading", { name: /^(Empty watchlist|Watchlist)$/ })).toBeVisible();
    if (await saved.count()) {
      await saved.getByRole("button", { name: `Unwatch ${title}`, exact: true }).click();
      await expect(saved).toHaveCount(0);
    }
  }
});

test("detail can reverse a watch confirmed after the overlay opens", async ({ page }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const dialog = page.getByRole("dialog", { name: title });
  let confirm!: () => void;
  const delayed = new Promise<void>((resolve) => { confirm = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed;
    await route.continue();
  }, { times: 1 });
  try {
    await card.getByRole("button", { name: `Watch ${title}` }).click();
    await card.getByRole("link", { name: title }).click();
    await expect(dialog.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeDisabled();

    let refresh!: () => void;
    const held = new Promise<void>((resolve) => { refresh = resolve; });
    await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
      await held;
      await route.continue();
    });
    try {
      confirm();
      const reverse = dialog.getByRole("button", { name: `Unwatch ${title}`, exact: true });
      await expect(reverse).toHaveAttribute("aria-pressed", "true");
      const removed = page.waitForResponse((response) =>
        response.url().includes("/api/account/watchlist/") && response.request().method() === "DELETE");
      await reverse.click();
      expect((await removed).ok()).toBe(true);
      await expect(dialog.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeEnabled();
    } finally {
      refresh();
    }
  } finally {
    confirm();
    await page.unrouteAll({ behavior: "wait" });
    await page.goto("/watchlist");
    await expect(page.getByRole("heading", { name: /^(Empty watchlist|Watchlist)$/ })).toBeVisible();
    if (await page.getByRole("link", { name: title, exact: true }).count()) {
      await page.getByRole("button", { name: `Unwatch ${title}`, exact: true }).click();
    }
    await expect(page.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
  }
});

test("Browse and standalone detail allow retry after session verification fails", async ({ page }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const href = (await card.getByRole("link", { name: title }).getAttribute("href"))!;
  for (const path of ["/browse", href]) {
    await page.route("**/api/account", (route) => route.fulfill({ status: 503 }));
    await page.goto(path);
    await expect(page.locator("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
    await expect(page.getByRole("button", { name: `Watch ${title}`, exact: true })).toHaveCount(0);
    await page.unroute("**/api/account");
    await page.getByRole("button", { name: "Retry account" }).click();
    await expect(page.getByRole("button", { name: `Watch ${title}`, exact: true }).first()).toBeEnabled();
  }
});

test("detail verifies a new session even when Browse was opened signed out", async ({ page, context }) => {
  await page.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  await expect(card).toBeVisible();
  const other = await context.newPage();
  await signIn(other, "seller");
  await card.getByRole("link", { name: title }).click();
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeEnabled();
});

test("a different lot's cross-tab write preserves a delayed confirmation", async ({ page, context }) => {
  await signIn(page, "seller");
  const other = await context.newPage();
  await other.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const region = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" });
  await region(other).getByRole("button", { name: "Next featured lot" }).click();
  const otherWatch = region(other).getByRole("button", { name: /^Watch / });
  await expect(otherWatch).toBeEnabled();
  const otherLabel = (await otherWatch.getAttribute("aria-label"))!;
  expect(otherLabel).not.toBe(`Watch ${title}`);

  let release!: () => void;
  let committed!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const saved = new Promise<void>((resolve) => { committed = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    const request = route.request();
    const response = await context.request.put(request.url(), { headers: await request.allHeaders() });
    expect(response.ok()).toBe(true);
    committed();
    await delayed;
    await route.fulfill({ response });
  }, { times: 1 });
  let refresh!: () => void;
  const allowRefresh = new Promise<void>((resolve) => { refresh = resolve; });
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await allowRefresh;
    await route.continue();
  });

  const firstWatch = region(page).getByRole("button", { name: `Watch ${title}`, exact: true });
  try {
    await firstWatch.click();
    await saved;
    await otherWatch.click();
    await expect(region(other).getByRole("button", { name: otherLabel.replace(/^Watch /, "Unwatch "), exact: true })).toHaveAttribute("aria-pressed", "true");
    release();
    await expect(region(page).getByRole("button", { name: `Unwatch ${title}`, exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally {
    release();
    refresh();
    await page.unrouteAll({ behavior: "wait" });
    await page.goto("/watchlist");
    for (const lot of [title, otherLabel.slice("Watch ".length)]) {
      const remove = page.getByRole("button", { name: `Unwatch ${lot}`, exact: true });
      await remove.click();
      await expect(remove).toHaveCount(0);
    }
  }
});

test("focus hides old hearts and rechecks the session when storage is unavailable", async ({ page, context }) => {
  await context.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Storage unavailable", "SecurityError"); };
  });
  await signIn(page, "bidder");
  const title = "Sample Leica camera";
  await page.goto(`/browse?query=${encodeURIComponent(title)}`);
  const oldHeart = page.getByRole("button", { name: `Unwatch ${title}`, exact: true }).first();
  await expect(oldHeart).toBeVisible();

  let release!: () => void;
  const stalled = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account", async (route) => {
    await stalled;
    await route.continue();
  });
  const other = await context.newPage();
  try {
    await signIn(other, "seller");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(oldHeart).toHaveCount(0);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
  await expect(page.getByRole("button", { name: `Watch ${title}`, exact: true }).first()).toBeEnabled();
});

test("a featured watch failure is visible after advancing the carousel", async ({ page }) => {
  await signIn(page, "seller");
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const title = "1989 Porsche 911 Turbo";
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed;
    await route.fulfill({ status: 503, json: { code: "database_unavailable" } });
  }, { times: 1 });

  const heart = featured.getByRole("button", { name: `Watch ${title}`, exact: true });
  try {
    await heart.click();
    await expect(heart).toBeDisabled();
    await featured.getByRole("button", { name: "Next featured lot" }).click();
    await expect(heart).toHaveCount(0);
  } finally {
    release();
  }
  await expect(featured.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await featured.getByRole("button", { name: "Previous featured lot" }).click();
  await expect(heart).toBeEnabled();
});

test("watch attempts leave no persistent browser storage after sign-out", async ({ page }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const storageKeys = () => page.evaluate(() => Object.keys(localStorage).sort());
  const before = await storageKeys();

  await featured.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
  const reverse = featured.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  await reverse.click();
  await expect(featured.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeEnabled();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/browse$/);
  expect(await storageKeys()).toEqual(before);
});

test("overlapping watches keep the heart disabled until the saved state is known", async ({ page, context }) => {
  await signIn(page, "seller");
  const other = await context.newPage();
  await other.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(other)).toHaveAttribute("aria-pressed", "false");
  let releaseWrite!: () => void;
  const delayed = new Promise<void>((resolve) => { releaseWrite = resolve; });
  let releaseReads!: () => void;
  const held = new Promise<void>((resolve) => { releaseReads = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed;
    await route.continue();
  }, { times: 1 });
  const refresh = page.waitForRequest((request) => new URL(request.url()).searchParams.has("_rsc"));
  await page.route((url) => url.searchParams.has("_rsc") || url.pathname === "/api/account/watchlist", async (route) => {
    await held;
    await route.continue();
  });

  try {
    await heart(page).click();
    await heart(other).click();
    await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
    await refresh;
    const confirmed = page.waitForResponse((response) =>
      response.url().includes("/api/account/watchlist/") && response.request().method() === "PUT");
    const reconciling = page.waitForRequest("**/api/account/watchlist", { timeout: 5_000 });
    releaseWrite();
    expect((await confirmed).ok()).toBe(true);
    await reconciling;
    await expect(heart(page)).toBeDisabled();
    releaseReads();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(heart(page)).toBeEnabled();

    const reversed = page.waitForResponse((response) =>
      response.url().includes("/api/account/watchlist/") && response.request().method() === "DELETE");
    await heart(page).click();
    expect((await reversed).ok()).toBe(true);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  } finally {
    releaseWrite();
    releaseReads();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const remove = other.getByRole("button", { name: `Unwatch ${title}`, exact: true });
    await expect(remove.or(other.getByRole("heading", { name: "Empty watchlist" }))).toBeVisible();
    if (await remove.count()) await remove.click();
    await expect(other.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
  }
});

test("detail shows feedback when the card's pending write fails", async ({ page }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const dialog = page.getByRole("dialog", { name: title });
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed;
    await route.fulfill({ status: 503, json: { code: "database_unavailable" } });
  }, { times: 1 });

  try {
    await card.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
    await card.getByRole("link", { name: title }).click();
    await expect(dialog.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeDisabled();
  } finally {
    release();
  }
  await expect(dialog.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(dialog.getByRole("button", { name: `Watch ${title}`, exact: true })).toBeEnabled();
});

test("an idle heart waits for a cross-tab refresh before reversing the saved state", async ({ page, context }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const other = await context.newPage();
  await other.goto("/browse");
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(page)).toBeEnabled();
  await expect(heart(other)).toBeEnabled();

  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const refresh = page.waitForRequest((request) => new URL(request.url()).searchParams.has("_rsc"));
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await held;
    await route.continue();
  });
  try {
    await heart(other).click();
    await refresh;
    await expect(heart(page)).toBeDisabled({ timeout: 2_000 });
    release();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    const removal = page.waitForResponse((response) =>
      response.url().includes("/api/account/watchlist/") && response.request().method() === "DELETE");
    await heart(page).click();
    expect((await removal).ok()).toBe(true);
    await expect(heart(other)).toHaveAttribute("aria-pressed", "false");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await page.goto("/watchlist");
    const saved = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
    const empty = page.getByRole("heading", { name: "Empty watchlist" });
    await expect(saved.or(empty)).toBeVisible();
    if (await saved.count()) await saved.click();
    await expect(empty).toBeVisible();
  }
});

test("card watch feedback sits below the photo at desktop and phone widths", async ({ page }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title }) });
  const alert = card.getByRole("alert");
  await page.route("**/api/account/watchlist/*", (route) => route.fulfill({
    status: 503, json: { code: "database_unavailable" },
  }), { times: 1 });
  await card.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
  await expect(alert).toHaveText("That didn’t go through. Try again.");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const media = await card.locator(".media").boundingBox();
    const feedback = await alert.boundingBox();
    expect(feedback!.y).toBeGreaterThanOrEqual(media!.y + media!.height);
  }
});

test("a watch confirmed after opening Invite refreshes another Browse tab", async ({ page, context }) => {
  await signIn(page, "admin");
  const other = await context.newPage();
  await other.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(other)).toBeEnabled();
  await expect(heart(other)).toHaveAttribute("aria-pressed", "false");

  const delayed = Promise.withResolvers<void>();
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed.promise;
    await route.continue();
  }, { times: 1 });
  const saved = page.waitForResponse((response) =>
    response.url().includes("/api/account/watchlist/") && response.request().method() === "PUT");

  try {
    await heart(page).click();
    await page.getByRole("link", { name: "Invite a user", exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/admin\/invite$/);
    delayed.resolve();
    expect((await saved).ok()).toBe(true);
    await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
  } finally {
    delayed.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await other.reload();
    await expect(heart(other)).toBeEnabled();
    if (await heart(other).getAttribute("aria-pressed") === "true") {
      await heart(other).click();
      await expect(heart(other)).toHaveAttribute("aria-pressed", "false");
    }
  }
});

test("Watchlist focus verification preserves a pending cross-tab refresh", async ({ page, context }) => {
  await signIn(page, "bidder");
  await page.goto("/watchlist");
  const other = await context.newPage();
  const title = "Sample Leica camera";
  await other.goto(`/browse?query=${encodeURIComponent(title)}`);
  const otherHeart = other.getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  const staleHeart = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
  await expect(staleHeart).toBeEnabled();

  const delayed = Promise.withResolvers<void>();
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await delayed.promise;
    await route.continue();
  });

  try {
    await otherHeart.click();
    await expect(staleHeart).toBeDisabled();
    const session = page.waitForResponse("**/api/account");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    expect((await session).ok()).toBe(true);
    await expect(staleHeart).toBeVisible();
    await expect(staleHeart).toBeDisabled();
    delayed.resolve();
    await expect(staleHeart).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Unwatch / })).toBeEnabled();
  } finally {
    delayed.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await other.reload();
    await expect(otherHeart).toBeEnabled();
    if (await otherHeart.getAttribute("aria-pressed") === "false") {
      await otherHeart.click();
      await expect(otherHeart).toHaveAttribute("aria-pressed", "true");
    }
  }
});

test("a second featured watch attempt does not erase the first lot’s failure", async ({ page }) => {
  await signIn(page, "seller");
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const title = "1989 Porsche 911 Turbo";
  const first = featured.getByRole("button", { name: `Watch ${title}`, exact: true });
  const delayed = Promise.withResolvers<void>();
  await page.route("**/api/account/watchlist/*", async (route) => {
    await delayed.promise;
    await route.fulfill({ status: 503, json: { code: "database_unavailable" } });
  }, { times: 1 });

  try {
    await first.click();
    await expect(first).toBeDisabled();
    await featured.getByRole("button", { name: "Next featured lot" }).click();
    await featured.getByRole("button", { name: /^Watch / }).click();
    await expect(featured.getByRole("button", { name: /^Unwatch / })).toBeEnabled();
    await featured.getByRole("button", { name: /^Unwatch / }).click();
    await expect(featured.getByRole("button", { name: /^Watch / })).toBeEnabled();

    await featured.getByRole("button", { name: "Previous featured lot" }).click();
    delayed.resolve();
    await expect(first).toBeEnabled();
    await expect(featured.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  } finally {
    delayed.resolve();
  }
});

test("a watch that commits after the feedback deadline still reaches both tabs", async ({ page, context }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const other = await context.newPage();
  await other.goto("/browse");
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(other)).toBeEnabled();

  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/watchlist/*", async (route) => {
    const request = route.request();
    await held;
    const response = await context.request.put(request.url(), { headers: await request.allHeaders() });
    try {
      await route.fulfill({ response });
    } catch (error) {
      if (!request.failure()) throw error;
    }
  }, { times: 1 });

  try {
    await heart(page).click();
    await expect(page.getByRole("region", { name: "Featured auctions" }).getByRole("alert"))
      .toHaveText("That didn’t go through. Try again.", { timeout: 15_000 });
    await expect(heart(page)).toBeDisabled();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
    release();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const remove = other.getByRole("button", { name: `Unwatch ${title}` });
    const empty = other.getByRole("heading", { name: "Empty watchlist" });
    await expect(remove.or(empty)).toBeVisible();
    if (await remove.count()) await remove.click();
    await expect(empty).toBeVisible();
  }
});

test("a stalled cross-tab refresh displays an actionable error", async ({ page, context }) => {
  await signIn(page, "seller");
  const title = "1989 Porsche 911 Turbo";
  const other = await context.newPage();
  await other.goto("/browse");
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(page)).toBeEnabled();

  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await held;
    await route.continue().catch(() => {});
  });

  try {
    await heart(other).click();
    await expect(heart(page)).toBeDisabled();
    await expect(page.locator("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.", { timeout: 15_000 });
    await page.getByRole("button", { name: "Retry watch refresh" }).click();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(heart(page)).toBeEnabled();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const remove = other.getByRole("button", { name: `Unwatch ${title}` });
    const empty = other.getByRole("heading", { name: "Empty watchlist" });
    await expect(remove.or(empty)).toBeVisible();
    if (await remove.count()) await remove.click();
    await expect(empty).toBeVisible();
  }
});

for (const dropResponse of [false, true]) {
  test(`a ${dropResponse ? "lost" : "stalled"} watch response can be retried safely`, async ({ page, context }) => {
    await signIn(page, "seller");
    const title = "1989 Porsche 911 Turbo";
    const other = await context.newPage();
    await other.goto("/browse");
    const featured = page.getByRole("region", { name: "Featured auctions" });
    const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
      .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
    await expect(heart(other)).toBeEnabled();

    const original = Promise.withResolvers<{ url: string; headers: Record<string, string> }>();
    const release = Promise.withResolvers<void>();
    let intercepted = 0;
    await page.route("**/api/account/watchlist/*", async (route) => {
      if (intercepted++ === 0) {
        original.resolve({ url: route.request().url(), headers: await route.request().allHeaders() });
        if (!dropResponse) await release.promise;
      }
      await route.abort().catch(() => {});
    }, { times: dropResponse ? 2 : 1 });

    try {
      await heart(page).click();
      const initial = await original.promise;
      await expect(featured.getByRole("alert")).toHaveText("That didn’t go through. Try again.", { timeout: 15_000 });
      const retry = featured.getByRole("button", { name: "Retry watch status" });
      await expect(retry).toBeEnabled();
      await expect(heart(page)).toBeDisabled();
      await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
      await expect(heart(other)).toHaveAttribute("aria-pressed", "false");
      const resubmitted = page.waitForRequest((request) => request.url() === initial.url && request.method() === "PUT");
      await retry.click();
      const replay = await resubmitted;
      expect(initial.headers["x-watch-operation"]).toBeTruthy();
      expect((await replay.allHeaders())["x-watch-operation"]).toBe(initial.headers["x-watch-operation"]);
      await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
      await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
      await heart(other).click();
      await expect(heart(page)).toHaveAttribute("aria-pressed", "false");

      // The original request can still reach the API after confirmation and reversal.
      expect((await context.request.put(initial.url, { headers: initial.headers })).ok()).toBe(true);
      await other.reload();
      await expect(heart(other)).toHaveAttribute("aria-pressed", "false");
    } finally {
      release.resolve();
      await page.unrouteAll({ behavior: "wait" });
      await other.goto("/watchlist");
      const remove = other.getByRole("button", { name: `Unwatch ${title}` });
      const empty = other.getByRole("heading", { name: "Empty watchlist" });
      await expect(remove.or(empty)).toBeVisible();
      if (await remove.count()) await remove.click();
      await expect(empty).toBeVisible();
    }
  });
}

test("a failed retry cannot discard the original watch confirmation", async ({ page, context }) => {
  await signIn(page, "seller");
  const other = await context.newPage();
  await other.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const heart = (tab: typeof page) => tab.getByRole("region", { name: "Featured auctions" })
    .getByRole("button", { name: new RegExp(`^(Unwatch|Watch) ${title}$`) });
  await expect(heart(other)).toBeEnabled();

  const release = Promise.withResolvers<void>();
  let writes = 0;
  await page.route("**/api/account/watchlist/*", async (route) => {
    if (++writes === 1) {
      await release.promise;
      await route.continue();
      return;
    }
    await route.fulfill({ status: 503, json: { code: "database_unavailable" } });
  });

  try {
    await heart(page).click();
    const retry = page.getByRole("region", { name: "Featured auctions" })
      .getByRole("button", { name: "Retry watch status" });
    await expect(retry).toBeEnabled({ timeout: 15_000 });
    const rejected = page.waitForResponse((response) => response.status() === 503);
    await retry.click();
    await rejected;
    await expect(retry).toBeEnabled();
    release.resolve();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(heart(page)).toBeEnabled();
    await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const remove = other.getByRole("button", { name: `Unwatch ${title}` });
    const empty = other.getByRole("heading", { name: "Empty watchlist" });
    await expect(remove.or(empty)).toBeVisible();
    if (await remove.count()) await remove.click();
    await expect(empty).toBeVisible();
  }
});

test("watch refresh can recover after navigation hides an unresolved write", async ({ page, context }) => {
  test.setTimeout(45_000);
  await signIn(page, "seller");
  const other = await context.newPage();
  await other.goto("/browse");
  const hiddenTitle = "1989 Porsche 911 Turbo";
  const write = Promise.withResolvers<void>();
  await page.route("**/api/account/watchlist/*", async (route) => {
    await write.promise;
    await route.abort().catch(() => {});
  });
  const heldRefresh = Promise.withResolvers<void>();
  try {
    const hidden = page.getByRole("region", { name: "Featured auctions" })
      .getByRole("button", { name: `Watch ${hiddenTitle}`, exact: true });
    await hidden.click();
    await expect(hidden).toBeDisabled();
    for (const tab of [page, other]) {
      await tab.getByRole("link", { name: "Next page" }).click();
      await expect(tab.getByRole("heading", { name: "Live auctions · Page 2" })).toBeVisible();
    }
    await expect(hidden).toHaveCount(0);

    await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
      await heldRefresh.promise;
      await route.abort().catch(() => {});
    }, { times: 1 });
    const remote = other.locator(".catalog-card").first().getByRole("button", { name: /^Watch / });
    const title = (await remote.getAttribute("aria-label"))!.slice("Watch ".length);
    await remote.click();
    await expect(other.getByRole("button", { name: `Unwatch ${title}` })).toBeEnabled();
    const retry = page.getByRole("button", { name: "Retry watch refresh" });
    await expect(retry).toBeEnabled({ timeout: 15_000 });
    await retry.click();
    const refreshed = page.getByRole("button", { name: `Unwatch ${title}` });
    await expect(refreshed).toBeEnabled();
    await expect(refreshed).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Retry watch refresh" })).toHaveCount(0);
    await page.getByRole("link", { name: "Previous page" }).click();
    await expect(hidden).toBeDisabled();
    await expect(page.getByRole("region", { name: "Featured auctions" })
      .getByRole("button", { name: "Retry watch status" })).toBeEnabled();
  } finally {
    write.resolve();
    heldRefresh.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const saved = other.locator("main").getByRole("button", { name: /^Unwatch / });
    const empty = other.getByRole("heading", { name: "Empty watchlist" });
    await expect(saved.first().or(empty)).toBeVisible();
    while (await saved.count()) {
      const count = await saved.count();
      await saved.first().click();
      await expect(saved).toHaveCount(count - 1);
    }
    await expect(empty).toBeVisible();
  }
});

for (const surface of ["Watchlist", "lot dialog"] as const) {
  test(`a stalled refresh can be retried from the ${surface}`, async ({ page, context }) => {
    await signIn(page, "seller");
    const title = "1989 Porsche 911 Turbo";
    const other = await context.newPage();
    await other.goto("/browse");
    const remote = other.getByRole("region", { name: "Featured auctions" })
      .getByRole("button", { name: `Watch ${title}`, exact: true });
    const dialog = page.getByRole("dialog", { name: title });
    const watchlist = page.getByRole("region", { name: "Watchlist" });

    if (surface === "Watchlist") {
      await remote.click();
      await expect(other.getByRole("region", { name: "Featured auctions" })
        .getByRole("button", { name: `Unwatch ${title}`, exact: true })).toBeEnabled();
      await page.goto("/watchlist");
    } else {
      await page.locator(".catalog-card").getByRole("link", { name: title, exact: true }).click();
      await expect(dialog.getByRole("button", { name: `Watch ${title}` })).toBeEnabled();
    }

    const refresh = Promise.withResolvers<void>();
    await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
      await refresh.promise;
      await route.abort().catch(() => {});
    });
    try {
      if (surface === "Watchlist") {
        await watchlist.getByRole("button", { name: `Unwatch ${title}` }).click();
      } else {
        await remote.click();
        await expect(dialog.getByRole("button", { name: `Watch ${title}` })).toBeDisabled();
      }
      const retry = (surface === "Watchlist" ? watchlist : dialog)
        .getByRole("button", { name: "Retry watch refresh" });
      await expect(retry).toBeEnabled({ timeout: 15_000 });
      await retry.click();
      if (surface === "Watchlist") {
        await expect(watchlist.getByRole("heading", { name: "Empty watchlist" })).toBeVisible();
      } else {
        const restored = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
        await expect(restored).toBeEnabled();
        await expect(restored).toHaveAttribute("aria-pressed", "true");
      }
    } finally {
      refresh.resolve();
      await page.unrouteAll({ behavior: "wait" });
      await other.goto("/watchlist");
      const remove = other.getByRole("button", { name: `Unwatch ${title}` });
      const empty = other.getByRole("heading", { name: "Empty watchlist" });
      await expect(remove.or(empty)).toBeVisible();
      if (await remove.count()) await remove.click();
      await expect(empty).toBeVisible();
    }
  });
}

test("refresh reload displays the committed state and preserves the original write intent", async ({ page, context }) => {
  test.setTimeout(45_000);
  await signIn(page, "seller");
  const other = await context.newPage();
  await other.goto("/browse");
  const title = "1989 Porsche 911 Turbo";
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const write = Promise.withResolvers<void>();
  let operation: string | null = null;
  await page.route("**/api/account/watchlist/*", async (route) => {
    const request = route.request();
    operation = await request.headerValue("x-watch-operation");
    expect(operation).toBeTruthy();
    const response = await context.request.put(request.url(), { headers: await request.allHeaders() });
    expect(response.ok()).toBe(true);
    await write.promise;
    await route.abort().catch(() => {});
  }, { times: 1 });

  const refresh = Promise.withResolvers<void>();
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await refresh.promise;
    await route.abort().catch(() => {});
  });
  try {
    await featured.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
    const remote = other.locator(".catalog-card").filter({ hasNot: other.getByRole("link", { name: title, exact: true }) })
      .getByRole("button", { name: /^Watch / }).first();
    await remote.click();
    const retry = page.getByRole("button", { name: "Retry watch refresh" });
    await expect(retry).toBeEnabled({ timeout: 15_000 });
    await retry.click();

    const saved = featured.getByRole("button", { name: `Unwatch ${title}`, exact: true });
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    const replay = page.waitForRequest("**/api/account/watchlist/*");
    await featured.getByRole("button", { name: "Retry watch status" }).click();
    const request = await replay;
    expect(request.method()).toBe("PUT");
    expect(await request.headerValue("x-watch-operation")).toBe(operation);
    await expect(saved).toBeEnabled();
  } finally {
    write.resolve();
    refresh.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await other.goto("/watchlist");
    const saved = other.locator("main").getByRole("button", { name: /^Unwatch / });
    const empty = other.getByRole("heading", { name: "Empty watchlist" });
    await expect(saved.first().or(empty)).toBeVisible();
    while (await saved.count()) {
      const count = await saved.count();
      await saved.first().click();
      await expect(saved).toHaveCount(count - 1);
    }
    await expect(empty).toBeVisible();
  }
});

for (const width of [1280, 390]) {
  test(`the lot detail heart follows the bidding information at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "seller");
    const title = "1989 Porsche 911 Turbo";
    const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await card.getByRole("link", { name: title, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: title });
    const heart = dialog.getByRole("button", { name: new RegExp(`^(Watch|Unwatch) ${title}$`) });
    await expect(heart).toBeVisible();
    expect(await heart.evaluate((button) => {
      const timing = button.closest(".lot-bidding")?.querySelector("dl");
      return timing !== null && timing !== undefined &&
        (timing.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    })).toBe(true);
  });

  test(`Watchlist shows a committed watch with its response stalled at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "seller");
    const title = "1989 Porsche 911 Turbo";
    const featured = page.getByRole("region", { name: "Featured auctions" });
    const write = Promise.withResolvers<void>();
    const committed = Promise.withResolvers<string | null>();
    await page.route("**/api/account/watchlist/*", async (route) => {
      const request = route.request();
      const response = await context.request.put(request.url(), { headers: await request.allHeaders() });
      expect(response.ok()).toBe(true);
      committed.resolve(await request.headerValue("x-watch-operation"));
      await write.promise;
      await route.abort().catch(() => {});
    }, { times: 1 });

    try {
      await featured.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
      const operation = await committed.promise;
      expect(operation).toBeTruthy();

      // Preserve a document marker to verify navigation keeps the in-flight client write.
      await page.locator("html").evaluate((html) => { html.dataset.watchNavigation = "retained"; });
      const menu = page.locator("header details > summary").filter({ hasText: "Menu" });
      if (await menu.isVisible()) await menu.click();
      await page.getByRole("link", { name: "Watchlist", exact: true }).filter({ visible: true }).click();
      await expect(page.getByRole("heading", { name: "Watchlist", exact: true })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-watch-navigation", "retained");

      const card = page.locator(".catalog-card").filter({ has: page.getByRole("link", { name: title, exact: true }) });
      const heart = card.getByRole("button", { name: new RegExp(`^(Watch|Unwatch) ${title}$`) });
      await expect(heart).toBeDisabled();
      await expect(heart).toHaveAttribute("aria-pressed", "true", { timeout: 3_000 });

      const retry = card.getByRole("button", { name: "Retry watch status" });
      await expect(retry).toBeEnabled({ timeout: 15_000 });
      await expect(card.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
      const replay = page.waitForRequest("**/api/account/watchlist/*");
      await retry.click();
      const request = await replay;
      expect(request.method()).toBe("PUT");
      expect(await request.headerValue("x-watch-operation")).toBe(operation);
      await expect(heart).toBeEnabled();
      await expect(heart).toHaveAttribute("aria-pressed", "true");
    } finally {
      write.resolve();
      await page.unrouteAll({ behavior: "wait" });
      await page.goto("/watchlist");
      const remove = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
      const empty = page.getByRole("heading", { name: "Empty watchlist" });
      await expect(remove.or(empty)).toBeVisible();
      if (await remove.count()) await remove.click();
      await expect(empty).toBeVisible();
    }
  });
}

for (const width of [1280, 390]) {
  test(`a delayed unwatch reconciles a newer Watchlist snapshot at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "seller");
    const title = "1989 Porsche 911 Turbo";
    const featured = page.getByRole("region", { name: "Featured auctions" });
    await featured.getByRole("button", { name: `Watch ${title}`, exact: true }).click();
    const unwatch = featured.getByRole("button", { name: `Unwatch ${title}`, exact: true });
    await expect(unwatch).toBeEnabled();

    const committed = Promise.withResolvers<void>();
    const releaseWrite = Promise.withResolvers<void>();
    const releaseReads = Promise.withResolvers<void>();
    await page.route("**/api/account/watchlist/*", async (route) => {
      const request = route.request();
      expect(request.method()).toBe("DELETE");
      const response = await context.request.delete(request.url(), { headers: await request.allHeaders() });
      expect(response.ok()).toBe(true);
      // A device without this page's broadcast channel saves a newer state.
      const rewatch = await context.request.put(request.url(), {
        headers: { ...await request.allHeaders(), "x-watch-operation": crypto.randomUUID() },
      });
      expect(rewatch.ok()).toBe(true);
      committed.resolve();
      await releaseWrite.promise;
      await route.fulfill({ response });
    }, { times: 1 });

    try {
      await unwatch.click();
      await committed.promise;
      const menu = page.locator("header details > summary").filter({ hasText: "Menu" });
      if (await menu.isVisible()) await menu.click();
      await page.getByRole("link", { name: "Watchlist", exact: true }).filter({ visible: true }).click();
      const saved = page.getByRole("region", { name: "Watchlist" })
        .getByRole("button", { name: new RegExp(`^(Watch|Unwatch) ${title}$`) });
      await expect(saved).toBeDisabled();
      await expect(saved).toHaveAttribute("aria-pressed", "true");

      await page.route((url) => url.pathname === "/watchlist" && url.searchParams.has("_rsc"), async (route) => {
        await releaseReads.promise;
        await route.continue();
      });
      await page.route("**/api/account/watchlist", async (route) => {
        await releaseReads.promise;
        await route.continue();
      });
      const read = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.pathname === "/api/account/watchlist" ||
          (url.pathname === "/watchlist" && url.searchParams.has("_rsc"));
      });
      releaseWrite.resolve();
      await read;
      await expect(saved).toBeDisabled();
      await expect(saved).toHaveAttribute("aria-pressed", "true");
      releaseReads.resolve();
      await expect(saved).toBeEnabled();
      await expect(saved).toHaveAttribute("aria-pressed", "true");
    } finally {
      releaseWrite.resolve();
      releaseReads.resolve();
      await page.unrouteAll({ behavior: "wait" });
      await page.goto("/watchlist");
      const remove = page.getByRole("button", { name: `Unwatch ${title}`, exact: true });
      const empty = page.getByRole("heading", { name: "Empty watchlist" });
      await expect(remove.or(empty)).toBeVisible();
      if (await remove.count()) await remove.click();
      await expect(empty).toBeVisible();
    }
  });
}

for (const width of [1280, 390]) {
  test(`Watchlist opens Sell from the marketplace menu at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "bidder");
    await page.goto("/watchlist");
    await expect(page.getByRole("heading", { name: "Watchlist", exact: true })).toBeVisible();
    if (width === 390) await page.getByText("Menu", { exact: true }).click();
    const menu = page.getByRole("navigation", {
      name: width === 390 ? "Mobile marketplace" : "Marketplace", exact: true,
    });
    await expect(menu.getByRole("link", { name: "Watchlist", exact: true })).toHaveAttribute("aria-current", "page");
    for (const name of ["My bids", "Verify a bid", "My listings"]) {
      await expect(menu.getByRole("link", { name, exact: true })).toHaveCount(0);
    }
    const sell = menu.getByRole("link", { name: "Sell", exact: true });
    await expect(sell).toBeVisible();
    await expect(sell).toHaveAttribute("href", "/sell");
    await sell.click();
    await expect(page).toHaveURL(/\/sell$/);
    await expect(page.getByRole("heading", { name: "List an item" })).toBeVisible();
  });
}
