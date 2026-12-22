import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

test("version 1 opening evidence has the expected canonical bytes", () => {
  const entry = JSON.parse(readFileSync(new URL("./public-entries.json", import.meta.url), "utf8"));
  const { at, kind, lot, payload: { effectiveEnd, seller, startingPriceCents }, sequence } = entry;
  const canonical = JSON.stringify({
    at, kind, lot, payload: { effectiveEnd, seller, startingPriceCents }, sequence,
  });
  const fingerprint = createHash("sha256").update(entry.previousFingerprint + canonical).digest("hex");
  assert.equal(fingerprint, entry.fingerprint);
});
