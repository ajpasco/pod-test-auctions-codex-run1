import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";
import { formatDate } from "../lib/format";

test.use({ timezoneId: "America/Los_Angeles" });

test("catalog cards and manual featured slides use the selected lot's own data", async ({ page }) => {
  await page.goto("/browse");
  const cards = page.locator(".catalog-card");
  await expect(cards).toHaveCount(24);
  const rolex = cards.filter({ hasText: "Rolex Submariner 5513" });
  await expect(rolex.getByRole("img")).toHaveAttribute("src", "/design/placeholders/rolex.svg");
  await expect(rolex.getByText("$5,100.00")).toBeVisible();
  await expect(rolex.getByText("22 bids")).toBeVisible();

  const featured = page.getByRole("region", { name: "Featured auctions" });
  await expect(featured.getByRole("heading")).toHaveText("1989 Porsche 911 Turbo");
  await expect(featured.getByRole("img")).toHaveAttribute("src", "/design/placeholders/porsche-wide.svg");
  await expect(featured.getByText("$128,500.00")).toBeVisible();
  await featured.getByRole("button", { name: "Next featured lot" }).click();
  await expect(featured.getByRole("heading")).toHaveText("Rolex Submariner 5513");
  await expect(featured.getByRole("img")).toHaveAttribute("src", "/design/placeholders/rolex-wide.svg");
  await expect(featured.getByText("$5,100.00")).toBeVisible();
  await expect(featured.locator("time")).toHaveAttribute("datetime", (await rolex.locator("time").getAttribute("datetime"))!);
  await featured.getByRole("button", { name: "Previous featured lot" }).press("Enter");
  await expect(featured.getByRole("heading")).toHaveText("1989 Porsche 911 Turbo");
  for (const photo of await page.getByRole("img").all()) {
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
});

test("a featured slide clears the old photo while its own photo loads", async ({ page }) => {
  const { promise: releasePhoto, resolve: allowPhoto } = Promise.withResolvers<void>();
  await page.route("**/rolex-wide.svg", async (route) => {
    await releasePhoto;
    await route.continue();
  });
  await page.goto("/browse");
  const featured = page.getByRole("region", { name: "Featured auctions" });
  const photo = featured.getByRole("img");
  const currentSrc = () => photo.evaluate((image: HTMLImageElement) => image.currentSrc);
  await expect.poll(currentSrc).toMatch(/porsche-wide\.svg$/);
  const previousPhoto = await photo.elementHandle();
  try {
    const requested = page.waitForRequest("**/rolex-wide.svg");
    await featured.getByRole("button", { name: "Next featured lot" }).click();
    await requested;
    await expect(featured.getByRole("heading")).toHaveText("Rolex Submariner 5513");
    expect(await previousPhoto.evaluate((image) => image.isConnected)).toBe(false);
    await expect(photo).toHaveJSProperty("naturalWidth", 0);
    expect(await currentSrc()).not.toMatch(/porsche-wide\.svg$/);
  } finally {
    allowPhoto();
  }
  await expect.poll(currentSrc).toMatch(/rolex-wide\.svg$/);
});

test("pagination and the responsive catalog keep lots accessible", async ({ page }) => {
  await page.goto("/browse");
  const cards = page.locator(".catalog-card");
  const links = cards.getByRole("link");
  await expect(cards).toHaveCount(24);
  const first = await links.evaluateAll((elements) => elements.map((element) => element.getAttribute("href")));
  for (const [width, columns] of [[961, 4], [741, 3], [740, 2], [671, 2], [670, 2], [390, 2]]) {
    await page.setViewportSize({ width, height: 844 });
    const tracks = await page.locator(".grid").evaluate((grid) => getComputedStyle(grid).gridTemplateColumns);
    expect(tracks.split(" ")).toHaveLength(columns);
    await expect(page.locator(".feature-art")).toHaveCSS("position", width <= 670 ? "relative" : "absolute");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const pagination = page.getByRole("navigation", { name: "Catalog pages" });
  await pagination.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByRole("heading", { name: "Live auctions · Page 2" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Featured auctions" })).toHaveCount(0);
  const second = await links.evaluateAll((elements) => elements.map((element) => element.getAttribute("href")));
  expect(second.length).toBeGreaterThan(0);
  expect(second.filter((href) => first.includes(href))).toEqual([]);
  await pagination.getByRole("link", { name: "Previous page" }).click();
  await expect(cards).toHaveCount(24);
});

test("a failed catalog read displays a retry that recovers the same page", async ({ page, request }) => {
  const origin = "127.0.0.1";
  const webPort = browserTestSettings().port + 4;
  const apiPort = webPort + 1;
  const publishedPhoto = "/api/listing-photos/ae512b8f-47cd-4ba1-85a1-56b8d779cd7f";
  let available = false;
  const reads: string[] = [];
  const api = createServer(({ url }, response) => {
    reads.push(url ?? "");
    response.setHeader("Content-Type", "application/json");
    response.statusCode = available ? 200 : 503;
    const items = [10, 18].map((minutes) => ({
      auction_id: minutes,
      title: minutes === 10 ? "Hasselblad 500C/M" : "Rolex Submariner 5513",
      price_cents: 242_500,
      bid_count: 12,
      effective_end_at: new Date(Date.now() + minutes * 60_000).toISOString(),
    }));
    if (available && url === "/listings?page=1") {
      response.end(JSON.stringify({
        items, featured: [{ ...items[0], photo_url: publishedPhoto }], page: 1, has_more: false,
      }));
      return;
    }
    response.end(JSON.stringify(available ? { items, featured: [], page: 2, has_more: false } : {
      code: "database_unavailable",
    }));
  });
  api.listen(apiPort, origin);
  await once(api, "listening");
  const web = spawn("env", [
    `API_INTERNAL_URL=http://${origin}:${apiPort}`, process.execPath,
    "node_modules/next/dist/bin/next", "start", "--hostname", origin, "--port", String(webPort),
  ], {
    stdio: "ignore",
  });
  const exited = once(web, "exit");
  const base = `http://${origin}:${webPort}`;
  try {
    await expect.poll(async () => request.get(`${base}/healthz`).then((r) => r.ok()).catch(() => false)).toBe(true);
    await page.clock.setFixedTime(Date.now() + 20 * 60_000);
    await page.goto(`${base}/browse?page=2`);
    await expect(page.getByRole("heading", { name: "Auctions unavailable" })).toBeVisible();
    await expect(page.getByText("That didn’t go through. Try again.")).toBeVisible();
    available = true;
    await page.getByRole("button", { name: "Retry Browse" }).click();
    await expect(page.getByRole("heading", { name: "Live auctions · Page 2" })).toBeVisible();
    expect(reads).toEqual(["/listings?page=2", "/listings?page=2"]);

    const cards = page.locator(".catalog-card");
    const urgent = cards.filter({ hasText: "Hasselblad 500C/M" }).locator("time");
    const later = cards.filter({ hasText: "Rolex Submariner 5513" }).locator("time");
    await expect(urgent).toContainText("Ending soon");
    await expect(urgent).toHaveClass(/\bsoon\b/);
    const end = await urgent.getAttribute("datetime");
    expect(end).toBeTruthy();
    await expect(urgent).toHaveAttribute("title", formatDate(end!, "America/Los_Angeles"));
    await expect(later).toContainText(/1[78]m \d+s/);
    await expect(later).not.toHaveClass(/\bsoon\b/);
    const countdown = await urgent.innerText();
    await expect(urgent).not.toHaveText(countdown, { useInnerText: true });

    await page.route(`**${publishedPhoto}*`, (route) => {
      if (!new URL(route.request().url()).search) return route.fulfill({ status: 503 });
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="green"/></svg>',
      });
    });
    for (const width of [1280, 390]) {
      await test.step(`Retry the featured photo at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${base}/browse`);
        const featured = page.getByRole("region", { name: "Featured auctions" });
        const image = featured.getByRole("img", { name: "Hasselblad 500C/M" });
        await expect(featured.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
        await expect(image).toBeHidden();
        await expect(featured.getByRole("link", { name: "View auction" })).toBeVisible();
        const retryPhoto = featured.getByRole("button", { name: "Retry photo" });
        if (width === 390) {
          await page.setViewportSize({ width: 320, height: 844 });
          const [buttonBox, frameBox] = await Promise.all(
            [retryPhoto, featured.locator(".feature-art")].map((part) => part.boundingBox()),
          );
          expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(frameBox!.y + frameBox!.height);
          await page.setViewportSize({ width, height: 844 });
        }
        await retryPhoto.click({ timeout: 3_000 });
        await expect(image).toHaveJSProperty("naturalWidth", 24);
        await expect(featured.getByRole("alert")).toHaveCount(0);
      });
    }
  } finally {
    web.kill();
    await exited;
    api.close();
  }
});

test("a delayed clock response is discarded while Browse obtains a fresh sample", async ({ page }) => {
  const { promise: freshSample, resolve: allowFreshSample } = Promise.withResolvers<void>();
  let reads = 0;
  await page.route("**/browse/clock", async (route) => {
    if (++reads === 1) {
      const now = Date.now();
      await delay(1500);
      await route.fulfill({ json: { now } });
    } else {
      await freshSample;
      await route.continue();
    }
  });

  const featured = page.getByRole("region", { name: "Featured auctions" });
  try {
    await page.goto("/browse");
    await expect.poll(() => reads).toBe(2);
    await expect(featured.getByText("Deadline", { exact: true })).toBeVisible();
    await expect(featured.locator("time")).not.toHaveClass(/\bsoon\b/);
  } finally {
    allowFreshSample();
  }
  await expect(featured.getByText("Ends in", { exact: true })).toBeVisible();
});

test("a failed clock read can be retried without changing the featured lot", async ({ page }) => {
  const { promise: retrySample, resolve: allowRetrySample } = Promise.withResolvers<void>();
  let reads = 0;
  await page.route("**/browse/clock", async (route) => {
    if (++reads === 1) {
      await route.fulfill({ status: 503 });
    } else {
      await retrySample;
      await route.continue();
    }
  });

  const featured = page.getByRole("region", { name: "Featured auctions" });
  const retry = page.getByRole("button", { name: "Retry countdowns" });
  try {
    await page.goto("/browse");
    await featured.getByRole("button", { name: "Next featured lot" }).click();
    await expect(featured.getByText("Deadline", { exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "That didn’t go through. Try again." })).toBeVisible();
    await retry.press("Enter");
    await expect(page.getByRole("button", { name: "Syncing countdowns…" })).toBeDisabled();
    await expect.poll(() => reads).toBe(2);
  } finally {
    allowRetrySample();
  }
  await expect(featured.getByText("Ends in", { exact: true })).toBeVisible();
  await expect(featured.getByRole("heading")).toHaveText("Rolex Submariner 5513");
  await expect(retry).toHaveCount(0);
});

test("Browse has one visible navigation link with a phone-sized touch target", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  const browse = page.getByRole("link", { name: "Browse", exact: true, includeHidden: true });
  await expect(browse).toHaveCount(1);
  await expect(browse).toBeVisible();
  const target = await browse.boundingBox();
  expect(target?.width).toBeGreaterThanOrEqual(44);
  expect(target?.height).toBeGreaterThanOrEqual(44);
});

