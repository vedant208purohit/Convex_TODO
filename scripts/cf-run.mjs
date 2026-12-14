import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ALLOWED_SUBCOMMANDS = new Set(["preview", "deploy", "upload"]);
const PROD_BRANCHES = new Set(["main", "master", "HEAD"]);
const CONFIG_PATH = path.resolve("wrangler.jsonc");
const GENERATED_CONFIG_NAME = ".wrangler.generated.jsonc";
const GENERATED_CONFIG_PATH = path.resolve(GENERATED_CONFIG_NAME);

function withDevSuffix(value) {
  return value.endsWith("-dev") ? value : `${value}-dev`;
}

function getCurrentBranch() {
  return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    encoding: "utf8",
  }).trim();
}

function main() {
  const [subcommand, ...extraArgs] = process.argv.slice(2);

  if (!subcommand || !ALLOWED_SUBCOMMANDS.has(subcommand)) {
    console.error(
      "Usage: node scripts/cf-run.mjs <preview|deploy|upload> [args...]"
    );
    process.exit(1);
  }

  const branch = getCurrentBranch();
  const isProdBranch = PROD_BRANCHES.has(branch);
  const rawConfig = fs.readFileSync(CONFIG_PATH, "utf8");

  const nameMatch = rawConfig.match(/("name"\s*:\s*)"([^"]+)"/);
  if (!nameMatch) {
    console.error('Could not find "name" field in wrangler.jsonc');
    process.exit(1);
  }

  const baseName = nameMatch[2];
  const targetName = isProdBranch ? baseName : withDevSuffix(baseName);

  const cliArgs = ["opennextjs-cloudflare", subcommand, ...extraArgs];
  let createdTempConfig = false;

  try {
    if (!isProdBranch) {
      let updatedConfig = rawConfig.replace(
        /("name"\s*:\s*)"([^"]+)"/,
        `$1"${targetName}"`
      );

      updatedConfig = updatedConfig.replace(
        /("binding"\s*:\s*"WORKER_SELF_REFERENCE"[\s\S]*?"service"\s*:\s*)"([^"]+)"/,
        (_, prefix, serviceName) => `${prefix}"${withDevSuffix(serviceName)}"`
      );

      fs.writeFileSync(GENERATED_CONFIG_PATH, updatedConfig, "utf8");
      createdTempConfig = true;
      cliArgs.push("--config", GENERATED_CONFIG_NAME);
    }

    console.log(
      `[cf-run] Branch: "${branch}" -> Worker: "${targetName}" (${subcommand})`
    );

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
    if (createdTempConfig && fs.existsSync(GENERATED_CONFIG_PATH)) {
      fs.rmSync(GENERATED_CONFIG_PATH, { force: true });
    }
  }
}

main();
