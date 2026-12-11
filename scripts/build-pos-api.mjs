#!/usr/bin/env node
/**
 * Builds packages/pos-api: the typed Convex API that pos-user and
 * defx-pos-mobile import instead of keeping their own copy of the backend.
 *
 *   npm run pos-api:build      # emit dist/ + manifest.json
 *   npm run pos-api:check      # build, then fail if api.d.ts is missing a module
 *   npm run pos-api:publish    # build and publish to GitHub Packages
 *
 * What it does:
 *   1. Emits .d.ts for every non-test file under convex/ (and the lib/ and app/
 *      helpers they import) with tsc, into packages/pos-api/dist.
 *   2. Copies convex/_generated/{api,dataModel,server}.d.ts next to them, so
 *      `api` is typed exactly as it is inside pos-default.
 *   3. Writes manifest.json: every public function as "module:name" with its
 *      kind, so JS clients (mobile) can check their calls without TypeScript.
 *   4. Fails if a convex module is missing from _generated/api.d.ts, which
 *      means `npx convex dev` / codegen was not run after adding it.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const convexDir = join(root, "convex");
const pkgDir = join(root, "packages", "pos-api");
const distDir = join(pkgDir, "dist");
const generatedDir = join(convexDir, "_generated");

const isModuleFile = (name) =>
  /\.(ts|js)$/.test(name) &&
  !/\.d\.ts$/.test(name) &&
  !/\.(test|spec)\.(ts|js)$/.test(name) &&
  !/^vitest-env/.test(name);

function listModules(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "_generated" || name === "node_modules") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listModules(full, base));
    else if (isModuleFile(name) && name !== "schema.ts" && !name.endsWith(".config.ts")) {
      out.push(relative(base, full).replace(/\.(ts|js)$/, "").split(sep).join("/"));
    }
  }
  return out.sort();
}

// 1. Check codegen is current.
const apiDts = readFileSync(join(generatedDir, "api.d.ts"), "utf8");
const modules = listModules(convexDir);
const missing = modules.filter((m) => !apiDts.includes(`"../${m}.js"`));
if (missing.length > 0) {
  console.error(
    `convex/_generated/api.d.ts is out of date. Run \`npx convex dev --once\` (or \`npx convex codegen\`) and commit it.\nMissing modules: ${missing.join(", ")}`,
  );
  process.exit(1);
}

// 2. Emit declarations.
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
try {
  execFileSync(
    process.execPath,
    [
      tsc,
      "-p",
      join(convexDir, "tsconfig.json"),
      "--noEmit",
      "false",
      "--declaration",
      "--emitDeclarationOnly",
      "--rootDir",
      root,
      "--outDir",
      distDir,
    ],
    { stdio: "inherit", cwd: root },
  );
} catch {
  console.error("tsc failed to emit declarations for convex/. Fix the errors above.");
  process.exit(1);
}

// 3. Copy the generated client typings beside the emitted modules.
const distGenerated = join(distDir, "convex", "_generated");
mkdirSync(distGenerated, { recursive: true });
for (const f of ["api.d.ts", "dataModel.d.ts", "server.d.ts"]) {
  cpSync(join(generatedDir, f), join(distGenerated, f));
}
if (!existsSync(join(distDir, "convex", "schema.d.ts"))) {
  console.error("schema.d.ts was not emitted; dataModel types would be empty.");
  process.exit(1);
}

// 4. Manifest of public functions, read from source.
const kinds = ["query", "mutation", "action", "httpAction"];
const exportRe = /^export\s+const\s+([A-Za-z0-9_]+)\s*=\s*(query|mutation|action|internalQuery|internalMutation|internalAction|httpAction)\b/gm;
const functions = {};
for (const m of modules) {
  const file = ["ts", "js"].map((ext) => join(convexDir, `${m}.${ext}`)).find(existsSync);
  const src = readFileSync(file, "utf8");
  for (const match of src.matchAll(exportRe)) {
    const [, name, kind] = match;
    if (kinds.includes(kind) && kind !== "httpAction") functions[`${m}:${name}`] = kind;
  }
}
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
let commit = null;
try {
  commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root }).toString().trim();
} catch {
  // not a git checkout; leave null
}
writeFileSync(
  join(pkgDir, "manifest.json"),
  JSON.stringify({ package: pkg.name, version: pkg.version, commit, functions }, null, 2) + "\n",
);

console.log(
  `Built ${pkg.name}@${pkg.version}: ${modules.length} modules, ${Object.keys(functions).length} public functions.`,
);
