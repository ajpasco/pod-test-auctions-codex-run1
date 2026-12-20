import { check } from "k6";
import exec from "k6/execution";
import http from "k6/http";
import { Counter, Trend } from "k6/metrics";
import ws from "k6/ws";
import { SharedArray } from "k6/data";
import { target, path } from "./target.js";

const origin = target();
const socket = origin.replace(/^http/, "ws") + path("LOT_SOCKET_PATH");
const bid = origin + path("LOT_BID_PATH");
const fixtures = new SharedArray("reviewed bids", () => JSON.parse(open(__ENV.PROOF_BIDS_FILE)));
const updates = new Trend("public_update_ms", true);
const connected = new Counter("connected_viewers");
const accepted = new Counter("accepted_bids");

export const options = {
  scenarios: {
    viewers: { executor: "per-vu-iterations", vus: 1000, iterations: 1, maxDuration: "60s", exec: "view" },
    bids: {
      executor: "constant-arrival-rate",
      rate: 50,
      timeUnit: "1s",
      duration: "20s",
      startTime: "10s",
      preAllocatedVUs: 55,
      exec: "place",
    },
  },
  thresholds: {
    "http_req_duration{scenario:bids}": ["p(95)<=500"],
    "dropped_iterations{scenario:bids}": ["count==0"],
    checks: ["rate==1"],
    connected_viewers: ["count==1000"],
    accepted_bids: ["count>0"],
    public_update_ms: ["max<=1000"],
  },
};

export function view() {
  let sawUpdate = false;
  const result = ws.connect(socket, {}, (connection) => {
    connection.on("open", () => connected.add(1));
    connection.on("message", (raw) => {
      const message = JSON.parse(raw);
      if (message.type === "revision" && typeof message.committed_at === "string") {
        const elapsed = Date.now() - Date.parse(message.committed_at);
        if (Number.isFinite(elapsed) && elapsed >= 0) {
          updates.add(elapsed);
          sawUpdate = true;
        }
      }
    });
    connection.setTimeout(() => connection.close(), 45000);
  });
  check(result, { "viewer upgraded and observed a revision": (response) => response?.status === 101 && sawUpdate });
}

export function place() {
  const fixture = fixtures[exec.scenario.iterationInTest];
  if (!fixture) throw new Error("Provide at least 1,000 reviewed submissions in PROOF_BIDS_FILE");
  const result = http.post(bid, JSON.stringify(fixture.body), {
    redirects: 0,
    headers: {
      "Content-Type": "application/json",
      Cookie: fixture.cookie,
      "X-CSRF-Token": fixture.csrf,
    },
  });
  const expected = result.status === fixture.expectedStatus;
  if (expected && result.status >= 200 && result.status < 300) accepted.add(1);
  check(result, { "bid returned the fixture outcome": () => expected });
}
