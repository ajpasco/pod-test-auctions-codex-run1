import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";

const bidder = "demo-bidder@lotline.invalid";
const password = "Lotline sample account 2026";

test("signing in to bid returns to the newly published lot and sign-out returns to Browse", async ({ page }) => {
  await page.goto("/browse");
  await page.getByRole("link", { name: "Hasselblad 500C/M with 80 mm Planar" }).click();
  const lotPath = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "Sign in to bid" }).click();
  await expect(page).toHaveURL(/\/sign-in\?/);
  await page.getByLabel("Email").fill(bidder);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(lotPath + "\\?intent=bid$"));
  await expect(page.getByRole("heading", { name: "Hasselblad 500C/M with 80 mm Planar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to bid" })).toHaveCount(0);
  expect((await page.request.get("/api/account")).status()).toBe(200);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await expect(page.getByRole("heading", { name: "Browse" })).toBeVisible();
  expect((await page.request.get("/api/account")).status()).toBe(401);
  await page.getByRole("link", { name: "Hasselblad 500C/M with 80 mm Planar" }).click();
  await expect(page.getByRole("link", { name: "Sign in to bid" })).toBeVisible();
});

test("sign-in shows field and credential errors without losing entries", async ({ page }) => {
  await page.goto("/sign-in");
  const email = page.getByLabel("Email");
  const secret = page.getByLabel("Password");
  const submit = page.getByRole("button", { name: "Sign in" });
  await submit.click();
  await expect(email).toHaveAccessibleDescription(/Enter your email/);
  await expect(secret).toHaveAccessibleDescription(/Enter a password/);
  await email.fill("missing-domain");
  await secret.fill("short");
  await submit.click();
  await expect(email).toHaveAccessibleDescription(/Enter a valid email address/);
  await expect(secret).toHaveAccessibleDescription(/Use 12–128 characters/);
  await expect(email).toHaveValue("missing-domain");
  await expect(secret).toHaveValue("short");

  await email.fill("wrong-credentials@lotline.invalid");
  await secret.fill(password);
  await submit.click();
  await expect(page.getByText("Email or password is incorrect.", { exact: true })).toBeVisible();
  await expect(email).toHaveValue("wrong-credentials@lotline.invalid");
  await expect(secret).toHaveValue(password);
  expect((await page.request.get("/api/account")).status()).toBe(401);
});

test("the fifth incorrect password shows the per-email sign-in pause", async ({ page }) => {
  await page.goto("/sign-in");
  const address = `paused-${crypto.randomUUID()}@lotline.invalid`;
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Password").fill(password);
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = page.waitForResponse((result) => result.url().endsWith("/api/auth/sign-in"));
    await page.getByRole("button", { name: "Sign in" }).click();
    expect((await response).status()).toBe(attempt === 4 ? 429 : 401);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
  }
  await expect(page.getByRole("heading", { name: "Sign-in paused" })).toBeVisible();
  await expect(page.getByText("Too many attempts. Try again in 15 minutes.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(address);
  await expect(page.getByLabel("Password")).toHaveValue(password);
});

test("the new live lot keeps its starting price separate from its first bid minimum", async ({ page }) => {
  await page.goto("/browse");
  await page.getByRole("link", { name: "Hasselblad 500C/M with 80 mm Planar" }).click();
  const auctionId = new URL(page.url()).pathname.split("/").at(-1);
  const { apiPort } = browserTestSettings();
  const response = await page.request.get(`http://127.0.0.1:${apiPort}/auctions/${auctionId}`);
  await expect(response).toBeOK();
  const lot = await response.json();
  expect(lot).toMatchObject({ status: "live", price_cents: 27_500, bid_count: 0 });
  expect([null, 28_000]).toContain(lot.minimum_cents);
});

test("sign-in only links to working verification and password recovery pages", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  for (const path of ["/verify", "/reset"]) {
    if (await page.locator(`a[href="${path}"]`).count()) {
      const response = await page.request.get(path);
      await expect.soft(response, `Sign-in links to ${path}`).toBeOK();
    }
  }
});