test("countdowns wait for a fresh sample after the browser clock skips a sleep interval", async ({ page }) => {
  const { promise: freshSample, resolve: allowFreshSample } = Promise.withResolvers<void>();
  let wakeTime: number | undefined;
  await page.route("**/browse/clock", async (route) => {
    if (wakeTime === undefined) {
      await route.continue();
    } else {
      await freshSample;
      await route.fulfill({ json: { now: wakeTime } });
    }
  });

  const featured = page.getByRole("region", { name: "Featured auctions" });
  const countdown = featured.locator("time");
  try {
    await page.goto("/browse");
    await featured.getByRole("button", { name: "Next featured lot" }).click();
    await expect(featured.getByText("Ends in", { exact: true })).toBeVisible();
    await expect(countdown).not.toHaveText(/^Ended\b/);

    // Advance only the wall clock, as on systems where performance.now() pauses during sleep.
    wakeTime = Date.parse((await countdown.getAttribute("datetime"))!) + 60_000;
    await page.clock.setFixedTime(wakeTime);
    await expect(featured.getByText("Deadline", { exact: true })).toBeVisible();
    await expect(countdown).not.toHaveClass(/\bsoon\b/);
  } finally {
    allowFreshSample();
  }
  await expect(countdown).toHaveText(/^Ended\s*·/);
  await expect(featured.getByRole("heading")).toHaveText("Rolex Submariner 5513");
});

test("an empty catalog needs no clock read or countdown retry", async ({ page }) => {
  let reads = 0;
  await page.route("**/browse/clock", async (route) => {
    reads += 1;
    await route.fulfill({ status: 503 });
  });
  await page.goto("/browse?page=999");
  await expect(page.getByText("No auctions match. Try fewer words or another category.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "Retry countdowns" })).toHaveCount(0);
  expect(reads).toBe(0);
  await expect(page.getByRole("link", { name: "Previous page" })).toBeVisible();
});
