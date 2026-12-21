import assert from "node:assert/strict";
import test from "node:test";
import { webSettings } from "../../web/lib/env.ts";

test("web settings require HTTPS except for loopback APIs in development and test", () => {
  process.env.APP_HOST = "https://lotline.invalid";
  process.env.SENTRY_DSN_WEB = "https://publickey@errors.invalid/sentry/123";

  for (const environment of ["staging", "production", "development", "test"]) {
    process.env.APP_ENV = environment;
    process.env.API_INTERNAL_URL = "https://api.lotline.invalid:8443";
    assert.equal(webSettings().apiUrl.origin, process.env.API_INTERNAL_URL);

    for (const origin of [
      "http://api.lotline.invalid",
      "http://localhost.lotline.invalid",
      "http://127.0.0.1.lotline.invalid",
      "http://10.0.0.1",
    ]) {
      process.env.API_INTERNAL_URL = origin;
      assert.throws(() => webSettings(), /API_INTERNAL_URL must use HTTPS/, `${environment}: ${origin}`);
    }

    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      const origin = `http://${host}:3001`;
      process.env.API_INTERNAL_URL = origin;
      if (environment === "development" || environment === "test") {
        assert.equal(webSettings().apiUrl.origin, origin);
      } else {
        assert.throws(() => webSettings(), /API_INTERNAL_URL must use HTTPS/, `${environment}: ${origin}`);
      }
    }
  }
});
