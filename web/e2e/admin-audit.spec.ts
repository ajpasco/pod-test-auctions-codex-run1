import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, role: "admin" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${role}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("admin can review completed actions and their context at both widths", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  await page.getByRole("link", { name: "Admin log" }).click();
  await expect(page.getByRole("heading", { name: "Admin log" })).toBeVisible();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const action of [
      "Invite sent", "Listing removed", "Account suspended", "Account restored", "Rating removed",
    ]) {
      const entry = page.locator("ul.rows > li").filter({ hasText: action }).first();
      await expect(entry).toBeVisible();
      await expect(entry).toContainText("Sample Admin");
      await expect(entry.locator("time")).toHaveAttribute("datetime", /T/);
    }
    await expect(page.getByText("Sample ownership review")).toBeVisible();
    expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the audit page is private to admins", async ({ page }) => {
  expect((await page.goto("/admin/audit"))?.status()).toBe(404);
  await signIn(page, "bidder");
  expect((await page.goto("/admin/audit"))?.status()).toBe(404);
  await expect(page.getByText("Sample ownership review")).toHaveCount(0);
});
