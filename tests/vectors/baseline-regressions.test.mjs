import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const root = new URL("../../", import.meta.url);

test("Compose waits for PostgreSQL to accept TCP connections", () => {
  const config = JSON.parse(execFileSync("docker", ["compose", "config", "--format", "json"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, LOTLINE_LOCAL_DB: "lotline_probe", LOTLINE_LOCAL_PASSWORD: "probe-fixture" },
  }));
  // The PostgreSQL entrypoint starts a socket-only server while initializing a new volume.
  const probe = config.services.db.healthcheck.test.join(" ");
  assert.match(probe, /\bpg_isready\b/);
  assert.match(probe, /(?:^|\s)(?:-h\s+|--host[=\s]+)127\.0\.0\.1(?:\s|$)/);
});

test("fresh clone setup installs hooks and migrates without disturbing a running instance", (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "lotline-setup-test-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const checkout = join(scratch, "checkout");
  const run = (program, args, options) => execFileSync(program, args, {
    encoding: "utf8", ...options,
  }).trim();
  run("git", ["clone", "--quiet", "--no-tags", "--depth=1", root.href, checkout], { cwd: root });
  const basePort = Number(process.env.POD_PORT);
  const env = { ...process.env, APP_ENV: "development", POD_PORT: basePort ? String(basePort + 4) : "" };
  const [project, database, port] = run("bin/db", ["development", "identity"], {
    cwd: checkout, env,
  }).split("\n");
  const existing = `lotline-setup-${randomUUID()}`;
  const compose = (name, dbPort, args) => run("docker", [
    "compose", "--project-name", name, "--file", "compose.yaml", ...args,
  ], {
    cwd: checkout,
    env: { ...env, LOTLINE_LOCAL_DB: database, LOTLINE_LOCAL_PASSWORD: "setup-fixture", LOTLINE_DB_PORT: dbPort },
  });
  const query = (name, dbPort, sql) => compose(name, dbPort, [
    "exec", "-T", "db", "psql", "--no-psqlrc", "-v", "ON_ERROR_STOP=1",
    "-At", "-U", "lotline_local", "-d", database, "-c", sql,
  ]);
  const existingPort = "0";
  try {
    compose(existing, existingPort, ["up", "-d", "--wait"]);
    query(existing, existingPort, "CREATE TABLE setup_sentinel (value integer); INSERT INTO setup_sentinel VALUES (42)");
    const address = compose(existing, existingPort, ["port", "db", "5432"]);

    run("bin/setup", [], { cwd: checkout, env });
    assert.equal(run("git", ["config", "--worktree", "--get", "core.hooksPath"], { cwd: checkout }), "hooks");
    const databaseUrl = run("bin/db", ["development", "url"], { cwd: checkout, env });
    run("bin/toolchain", ["uv", "run", "--directory", "api", "--locked", "alembic", "current", "--check-heads"], {
      cwd: checkout, env: { ...env, DATABASE_URL: databaseUrl },
    });
    assert.equal(query(project, port, "SELECT to_regclass('setup_sentinel') IS NULL"), "t");
    assert.notEqual(compose(project, port, ["port", "db", "5432"]), address);
    assert.equal(compose(existing, existingPort, ["port", "db", "5432"]), address);
    assert.equal(query(existing, existingPort, "SELECT value FROM setup_sentinel"), "42");
  } finally {
    try {
      compose(project, port, ["down", "--volumes"]);
    } finally {
      compose(existing, existingPort, ["down", "--volumes"]);
    }
  }
});

test("hosted web settings require a usable Sentry project DSN", () => {
  const check = 'import { webSettings } from "./web/lib/env.ts"; webSettings();';
  const environment = {
    ...process.env,
    APP_ENV: "production",
    APP_HOST: "https://lotline.invalid",
    API_INTERNAL_URL: "https://api.lotline.invalid",
  };
  const probe = (dsn) => execFileSync(process.execPath, [
    "--disable-warning=ExperimentalWarning", "--experimental-strip-types",
    "--input-type=module", "-e", check,
  ], { cwd: root, env: { ...environment, SENTRY_DSN_WEB: dsn }, stdio: "pipe" });

  for (const dsn of [
    "https://errors.invalid/123",
    "https://publickey@errors.invalid/",
    "https://publickey@errors.invalid/invalid-project",
  ]) {
    assert.throws(() => probe(dsn), /SENTRY_DSN_WEB/);
  }
  probe("https://publickey@errors.invalid/sentry/123");
});

test("backup runs with checkout-local uv and no Node installation", () => {
  const scratch = mkdtempSync(join(tmpdir(), "lotline-backup-test-"));
  try {
    for (const directory of ["bin", "path", ".pod/tools"]) {
      mkdirSync(join(scratch, directory), { recursive: true });
    }
    for (const filename of ["backup", "toolchain"]) {
      copyFileSync(new URL(`bin/${filename}`, root), join(scratch, "bin", filename));
    }
    for (const command of ["bash", "cut", "dirname"]) {
      const source = execFileSync("bash", ["-c", 'command -v "$1"', "lookup", command], {
        encoding: "utf8",
      }).trim();
      symlinkSync(source, join(scratch, "path", command));
    }
    writeFileSync(join(scratch, ".pod/tools/uv"), `#!/bin/bash
if [[ $1 == --version ]]; then
  echo 'uv 0.13.8'
else
  printf '%s\\n' "$@"
fi
`, { mode: 0o755 });
    const output = execFileSync("bash", ["bin/backup"], {
      cwd: scratch,
      env: { APP_ENV: "production", PATH: join(scratch, "path") },
      encoding: "utf8",
      stdio: "pipe",
    });
    assert.match(output, /(?:^|\n)--locked\n/);
    assert.match(output, /(?:^|\n)app\.backup\n$/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("the release gate monitors migration SQL assets alongside revision code", () => {
  const config = readFileSync(new URL("release.config", root), "utf8");
  const glob = /^release\.migrations=(.*)$/m.exec(config)?.[1];
  assert.ok(glob);
  const paths = execFileSync("git", ["ls-files", "-z", "--", `:(top,glob)${glob}`], {
    cwd: root,
    encoding: "utf8",
  }).split("\0");
  assert.ok(paths.includes("api/alembic/versions/0001_baseline.py"));
  assert.ok(paths.includes("api/alembic/versions/procrastinate-3.5.3.sql"));
});
