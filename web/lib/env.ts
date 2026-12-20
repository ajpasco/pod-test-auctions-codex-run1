const placeholder = /placeholder|replace.?me|change.?me|your[-_]|example\.(com|net|org)|^dummy|^todo|^test$/i;

function url(name: string, value: string | undefined, protocols: string[]): URL {
  if (!value || placeholder.test(value) || !URL.canParse(value)) {
    throw new Error(`${name} is missing or a placeholder`);
  }
  const parsed = new URL(value);
  if (!protocols.includes(parsed.protocol)) {
    throw new Error(`${name} has an unsupported protocol`);
  }
  return parsed;
}

export function webSettings() {
  const environment = process.env.APP_ENV;
  if (!environment || !["development", "test", "staging", "production"].includes(environment)) {
    throw new Error("APP_ENV must be development, test, staging or production");
  }
  const hosted = environment === "staging" || environment === "production";
  const appHost = hosted ? url("APP_HOST", process.env.APP_HOST, ["https:"]).origin : undefined;
  const sentryDsn = hosted
    ? url("SENTRY_DSN_WEB", process.env.SENTRY_DSN_WEB, ["https:"]).toString()
    : undefined;
  const apiUrl = url("API_INTERNAL_URL", process.env.API_INTERNAL_URL, ["http:", "https:"]);
  if (apiUrl.username || apiUrl.password || apiUrl.pathname !== "/" || apiUrl.search || apiUrl.hash) {
    throw new Error("API_INTERNAL_URL must be an origin");
  }
  return { apiUrl, appHost, environment, hosted, sentryDsn };
}

export function developmentServer(): boolean {
  return process.env.NODE_ENV === "development";
}

export function browserTestSettings() {
  const browser = process.env.PLAYWRIGHT_BROWSER ?? "chromium";
  if (browser !== "chromium") throw new Error("PLAYWRIGHT_BROWSER must be chromium");
  const port = Number(process.env.POD_PORT ?? "3000") + 4;
  return { browser, port, apiPort: port + 1 } as const;
}
