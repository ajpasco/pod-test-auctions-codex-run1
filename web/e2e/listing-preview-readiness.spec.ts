import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test("publication waits for one usable size per photo and survives a lost reply", async ({ page }) => {
  // Give this scenario its own draft so other listing tests can publish or edit theirs.
  const root = fileURLToPath(new URL("../../", import.meta.url));
  execFileSync("uv", ["run", "--directory", "api", "--locked", "python", "-c", `
from app.db.engine import make_sync_engine
from app.sample_data.common import DEMO
from app.sample_data.drafts import seed_draft
from app.settings import load_settings

engine = make_sync_engine(load_settings("developer").database_connect_args)
with engine.begin() as db:
    seed_draft(db, DEMO + 20, "demo-preview-readiness@lotline.invalid", "Preview Readiness Seller", 21, None)
`], { cwd: root });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-preview-readiness@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/u);
  await page.goto("/sell");
  await page.getByLabel("Title", { exact: true }).fill("Camera with two retained photos");

  const draftPath = "/api/seller/draft";
  const { details: { photo_ids: ids } }: { details: { photo_ids: string[] } } =
    await (await page.request.get(draftPath)).json();
  expect(ids).toHaveLength(2);

  const images = page.locator(".seller-preview-panel .lot-photo img");
  const publish = page.getByRole("button", { name: "Publish listing", exact: true });
  const { promise: thumbnailHeld, resolve: releaseThumbnail } = Promise.withResolvers<void>();
  const { promise: alternateHeld, resolve: releaseAlternate } = Promise.withResolvers<void>();
  const { promise: thumbnailRequested, resolve: markThumbnailRequested } = Promise.withResolvers<void>();

  await page.route(`**${draftPath}/photos/${ids[0]}/preview`, (route) => route.fulfill({ status: 503 }));
  await page.route(`**${draftPath}/photos/${ids[1]}/preview`, async (route) => {
    await alternateHeld;
    await route.abort("failed");
  });
  await page.route(`**${draftPath}/photos/${ids[1]}/thumbnail`, async (route) => {
    markThumbnailRequested();
    await thumbnailHeld;
    await route.continue();
  });

  let auctionId: number | undefined;
  await page.route(`**${draftPath}/publish`, async (route) => {
    const request = route.request();
    const sources = await images.evaluateAll((elements) =>
      elements.map((image) => (image as HTMLImageElement).currentSrc));
    expect(sources).toHaveLength(2);
    expect(sources.every((source) => /^(data|blob):/u.test(source))).toBe(true);
    const response = await page.request.post(request.url(), {
      headers: await request.allHeaders(),
      data: request.postData()!,
    });
    expect(response.ok()).toBe(true);
    ({ auction_id: auctionId } = await response.json());
    await route.abort("failed");
  }, { times: 1 });

  try {
    await page.getByRole("button", { name: "Preview listing" }).click();
    await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
    await thumbnailRequested;
    await expect(images.first()).toHaveJSProperty("naturalWidth", 480);
    await expect(publish).toBeDisabled();

    releaseThumbnail();
    await expect(publish).toBeEnabled({ timeout: 3_000 });
    await publish.click();
    await expect(page.locator(".seller-preview-panel").getByRole("alert"))
      .toHaveText("That didn’t go through. Try again.");
    expect(auctionId).toBeDefined();

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(images).toHaveCount(2);
      await expect(images.nth(0)).toHaveJSProperty("naturalWidth", 480);
      await expect(images.nth(1)).toHaveJSProperty("naturalWidth", 480);
      await page.screenshot({ path: test.info().outputPath(`stalled-variant-retry-${width}.png`), fullPage: true });
    }

    await publish.click();
    await expect(page.getByRole("link", { name: "View listing" })).toHaveAttribute("href", `/lots/${auctionId}`);
  } finally {
    releaseThumbnail();
    releaseAlternate();
  }
});
