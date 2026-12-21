import { check } from "k6";
import { browser } from "k6/browser";
import { target, path } from "./target.js";

const origin = target();
const pagePath = path("PAGE_PATH");

export const options = {
  scenarios: {
    browser: {
      executor: "shared-iterations",
      vus: 5,
      iterations: 50,
      options: { browser: { type: "chromium" } },
    },
  },
  thresholds: { browser_web_vital_lcp: ["p(95)<=2000"], checks: ["rate==1"] },
};

export default async function () {
  const page = await browser.newPage();
  try {
    const response = await page.goto(origin + pagePath, { waitUntil: "load" });
    check(response, { "page returned 200": (result) => result?.status() === 200 });
  } finally {
    await page.close();
  }
}
