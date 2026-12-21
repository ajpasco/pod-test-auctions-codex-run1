import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { sessionCookieName } from "../lib/api";
import { browserTestSettings } from "../lib/env";

test("the selected catalog lot opens over Browse and zoom returns focus in order", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/browse");
  const card = page.locator(".catalog-card").filter({ hasText: "1989 Porsche 911 Turbo" });
  const link = card.getByRole("link");
  const original = await card.getByRole("img").getAttribute("src");
  await link.press("Enter");

  const lot = page.getByRole("dialog", { name: "1989 Porsche 911 Turbo" });
  await expect(lot.getByRole("heading", { name: "1989 Porsche 911 Turbo" })).toBeVisible();
  await expect(lot.getByText("$128,500.00")).toBeVisible();
  await expect(lot.getByRole("img")).toHaveAttribute("src", original!);
  expect(await page.locator(".catalog-card").count()).toBe(24);
  expect((await lot.boundingBox())?.width).toBeLessThanOrEqual(970);
  await expect(lot).toHaveCSS("overflow-y", "auto");

  await lot.getByRole("button", { name: "Next photo" }).click();
  await expect(lot.getByRole("img")).toHaveAttribute("src", "/design/placeholders/porsche-wide.svg");
  const zoom = lot.getByRole("button", { name: "Zoom photo" });
  await zoom.press("Enter");
  const photo = page.getByRole("dialog", { name: "Enlarged lot photo" });
  await expect(photo.getByRole("img")).toHaveAttribute("src", "/design/placeholders/porsche-wide.svg");
  await page.keyboard.press("Escape");
  await expect(zoom).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(lot).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(page).toHaveURL(/\/browse$/);
});

test("direct links distinguish auction states and preserve zoom", async ({ page }) => {
  for (const [id, state, timing] of [
    [1000001, "Sold", "Closed"],
    [1000002, "Cancelled", "Cancelled on"],
    [1000003, "Unsold", "Closed"],
    [1000004, "Live", "Bidding ends"],
    [1000005, "Scheduled", "Bidding opens"],
  ] as const) {
    await page.goto(`/lots/${id}`);
    const details = page.getByRole("region", { name: "Lot details" });
    await expect(details.getByText(new RegExp(`^${state}(?: at page load)?$`))).toBeVisible();
    await expect(details.getByText(timing, { exact: true })).toBeVisible();
    const image = await details.getByRole("img").getAttribute("src");
    await details.getByRole("button", { name: "Zoom photo" }).click();
    const zoom = page.getByRole("dialog", { name: "Enlarged lot photo" });
    await expect(zoom.getByRole("img")).toHaveAttribute("src", image!);
    expect(await zoom.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await zoom.getByRole("button", { name: "Back to lot" }).click();
    await expect(details.getByRole("button", { name: "Zoom photo" })).toBeFocused();
  }
});

test("a missing lot has an unavailable state with a way back", async ({ page }) => {
  await page.goto("/lots/999999999");
  await expect(page.getByRole("heading", { name: "Lot unavailable" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Browse" })).toBeVisible();
});

test("740px stacks the lot and 741px puts the bidding area alongside the photo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 741, height: 650 });
  await page.goto("/browse");
  await page.getByRole("link", { name: "Hasselblad 500C/M", exact: true }).press("Enter");
  const lot = page.getByRole("dialog", { name: "Hasselblad 500C/M" });
  const close = lot.getByRole("button", { name: "Close lot details" });
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "solid");
  await expect(lot).toHaveCSS("animation-name", "none");
  const photo = lot.locator(".lot-photo");
  const bidding = lot.locator(".lot-bidding");
  const description = lot.locator(".lot-description");
  expect((await bidding.boundingBox())!.x).toBeGreaterThan((await photo.boundingBox())!.x);
  await page.setViewportSize({ width: 740, height: 650 });
  const [image, bid, copy] = await Promise.all([photo.boundingBox(), bidding.boundingBox(), description.boundingBox()]);
  expect(image!.x).toBe(bid!.x);
  expect(bid!.y).toBeGreaterThan(image!.y);
  expect(copy!.y).toBeGreaterThan(bid!.y);
  await close.press("Tab");
  const zoom = lot.getByRole("button", { name: "Zoom photo" });
  await expect(zoom).toBeFocused();
  expect((await zoom.boundingBox())?.width).toBeGreaterThanOrEqual(44);
  expect((await zoom.boundingBox())?.height).toBeGreaterThanOrEqual(44);
});

test("phone details and wide photo zoom show navigation and magnify the image", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  await page.getByRole("link", { name: "1989 Porsche 911 Turbo" }).click();

  const lot = page.getByRole("dialog", { name: "1989 Porsche 911 Turbo" });
  await expect(lot.getByRole("link", { name: "Lotline" })).toBeVisible();
  await lot.getByRole("button", { name: "Next photo" }).click();
  const originalWidth = (await lot.getByRole("img").boundingBox())!.width;
  await lot.getByRole("button", { name: "Zoom photo" }).click();

  const zoom = page.getByRole("dialog", { name: "Enlarged lot photo" });
  await expect(zoom.getByRole("link", { name: "Lotline" })).toBeVisible();
  await expect(zoom.getByRole("img")).toHaveAttribute("src", "/design/placeholders/porsche-wide.svg");
  expect((await zoom.getByRole("img").boundingBox())!.width).toBeGreaterThan(originalWidth);
  expect(await zoom.evaluate((dialog) => dialog.scrollWidth)).toBeLessThanOrEqual(390);
});

test("scheduled and cancelled details explain their status", async ({ page }) => {
  await page.goto("/lots/1000005");
  await expect(page.getByText("Bidding opens at the scheduled start.")).toBeVisible();
  await page.goto("/lots/1000002");
  await expect(page.getByText("Sample ownership review", { exact: true })).toBeVisible();
});

for (const [height, title] of [[844, "Leica M6 Classic"], [400, "1989 Porsche 911 Turbo"]] as const) {
  test(`desktop zoom at 1280 × ${height} enlarges the photo and keeps Back to lot visible`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await page.goto("/browse");
    const link = page.getByRole("link", { name: title, exact: true });
    await link.click();
    const lot = page.getByRole("dialog", { name: title });
    const zoom = lot.getByRole("button", { name: "Zoom photo" });
    const paintedWidth = (img: HTMLImageElement) =>
      Math.min(img.clientWidth, img.clientHeight * img.naturalWidth / img.naturalHeight);
    await expect.poll(() => lot.getByRole("img").evaluate(paintedWidth)).toBeGreaterThan(0);
    const originalWidth = await lot.getByRole("img").evaluate(paintedWidth);

    // A pointer click can activate a button without transferring focus to it.
    const close = lot.getByRole("button", { name: "Close lot details" });
    await close.focus();
    await zoom.dispatchEvent("click");
    const photo = page.getByRole("dialog", { name: "Enlarged lot photo" });
    const back = photo.getByRole("button", { name: "Back to lot" });
    await expect(back).toBeFocused();
    await expect(back).toBeInViewport({ ratio: 1 });
    const [dialogBox, buttonBox] = await Promise.all([photo.boundingBox(), back.boundingBox()]);
    expect(buttonBox!.y + buttonBox!.height).toBeLessThan(dialogBox!.y + dialogBox!.height);
    await expect.poll(() => photo.getByRole("img").evaluate(paintedWidth)).toBeGreaterThan(originalWidth);
    await page.keyboard.press("Escape");
    await expect(zoom).toBeFocused();
  });
}

