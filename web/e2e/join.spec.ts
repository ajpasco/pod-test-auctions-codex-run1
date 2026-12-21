import { expect, test } from "@playwright/test";

test("an invitee can correct a mismatch and reach the confirmation gate", async ({ page }) => {
  await page.goto("/join?token=lotline-sample-invite");
  await expect(page.getByRole("heading", { name: "Join Lotline" })).toBeVisible();
  await page.getByLabel("Display name").fill("Sample New Member");
  await page.getByLabel("Email", { exact: true }).fill("wrong@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("A sample password");
  await page.getByLabel("Repeat password").fill("A sample password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use the email on your invitation")).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("Sample New Member");
  await expect(page.getByLabel("Repeat password")).toHaveValue("A sample password");
  await page.getByLabel("Email", { exact: true }).fill("demo-invite@lotline.invalid");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await page.goto("/sell");
  await expect(page.getByText("Confirm your email before bidding or selling")).toBeVisible();
  await page.goto("/lots/1000004");
  await expect(page.getByText("Confirm your email before bidding or selling")).toBeVisible();
  await page.goto("/join?token=lotline-sample-invite");
  await expect(page.getByText("This invite is unavailable. Ask for a new invite.")).toBeVisible();
});
