import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fingerprint } from "../../web/lib/fingerprint.mjs";
import { formatUsd } from "../../web/lib/format.ts";

const vectors = JSON.parse(readFileSync(new URL("./baseline.json", import.meta.url), "utf8"));

test("public fingerprint vectors", async () => {
  for (const { text, sha256 } of vectors.fingerprints) {
    assert.equal(await fingerprint(text), sha256);
  }
});

test("USD formatting vectors", () => {
  for (const { cents, expected } of vectors.prices) {
    assert.equal(formatUsd(cents), expected);
  }
});
