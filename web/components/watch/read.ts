import { cache } from "react";
import { readWatchlist } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { currentSession } from "../../lib/session";

export const currentWatchlist = cache(async () => {
  const session = await currentSession();
  if (!session) return null;
  const watchlist = await readWatchlist(webSettings().apiUrl, session);
  return { ...watchlist, snapshot: crypto.randomUUID() };
});

export type WatchViewer = {
  accountId: number;
  watched: number[];
  snapshot: string;
};
