import * as Sentry from "@sentry/nextjs";
import { webSettings } from "./lib/env";
import { scrubEvent } from "./lib/telemetry";

export function register() {
  const settings = webSettings();
  if (settings.sentryDsn) {
    Sentry.init({
      dsn: settings.sentryDsn,
      environment: settings.environment,
      defaultIntegrations: false,
      beforeSend: scrubEvent,
    });
  }
}

export function onRequestError() {
  Sentry.captureMessage("web_request_failed", "error");
}
