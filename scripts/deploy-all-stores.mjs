#!/usr/bin/env node
/**
 * Deploy this repo's Convex backend to every active store, then run pending
 * data migrations on each one.
 *
 * The store list comes from the pos-master registry (organizations:listAllForBridge),
 * so new stores are picked up automatically and deleted/failed stores are skipped.
 *
 * Required env:
 *   CONVEX_MANAGEMENT_TOKEN   Convex team/management token used to mint a short-scope
 *                             deploy key per store.
 *   MASTER_CONVEX_URL         pos-master Convex URL, e.g. https://<name>.convex.cloud
 *
 * Optional env:
 *   PAYMENT_GATEWAY_ENCRYPTION_KEY_V1
 *                             Only used to seed stores that have NO key yet. A store
 *                             that already has a key is never overwritten, because that
 *                             would make its saved gateway credentials undecryptable.
 *
 * Usage (from anywhere):
 *   node scripts/deploy-all-stores.mjs [options]
 *
 * Options:
 *   --only <slug[,slug]>   Deploy only these store slugs (replaces deploy-single-store).
 *   --list                 Print the stores that would be targeted and exit.
 *   --dry-run              Mint keys and report pending migrations, but do not deploy,
 *                          set env vars, or run migrations.
 *   --skip-migrations      Deploy code only.
 *   --fail-fast            Stop at the first failed store (good for a canary run with --only).
 *
 * Exit code is 1 if any store failed, so CI marks the build red.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONVEX_BIN = path.join(REPO_DIR, "node_modules/.bin/convex");
const ENCRYPTION_ENV = "PAYMENT_GATEWAY_ENCRYPTION_KEY_V1";
// The placeholder that used to be hardcoded in deploy and provisioning scripts.
const KNOWN_PUBLIC_KEYS = new Set([
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
]);
const DEPLOY_KEY_ACTIONS = [
  "deployment:deploy",
  "deployment:env:view",
  "deployment:env:write",
  "deployment:functions:runInternalQueries",
  "deployment:functions:runInternalMutations",
  "deployment:functions:runInternalActions",
];

function parseArgs(argv) {
  const opts = { only: null, list: false, dryRun: false, skipMigrations: false, failFast: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--only") {
      const value = argv[++i];
      if (!value) fail("--only needs a slug (or comma-separated slugs).");
      opts.only = new Set(value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
    } else if (arg === "--list") opts.list = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--skip-migrations") opts.skipMigrations = true;
    else if (arg === "--fail-fast") opts.failFast = true;
    else fail(`Unknown option: ${arg}`);
  }
  return opts;
}

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) fail(`${name} is not set. Export it (or add it to Jenkins credentials) and re-run.`);
  return value;
}

function readEncryptionKey() {
  const key = process.env[ENCRYPTION_ENV]?.trim();
  if (!key) return null;
  if (!/^[0-9a-fA-F]{64}$/.test(key)) fail(`${ENCRYPTION_ENV} must be 64 hex characters (32 bytes).`);
  if (KNOWN_PUBLIC_KEYS.has(key.toLowerCase())) {
    fail(`${ENCRYPTION_ENV} is the old public placeholder key. Generate a real one: openssl rand -hex 32`);
  }
  return key;
}

async function loadStores(masterUrl) {
  const res = await fetch(new URL("/api/query", masterUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "organizations:listAllForBridge", args: {}, format: "json" }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.status !== "success" || !Array.isArray(body.value)) {
    fail(`Could not load stores from pos-master (${res.status}): ${body?.errorMessage ?? "bad response"}`);
  }
  return body.value
    .filter((o) => o.status === "active" && o.deploymentId && o.deletedAt == null)
    .map((o) => ({ name: o.name, slug: o.slug, deployment: o.deploymentId }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

async function createDeployKey(managementToken, deployment) {
  const res = await fetch(`https://api.convex.dev/v1/deployments/${deployment}/create_deploy_key`, {
    method: "POST",
    headers: { Authorization: `Bearer ${managementToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: `deploy-all-stores-${Date.now()}`, allowedActions: DEPLOY_KEY_ACTIONS }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.deployKey) {
    throw new Error(`create_deploy_key failed (${res.status}): ${data.message || data.error || "no key returned"}`);
  }
  return data.deployKey;
}

function convex(args, deployKey, { input } = {}) {
  return execFileSync(CONVEX_BIN, args, {
    cwd: REPO_DIR,
    env: { ...process.env, CONVEX_DEPLOY_KEY: deployKey },
    encoding: "utf-8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function hasEnvVar(deployKey, name) {
  const out = convex(["env", "list", "--names-only"], deployKey);
  return out.split("\n").some((line) => line.trim() === name);
}

function lastLine(text) {
  const lines = String(text ?? "").trim().split("\n");
  return lines[lines.length - 1] ?? "";
}

function errorText(err) {
  return String(err?.stderr || err?.stdout || err?.message || err).trim();
}

async function deployStore(store, ctx) {
  const deployKey = await createDeployKey(ctx.managementToken, store.deployment);
  const notes = [];

  if (!hasEnvVar(deployKey, ENCRYPTION_ENV)) {
    if (!ctx.encryptionKey) {
      throw new Error(`${ENCRYPTION_ENV} is missing on this store and none was provided to seed it.`);
    }
    if (ctx.opts.dryRun) notes.push(`would seed ${ENCRYPTION_ENV}`);
    else {
      // Value goes over stdin so it never appears in argv / process listings.
      convex(["env", "set", ENCRYPTION_ENV], deployKey, { input: ctx.encryptionKey });
      notes.push(`seeded ${ENCRYPTION_ENV}`);
    }
  }

  if (ctx.opts.dryRun) {
    notes.push("dry run: skipped deploy");
  } else {
    const out = convex(["deploy"], deployKey);
    notes.push(lastLine(out));
  }

  if (!ctx.opts.skipMigrations) {
    if (ctx.opts.dryRun) {
      // runPending only exists after this code is deployed once; tolerate its absence here.
      try {
        const out = convex(["run", "migrations:runPending", JSON.stringify({ dryRun: true })], deployKey);
        const res = JSON.parse(out);
        notes.push(`${res.pending} migration(s) pending`);
      } catch {
        notes.push("migrations: runner not deployed yet");
      }
    } else {
      const out = convex(["run", "migrations:runPending", "{}"], deployKey);
      const res = JSON.parse(out);
      notes.push(`${res.applied} migration(s) applied`);
    }
  }

  return notes.join("; ");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const masterUrl = requireEnv("MASTER_CONVEX_URL");
  const managementToken = opts.list ? null : requireEnv("CONVEX_MANAGEMENT_TOKEN");
  const encryptionKey = readEncryptionKey();

  let stores = await loadStores(masterUrl);
  if (opts.only) {
    const missing = [...opts.only].filter((slug) => !stores.some((s) => s.slug.toLowerCase() === slug));
    if (missing.length) fail(`Not an active store in pos-master: ${missing.join(", ")}`);
    stores = stores.filter((s) => opts.only.has(s.slug.toLowerCase()));
  }

  console.log(`Found ${stores.length} active store(s) in pos-master.`);
  if (opts.list || stores.length === 0) {
    console.table(stores);
    return;
  }

  const ctx = { opts, managementToken, encryptionKey };
  const results = [];
  for (let i = 0; i < stores.length; i++) {
    const store = stores[i];
    console.log(`\n[${i + 1}/${stores.length}] ${store.name} (${store.slug}) → ${store.deployment}`);
    try {
      const detail = await deployStore(store, ctx);
      console.log(`  ✔ ${detail}`);
      results.push({ slug: store.slug, deployment: store.deployment, status: "OK", detail });
    } catch (err) {
      const detail = errorText(err);
      console.error(`  ✖ ${detail}`);
      results.push({ slug: store.slug, deployment: store.deployment, status: "FAILED", detail: detail.slice(0, 200) });
      if (opts.failFast) break;
    }
  }

  console.log("\nSummary");
  console.table(results);
  const failed = results.filter((r) => r.status === "FAILED").length;
  if (failed || results.length < stores.length) {
    console.error(`${failed} failed, ${stores.length - results.length} not attempted.`);
    process.exit(1);
  }
}

main().catch((err) => fail(errorText(err)));
