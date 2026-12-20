import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

const skip = "Slow tests skipped on GitHub; they run on this computer before each merge.\n";

test("regression policy matches only the founder's exact setting and CI flag", () => {
  for (const [setting, ci, expected] of [
    ["GitHub", "true", ""],
    ["GitHub", "", ""],
    ["this computer", "true", skip],
    ["this computer", "false", ""],
    ["this computer", "TRUE", ""],
  ]) {
    assert.equal(
      execFileSync("bash", ["bin/test-policy", "-"], {
        input: `# Spec\nFull tests on: ${setting}\n`,
        encoding: "utf8",
        env: { ...process.env, GITHUB_ACTIONS: ci },
      }),
      expected,
    );
  }
});

test("setup isolates Docker projects and data by checkout and environment", () => {
  const identity = (checkout, mode) =>
    execFileSync("bash", ["bin/db", mode, "identity"], {
      cwd: checkout,
      encoding: "utf8",
    }).trim().split("\n");
  const development = identity(".", "development");
  const testing = identity(".", "test");
  assert.notEqual(development[0], "lotline");
  assert.notEqual(development[0], testing[0]);
  assert.notEqual(development[1], testing[1]);
  assert.notEqual(development[2], "54329");
  assert.notEqual(testing[2], "54329");
});
