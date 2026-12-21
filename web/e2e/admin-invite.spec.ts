import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, role: "admin" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${role}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("an admin can correct an invalid address and send an invitation", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/invite");
  const email = page.getByLabel("Email");
  const submit = page.getByRole("button", { name: "Send invitation" });
  await expect(page.getByRole("heading", { name: "Invite a user" })).toBeVisible();
  await submit.click();
  await expect(email).toHaveAccessibleDescription(/Enter your email/);
  await email.fill("missing-domain");
  await submit.click();
  await expect(email).toHaveAccessibleDescription(/Enter a valid email address/);
  await expect(email).toHaveValue("missing-domain");

  const recipient = `browser-${crypto.randomUUID()}@example.com`;
  await email.fill(recipient);
  await submit.click();
  await expect(page.getByRole("heading", { name: "Invite sent" })).toBeVisible();
  await expect(page.getByText(`${recipient} can use the invite once in the next seven days.`)).toBeVisible();
});

test("the daily limit leaves the entered address available", async ({ page }) => {
  await signIn(page, "admin");
  await page.route("**/api/admin/invites", (route) => route.fulfill({
    status: 429,
    json: { code: "invite_limit_reached", field: null },
  }));
  await page.goto("/admin/invite");
  const email = page.getByLabel("Email");
  await email.fill("limit@example.com");
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invite limit reached. Try again tomorrow.");
  await expect(email).toHaveValue("limit@example.com");
});

test("a signed-out visitor and a bidder cannot reach the invite form", async ({ page }) => {
  for (const role of ["visitor", "bidder"] as const) {
    if (role === "bidder") await signIn(page, role);
    await page.goto("/admin/invite");
    await expect(page.getByRole("button", { name: "Send invitation" })).toHaveCount(0);
  }
});

test("retry after a lost response reuses the confirmed invitation", async ({ page }) => {
  await signIn(page, "admin");
  const submissions: string[] = [];
  await page.route("**/api/admin/invites", async (route) => {
    submissions.push(route.request().postDataJSON().submission_id);
    if (submissions.length === 1) {
      const original = route.request();
      const response = await page.request.post(original.url(), {
        headers: await original.allHeaders(),
        data: original.postDataJSON(),
      });
      expect(response.ok()).toBe(true);
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await page.goto("/admin/invite");
  const recipient = `retry-${crypto.randomUUID()}@example.com`;
  await page.getByLabel("Email").fill(recipient);
  const submit = page.getByRole("button", { name: "Send invitation" });
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await expect(page.getByLabel("Email")).toHaveValue(recipient);
  await submit.click();
  await expect(page.getByRole("heading", { name: "Invite sent" })).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toMatch(/^[\da-f-]{36}$/);
  expect(submissions[1]).toBe(submissions[0]);
});

test("an admin can reopen the limited form or return to the admin landing", async ({ page }) => {
  await signIn(page, "admin");
  await page.route("**/api/admin/invites", (route) => route.fulfill({
    status: 429,
    json: { code: "invite_limit_reached", field: null },
  }));
  await page.goto("/admin/invite");
  const email = page.getByLabel("Email");
  const submit = page.getByRole("button", { name: "Send invitation" });
  const navigation = page.getByRole("navigation", { name: "Marketplace", exact: true });
  const limitHeading = page.getByRole("heading", { name: "Daily invite limit reached" });

  await email.fill("limit@example.com");
  await submit.click();
  await expect(limitHeading).toBeFocused();
  await expect(email).toBeHidden();
  await navigation.getByRole("link", { name: "Invite a user" }).click();
  await expect(email).toBeVisible();
  await expect(email).toHaveValue("limit@example.com");
  await submit.click();
  await page.getByRole("link", { name: "Return to admin" }).click();
  await expect(page.getByRole("heading", { name: "Marketplace admin" })).toBeVisible();

  await page.getByRole("link", { name: "Invite a user" }).click();
  await navigation.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Marketplace admin" })).toBeVisible();
});

test("editing only the address case preserves the submission ID", async ({ page }) => {
  await signIn(page, "admin");
  const submissions: string[] = [];
  await page.route("**/api/admin/invites", async (route) => {
    submissions.push(route.request().postDataJSON().submission_id);
    if (submissions.length === 1) {
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await page.goto("/admin/invite");
  const recipient = `case-retry-${crypto.randomUUID()}@example.com`;
  const email = page.getByLabel("Email");
  const submit = page.getByRole("button", { name: "Send invitation" });
  await email.fill(recipient);
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That didn’t go through. Try again.");
  await email.fill(recipient.toUpperCase());
  await submit.click();
  await expect(page.getByRole("heading", { name: "Invite sent" })).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toMatch(/^[\da-f-]{36}$/);
  expect(submissions[1]).toBe(submissions[0]);
});

test("the invitation header links back to admin on desktop and mobile", async ({ page }) => {
  await signIn(page, "admin");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/admin/invite");
    const header = page.locator("header");
    const profile = header.getByRole("link", { name: "Account settings" });
    await expect(profile).toBeVisible();
    await expect(profile).toHaveAttribute("href", "/admin");
    if (width === 390) {
      await header.getByText("Menu", { exact: true }).click();
      await expect(header.getByRole("link", { name: "Admin", exact: true })).toBeVisible();
    }
    await header.getByRole("link", { name: "Lotline" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Marketplace admin" })).toBeVisible();
  }
});
