const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatUsd(cents: number): string {
  return dollars.format(cents / 100);
}

export function usdInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatDate(date: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
    timeZoneName: "short",
  }).formatToParts(new Date(date));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.month} ${values.day}, ${values.hour}:${values.minute} ${values.dayPeriod} ${values.timeZoneName}`;
}

export function formatCountdown(seconds: number): string {
  const remaining = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(remaining / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  if (hours >= 1) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m ${remaining % 60}s`;
}

export function dateTimeInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localStartChoices(local: string): string[] {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/u.test(local)) return [];
  const date = new Date(local);
  // A DST gap rolls the clock forward. A fold presents both distinct instants.
  if (!Number.isFinite(date.valueOf()) || dateTimeInput(date.toISOString()) !== local) return [];
  const nextDay = new Date(date.valueOf() + 24 * 60 * 60 * 1000);
  const shift = nextDay.getTimezoneOffset() - date.getTimezoneOffset();
  const repeated = new Date(date.valueOf() + shift * 60 * 1000).toISOString();
  return shift > 0 && dateTimeInput(repeated) === local
    ? [date.toISOString(), repeated]
    : [date.toISOString()];
}