test("a delayed lot link shows progress and restores focus to its activating card", async ({ page }) => {
  await page.goto("/browse");
  const link = page.getByRole("link", { name: "1989 Porsche 911 Turbo" });
  const href = await link.getAttribute("href");
  const { promise: release, resolve } = Promise.withResolvers<void>();
  await page.route(`**${href}?*`, async (route) => {
    await release;
    await route.continue();
  });
  try {
    await link.press("Enter");
    await expect(page.getByText("Loading lot…", { exact: true })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(link).not.toBeFocused();
  } finally {
    resolve();
  }
  await expect(page.getByRole("dialog", { name: "1989 Porsche 911 Turbo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
});

test("lot and account read failures can retry in place", async ({ page, request, context }) => {
  const { port, apiPort } = browserTestSettings();
  // Keep the fault servers on the test ports without sharing the catalog retry's IPv4 listeners.
  const host = "::1";
  const webPort = port + 4;
  const upstreamPort = port + 5;
  const base = `http://[${host}]:${webPort}`;
  let lotAvailable = false;
  let accountAvailable = false;
  const upstream = createServer(async ({ url }, response) => {
    if ((url === "/auctions/1000004" && !lotAvailable) || (url === "/account" && !accountAvailable)) {
      response.writeHead(503, { "Content-Type": "application/json" }).end('{"code":"database_unavailable"}');
      return;
    }
    const result = await request.get(`http://127.0.0.1:${apiPort}${url}`);
    response.writeHead(result.status(), { "Content-Type": "application/json" }).end(await result.text());
  });
  upstream.listen(upstreamPort, host);
  await once(upstream, "listening");
  const web = spawn("env", [
    `API_INTERNAL_URL=http://[${host}]:${upstreamPort}`, process.execPath,
    "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(webPort),
  ], { stdio: "ignore" });
  const exited = once(web, "exit");

  try {
    await expect.poll(async () => request.get(`${base}/healthz`).then((res) => res.ok()).catch(() => false)).toBe(true);
    await context.addCookies([{
      name: `${sessionCookieName}_local_default`, value: "x".repeat(43), domain: `[${host}]`, path: "/", secure: true,
    }]);
    const url = `${base}/lots/1000004`;
    await page.goto(url);
    const message = page.getByText("That didn’t go through. Try again.");
    await expect(message).toBeVisible();
    lotAvailable = true;
    await page.getByRole("button", { name: "Retry lot" }).click();
    await expect(page.getByRole("button", { name: "Zoom photo" })).toBeVisible();
    await expect(message).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Zoom photo" }).click();
    const zoom = page.getByRole("dialog", { name: /enlarged lot photo/i });
    await expect(zoom).toBeVisible();
    await expect(zoom.getByRole("button", { name: "Sign out" })).toHaveCount(0);
    await expect(zoom.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    accountAvailable = true;
    await page.getByRole("button", { name: "Retry account" }).click();
    await expect(page.getByRole("link", { name: "Sign in to bid" })).toBeVisible();
    await expect(message).toHaveCount(0);
    await expect(page).toHaveURL(url);
  } finally {
    web.kill();
    await exited;
    upstream.close();
  }
});
