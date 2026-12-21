import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const root = new URL("../../", import.meta.url);

test("OpenAPI regeneration uses the checkout-local uv installation", (t) => {
  const checkout = mkdtempSync(join(tmpdir(), "lotline-openapi-test-"));
  t.after(() => rmSync(checkout, { recursive: true, force: true }));
  for (const directory of ["bin", "path", ".pod/tools", "web"]) {
    mkdirSync(join(checkout, directory), { recursive: true });
  }
  for (const filename of ["bin/openapi", "bin/toolchain", "web/.node-version"]) {
    copyFileSync(new URL(filename, root), join(checkout, filename));
  }
  for (const command of ["bash", "cat", "cut", "dirname", "mktemp", "rm"]) {
    const location = execFileSync("bash", ["-c", 'command -v "$1"', "lookup", command], {
      encoding: "utf8",
    }).trim();
    symlinkSync(location, join(checkout, "path", command));
  }
  symlinkSync(process.execPath, join(checkout, "path/node"));
  writeFileSync(join(checkout, ".pod/tools/uv"), `#!/bin/bash
set -eu
if [[ $1 == --version ]]; then
  echo "uv 0.13.8"
else
  [[ $1 == run && $2 == --directory && $3 == api && $4 == --locked && $5 == python ]]
  echo '{"openapi":"3.1.0"}'
fi
`, { mode: 0o755 });
  writeFileSync(join(checkout, "path/npm"), `#!/bin/bash
set -eu
[[ $1 == --prefix && $2 == web && $3 == run && $4 == generate:api && $7 == -o ]]
cat "$6" > "$8"
`, { mode: 0o755 });

  const generated = join(checkout, "schema.ts");
  execFileSync("bash", ["bin/openapi", generated], {
    cwd: checkout,
    env: { PATH: join(checkout, "path"), TMPDIR: checkout },
    stdio: "pipe",
  });
  assert.equal(readFileSync(generated, "utf8"), '{"openapi":"3.1.0"}\n');
});
