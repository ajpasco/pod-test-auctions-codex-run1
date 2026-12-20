import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import type { PublicLotCard, PublicLotPage } from "../lib/api";
import { browserTestSettings } from "../lib/env";
import { formatDate } from "../lib/format";

test.use({ timezoneId: "America/Los_Angeles" });

function freshCatalog(): PublicLotPage {
  const now = Date.now();
  const featured = ([
    { title: "1989 Porsche 911 Turbo", category: "Cars", photo: "porsche", price: 12_850_000, bids: 47, minutes: 134 },
    { title: "Rolex Submariner 5513", category: "Watches", photo: "rolex", price: 510_000, bids: 22, minutes: 18 },
    { title: "Eames Lounge Chair and Ottoman in Santos Palisander", category: "Furniture", photo: "eames", price: 427_500, bids: 30, minutes: 38 },
  ] as const).map<PublicLotCard>(({ title, category, photo, price, bids, minutes }, index) => ({
    auction_id: index + 1,
    title,
    category,
    status: "live",
    photo_url: `/design/placeholders/${photo}.svg`,
    price_cents: price,
    bid_count: bids,
    effective_end_at: new Date(now + minutes * 60_000).toISOString(),
  }));
  const otherLots = Array.from({ length: 21 }, (_, index) => ({
    ...featured[2],
    auction_id: index + 4,
    title: `Eames chair · Lot ${index + 4}`,
  }));
  const items = [...featured, ...otherLots].sort((a, b) =>
    a.effective_end_at.localeCompare(b.effective_end_at) || a.auction_id - b.auction_id,
  );
  return { items, featured, page: 1, has_more: true };
}

type CatalogResponse = () => { status: number; body: PublicLotPage | { code: string } };

const catalogTest = test.extend<{
  catalog: { base: string; reads: string[]; respond: (response: CatalogResponse) => void };
}>({
  catalog: async ({ request }, provide) => {
    const origin = "127.0.0.1";
    const webPort = browserTestSettings().port + 2;
    const apiPort = webPort + 2;
    const base = `http://${origin}:${webPort}`;
    const reads: string[] = [];
    let respond: CatalogResponse = () => ({ status: 200, body: freshCatalog() });
    const api = createServer(({ url }, response) => {
      reads.push(url ?? "");
      const { status, body } = respond();
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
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
    try {
      await expect.poll(async () => request.get(`${base}/healthz`).then((r) => r.ok()).catch(() => false)).toBe(true);
      await provide({ base, reads, respond: (response) => { respond = response; } });
    } finally {
      web.kill();
      await exited;
      api.close();
    }
  },
});

catalogTest("catalog cards and manual featured slides use the selected lot's own data", async ({ page, catalog }) => {
  await page.goto(`${catalog.base}/browse`);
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

catalogTest("a featured slide clears the old photo while its own photo loads", async ({ page, catalog }) => {
  const { promise: releasePhoto, resolve: allowPhoto } = Promise.withResolvers<void>();
  await page.route("**/rolex-wide.svg", async (route) => {
    await releasePhoto;
    await route.continue();
  });
  await page.goto(`${catalog.base}/browse`);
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

catalogTest("a failed catalog read displays a retry that recovers the same page", async ({ page, catalog }) => {
  let available = false;
  catalog.respond(() => {
    if (!available) return { status: 503, body: { code: "database_unavailable" } };
    const [rolex] = freshCatalog().items;
    const hasselblad: PublicLotCard = {
      ...rolex,
      auction_id: 10,
      title: "Hasselblad 500C/M",
      category: "Cameras",
      photo_url: "/design/placeholders/hasselblad.svg",
      price_cents: 242_500,
      bid_count: 12,
      effective_end_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
    return { status: 200, body: { items: [hasselblad, rolex], featured: [], page: 2, has_more: false } };
  });
  await page.clock.setFixedTime(Date.now() + 20 * 60_000);
  await page.goto(`${catalog.base}/browse?page=2`);
  await expect(page.getByRole("heading", { name: "Auctions unavailable" })).toBeVisible();
  await expect(page.getByText("That didn’t go through. Try again.")).toBeVisible();
  available = true;
  await page.getByRole("button", { name: "Retry Browse" }).click();
  await expect(page.getByRole("heading", { name: "Live auctions · Page 2" })).toBeVisible();
  expect(catalog.reads).toEqual(["/listings?page=2", "/listings?page=2"]);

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
});

catalogTest("a lot that expires before hydration shows as ended when Browse becomes interactive", async ({ page, catalog }) => {
  catalog.respond(() => {
    const body = freshCatalog();
    body.items[0].effective_end_at = new Date(Date.now() + 4_000).toISOString();
    return { status: 200, body };
  });
  const { promise: releaseScripts, resolve: allowScripts } = Promise.withResolvers<void>();
  await page.route("**/_next/static/**/*.js", async (route) => {
    await releaseScripts;
    await route.continue();
  });
  await page.clock.setFixedTime(Date.now() + 20 * 60_000);
  const rolex = page.locator(".catalog-card").filter({ hasText: "Rolex Submariner 5513" }).locator("time");
  const featured = page.getByRole("region", { name: "Featured auctions" });
  try {
    await page.goto(`${catalog.base}/browse`, { waitUntil: "commit" });
    await expect(rolex).toHaveClass(/\bsoon\b/);
    const end = (await rolex.getAttribute("datetime"))!;
    await expect.poll(() => Date.now(), { timeout: 6_000 }).toBeGreaterThan(Date.parse(end));
  } finally {
    allowScripts();
  }
  await expect(rolex).toContainText("Ended", { timeout: 1_500 });
  await featured.getByRole("button", { name: "Next featured lot" }).click();
  await expect(featured.getByRole("heading")).toHaveText("Rolex Submariner 5513");
  await expect(featured.locator("time")).toContainText("Ended");
  await expect(rolex).not.toHaveClass(/\bsoon\b/);
});
