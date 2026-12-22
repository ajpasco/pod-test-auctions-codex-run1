import { expect, test } from "@playwright/test";

test("seller previews, publishes and follows the public and private listing links", async ({ page, browser }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-publish-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/u);
  await page.goto("/sell");
  const title = "Sample camera with finder";
  const description = "A working film camera with a waist-level finder and light wear on the body.";
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.getByRole("button", { name: "Preview listing" }).click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeFocused();
  await expect(page.getByText(description, { exact: true })).toBeVisible();
  await expect(page.getByText("$275.00", { exact: true })).toBeVisible();
  await expect(page.getByText("3 days", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.getByRole("button", { name: "Preview listing" }).click();

  await page.route("**/api/seller/draft/publish", (route) =>
    route.fulfill({ status: 503 }), { times: 1 });
  const publish = page.getByRole("button", { name: "Publish listing" });
  await publish.click();
  const retry = "That didn’t go through. Try again.";
  await expect(page.getByRole("alert").filter({ hasText: retry })).toHaveText(retry);
  await publish.click();
  await expect(page.getByRole("heading", { name: "Listing published" })).toBeFocused();
  await expect(page.getByText(`${title} is Live.`, { exact: true })).toBeVisible();
  const publicHref = await page.getByRole("link", { name: "View listing" }).getAttribute("href");
  expect(publicHref).toMatch(/^\/lots\/\d+$/u);
  await page.getByRole("link", { name: "My listings", exact: true }).last().click();
  const row = page.getByRole("listitem").filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Live");
  await expect(row.getByRole("link", { name: "View listing" })).toHaveAttribute("href", publicHref!);

  const visitor = await browser.newPage();
  try {
    await visitor.goto(new URL(publicHref!, page.url()).href);
    await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
    await expect(visitor.getByText(description, { exact: true })).toBeVisible();
    await expect(visitor.locator(".lot-photo img").first()).toHaveJSProperty("naturalWidth", 480);
    await visitor.getByRole("button", { name: "Next photo" }).click();
    await expect(visitor.getByText("Photo 2 of 2")).toBeVisible();
  } finally {
    await visitor.close();
  }
});
