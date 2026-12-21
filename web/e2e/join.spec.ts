import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("an invitee can correct a mismatch and reach the confirmation gate", async ({ page }) => {
  await page.goto("/join?token=lotline-sample-invite");
  await expect(page.getByRole("heading", { name: "Join Lotline" })).toBeVisible();
  await page.getByLabel("Display name").fill("Sample New Member");
  await page.getByLabel("Email", { exact: true }).fill("wrong@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("A sample password");
  await page.getByLabel("Repeat password").fill("A sample password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use the email on your invitation")).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("Sample New Member");
  await expect(page.getByLabel("Repeat password")).toHaveValue("A sample password");
  await page.getByLabel("Email", { exact: true }).fill("demo-invite@lotline.invalid");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  const address = page.getByText("Open the link we sent to demo-invite@lotline.invalid.");
  await expect(address).toBeVisible();
  const auctionLink = page.getByRole("link", { name: "Open Leica M6 Classic" });
  await expect.soft(auctionLink).toHaveAttribute("href", /^\/lots\/[1-9]\d*\?intent=bid$/, { timeout: 2000 });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(address).toBeHidden();
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("link", { name: "Sign in", exact: true }).first()).toBeVisible();
  await expect(address).toBeHidden();
  await page.context().addCookies(cookies);
  await page.goto("/confirm-email");
  await auctionLink.click();
  await expect(page.getByRole("heading", { name: "Confirm your email to bid" })).toBeVisible();
  await page.goto("/sell?lot=invalid");
  await expect(page.getByRole("link", { name: "Back to auction" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse lots" })).toHaveAttribute("href", "/browse");
  await page.goto("/sell");
  await expect(page.getByText("Confirm your email before bidding or selling")).toBeVisible();
  await page.getByRole("link", { name: "View confirmation instructions" }).click();
  await expect(page).toHaveURL(/\/confirm-email$/);
  await page.goto("/browse");
  await page.getByRole("link", { name: "1989 Porsche 911 Turbo", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "1989 Porsche 911 Turbo" });
  await expect(preview.getByRole("button", { name: "Zoom photo" })).toBeVisible();
  await preview.getByRole("link", { name: "Bid on this lot" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email to bid" })).toBeVisible();
  await page.goto("/lots/1000004");
  await expect(page.getByRole("button", { name: "Zoom photo" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Description" })).toBeVisible();
  await page.getByRole("link", { name: "Bid on this lot" }).click();
  const panel = page.getByRole("region", { name: "Confirm your email to bid" });
  await expect(panel.getByRole("heading", { name: "Confirm your email to bid" })).toBeVisible();
  await expect(panel.getByText(/ · \$[\d,.]+$/)).toBeVisible();
  const sellLink = panel.getByRole("link", { name: "Sell an item", exact: true });
  const sellHref = await sellLink.getAttribute("href");
  if (!sellHref) throw new Error("Sell must have a link destination");
  const sellTab = await page.context().newPage();
  try {
    await sellTab.goto(sellHref);
    await expect.soft(sellTab.getByRole("link", { name: "Back to auction" }))
      .toHaveAttribute("href", "/lots/1000004?intent=bid", { timeout: 2000 });
  } finally {
    await sellTab.close();
  }
  await panel.getByRole("link", { name: "Sell an item", exact: true }).click();
  await expect(page).toHaveURL(/\/sell$/);
  const back = page.getByRole("link", { name: "Back to auction" });
  await expect(back).toHaveAttribute("href", "/lots/1000004?intent=bid");
  await page.reload();
  await back.click();
  await expect(page).toHaveURL(/\/lots\/1000004\?intent=bid$/);
  await expect(panel).toBeVisible();
  await page.goto("/sell");
  await expect(page.getByRole("link", { name: "Browse lots" })).toBeVisible();
  await expect(back).toHaveCount(0);
  await page.goto("/lots/1000004");
  await expect(page.getByText("Confirm your email before bidding or selling")).toBeVisible();
  const bidGate = page.getByRole("main");
  await bidGate.getByRole("link", { name: "Sell an item", exact: true }).click();
  await expect(page).toHaveURL(/\/sell$/);
  await expect(page.getByText("Confirm your email before bidding or selling")).toBeVisible();
  await page.goBack();
  await bidGate.getByRole("link", { name: "View confirmation instructions" }).click();
  await expect(page).toHaveURL(/\/confirm-email$/);

  await page.goto("/confirm-email");
  const requestLink = page.getByRole("button", { name: "Request a new link" });
  await requestLink.click();
  await expect(page.getByRole("status")).toHaveText("Check your inbox for your current confirmation link.");
  await expect.soft(requestLink).toBeEnabled({ timeout: 1500 });

  const other = await page.context().newPage();
  await other.goto("/sign-in");
  await other.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await other.getByLabel("Password").fill("Lotline sample account 2026");
  await page.bringToFront();
  await expect(address).toBeVisible();
  let release = () => {};
  let captured = () => {};
  const oldAccountReady = new Promise<void>((resolve) => { captured = resolve; });
  const holdOldAccount = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/account", async (route) => {
    const oldAccount = await page.request.get("/api/account");
    captured();
    await holdOldAccount;
    await route.fulfill({ response: oldAccount });
  }, { times: 1 });
  try {
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await oldAccountReady;
    await other.getByRole("button", { name: "Sign in" }).click();
    await expect(other).toHaveURL(/\/browse$/);
    await expect(page.getByText("Your email is confirmed.")).toBeVisible();
    release();
    await page.unrouteAll({ behavior: "wait" });
    await expect(address).toHaveCount(0);
    await expect(requestLink).toHaveCount(0);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await other.close();
  }

  await page.goto("/join?token=lotline-sample-invite");
  await expect(page.getByText("This invite is unavailable. Ask for a new invite.")).toBeVisible();

  const link = new URL(execFileSync(
    "uv",
    ["run", "--directory", "../api", "--locked", "python", "-m", "app.sample_data.registration"],
    { encoding: "utf8" },
  ).trim());
  const browser = page.context().browser();
  if (!browser) throw new Error("Chromium browser context is required");
  const confirmationUrl = new URL(link.pathname + link.search, page.url()).href;
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(confirmationUrl);
    await page.getByRole("button", { name: "Confirm email" }).click();
    await expect(page).toHaveURL(/\/browse$/);
    await expect(page.getByRole("link", { name: "Account settings" }).first()).toBeVisible();
    const account = await page.request.get("/api/account");
    expect(await account.json()).toMatchObject({
      email: "demo-invite@lotline.invalid",
      email_confirmed: true,
    });
    await page.goto("/lots/1000004");
    await expect(page.getByText("Confirm your email before bidding or selling")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
