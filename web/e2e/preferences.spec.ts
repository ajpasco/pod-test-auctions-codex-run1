import { expect, test, type Page } from "@playwright/test";

async function startSaveBeforeSessionChange(page: Page) {
  let release!: () => void;
  const sessionChanged = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/settings", async (route) => {
    const request = route.request();
    await sessionChanged;
    // Deliver the pending write with the browser context's current session cookie.
    const response = await page.request.patch(request.url(), {
      headers: {
        Origin: new URL(request.url()).origin,
        "Content-Type": "application/json",
        "X-CSRF-Protection": request.headers()["x-csrf-protection"],
        "X-Settings-Account": request.headers()["x-settings-account"],
      },
      data: request.postData()!,
    });
    await route.fulfill({ response });
  }, { times: 1 });
  const isSave = (request: { url(): string; method(): string }) =>
    request.url().endsWith("/api/account/settings") && request.method() === "PATCH";
  const submitted = page.waitForRequest(isSave);
  const response = page.waitForResponse((result) => isSave(result.request()));
  await page.getByRole("button", { name: "Save preferences" }).click();
  await submitted;
  return { release, response };
}

test("settings keeps a failed draft, confirms a retry and reloads the saved choices", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.getByRole("link", { name: "Account settings" }).click();
  await expect(page.getByRole("heading", { name: "Account settings" })).toBeVisible();
  await expect(page.getByText("Sample Seller · demo-seller@lotline.invalid")).toBeVisible();
  await expect(page.getByText("Won, sold, listing removed, unpaid-order and account access messages stay on.")).toBeVisible();
  const outbid = page.getByRole("checkbox", { name: "Outbid" });
  const initial = await outbid.isChecked();
  await outbid.setChecked(!initial);
  const save = page.getByRole("button", { name: "Save preferences" });
  await page.route("**/api/account/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.fulfill({ status: 503, json: { code: "unexpected_error" } });
    } else {
      await route.continue();
    }
  }, { times: 1 });
  await save.click();
  await expect(page.getByRole("form", { name: "Email preferences" }).getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(outbid).toBeChecked({ checked: !initial });
  await save.click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await page.reload();
  await expect(outbid).toBeChecked({ checked: !initial });
  await outbid.setChecked(initial);
  await save.click();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  expect((await page.request.get("/api/account/settings")).status()).toBe(401);
});

test("an open settings form cannot save into an account signed in from another tab", async ({ page, context }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto("/settings");

  const outbid = page.getByRole("checkbox", { name: "Outbid" });
  const initial = await outbid.isChecked();
  await outbid.setChecked(!initial);
  const save = await startSaveBeforeSessionChange(page);
  const other = await context.newPage();
  await other.goto("/settings");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/browse$/);
  await other.goto("/sign-in");
  await other.getByLabel("Email").fill("demo-admin@lotline.invalid");
  await other.getByLabel("Password").fill("Lotline sample account 2026");
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other).toHaveURL(/\/browse$/);
  const saved = await other.request.get("/api/account/settings");
  await expect(saved).toBeOK();
  const before = await saved.json();

  await expect(outbid).toBeHidden();
  save.release();
  expect((await save.response).status()).toBe(409);
  const form = page.getByRole("form", { name: "Email preferences" });
  await expect(form.getByRole("alert")).toHaveText("Your signed-in account changed. Reopen settings and try again.");
  await expect(page.getByText(/demo-bidder@lotline\.invalid/)).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  expect(await (await other.request.get("/api/account/settings")).json()).toEqual(before);

  await other.goto("/settings");
  await expect(other.getByText(/demo-admin@lotline\.invalid/)).toBeVisible();
  await expect(other.getByRole("checkbox", { name: "Outbid" })).toBeChecked({ checked: before.outbid });

  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/browse$/);
  const opened = page.waitForEvent("popup");
  await form.getByRole("link", { name: "Sign in again (opens in a new tab)", exact: true }).click();
  const signInTab = await opened;
  await signInTab.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await signInTab.getByLabel("Password").fill("Lotline sample account 2026");
  await signInTab.getByRole("button", { name: "Sign in" }).click();
  await expect(signInTab).toHaveURL(/\/browse$/);
  await signInTab.close();

  await expect(outbid).toBeChecked({ checked: !initial });
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await expect(page.getByText(/demo-bidder@lotline\.invalid/)).toBeVisible();
  await expect(outbid).toBeChecked({ checked: !initial });

  await outbid.setChecked(initial);
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
});

