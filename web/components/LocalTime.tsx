"use client";

import { useSyncExternalStore } from "react";
import { formatDate } from "../lib/format";

const subscribe = () => () => {};

export function LocalTime({ instant }: { instant: string }) {
  const label = useSyncExternalStore(
    subscribe,
    () => formatDate(instant),
    () => formatDate(instant, "UTC"),
  );
  return <time dateTime={instant}>{label}</time>;
}
