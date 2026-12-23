import { execFileSync } from "node:child_process";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";

test("an invitee can correct a mismatch and reach the confirmation gate", async ({ page }) => {
  await page.goto("/join?token=lotline-sample-invite");
  await expect(page.getByRole("heading", { name: "Join Lotline" })).toBeVisible();
  for (const hint of ["2–30 letters, numbers or spaces.", "Use an email address up to 254 characters.", "12–128 characters."]) {
    const hints = page.getByText(hint, { exact: true });
    await expect(hints.first()).toBeVisible();
    for (const fieldHint of await hints.all()) {
      await expect.soft(fieldHint).toHaveCSS("font-weight", "650", { timeout: 1500 });
    }
  }
  await page.getByLabel("Display name").fill("Sample New Member");
  await page.getByLabel("Email", { exact: true }).fill("wrong@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("A sample password");
  await page.getByLabel("Repeat password").fill("A sample password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use the email on your invitation")).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("Sample New Member");
  await expect(page.getByLabel("Repeat password")).toHaveValue("A sample password");
  const initialViewport = page.viewportSize();
  await page.getByLabel("Display name").fill("Sample Admin");
  await page.getByLabel("Email", { exact: true }).fill("demo-invite@lotline.invalid");
  await page.getByLabel("Repeat password").fill("Different password");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.soft(page.getByText("This display name is taken")).toBeVisible({ timeout: 2000 });
  await expect(page.getByText("Passwords must match")).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("Sample Admin");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("demo-invite@lotline.invalid");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("A sample password");
  await expect(page.getByLabel("Repeat password")).toHaveValue("Different password");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    for (const name of ["Display name", "Email"]) {
      await expect.soft(page.getByLabel(name, { exact: true })).toHaveCSS("font-weight", "650", { timeout: 1500 });
    }
  }
  if (initialViewport) await page.setViewportSize(initialViewport);
  await page.getByLabel("Display name").fill("Sample New Member");
  await page.getByLabel("Repeat password").fill("A sample password");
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

  const accountTab = await page.context().newPage();
  try {
    for (const path of ["/settings", "/watchlist"]) {
      await accountTab.goto(path);
      expect(new URL(accountTab.url()).pathname).toBe(path);
      const menu = accountTab.getByRole("navigation", { name: "Marketplace", exact: true });
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("link", { name: "Sell", exact: true })).toHaveCount(0);
      await accountTab.setViewportSize({ width: 390, height: 900 });
      await accountTab.getByText("Menu", { exact: true }).click();
      const mobileMenu = accountTab.getByRole("navigation", { name: "Mobile marketplace", exact: true });
      await expect(mobileMenu).toBeVisible();
      await expect(mobileMenu.getByRole("link", { name: "Sell", exact: true })).toHaveCount(0);
      await accountTab.setViewportSize({ width: 1280, height: 900 });
    }
  } finally {
    await accountTab.close();
  }
  await page.goto("/confirm-email");
  const offeredAuction = await auctionLink.getAttribute("href");
  if (!offeredAuction) throw new Error("The offered auction must have a link destination");
  const instructionsSell = page.getByRole("link", { name: "Sell an item", exact: true });
  await instructionsSell.click();
  await expect(page.getByRole("heading", { name: "Confirm your email to sell" })).toBeVisible();
  const instructionsBack = page.getByRole("link", { name: "Back to auction" });
  await expect.soft(instructionsBack).toHaveAttribute("href", offeredAuction, { timeout: 2000 });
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
  await expect.soft(requestLink).toHaveAccessibleDescription(
    "We’ll send a replacement only after your current link expires.",
  );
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
    const header = page.locator("header");
    const profile = header.getByRole("link", { name: "Account settings" });
    const menu = header.getByText("Menu", { exact: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect.soft(profile).toHaveText("SN", { timeout: 1500 });
    await expect(menu).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(profile).toBeVisible();
    await expect.soft(menu).toBeVisible({ timeout: 1500 });
    if (await menu.isVisible()) {
      await menu.click();
      await expect(header.getByRole("navigation", { name: "Mobile marketplace" })
        .getByRole("link", { name: "Browse", exact: true })).toBeVisible();
    }
    await expect(header.getByRole("button", { name: "Sign out" })).toHaveCount(0);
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

test("confirmation instructions recover from a failed catalog read", async ({ page, request }) => {
  // The session isolation and error logging servers use these ports on IPv4.
  const host = "::1";
  const webPort = browserTestSettings().port + 2;
  const apiPort = webPort + 1;
  const base = `http://[${host}]:${webPort}`;
  let available = false;
  let useLongTitle = false;
  const longTitle = "W".repeat(80);
  const unconfirmedAccount = {
    id: 123, email: "invitee@lotline.invalid", display_name: "Sample Invitee",
    email_confirmed: false, is_admin: false, suspended: false,
  };
  const api = createServer(({ url }, response) => {
    if (url === "/account") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(unconfirmedAccount));
      return;
    }
    if (url === "/auctions/123") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        title: longTitle, status: "live", price_cents: 287500,
        observed_at: "2026-12-22T00:00:00Z", effective_end_at: "2026-12-23T00:00:00Z",
      }));
      return;
    }
    if (url !== "/listings?page=1" || !available) {
      response.writeHead(503, { "Content-Type": "application/json" }).end('{"code":"database_unavailable"}');
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
      items: [{
        auction_id: 123,
        title: "Leica M6 Classic",
        ...(useLongTitle ? { title: longTitle } : {}),
        price_cents: 287500,
        bid_count: 12,
        effective_end_at: "2026-12-23T00:00:00Z",
      }],
      featured: [],
      page: 1,
      has_more: false,
    }));
  });
  api.listen(apiPort, host);
  await once(api, "listening");
  const web = spawn("env", [
    `API_INTERNAL_URL=http://[${host}]:${apiPort}`, process.execPath,
    "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(webPort),
  ], { stdio: "ignore" });
  const exited = once(web, "exit");
  try {
    await expect.poll(async () => request.get(`${base}/healthz`).then((result) => result.ok()).catch(() => false)).toBe(true);
    await page.route("**/api/account", (route) => route.fulfill({
      json: { id: 123, email: "invitee@lotline.invalid", display_name: "Sample Invitee", email_confirmed: false, is_admin: false, suspended: false },
    }));
    await page.goto(`${base}/confirm-email`);
    await expect(page.getByText("Open the link we sent to invitee@lotline.invalid.")).toBeVisible();
    const error = page.getByRole("alert").filter({ hasText: "That didn’t go through. Try again." });
    await expect(error).toBeVisible({ timeout: 2000 });
    await expect(page.getByRole("link", { name: "Sell an item" })).toHaveAttribute("href", "/sell");
    available = true;
    await page.getByRole("button", { name: "Retry auctions" }).click();
    await expect(error).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open Leica M6 Classic" })).toHaveAttribute("href", "/lots/123?intent=bid");
    await expect(page.getByText("Open the link we sent to invitee@lotline.invalid.")).toBeVisible();
    await expect(page).toHaveURL(`${base}/confirm-email`);

    useLongTitle = true;
    await page.context().addCookies([{
      name: "__Host-lotline_session_local_default", value: "a".repeat(43), url: base.replace("http:", "https:"),
    }]);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${base}/confirm-email`);
      const openLot = page.getByRole("link", { name: `Open ${longTitle}` });
      await expect(openLot).toBeVisible();
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

      await openLot.click();
      const gate = page.getByRole("region", { name: "Confirm your email to bid" });
      const title = gate.getByText(longTitle, { exact: false });
      await expect(title).toBeVisible();
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  } finally {
    web.kill();
    await exited;
    api.close();
  }
});
