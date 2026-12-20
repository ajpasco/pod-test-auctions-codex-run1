import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";

for (const [description, settings] of [
  ["missing", {}],
  ["placeholder", { APP_HOST: "replace-me" }],
] as const) {
  test(`the built web server exits for a ${description} production host`, () => {
    const server = spawnSync(process.execPath, [
      "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "0",
    ], {
      env: {
        NODE_ENV: "production",
        APP_ENV: "production",
        API_INTERNAL_URL: "https://api.lotline.invalid",
        SENTRY_DSN_WEB: "https://publickey@errors.invalid/sentry/123",
        ...settings,
      },
      encoding: "utf8",
      timeout: 5_000,
    });
    expect(server.error).toBeUndefined();
    expect(server.status).toBe(1);
    expect(server.stderr).toContain("APP_HOST is missing or a placeholder");
  });
}
