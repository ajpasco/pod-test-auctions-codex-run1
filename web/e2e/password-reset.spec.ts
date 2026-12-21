import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

import { featureMenu } from "../lib/features";

const browserEmail = "demo-reset@lotline.invalid";
const newPassword = "A new browser sample password";
const confirmation = "If an account exists for this email, we sent a reset link.";

test("request a reset, correct validation errors, and sign in with the new password", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  const email = page.getByLabel("Email", { exact: true });
  await email.fill("maya@");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Enter a valid email address", { exact: true })).toBeVisible();
  await expect(email).toHaveValue("maya@");
  await email.fill(browserEmail);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(confirmation)).toBeVisible();

  const link = execFileSync(
    "uv", ["run", "--directory", "../api", "--locked", "python", "-m", "app.sample_data.password_reset"],
    { encoding: "utf8" },
  ).trim();
  const resetUrl = new URL(link);
  const token = new URLSearchParams(resetUrl.hash.slice(1)).get("token");
  expect(resetUrl.search === "").toBe(true);
  expect(Boolean(token)).toBe(true);

  const document = await page.goto(resetUrl.href);
  expect(document?.ok()).toBe(true);
  const requestUrl = new URL(document!.request().url());
  expect(requestUrl.pathname).toBe("/reset/confirm");
  expect(requestUrl.search).toBe("");
  expect((await document!.text()).includes(token!)).toBe(false);
  const password = page.getByLabel("New password", { exact: true });
  const repeat = page.getByLabel("Repeat new password");
  await password.fill(newPassword);
  await repeat.fill("Different sample password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Passwords must match")).toBeVisible();
  await expect(password).toHaveValue(newPassword);
  await expect(repeat).toHaveValue("Different sample password");
  await repeat.fill(newPassword);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Sign in with your new password.")).toBeVisible();
  await expect(page).toHaveURL("/reset/confirm");
  await page.getByRole("main").getByRole("link", { name: "Sign in", exact: true }).last().click();
  await page.getByLabel("Email", { exact: true }).fill(browserEmail);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto(link);
  await expect(page.getByText("This reset link is unavailable. Request a new one.")).toBeVisible();
});

test("unknown emails receive the generic confirmation and invalid links offer a new request", async ({ page }) => {
  await page.goto("/reset/confirm#token=invalid");
  await expect(page.getByText("This reset link is unavailable. Request a new one.")).toBeVisible();
  await page.getByRole("link", { name: "Request a new reset link" }).click();
  await page.getByLabel("Email", { exact: true }).fill("unknown-reset@lotline.invalid");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(confirmation)).toBeVisible();
});

for (const width of [1280, 390]) {
  test(`Reset shows enabled signed-out navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/reset");
    await expect(page.getByRole("link", { name: "Lotline" })).toHaveAttribute("href", "/browse");

    const mobile = width === 390;
    if (mobile) await page.getByText("Menu", { exact: true }).click();
    const nav = page.getByRole("navigation", { name: mobile ? "Mobile marketplace" : "Marketplace", exact: true });
    const verification = featureMenu.some(({ href, enabled }) => href === "/verify" && enabled);
    const expected = verification
      ? [["Browse", "/browse"], ["Verify a bid", "/verify"], ["Sign in", "/sign-in"]]
      : [["Browse", "/browse"], ["Sign in", "/sign-in"]];

    await expect(nav.getByRole("link")).toHaveText(expected.map(([label]) => label));
    for (const [label, href] of expected) {
      await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
    }
  });
}