test("the private settings proxy returns the account header required for a save", async ({ page, baseURL }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);

  const loaded = await page.request.get("/api/account/settings");
  await expect(loaded).toBeOK();
  expect(loaded.headers()["cache-control"]).toBe("no-store");
  const account = loaded.headers()["x-settings-account"];
  expect(account).toBeTruthy();
  const choices = await loaded.json();
  const saved = await page.request.patch("/api/account/settings", {
    headers: { Origin: baseURL!, "X-CSRF-Protection": "1", "X-Settings-Account": account },
    data: choices,
  });
  await expect(saved).toBeOK();
  expect(await saved.json()).toEqual(choices);
});

test("native form submission keeps private choices out of the URL", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);

  await page.goto("/settings");
  await page.getByRole("checkbox", { name: "Outbid" }).check();
  const submitted = page.waitForRequest((request) => request.isNavigationRequest());
  const form = page.getByRole("form", { name: "Email preferences" });
  // Native submission bypasses the hydrated React submit handler.
  await form.evaluate((element: HTMLFormElement) => element.submit());
  const request = await submitted;
  expect(new URL(request.url()).search).toBe("");
  expect(request.postData()).toBeNull();
});

test("signing back into an expired session preserves the open draft", async ({ page, context }) => {
  const signIn = async (tab: typeof page) => {
    await tab.getByLabel("Email").fill("demo-bidder@lotline.invalid");
    await tab.getByLabel("Password").fill("Lotline sample account 2026");
    await tab.getByRole("button", { name: "Sign in" }).click();
    await expect(tab).toHaveURL(/\/browse$/);
  };

  await page.goto("/sign-in");
  await signIn(page);
  await page.goto("/settings");
  const lost = page.getByRole("checkbox", { name: "Lost", exact: true });
  const initial = await lost.isChecked();
  await lost.setChecked(!initial);
  const pendingSave = await startSaveBeforeSessionChange(page);
  const other = await context.newPage();
  await other.goto("/settings");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/browse$/);

  const save = page.getByRole("button", { name: "Save preferences" });
  await expect(lost).toBeHidden();
  pendingSave.release();
  expect((await pendingSave.response).status()).toBe(401);
  const form = page.getByRole("form", { name: "Email preferences" });
  await expect(form.getByRole("alert")).toContainText("Your session expired.");
  await expect(lost).toBeHidden();
  await expect(page.getByText(/demo-bidder@lotline\.invalid/)).toBeHidden();

  const opened = page.waitForEvent("popup");
  await form.getByRole("link", { name: "Sign in again (opens in a new tab)", exact: true }).click();
  const signInTab = await opened;
  await signIn(signInTab);
  await signInTab.close();
  await expect(lost).toBeChecked({ checked: !initial });
  await save.click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await expect(lost).toBeChecked({ checked: !initial });
  await lost.setChecked(initial);
  await save.click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
});

