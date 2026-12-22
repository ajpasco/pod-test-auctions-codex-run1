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

function sentryDsn(value: string | undefined): string {
  const parsed = url("SENTRY_DSN_WEB", value, ["https:"]);
  if (
    !/^\w+$/.test(parsed.username) || !/^\w*$/.test(parsed.password)
    || !/\/[1-9]\d*$/.test(parsed.pathname) || parsed.search || parsed.hash
  ) {
    throw new Error("SENTRY_DSN_WEB must include a Sentry public key and project ID");
  }
  return parsed.toString();
}

export function webSettings() {
  const environment = process.env.APP_ENV;
  if (!environment || !["development", "test", "staging", "production"].includes(environment)) {
    throw new Error("APP_ENV must be development, test, staging or production");
  }
  const hosted = environment === "staging" || environment === "production";
  const appHost = hosted ? url("APP_HOST", process.env.APP_HOST, ["https:"]).origin : undefined;
  const monitoringDsn = hosted ? sentryDsn(process.env.SENTRY_DSN_WEB) : undefined;
  const apiUrl = url("API_INTERNAL_URL", process.env.API_INTERNAL_URL, ["http:", "https:"]);
  if (apiUrl.username || apiUrl.password || apiUrl.pathname !== "/" || apiUrl.search || apiUrl.hash) {
    throw new Error("API_INTERNAL_URL must be an origin");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(apiUrl.hostname);
  if (apiUrl.protocol === "http:" && (hosted || !loopback)) {
    throw new Error("API_INTERNAL_URL must use HTTPS except for loopback in development and test");
  }
  return { apiUrl, appHost, environment, hosted, sentryDsn: monitoringDsn };
}

export function developmentServer(): boolean {
  return process.env.NODE_ENV === "development";
}

export function webServerPort(): string {
  return process.env.PORT ?? "3000";
}

export function setDefaultWebServerMode(dev: boolean): void {
  if (process.env.NODE_ENV === undefined) {
    Object.assign(process.env, { NODE_ENV: dev ? "development" : "production" });
  }
}

export function browserTestSettings() {
  const browser = process.env.PLAYWRIGHT_BROWSER ?? "chromium";
  if (browser !== "chromium") throw new Error("PLAYWRIGHT_BROWSER must be chromium");
  const port = Number(process.env.POD_PORT ?? "3000") + 4;
  return { browser, port, apiPort: port + 1 } as const;
}
