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
