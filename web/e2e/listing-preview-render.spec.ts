import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test("the review keeps both photos visible while the desktop image request stalls after preload", async ({ page }) => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const email = "demo-preview-render@lotline.invalid";
  execFileSync("uv", ["run", "--directory", "api", "--locked", "python", "-c", `
from sys import argv

from app.db.engine import make_sync_engine
from app.sample_data.common import DEMO
from app.sample_data.drafts import seed_draft
from app.settings import load_settings

engine = make_sync_engine(load_settings("developer").database_connect_args)
with engine.begin() as db:
    seed_draft(db, DEMO + 22, argv[1], "Preview Render Seller", 25, None)
`, email], { cwd: root });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/u);
  await page.goto("/sell");

  const draftPath = "/api/seller/draft";
  const draft = await page.request.get(draftPath);
  expect(draft.ok()).toBe(true);
  const { details: { photo_ids: ids } }: { details: { photo_ids: string[] } } = await draft.json();
  expect(ids).toHaveLength(2);
  const desktopPaths = ids.map((id) => `${draftPath}/photos/${id}/preview`);
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  const { promise: rendering, resolve: markRendering } = Promise.withResolvers<void>();
  await page.route(`**${desktopPaths[0]}`, async (route) => {
    if (route.request().resourceType() === "image") {
      markRendering();
      await held;
    }
    await route.continue();
  });
  const preloads = desktopPaths.map((path) => page.waitForResponse((response) =>
    new URL(response.url()).pathname === path && response.request().resourceType() === "fetch"));

  const images = page.locator(".seller-preview-panel .lot-photo img");
  const publish = page.getByRole("button", { name: "Publish listing", exact: true });
  const readPixels = () => images.evaluateAll((elements) => elements.map((element) => {
    const image = element as HTMLImageElement;
    if (!image.naturalWidth) return null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data];
  }));

  try {
    await page.getByRole("button", { name: "Preview listing" }).click();
    for (const response of await Promise.all(preloads)) {
      expect(response.ok()).toBe(true);
      expect(response.headers()["cache-control"]).toContain("no-store");
      expect(await response.finished()).toBeNull();
    }
    await expect(publish).toBeEnabled();
    await expect(images.nth(0)).toHaveJSProperty("naturalWidth", 480);
    await expect(images.nth(1)).toHaveJSProperty("naturalWidth", 480);
    const originals = await readPixels();
    expect(originals[0]).not.toEqual(originals[1]);
    await page.screenshot({ path: test.info().outputPath("render-stall-390.png"), fullPage: true });

    await page.setViewportSize({ width: 1280, height: 844 });
    await rendering;
    await expect(images.nth(1)).toHaveJSProperty("currentSrc", new URL(desktopPaths[1], page.url()).href);
    await page.screenshot({ path: test.info().outputPath("render-stall-1280.png"), fullPage: true });
    await expect(publish).toBeEnabled();
    await expect(images.nth(0)).toBeVisible();
    await expect(images.nth(1)).toBeVisible();
    await expect.poll(readPixels, { timeout: 3_000 }).toEqual(originals);

    release();
    await expect(images.nth(0)).toHaveJSProperty("currentSrc", new URL(desktopPaths[0], page.url()).href);
    await expect.poll(readPixels).toEqual(originals);
    await expect(publish).toBeEnabled();
  } finally {
    release();
  }
});
