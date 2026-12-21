import { expect, test } from "@playwright/test";
import type { components } from "../lib/api.generated";

test.use({ viewport: { width: 390, height: 750 }, timezoneId: "America/New_York" });

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQ904FAAF0ANghbvNYAAAAAElFTkSuQmCC",
  "base64",
);

const widePixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADElEQVR4nGP8zwACAAYIAQFazwZIAAAAAElFTkSuQmCC",
  "base64",
);

test("seller retains a draft and ordered approved photos after a rejected file", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const preview = page.getByRole("button", { name: "Preview listing" });
  await expect(preview).toBeInViewport();
  await page.getByLabel("Title").fill("Sample camera with finder");
  await page.getByLabel("Description").fill("A working camera with a waist-level finder.");
  await page.getByLabel("Category").selectOption("Cameras");
  await page.getByLabel("Starting price (USD)").fill("275.00");
  await page.getByLabel("Duration").selectOption("3");
  await page.getByLabel("Start", { exact: true }).selectOption("scheduled");
  const local = page.getByLabel("Scheduled date and time");
  await local.fill("2027-03-14T02:30");
  await page.setViewportSize({ width: 390, height: 430 });
  await expect(preview).toBeInViewport();
  await preview.click();
  await expect(page.getByText("Choose now or a date and time within the next 7 days", { exact: true })).toBeVisible();
  await expect(local).toHaveValue("2027-03-14T02:30");
  await expect(preview).toBeInViewport();
  const actionBox = await preview.boundingBox();
  const localBox = await local.boundingBox();
  expect(actionBox!.y + actionBox!.height).toBeLessThan(localBox!.y);
  await page.setViewportSize({ width: 390, height: 750 });
  await page.getByLabel("Start", { exact: true }).selectOption("now");
  await page.locator('input[type="file"]').setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: pixel },
    { name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("bad image") },
    { name: "finder.png", mimeType: "image/png", buffer: widePixel },
  ]);
  await expect(page.getByText("Use JPEG, PNG or HEIC, up to 10 MB each", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Photo 2" })).toBeVisible();
  await expect.poll(() => page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
  )).toBe(true);
  await expect(page.getByRole("img", { name: "Photo 1" })).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByRole("img", { name: "Photo 2" })).toHaveJSProperty("naturalWidth", 2);
  const before = await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")));
  await preview.click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  expect(await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")))).toEqual(before);
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await expect(page.getByLabel("Description")).toHaveValue("A working camera with a waist-level finder.");
  await expect(page.getByLabel("Category")).toHaveValue("Cameras");
  await expect(page.getByLabel("Starting price (USD)")).toHaveValue("275.00");
  await expect(page.getByLabel("Duration")).toHaveValue("3");
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("now");
  expect(await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")))).toEqual(before);

  await page.getByLabel("Start", { exact: true }).selectOption("scheduled");
  const scheduled = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(12, 0, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  await local.fill(scheduled);
  await preview.click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("scheduled");
  await expect(local).toHaveValue(scheduled);

  const draftUrl = "/api/seller/draft";
  const saved: components["schemas"]["DraftSnapshot"] = await (await page.request.get(draftUrl)).json();
  expect(saved.details).toBeTruthy();
  if (!saved.details) throw new Error("Expected a saved draft");
  const [firstId, secondId] = saved.details.photo_ids;
  const removals: [string, string[]][] = [[firstId, [secondId]], [secondId, []]];
  const remove = page.getByRole("button", { name: "Remove photo 1" });
  await remove.click();
  await expect(page.getByText("Permanently remove photo 1?")).toBeVisible();
  await page.getByRole("button", { name: "Keep photo" }).click();
  expect(await (await page.request.get(draftUrl)).json()).toEqual(saved);
  await expect(remove).toBeFocused();
  for (const [removed, remaining] of removals) {
    const deletion = page.waitForResponse((response) =>
      response.request().method() === "DELETE" && response.url().includes(removed));
    await remove.click();
    await page.getByRole("button", { name: "Confirm removal" }).click();
    expect((await deletion).status()).toBe(204);
    const snapshot = await page.request.get(draftUrl);
    expect(snapshot.ok()).toBe(true);
    expect(await snapshot.json()).toEqual({
      details: { ...saved.details, photo_ids: remaining },
      photos: saved.photos.filter((photo) => remaining.includes(photo.id)),
    });
  }
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(0);
});

test("seller can retry one failed thumbnail without losing the other photo", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  await page.getByLabel("Photos").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: pixel },
    { name: "finder.png", mimeType: "image/png", buffer: pixel },
  ]);

  const first = page.getByRole("img", { name: "Photo 1" });
  const second = page.getByRole("img", { name: "Photo 2" });
  const firstUrl = await first.getAttribute("src");
  const secondUrl = await second.getAttribute("src");
  await page.route(`**${firstUrl}`, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.reload();

  await expect(page.getByText("That didn’t go through. Try again.")).toBeVisible();
  await expect(second).toHaveAttribute("src", secondUrl!);
  await page.getByRole("button", { name: "Retry loading photo 1" }).click();
  await expect(first).toHaveJSProperty("naturalWidth", 1);
  await expect(first).toHaveAttribute("src", `${firstUrl}?retry=1`);
  await expect(second).toHaveAttribute("src", secondUrl!);
  const dimensions = await first.evaluate((image) => ({
    width: image.clientWidth,
    frame: image.closest("figure")!.clientWidth,
  }));
  expect(dimensions.width).toBeGreaterThan(1);
  expect(dimensions.width).toBe(dimensions.frame);
});

test("a restored seller form hides the previous session draft and rechecks access", async ({ page, context }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-admin@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const title = page.getByLabel("Title");
  await title.fill("Private unsaved listing title");
  // Chromium's Playwright defaults disable the actual back-forward cache.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(title).toBeHidden();
  await context.clearCookies();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(page.getByRole("heading", { name: "Sign in to sell" })).toBeVisible();
  await expect(title).toHaveCount(0);
});
