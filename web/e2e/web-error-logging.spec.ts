import { spawn } from "node:child_process";
import { expect, test } from "@playwright/test";
import { browserTestSettings } from "../lib/env";

test("Next.js logs a safe event when a server request throws", async ({ request }) => {
  const port = browserTestSettings().port + 3;
  const origin = `http://127.0.0.1:${port}`;
  const upstream = `http://127.0.0.1:${port + 2}`;
  const privateFixture = "private-fixture@example.invalid";
  const preload = `
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input, init) => {
      if (String(input) === ${JSON.stringify(upstream + "/baseline/records")}) {
        throw new Error(${JSON.stringify(privateFixture)});
      }
      return originalFetch(input, init);
    };
  `;
  const server = spawn(process.execPath, [
    "--import", `data:text/javascript,${encodeURIComponent(preload)}`,
    "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port),
  ], {
    env: { NODE_ENV: "production", APP_ENV: "test", API_INTERNAL_URL: upstream },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const closed = new Promise<void>((resolve, reject) => {
    server.once("close", () => resolve());
    server.once("error", reject);
  });
  let output = "";
  server.stdout.setEncoding("utf8").on("data", (data: string) => { output += data; });
  server.stderr.setEncoding("utf8").on("data", (data: string) => { output += data; });
  try {
    await expect.poll(async () => {
      const response = await request.get(`${origin}/healthz`).catch(() => undefined);
      return response?.status();
    }).toBe(200);
    expect((await request.get(`${origin}/api/baseline/records`)).status()).toBe(500);
  } finally {
    server.kill();
    await closed;
  }
  expect(output).not.toContain(privateFixture);
  expect(output).toContain("web_request_failed");
});