for (const nextAccount of ["signed out", "demo-admin@lotline.invalid"]) {
  test(`Back to settings checks the session after switching to ${nextAccount}`, async ({ page, context }) => {
    const signIn = async (tab: typeof page, email: string) => {
      await tab.goto("/sign-in");
      await tab.getByLabel("Email").fill(email);
      await tab.getByLabel("Password").fill("Lotline sample account 2026");
      await tab.getByRole("button", { name: "Sign in" }).click();
      await expect(tab).toHaveURL(/\/browse$/);
    };

    const previousAccount = "demo-bidder@lotline.invalid";
    await signIn(page, previousAccount);
    await page.getByRole("link", { name: "Account settings" }).click();
    await expect(page.getByText(previousAccount, { exact: false })).toBeVisible();
    await page.getByRole("link", { name: "Lotline" }).click();
    await expect(page).toHaveURL(/\/browse$/);

    const other = await context.newPage();
    await other.goto("/settings");
    await other.getByRole("button", { name: "Sign out" }).click();
    await expect(other).toHaveURL(/\/browse$/);
    if (nextAccount !== "signed out") await signIn(other, nextAccount);

    await page.bringToFront();
    await page.goBack();
    if (nextAccount === "signed out") {
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    } else {
      await expect(page).toHaveURL(/\/settings$/);
      await expect(page.getByText(nextAccount, { exact: false })).toBeVisible();
    }
    await expect(page.getByText(previousAccount, { exact: false })).toHaveCount(0);
  });
}

test("settings keeps an unsaved choice when a save times out", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto("/settings");

  const outbid = page.getByRole("checkbox", { name: "Outbid" });
  const draft = !(await outbid.isChecked());
  await outbid.setChecked(draft);
  let release!: () => void;
  const stalled = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account/settings", async (route) => {
    await stalled;
    await route.abort();
  }, { times: 1 });
  try {
    const save = page.getByRole("button", { name: "Save preferences" });
    await save.click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    const form = page.getByRole("form", { name: "Email preferences" });
    await expect(form.getByRole("alert")).toHaveText("That didn’t go through. Try again.", { timeout: 15_000 });
    await expect(outbid).toBeChecked({ checked: draft });
    await expect(save).toBeEnabled();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("settings hides private content before a cached document is restored and reloaded", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto("/settings");

  await page.getByRole("button", { name: "Save preferences" }).click();
  const confirmation = page.getByRole("heading", { name: "Preferences saved" });
  await expect(confirmation).toBeVisible();
  // Chromium launch defaults disable the actual back-forward cache in this suite.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(confirmation).toBeHidden();
  const reload = page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/settings");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await reload;
  await expect(page.getByRole("form", { name: "Email preferences" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save preferences" })).toBeVisible();
});

for (const width of [1280, 390]) {
  test(`settings and its confirmation show the marketplace menu at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
    await page.getByLabel("Password").fill("Lotline sample account 2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/browse$/);
    await page.goto("/settings");
    if (width === 390) await page.getByText("Menu", { exact: true }).click();
    const menu = page.getByRole("navigation", { name: width === 390 ? "Mobile marketplace" : "Marketplace", exact: true });
    const checkMenu = async () => {
      for (const name of ["Browse", "Watchlist", "Settings"]) {
        await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
      }
      const sell = menu.getByRole("link", { name: "Sell", exact: true });
      await expect(sell).toBeVisible();
      await expect(sell).toHaveAttribute("href", "/sell");
      for (const name of ["My bids", "Verify a bid", "My listings"]) {
        await expect(menu.getByRole("link", { name, exact: true })).toHaveCount(0);
      }
      await expect(menu.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
    };
    await checkMenu();
    if (width === 390) await page.getByText("Menu", { exact: true }).click();
    const save = page.getByRole("button", { name: "Save preferences" });
    const signOut = page.getByRole("button", { name: "Sign out" });
    const saveBox = await save.boundingBox();
    const signOutBox = await signOut.boundingBox();
    expect(signOutBox!.y - saveBox!.y - saveBox!.height).toBeCloseTo(8);
    await save.click();
    await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
    if (width === 390) await page.getByText("Menu", { exact: true }).click();
    await checkMenu();
    await menu.getByRole("link", { name: "Sell", exact: true }).click();
    await expect(page).toHaveURL(/\/sell$/);
    await expect(page.getByRole("heading", { name: "List an item" })).toBeVisible();
  });
}
