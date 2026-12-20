import type { ErrorEvent } from "@sentry/nextjs";

export const requestErrorEvent = "web_request_failed";
const eventNames = [requestErrorEvent, "web_render_failed", "controlled_error"];

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const message = event.message && eventNames.includes(event.message)
    ? event.message
    : requestErrorEvent;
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
