import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 750 }, timezoneId: "America/New_York" });

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQ904FAAF0ANghbvNYAAAAAElFTkSuQmCC",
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
    { name: "finder.png", mimeType: "image/png", buffer: pixel },
  ]);
  await expect(page.getByText("Use JPEG, PNG or HEIC, up to 10 MB each", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Photo 2" })).toBeVisible();
  await expect.poll(() => page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
  )).toBe(true);
  const photos = page.locator('img[alt^="Photo "]');
  const before = await photos.evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  const photoContent = () => photos.evaluateAll(async (images) =>
    Promise.all((images as HTMLImageElement[]).map(async (image) => {
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      return { name: image.alt, pixels: canvas.toDataURL() };
    })));
  const selection = await photoContent();
  await preview.click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  await expect(photos).toHaveCount(selection.length);
  expect(await photoContent()).toEqual(selection);
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  expect(await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")))).toEqual(before);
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

test("a scheduled draft reloads with distinguishable photos in selection order", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-admin@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const fields = {
    Title: "Scheduled camera",
    Description: "A working camera with a waist-level finder.",
    "Starting price (USD)": "275.00",
  };
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label).fill(value);
  await page.getByLabel("Category").selectOption("Cameras");
  await page.getByLabel("Duration").selectOption("3");
  await page.getByLabel("Start", { exact: true }).selectOption("scheduled");
  const scheduled = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(12, 0, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const local = page.getByLabel("Scheduled date and time");
  await local.fill(scheduled);
  const widePixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADElEQVR4nGP8zwACAAYIAQFazwZIAAAAAElFTkSuQmCC",
    "base64",
  );
  await page.getByLabel("Photos").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: pixel },
    { name: "finder.png", mimeType: "image/png", buffer: widePixel },
  ]);
  await expect(page.getByRole("img", { name: "Photo 1" })).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByRole("img", { name: "Photo 2" })).toHaveJSProperty("naturalWidth", 2);
  await page.getByRole("button", { name: "Preview listing" }).click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  await page.reload();

  for (const [label, value] of Object.entries(fields)) await expect(page.getByLabel(label)).toHaveValue(value);
  await expect(page.getByLabel("Category")).toHaveValue("Cameras");
  await expect(page.getByLabel("Duration")).toHaveValue("3");
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("scheduled");
  await expect(local).toHaveValue(scheduled);
  await expect(page.getByRole("img", { name: "Photo 1" })).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByRole("img", { name: "Photo 2" })).toHaveJSProperty("naturalWidth", 2);
});

async function fillStartNow(page: Page, title: string) {
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description").fill("A working camera with a waist-level finder.");
  await page.getByLabel("Category").selectOption("Cameras");
  await page.getByLabel("Starting price (USD)").fill("275.00");
  await page.getByLabel("Duration").selectOption("3");
  await page.getByLabel("Start", { exact: true }).selectOption("now");
}

for (const event of ["focus", "restore", "save"]) {
  test(`the seller form hides the private draft when access expires on ${event}`, async ({ page, context }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("demo-admin@lotline.invalid");
    await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/browse/);
    await page.goto("/sell");
    await fillStartNow(page, "Private unsaved listing title");
    const title = page.getByLabel("Title");
    await page.getByLabel("Photos").setInputFiles({ name: "private.png", mimeType: "image/png", buffer: pixel });
    await expect(page.getByRole("button", { name: "Preview listing" })).toBeEnabled();
    await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
    if (event === "restore") {
      // Chromium's Playwright defaults disable the actual back-forward cache.
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
      await expect(title).toBeHidden();
    }
    await context.clearCookies();
    if (event === "save") {
      await page.getByRole("button", { name: "Preview listing" }).click();
    } else {
      await page.evaluate((event) => window.dispatchEvent(event === "focus" ? new Event("focus")
        : new PageTransitionEvent("pageshow", { persisted: true })), event);
    }
    await expect(page.getByRole("heading", { name: "Sign in to sell" })).toBeVisible();
    await expect(title).toHaveCount(0);
    await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(0);
  });
}

