import { expect, test } from "@playwright/test";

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
