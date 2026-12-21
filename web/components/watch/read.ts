import { cache } from "react";
import { readWatchlist } from "../../lib/api";
import { webSettings } from "../../lib/env";
import { currentSession } from "../../lib/session";

export const currentWatchlist = cache(async () => {
  const session = await currentSession();
  return session ? readWatchlist(webSettings().apiUrl, session) : null;
});

export type WatchViewer = {
  accountId: number;
  watched: number[];
};
