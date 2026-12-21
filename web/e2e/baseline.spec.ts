import { expect, test } from "@playwright/test";

test("worked example loads only the chosen sample account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lotline" })).toBeVisible();
  await page.getByLabel("Sample account").selectOption("a");
  await page.getByRole("button", { name: "Open sample records" }).click();
  await expect(page.getByText("Sample camera")).toBeVisible();
  await expect(page.getByText("$1,234.50")).toBeVisible();
  await expect(page.getByText("Sample turntable")).toHaveCount(0);
  await page.getByLabel("Sample account").selectOption("b");
  await page.getByRole("button", { name: "Open sample records" }).click();
  await expect(page.getByText("Sample turntable")).toBeVisible();
  await expect(page.getByText("Sample camera")).toHaveCount(0);
});

test("a failed request keeps the selection and allows retry", async ({ page }) => {
  await page.route("**/api/baseline/records", (route) => route.abort());
  await page.goto("/");
  await page.getByLabel("Sample account").selectOption("b");
  await page.getByRole("button", { name: "Open sample records" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(page.getByLabel("Sample account")).toHaveValue("b");
  await page.unroute("**/api/baseline/records");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Sample turntable")).toBeVisible();
});
