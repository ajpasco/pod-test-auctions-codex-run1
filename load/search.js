import { check } from "k6";
import http from "k6/http";
import { target, path } from "./target.js";

const origin = target();
const search = path("SEARCH_PATH");

export const options = {
  vus: 10,
  duration: "30s",
  thresholds: { http_req_duration: ["p(95)<=1000"], checks: ["rate==1"] },
};

export default function () {
  const response = http.get(origin + search, { redirects: 0 });
  check(response, { "search returned 200": (result) => result.status === 200 });
}