test("confirmed removal updates the Start now draft and preserves its other fields", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  await fillStartNow(page, "Sample camera with finder");
  await page.getByLabel("Photos").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: pixel },
    { name: "finder.png", mimeType: "image/png", buffer: pixel },
  ]);
  await page.getByRole("button", { name: "Preview listing" }).click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Start", { exact: true })).toHaveValue("now");

  const draftUrl = "/api/seller/draft";
  const saved = await (await page.request.get(draftUrl)).json();
  const ids: string[] = saved.details.photo_ids;
  expect(ids.length).toBeGreaterThanOrEqual(2);
  expect(new Set(ids).size).toBe(ids.length);
  const remove = page.getByRole("button", { name: "Remove photo 1" });
  await remove.click();
  await page.getByRole("button", { name: "Keep photo" }).click();
  await expect(remove).toBeFocused();
  expect(await (await page.request.get(draftUrl)).json()).toEqual(saved);
  for (const [index, removed] of ids.entries()) {
    const remaining = ids.slice(index + 1);
    await remove.click();
    const deletion = page.waitForResponse((response) =>
      response.request().method() === "DELETE" && response.url().includes(removed));
    await page.getByRole("button", { name: "Confirm removal" }).click();
    expect((await deletion).status()).toBe(204);
    const snapshot = await page.request.get(draftUrl);
    expect(snapshot.ok()).toBe(true);
    expect(await snapshot.json()).toEqual({
      details: { ...saved.details, photo_ids: remaining },
      photos: saved.photos.filter((photo: { id: string }) => remaining.includes(photo.id)),
    });
  }
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
  await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(0);
});

test("focus revalidation conceals the draft until access succeeds", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  await page.getByLabel("Title").fill("Keep this unsaved title");
  await page.getByLabel("Photos").setInputFiles({ name: "camera.png", mimeType: "image/png", buffer: pixel });
  const photo = page.getByRole("img", { name: "Photo 1" });
  await expect(photo).toBeVisible();

  let failCheck!: () => void;
  const failureAllowed = new Promise<void>((resolve) => { failCheck = resolve; });
  await page.route("**/api/seller/draft", async (route) => {
    await failureAllowed;
    await route.fulfill({ status: 503 });
  }, { times: 1 });
  const check = page.waitForRequest("**/api/seller/draft");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await check;
  try {
    await expect(page.getByLabel("Title")).toBeHidden({ timeout: 2000 });
    await expect(photo).toBeHidden();
  } finally {
    failCheck();
  }
  await expect(page.getByText("That didn’t go through. Try again.")).toBeVisible();
  await expect(page.getByLabel("Title")).toBeHidden();
  await expect(photo).toBeHidden();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByLabel("Title")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Keep this unsaved title");
  await expect(photo).toBeVisible();
});

test("an unbroken 80-character title fits the 390 px preview", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const title = "W".repeat(80);
  await fillStartNow(page, title);
  await page.getByLabel("Photos").setInputFiles({ name: "camera.png", mimeType: "image/png", buffer: pixel });
  await page.getByRole("button", { name: "Preview listing" }).click();
  const heading = page.getByRole("heading", { name: title });
  await expect(heading).toBeVisible();
  const width = await heading.evaluate((element) => {
    const text = document.createRange();
    text.selectNodeContents(element);
    return {
      text: text.getBoundingClientRect().right,
      column: element.parentElement!.getBoundingClientRect().right,
      viewport: document.documentElement.clientWidth,
    };
  });
  expect(width.text).toBeLessThanOrEqual(Math.min(width.column, width.viewport));
});

