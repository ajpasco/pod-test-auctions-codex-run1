import { expect, test } from "@playwright/test";

test("settings keeps a failed draft, confirms a retry and reloads the saved choices", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.getByRole("link", { name: "Account settings" }).click();
  await expect(page.getByRole("heading", { name: "Account settings" })).toBeVisible();
  await expect(page.getByText("Sample Seller · demo-seller@lotline.invalid")).toBeVisible();
  await expect(page.getByText("Won, sold, listing removed, unpaid-order and account access messages stay on.")).toBeVisible();
  const outbid = page.getByRole("checkbox", { name: "Outbid" });
  const initial = await outbid.isChecked();
  await outbid.setChecked(!initial);
  const save = page.getByRole("button", { name: "Save preferences" });
  await page.route("**/api/account/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.fulfill({ status: 503, json: { code: "unexpected_error" } });
    } else {
      await route.continue();
    }
  }, { times: 1 });
  await save.click();
  await expect(page.getByRole("form", { name: "Email preferences" }).getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(outbid).toBeChecked({ checked: !initial });
  await save.click();
  await expect(page.getByRole("heading", { name: "Preferences saved" })).toBeVisible();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await page.reload();
  await expect(outbid).toBeChecked({ checked: !initial });
  await outbid.setChecked(initial);
  await save.click();
  await page.getByRole("link", { name: "Back to settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  expect((await page.request.get("/api/account/settings")).status()).toBe(401);
});

test("an open settings form cannot save into an account signed in from another tab", async ({ page, context }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-bidder@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await page.goto("/settings");

  const other = await context.newPage();
  await other.goto("/settings");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/\/browse$/);
  await other.goto("/sign-in");
  await other.getByLabel("Email").fill("demo-admin@lotline.invalid");
  await other.getByLabel("Password").fill("Lotline sample account 2026");
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other).toHaveURL(/\/browse$/);
  const saved = await other.request.get("/api/account/settings");
  await expect(saved).toBeOK();
  const before = await saved.json();

  const outbid = page.getByRole("checkbox", { name: "Outbid" });
  await outbid.setChecked(!before.outbid);
  const response = page.waitForResponse((result) =>
    result.url().endsWith("/api/account/settings") && result.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Save preferences" }).click();
  expect((await response).status()).toBe(409);
  await expect(page.getByRole("form", { name: "Email preferences" }).getByRole("alert")).toHaveText("Your signed-in account changed. Reopen settings and try again.");
  await expect(outbid).toBeChecked({ checked: !before.outbid });
  expect(await (await other.request.get("/api/account/settings")).json()).toEqual(before);

  await page.getByRole("link", { name: "Account settings" }).click();
  await expect(page.getByText(/demo-admin@lotline\.invalid/)).toBeVisible();
  await expect(outbid).toBeChecked({ checked: before.outbid });
});

test("the private settings proxy returns the account header required for a save", async ({ page, baseURL }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-seller@lotline.invalid");
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);

  const loaded = await page.request.get("/api/account/settings");
  await expect(loaded).toBeOK();
  expect(loaded.headers()["cache-control"]).toBe("no-store");
  const account = loaded.headers()["x-settings-account"];
  expect(account).toBeTruthy();
  const choices = await loaded.json();
  const saved = await page.request.patch("/api/account/settings", {
    headers: { Origin: baseURL!, "X-CSRF-Protection": "1", "X-Settings-Account": account },
    data: choices,
  });
  await expect(saved).toBeOK();
  expect(await saved.json()).toEqual(choices);
});
