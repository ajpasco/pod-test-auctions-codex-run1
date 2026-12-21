import { defineConfig } from "@playwright/test";
import { browserTestSettings } from "./lib/env";

const { browser, port, apiPort } = browserTestSettings();
const web = `http://127.0.0.1:${port}`;
const api = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: web, browserName: browser, headless: true },
  webServer: [
    {
      command: `uv run --directory ../api --locked python -m app.serve --port ${apiPort}`,
      url: `${api}/healthz`,
    },
    {
      command: "uv run --directory ../api --locked python -m app.worker --photos-only",
      url: `${api}/healthz/worker`,
    },
    {
      command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
      url: `${web}/healthz`,
      env: { API_INTERNAL_URL: api },
    },
    {
      command: `npm run start -- --hostname 127.0.0.1 --port ${apiPort + 1}`,
      url: `http://127.0.0.1:${apiPort + 1}/healthz`,
      env: { API_INTERNAL_URL: api },
    },
  ],
});
