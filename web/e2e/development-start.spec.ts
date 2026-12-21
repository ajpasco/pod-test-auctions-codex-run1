import { spawn } from "node:child_process";
import { once } from "node:events";
import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";

test("development serves account routes with production build output present", async ({ page }) => {
  const { apiPort } = browserTestSettings();
  const server = spawn("env", [
    "APP_ENV=development", `API_INTERNAL_URL=http://127.0.0.1:${apiPort}`, process.execPath,
    "node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "0",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  const closed = once(server, "close");
  let output = "";
  server.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  server.stderr.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  try {
    let origin: string | undefined;
    await expect.poll(() => {
      origin = output.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
      return Boolean(origin && output.includes("Ready in"));
    }, { timeout: 10_000 }).toBe(true);

    const signIn = await page.goto(`${origin}/sign-in`);
    expect.soft(signIn?.status()).toBe(200);
    await expect.soft(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible({ timeout: 2000 });

    const join = await page.goto(`${origin}/join`);
    expect(join?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Invite unavailable" })).toBeVisible();
  } finally {
    server.kill();
    await closed;
  }
});