test("photo errors name retained selections and explain how to continue", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-draft-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const preview = page.getByRole("button", { name: "Preview listing" });
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toBeVisible();
  expect((await title.boundingBox())!.x).toBe((await preview.boundingBox())!.x);
  await title.clear();
  await preview.click();
  await expect(page.getByRole("heading", { name: "Listing form error" })).toBeVisible();
  await fillStartNow(page, "Camera with finder");
  await page.getByLabel("Photos").setInputFiles([
    { name: "camera.PNG", mimeType: "", buffer: pixel },
    { name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("bad image") },
  ]);
  await expect(page.getByRole("heading", { name: "Photo upload error" })).toBeVisible();
  await expect(page.getByText("Use JPEG, PNG or HEIC, up to 10 MB each", { exact: true })).toBeVisible();
  await expect(page.getByText("Kept: Photo 1, Photo 2, camera.PNG. Replace the rejected file or continue with these photos.")).toBeVisible();
  await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(3);
  await page.getByRole("button", { name: "Preview listing" }).click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
});

test("a missing hosted original can be reselected for the same slot after reload", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const id = "cd853945-eae8-4d4c-9f0a-a37e52e66254";
  const draft = await (await page.request.get("/api/seller/draft")).json();
  await page.route("**/api/seller/draft", (route) => route.fulfill({
    json: { ...draft, photos: [...draft.photos, { id, status: "uploading" }] },
  }));
  await page.route(`**/photos/${id}/complete`, (route) => route.fulfill({
    status: 409, json: { code: "upload_not_received" },
  }));
  await page.reload();
  const number = draft.photos.length + 1;
  await page.getByRole("button", { name: `Retry photo ${number}` }).click();
  const reselect = page.getByLabel(`Reselect file for photo ${number}`);
  await expect(reselect).toBeVisible();
  const prepare = page.waitForRequest(`**/photos/${id}/prepare`);
  await reselect.setInputFiles({ name: "camera.png", mimeType: "image/png", buffer: pixel });
  expect((await prepare).postDataJSON()).toEqual({ content_type: "image/png", size: pixel.length });
  await expect(page.getByRole("img", { name: `Photo ${number}`, exact: true })).toHaveJSProperty("naturalWidth", 1);
  await expect(reselect).toHaveCount(0);
});

