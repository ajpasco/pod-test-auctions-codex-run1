import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, role: "admin" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${role}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("open Settings and Audit hide private content until the current session is verified", async ({ page, context }) => {
  const other = await context.newPage();
  await signIn(other, "admin");

  for (const { path, privateText, name } of [
    { path: "/settings", privateText: "demo-admin@lotline.invalid", name: "settings" },
    { path: "/admin/audit", privateText: "Sample ownership review", name: "audit" },
  ]) {
    await page.bringToFront();
    await page.goto(path);
    const privateContent = page.getByText(privateText);
    await expect(privateContent).toBeVisible();

    let checking = false;
    let releaseOld!: () => void;
    const oldCheckPending = new Promise<void>((resolve) => { releaseOld = resolve; });
    let oldCheckCaptured = false;
    let oldCheckDelivered = false;
    let holdOldCheck = true;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/account", async (route) => {
      if (holdOldCheck) {
        holdOldCheck = false;
        const response = await page.request.get(route.request().url());
        oldCheckCaptured = response.ok();
        await oldCheckPending;
        await route.fulfill({ response });
        oldCheckDelivered = true;
        return;
      }
      checking = true;
      await pending;
      await route.continue();
    });
    try {
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect.soft.poll(() => oldCheckCaptured, { timeout: 2_000 }).toBe(true);
      await other.bringToFront();
      await signIn(other, "bidder");
      await page.bringToFront();
      await expect.soft.poll(() => checking, {
        message: `${name} checks the current session`,
        timeout: 2_000,
      }).toBe(true);
      const exposed = await privateContent.isVisible();
      if (exposed) {
        await page.screenshot({ path: `../.pod/screenshots/BUG-145/before-${name}.png` });
      }
      if (!exposed) {
        await page.screenshot({ path: `../.pod/screenshots/BUG-145/pending-${name}.png` });
      }
      releaseOld();
      await expect.soft.poll(() => oldCheckDelivered, { timeout: 2_000 }).toBe(true);
      await expect.soft(privateContent, `${name} stays hidden after the old account responds`).toBeHidden();
      expect.soft(exposed, `${name} shows admin content before revalidation`).toBe(false);
    } finally {
      releaseOld();
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
    const denial = path === "/admin/audit"
      ? "You don’t have access to this admin log."
      : "Your signed-in account changed. Reopen settings and try again.";
    await expect(page.getByText(denial, { exact: true })).toBeVisible();
    await expect.soft(privateContent, `${name} denies the bidder access to admin content`).toBeHidden();
    if (path === "/admin/audit") {
      expect((await other.request.get(path)).status()).toBe(404);
    }

    await other.bringToFront();
    await signIn(other, "admin");
    await page.bringToFront();
    await expect(privateContent).toBeVisible();

    await page.route("**/api/account", (route) => route.fulfill({ status: 503 }));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    const feedback = page.getByRole("alert").filter({ hasText: "That didn’t go through. Try again." });
    await expect(feedback).toHaveText("That didn’t go through. Try again.");
    await expect(privateContent).toBeHidden();
    await page.unrouteAll({ behavior: "wait" });
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(privateContent).toBeVisible();
  }
});

test("Settings and Audit stay private when the account switches before hydration", async ({ page, context }) => {
  const other = await context.newPage();
  for (const { path, name, privateText, denial } of [
    {
      path: "/settings", name: "settings", privateText: "demo-admin@lotline.invalid",
      denial: "Your signed-in account changed. Reopen settings and try again.",
    },
    {
      path: "/admin/audit", name: "audit", privateText: "Sample ownership review",
      denial: "You don’t have access to this admin log.",
    },
  ]) {
    await signIn(other, "admin");
    let releaseScripts!: () => void;
    const scriptsPending = new Promise<void>((resolve) => { releaseScripts = resolve; });
    await page.route("**/_next/static/**/*.js", async (route) => {
      await scriptsPending;
      await route.continue();
    });

    const privateContent = page.getByText(privateText);
    try {
      await page.goto(path, { waitUntil: "commit" });
      await expect(page.getByText("Checking your session…")).toBeVisible();
      await expect(privateContent).toBeHidden();
      if (name === "settings") {
        await expect(page.getByRole("form", { name: "Email preferences" })).toBeVisible();
        await expect(page.getByRole("checkbox")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Save preferences" })).toHaveCount(0);
      }
      await signIn(other, "bidder");
      await page.bringToFront();
      await expect(privateContent).toBeHidden();
      await page.screenshot({
        path: `../.pod/screenshots/BUG-145/after-hydration-blocked-${name}.png`,
        timeout: 5_000,
      });
    } finally {
      releaseScripts();
      await page.unrouteAll({ behavior: "wait" });
    }
    await expect(page.getByText(denial, { exact: true })).toBeVisible();
    await expect(privateContent).toBeHidden();
  }
});
