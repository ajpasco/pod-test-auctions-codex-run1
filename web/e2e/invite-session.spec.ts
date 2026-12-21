import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, role: "admin" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${role}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("invitation history and drafts require the current administrator", async ({ page, context }) => {
  const screenshots = "../.pod/screenshots/BUG-146";
  const accessAlert = page.getByRole("main").getByRole("alert");
  await signIn(page, "admin");

  let releaseScripts!: () => void;
  const scriptsPending = new Promise<void>((resolve) => { releaseScripts = resolve; });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await scriptsPending;
    await route.continue();
  });
  try {
    await page.goto("/admin/invite", { waitUntil: "commit" });
    await expect.soft(page.getByRole("status")).toHaveText("Checking your session…", { timeout: 2_000 });
    await expect.soft(page.getByLabel("Email")).toHaveCount(0, { timeout: 2_000 });
  } finally {
    releaseScripts();
    await page.unrouteAll({ behavior: "wait" });
  }

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/admin/invite");
    await expect(page.getByRole("heading", { name: "Invite a user" })).toBeVisible();
    await page.screenshot({ path: `${screenshots}/authorized-${width}.png` });
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  const emailInput = page.getByLabel("Email");
  await emailInput.focus();
  const focusCheck = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/account");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await focusCheck;
  await expect.soft(emailInput).toBeFocused();

  const recipient = `private-invite-${crypto.randomUUID()}@example.com`;
  await page.getByLabel("Email").fill(recipient);
  await page.getByRole("button", { name: "Send invitation" }).click();
  const confirmation = page.getByText(recipient, { exact: false });
  await expect(confirmation).toBeVisible();

  // Playwright disables the back-forward cache by default. Exercise the persisted
  // lifecycle separately so a network-only Back cannot mask a visible snapshot.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  const exposed = await confirmation.isVisible();
  if (exposed) await page.screenshot({ path: `${screenshots}/before-cached-confirmation.png` });
  expect.soft(exposed, "confirmation is hidden before the document freezes").toBe(false);
  const restoredDocument = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
    timeout: 5_000,
  });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await restoredDocument;
  await expect(page.getByLabel("Email")).toHaveValue("");

  await page.getByLabel("Email").fill(recipient);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await page.getByRole("link", { name: "View admin log" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: recipient }).first()).toBeVisible();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/invite$/);
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await page.screenshot({ path: `${screenshots}/signed-out-back.png` });

  const other = await context.newPage();
  await signIn(other, "admin");
  await page.goto("/admin/invite");
  await page.getByLabel("Email").fill("private-draft@example.com");
  let finishCheck!: () => void;
  const pending = new Promise<void>((resolve) => { finishCheck = resolve; });
  await page.route("**/api/account", async (route) => {
    await pending;
    await route.fulfill({ status: 503 });
  });
  try {
    await other.bringToFront();
    await signIn(other, "bidder");
    await page.bringToFront();
    await expect.soft(page.getByRole("status")).toHaveText("Checking your session…", { timeout: 2_000 });
    await expect.soft(page.getByLabel("Email")).toHaveCount(0, { timeout: 2_000 });
    await page.screenshot({ path: `${screenshots}/pending-account-check.png` });
    finishCheck();
    await expect.soft(accessAlert).toHaveText("That didn’t go through. Try again.", { timeout: 2_000 });
    await expect.soft(page.getByLabel("Email")).toHaveCount(0, { timeout: 2_000 });
  } finally {
    finishCheck();
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.getByRole("button", { name: "Retry", exact: true }).click({ timeout: 2_000 });
  await expect(accessAlert).toHaveText("You don’t have access to this invitation page.");
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await page.screenshot({ path: `${screenshots}/account-denied.png` });
});
