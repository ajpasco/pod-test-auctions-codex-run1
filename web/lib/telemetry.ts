import type { ErrorEvent } from "@sentry/nextjs";

const eventNames = ["web_request_failed", "web_render_failed", "controlled_error"];

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const message = event.message && eventNames.includes(event.message)
    ? event.message
    : "web_request_failed";
  return {
    type: event.type,
    event_id: event.event_id,
    timestamp: event.timestamp,
    level: event.level,
    environment: event.environment,
    message,
    fingerprint: [message],
  };
}
