import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("an invitee can correct a mismatch and reach the confirmation gate", async ({ page, browser }) => {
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

  const confirmationUrl = execFileSync("uv", [
    "run", "--directory", "../api", "--locked", "python", "-m", "app.sample_data.registration",
  ], { encoding: "utf8" }).trim();
  const confirmationPage = await browser.newPage();
  try {
    await confirmationPage.goto(confirmationUrl);
    await confirmationPage.getByRole("button", { name: "Confirm email" }).click();
    await expect(confirmationPage).toHaveURL(/\/browse$/);
    await expect(confirmationPage.getByRole("link", { name: "Account settings" }).first()).toBeVisible();
    const account = await confirmationPage.request.get(new URL("/api/account", confirmationUrl).href);
    expect(await account.json()).toMatchObject({ email_confirmed: true, is_admin: false });
  } finally {
    await confirmationPage.close();
  }
});
