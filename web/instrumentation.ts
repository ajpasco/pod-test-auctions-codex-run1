import * as Sentry from "@sentry/nextjs";
import { developmentServer, webSettings } from "./lib/env";
import { requestErrorEvent, scrubEvent } from "./lib/telemetry";

export function register() {
  const settings = webSettings();
  if (!developmentServer()) {
    // Next can write request exceptions before calling onRequestError.
    const writeError = console.error.bind(console);
    console.error = () => writeError(requestErrorEvent);
  }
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
  Sentry.captureMessage(requestErrorEvent, "error");
}
