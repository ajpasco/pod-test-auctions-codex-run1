import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { sessionCookieName } from "../lib/api";
import { browserTestSettings } from "../lib/env";

async function signIn(page: Page, role: "admin" | "bidder") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`demo-${role}@lotline.invalid`);
  await page.getByLabel("Password").fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/browse$/);
}

test("admin can review completed actions and their context at both widths", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  await page.getByRole("link", { name: "Admin log" }).click();
  await expect(page.getByRole("heading", { name: "Admin log" })).toBeVisible();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const action of [
      "Invite sent", "Listing removed", "Account suspended", "Account restored", "Rating removed",
    ]) {
      const entry = page.locator("ul.rows > li").filter({ hasText: action }).first();
      await expect(entry).toBeVisible();
      await expect(entry).toContainText("Sample Admin");
      await expect(entry.locator("time")).toHaveAttribute("datetime", /T/);
    }
    await expect(page.getByText("Sample ownership review")).toBeVisible();
    expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the audit page is private to admins", async ({ page }) => {
  expect((await page.goto("/admin/audit"))?.status()).toBe(404);
  await signIn(page, "bidder");
  expect((await page.goto("/admin/audit"))?.status()).toBe(404);
  await expect(page.getByText("Sample ownership review")).toHaveCount(0);
});

test("retry reloads the admin log after a failed read", async ({ page, request, context }) => {
  const { port, apiPort } = browserTestSettings();
  const host = "::1";
  const webPort = port + 3;
  const upstreamPort = port + 2;
  const base = `http://[${host}]:${webPort}`;
  let auditAvailable = false;
  const upstream = createServer(async ({ url, headers }, response) => {
    if (url?.startsWith("/admin/actions") && !auditAvailable) {
      response.writeHead(503, { "Content-Type": "application/json" })
        .end('{"code":"database_unavailable"}');
      return;
    }
    const result = await request.get(`http://127.0.0.1:${apiPort}${url}`, {
      headers: headers.cookie ? { Cookie: headers.cookie } : undefined,
    });
    response.writeHead(result.status(), { "Content-Type": "application/json" })
      .end(await result.text());
  });
  upstream.listen(upstreamPort, host);
  await once(upstream, "listening");
  const web = spawn("env", [
    `API_INTERNAL_URL=http://[${host}]:${upstreamPort}`, process.execPath,
    "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(webPort),
  ], { stdio: "ignore" });
  const exited = once(web, "exit");

  try {
    await signIn(page, "admin");
    await expect.poll(async () => request.get(`${base}/healthz`).then((res) => res.ok()).catch(() => false))
      .toBe(true);
    const session = (await context.cookies()).find(({ name }) => name === `${sessionCookieName}_local_${port}`);
    expect(session).toBeDefined();
    await context.addCookies([{
      ...session!,
      name: `${sessionCookieName}_local_default`,
      domain: `[${host}]`,
    }]);
    const url = `${base}/admin/audit`;
    await page.goto(url);
    const alert = page.getByRole("region", { name: "Admin log" }).getByRole("alert");
    await expect(alert).toHaveText("That didn’t go through. Try again.");
    await expect(page.getByText("Sample ownership review")).toHaveCount(0);

    auditAvailable = true;
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(page.getByText("Sample ownership review")).toBeVisible();
    await expect(alert).toHaveCount(0);
    await expect(page).toHaveURL(url);
  } finally {
    web.kill();
    await exited;
    upstream.closeAllConnections();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
});

test("restoring the audit document rechecks a session changed in another tab", async ({ page, context }) => {
  await signIn(page, "admin");
  await page.goto("/admin");
  const open = page.waitForRequest((request) =>
    request.isNavigationRequest() && new URL(request.url()).pathname === "/admin/audit",
  );
  await page.getByRole("link", { name: "Admin log" }).click();
  await open;

  const entry = page.getByText("Sample ownership review");
  await expect(entry).toBeVisible();
  // The suite's Chromium defaults disable the back-forward cache.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(entry).toBeHidden();

  const other = await context.newPage();
  await signIn(other, "bidder");
  const restored = page.waitForResponse((response) =>
    response.request().isNavigationRequest() && new URL(response.url()).pathname === "/admin/audit",
  );
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  expect((await restored).status()).toBe(404);
  await expect(entry).toHaveCount(0);
});

test("the audit identifies the removed rating within its order", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/audit");
  const entry = page.locator("ul.rows > li").filter({ hasText: "Rating removed" });
  await expect(entry).toContainText(/Order \d+ · Rating #1000002/);
});

test("the audit identifies the removed listing alongside its title", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/audit");
  const entry = page.getByRole("listitem").filter({ hasText: "Sample ownership review" });
  await expect(entry).toContainText(/Sample Marantz receiver · Listing #1000002/);
});

test("the invite confirmation opens the audit log on desktop and phone", async ({ page }) => {
  await signIn(page, "admin");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/admin/invite");
    const recipient = `audit-browser-${crypto.randomUUID()}@example.com`;
    await page.getByLabel("Email").fill(recipient);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByRole("heading", { name: "Invite sent" })).toBeVisible();
    const header = page.locator("header");
    if (width === 390) await header.locator("summary").click();
    await expect(header.getByRole("link", { name: "Invite", exact: true })).toBeVisible();
    if (width === 390) await header.locator("summary").click();
    const openAudit = page.getByRole("link", { name: "View admin log", exact: true });
    await expect(openAudit).toBeVisible();
    await openAudit.click();
    await expect(page).toHaveURL(/\/admin\/audit$/);
    const entry = page.getByRole("listitem").filter({ hasText: recipient });
    await expect(entry).toContainText("Invite queued");

    if (width === 390) await page.locator("header summary").click();
    await expect(page.locator("header").getByRole("link", { name: "Invite", exact: true })).toBeVisible();
  }
});

test("the audit distinguishes two invitations sent to the same address", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/invite");
  const recipient = `repeat-audit-${crypto.randomUUID()}@example.com`;
  for (let index = 0; index < 2; index++) {
    await page.getByLabel("Email").fill(recipient);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByRole("heading", { name: "Invite sent" })).toBeVisible();
    if (index === 0) await page.getByRole("button", { name: "Send another invitation" }).click();
  }
  await page.getByRole("link", { name: "View admin log" }).click();
  const entries = page.getByRole("listitem").filter({ hasText: recipient });
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText(/Invitation #\d+/);
  await expect(entries.nth(1)).toContainText(/Invitation #\d+/);
  const ids = (await entries.allTextContents()).map((entry) => entry.match(/Invitation #(\d+)/)?.[1]);
  expect(new Set(ids).size).toBe(2);
});
