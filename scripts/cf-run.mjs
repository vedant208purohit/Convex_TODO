import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED_SUBCOMMANDS = new Set(["preview", "deploy", "upload"]);

export function resolveWorkerNameFromBranch(
  baseName,
  branch,
  explicitEnv = process.env.CF_DEPLOY_ENV
) {
  const normalizedBase = baseName.replace(/-dev$/, "");
  const envOverride = (explicitEnv || "").trim().toLowerCase();
  if (envOverride === "prod" || envOverride === "production") {
    return normalizedBase;
  }
  if (envOverride === "dev" || envOverride === "development") {
    return `${normalizedBase}-dev`;
  }

  const trimmedBranch = (branch || "").trim();
  if (!trimmedBranch || trimmedBranch === "HEAD") {
    throw new Error(
      "Detached HEAD or unknown branch detected. Refusing automatic Production deploy; set CF_DEPLOY_ENV=dev or CF_DEPLOY_ENV=prod explicitly."
    );
  }
  if (trimmedBranch === "main" || trimmedBranch === "master") {
    return normalizedBase;
  }
  return `${normalizedBase}-dev`;
}

function getCurrentBranch() {
  try {
    return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return null;
  }
}

function main() {
  const [subcommand, ...extraArgs] = process.argv.slice(2);
  if (!subcommand || !ALLOWED_SUBCOMMANDS.has(subcommand)) {
    console.error("Usage: node scripts/cf-run.mjs <preview|deploy|upload> [args...]");
    process.exit(1);
  }

  const branch = getCurrentBranch();
  const rawConfig = readFileSync(resolve("wrangler.jsonc"), "utf8");
  const nameMatch = rawConfig.match(/("name"\s*:\s*)"([^"]+)"/);
  if (!nameMatch) {
    console.error('Could not find "name" field in wrangler.jsonc');
    process.exit(1);
  }

  const baseName = nameMatch[2];
  const targetName = resolveWorkerNameFromBranch(baseName, branch);
  const cliArgs = ["opennextjs-cloudflare", subcommand, ...extraArgs];
  let createdTempConfig = false;
  const generatedPath = resolve(".wrangler.generated.jsonc");

  try {
    if (targetName !== baseName) {
      let updatedConfig = rawConfig.replace(
        /("name"\s*:\s*)"([^"]+)"/,
        `$1"${targetName}"`
      );
      updatedConfig = updatedConfig.replace(
        /("binding"\s*:\s*"WORKER_SELF_REFERENCE"[\s\S]*?"service"\s*:\s*)"([^"]+)"/,
        (_, prefix) => `${prefix}"${targetName}"`
      );
      writeFileSync(generatedPath, updatedConfig, "utf8");
      createdTempConfig = true;
      cliArgs.push("--config", ".wrangler.generated.jsonc");
    }

    console.log(`[cf-run] Branch: "${branch}" -> Worker: "${targetName}" (${subcommand})`);
    const result = spawnSync("npx", cliArgs, {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.error) {
      console.error("[cf-run] Failed to execute npx:", result.error);
      process.exit(1);
    }
    process.exitCode = result.status ?? 1;
  } finally {
    if (createdTempConfig && existsSync(generatedPath)) {
      unlinkSync(generatedPath);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
