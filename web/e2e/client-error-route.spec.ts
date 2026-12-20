import { expect, test } from "@playwright/test";

test("the browser has no public Sentry reporting endpoint", async ({ request }) => {
  const response = await request.post("/api/client-error", {
    headers: { "sec-fetch-site": "same-origin" },
  });

  expect(response.status()).toBe(404);
});
