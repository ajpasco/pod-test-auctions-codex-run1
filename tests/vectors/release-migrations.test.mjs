import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../../", import.meta.url);

test("changes to the Alembic environment trigger the release backup gate", () => {
  const config = readFileSync(new URL("release.config", root), "utf8");
  const glob = /^release\.migrations=(.*)$/m.exec(config)?.[1];
  assert.ok(glob);
  const paths = execFileSync("git", ["ls-files", "--", `:(top,glob)${glob}`], {
    cwd: root,
    encoding: "utf8",
  }).trim().split("\n");
  assert.ok(paths.includes("api/alembic/env.py"));
});
