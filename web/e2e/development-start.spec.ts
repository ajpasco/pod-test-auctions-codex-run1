import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";

test("development serves account routes with production build output present", async ({ page }, testInfo) => {
  // Use this build's output with a separate development cache and lock.
  const checkout = testInfo.outputPath("web");
  mkdirSync(checkout, { recursive: true });
  for (const path of ["app", "components", "lib", "public", "instrumentation.ts", "next.config.ts",
    "package.json", "proxy.ts", "tsconfig.json"]) {
    cpSync(path, join(checkout, path), { recursive: true });
  }
  cpSync(".next", join(checkout, ".next"), {
    recursive: true,
    filter: (path) => path !== join(".next", "dev") && path !== join(".next", "cache"),
  });

  const { apiPort } = browserTestSettings();
  const server = spawn("env", [
    "APP_ENV=development", `API_INTERNAL_URL=http://127.0.0.1:${apiPort}`, process.execPath,
    resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "0",
  ], { cwd: checkout, stdio: ["ignore", "pipe", "pipe"] });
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
    rmSync(checkout, { recursive: true, force: true });
  }
});