for (const width of [1280, 390]) {
  test(`validation returns to the entire field below Preview at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 430 : 560 });
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("demo-draft-seller@lotline.invalid");
    await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/browse/);
    await page.goto("/sell");
    await fillStartNow(page, "Keep the scheduled draft");
    await page.getByLabel("Start", { exact: true }).selectOption("scheduled");
    const scheduled = page.getByLabel("Scheduled date and time");
    await scheduled.fill(await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 8);
      return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    }));
    const input = width === 1280 ? page.getByLabel("Title", { exact: true }) : scheduled;
    if (width === 1280) await input.clear();
    await scheduled.focus();
    if (width === 1280) await input.evaluate((element) => {
      window.scrollBy(0, element.getBoundingClientRect().top - 10);
    });
    const preview = page.getByRole("button", { name: "Preview listing" });
    await preview.click();
    const error = page.getByText(width === 1280 ? "Enter a title of up to 80 characters"
      : "Choose now or a date and time within the next 7 days", { exact: true });
    await expect(input).toBeFocused();
    await expect(preview).toBeInViewport({ ratio: 1 });
    await expect(input).toBeInViewport({ ratio: 1 });
    await expect(error).toBeInViewport({ ratio: 1 });
    const toolbar = await preview.locator("..").boundingBox();
    expect((await input.boundingBox())!.y).toBeGreaterThanOrEqual(toolbar!.y + toolbar!.height);
  });
}

test("a timed-out final upload keeps the next selection until retry resolves", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-draft-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  const picker = page.getByLabel("Photos");
  await expect(picker).toBeEnabled();
  const existing = await page.getByRole("img", { name: /^Photo / }).count();
  await picker.setInputFiles(Array.from({ length: 7 - existing }, (_, index) => ({
    name: `camera-${index}.png`, mimeType: "image/png", buffer: pixel,
  })));
  await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(7);
  await page.route("**/photos/*/prepare", (route) => route.abort("timedout"), { times: 1 });
  const widePixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADElEQVR4nGP8zwACAAYIAQFazwZIAAAAAElFTkSuQmCC",
    "base64",
  );
  await picker.setInputFiles([
    { name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("bad image") },
    { name: "finder.png", mimeType: "image/png", buffer: widePixel },
  ]);
  await expect(page.getByText("That didn’t go through. Try again.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry photo 8" }).click();
  await expect(page.getByText("Use JPEG, PNG or HEIC, up to 10 MB each", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Photo 8", exact: true })).toHaveJSProperty("naturalWidth", 2);
});

test("confirmed removal clears the warning for a rejected ninth photo", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-admin@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.goto("/sell");
  await fillStartNow(page, "Keep the camera draft");

  const picker = page.getByLabel("Photos", { exact: true });
  const images = page.getByRole("img", { name: /^Photo / });
  const warning = page.getByText("Add 1–8 photos", { exact: true });
  const file = { name: "camera.png", mimeType: "image/png", buffer: pixel };
  await expect(picker).toBeEnabled();
  const existing = await images.count();
  if (existing < 8) {
    await picker.setInputFiles(Array.from({ length: 8 - existing }, () => file));
  }
  await expect(images).toHaveCount(8, { timeout: 15_000 });
  await picker.setInputFiles(file);
  await expect(warning).toBeVisible();

  const remove = page.getByRole("button", { name: "Remove photo 8", exact: true });
  await remove.click();
  await page.getByRole("button", { name: "Keep photo" }).click();
  await expect(images).toHaveCount(8);
  await expect(warning).toBeVisible();

  await remove.click();
  await page.getByRole("button", { name: "Confirm removal" }).click();
  await expect(images).toHaveCount(7);
  await expect(warning).toHaveCount(0);
  await expect(picker).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Keep the camera draft");
});

for (const { width, height } of [
  { width: 1280, height: 750 },
  { width: 390, height: 750 },
  { width: 390, height: 430 },
]) {
  test(`photo count validation stays visible and clears after an upload at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
    await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/browse/);
    await page.route("**/api/seller/draft", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      // Start with an empty form without deleting another scenario's saved photos.
      await route.fulfill({ json: { details: null, photos: [] } });
    });
    await page.goto("/sell");
    await fillStartNow(page, "Keep the camera draft");
    const picker = page.getByLabel("Photos", { exact: true });
    const preview = page.getByRole("button", { name: "Preview listing" });
    const error = page.getByText("Add 1–8 photos", { exact: true });
    await picker.evaluate((element) => { element.closest(".draft-fields")!.scrollTop = 0; });
    await preview.click();
    await expect(picker).toBeFocused();
    await expect(preview).toBeInViewport({ ratio: 1 });
    await expect(picker).toBeInViewport({ ratio: 1 });
    await expect.soft(error).toBeInViewport({ ratio: 1, timeout: 1000 });
    const toolbar = await preview.locator("..").boundingBox();
    expect((await picker.boundingBox())!.y).toBeGreaterThanOrEqual(toolbar!.y + toolbar!.height);
    await picker.setInputFiles({ name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("bad image") });
    await expect(page.getByText("Use JPEG, PNG or HEIC, up to 10 MB each", { exact: true })).toBeVisible();
    await expect(error).toBeVisible();
    await picker.setInputFiles({ name: "camera.png", mimeType: "image/png", buffer: pixel });
    await expect(page.getByRole("img", { name: "Photo 1", exact: true })).toHaveJSProperty("naturalWidth", 1);
    await expect.soft(error).toHaveCount(0, { timeout: 1000 });
    await expect.soft(picker).toHaveAttribute("aria-invalid", "false", { timeout: 1000 });
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Keep the camera draft");
    await page.getByRole("button", { name: "Remove photo 1" }).click();
    await page.getByRole("button", { name: "Confirm removal" }).click();
    await expect(page.getByRole("img", { name: "Photo 1", exact: true })).toHaveCount(0);
  });
}
