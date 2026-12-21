import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 750 }, timezoneId: "America/New_York" });

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRfoAAAAASUVORK5CYII=",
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
  const before = await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")));
  await preview.click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeVisible();
  expect(await page.locator('img[alt^="Photo "]').evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")))).toEqual(before);
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Sample camera with finder");
});
