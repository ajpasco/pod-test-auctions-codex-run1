import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("both stack rules run with the checkout-local uv installation", (t) => {
  const checkout = mkdtempSync(join(tmpdir(), "lotline-rules-test-"));
  t.after(() => rmSync(checkout, { recursive: true, force: true }));
  for (const directory of ["bin", "path", ".pod/tools"]) {
    mkdirSync(join(checkout, directory), { recursive: true });
  }
  for (const filename of ["bin/rules", "bin/toolchain"]) {
    copyFileSync(new URL(`../../${filename}`, import.meta.url), join(checkout, filename));
  }
  for (const command of ["bash", "cut", "dirname"]) {
    const location = execFileSync("bash", ["-c", 'command -v "$1"', "lookup", command], {
      encoding: "utf8",
    }).trim();
    symlinkSync(location, join(checkout, "path", command));
  }
  writeFileSync(join(checkout, ".pod/tools/uv"), `#!/bin/bash
set -eu
if [[ $1 == --version ]]; then
  echo "uv 0.13.8"
else
  [[ $1 == run && $2 == --locked && $3 == --directory && $4 == api && $5 == python ]]
  [[ $6 == ../bin/stack_rules.py && $# == 7 ]]
  printf '%s\n' "$7"
fi
`, { mode: 0o755 });

  for (const stack of ["fastapi", "nextjs"]) {
    const result = execFileSync("bash", ["bin/rules", stack], {
      cwd: checkout,
      env: { PATH: join(checkout, "path") },
      encoding: "utf8",
    });
    assert.equal(result.trim(), stack);
  }
});
