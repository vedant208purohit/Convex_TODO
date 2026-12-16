import { execFileSync } from "child_process";
import path from "path";
import { validateDeploymentSourceInputs } from "./release-verification";
import type { DeploymentEnvironment } from "./superadmin";

export interface DeployChildStoreParams {
  storeSlug: string;
  environment: DeploymentEnvironment;
  releaseTag: string;
  commitSha: string;
  masterConvexUrl: string;
  provisioningSecret: string;
  managementToken: string;
  teamId: string;
  repoDir?: string;
  expectedHeadSha?: string;
}

export interface MasterStoreTarget {
  _id: string;
  name: string;
  slug: string;
  status: string;
  deletedAt?: number;
  projectId?: string;
  devDeploymentId?: string;
  devDeploymentUrl?: string;
  devStatus?: string;
  prodDeploymentId?: string;
  prodDeploymentUrl?: string;
  prodStatus?: string;
}

export interface DeployChildStoreDeps {
  fetchFn?: typeof fetch;
  runConvexCli?: (args: string[], deployKey: string, cwd: string) => string;
  getGitHeadSha?: (cwd: string) => string;
}

const DEPLOY_KEY_ACTIONS = [
  "deployment:deploy",
  "deployment:logs:view",
  "deployment:env:view",
  "deployment:env:write",
  "deployment:data:view",
  "deployment:data:write",
];

export function sanitizeSecretError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || "Unknown deployment error");
  return raw
    .replace(/(prod|dev):[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+/g, "[REDACTED_DEPLOY_KEY]")
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/[a-f0-9]{64}/gi, "[REDACTED_HEX_KEY]")
    .slice(0, 1000);
}

export function resolveEnvironmentTarget(
  store: MasterStoreTarget,
  environment: DeploymentEnvironment
): { projectId: string; deploymentId: string; deploymentUrl: string } {
  if (!store || store.status === "deleted" || store.deletedAt !== undefined) {
    throw new Error(`Store "${store?.slug || "unknown"}" is deleted or unavailable.`);
  }
  if (!store.projectId || !store.projectId.trim()) {
    throw new Error(`Store "${store.slug}" is missing projectId in pos-master registry.`);
  }

  const deploymentId =
    environment === "prod" ? store.prodDeploymentId?.trim() : store.devDeploymentId?.trim();
  const deploymentUrl =
    environment === "prod" ? store.prodDeploymentUrl?.trim() : store.devDeploymentUrl?.trim();

  if (!deploymentId || !deploymentUrl) {
    throw new Error(
      `Store "${store.slug}" does not have a ${environment} deployment registered in pos-master.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(deploymentUrl);
  } catch {
    throw new Error(`Store "${store.slug}" (${environment}) has invalid deploymentUrl "${deploymentUrl}".`);
  }

  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== `${deploymentId.toLowerCase()}.convex.cloud`) {
    throw new Error(
      `Deployment URL mismatch for "${store.slug}" (${environment}): "${deploymentUrl}" does not match deploymentId "${deploymentId}".`
    );
  }

  return {
    projectId: store.projectId.trim(),
    deploymentId,
    deploymentUrl: parsed.origin,
  };
}

function defaultRunConvexCli(args: string[], deployKey: string, cwd: string): string {
  const convexBin = path.resolve(cwd, "node_modules/.bin/convex");
  return execFileSync(convexBin, args, {
    cwd,
    env: { ...process.env, CONVEX_DEPLOY_KEY: deployKey },
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function defaultGetGitHeadSha(cwd: string): string {
  return execFileSync("git", ["rev-parse", "HEAD"], {
    cwd,
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim().toLowerCase();
}

export async function deployChildStore(
  params: DeployChildStoreParams,
  deps: DeployChildStoreDeps = {}
): Promise<{
  success: boolean;
  storeSlug: string;
  environment: DeploymentEnvironment;
  projectId: string;
  deploymentId: string;
  deploymentUrl: string;
  releaseTag: string;
  commitSha: string;
  migrationsApplied: number;
}> {
  const fetchImpl = deps.fetchFn ?? fetch;
  const runConvexCli = deps.runConvexCli ?? defaultRunConvexCli;
  const getGitHeadSha = deps.getGitHeadSha ?? defaultGetGitHeadSha;
  const cwd = params.repoDir || process.cwd();

  // 1. Validate inputs & fail closed on missing configuration
  const storeSlug = params.storeSlug.trim();
  if (!storeSlug) {
    throw new Error("Invalid deployment request: storeSlug is required.");
  }
  if (params.environment !== "dev" && params.environment !== "prod") {
    throw new Error(`Invalid environment "${params.environment}": must be "dev" or "prod".`);
  }

  const { releaseTag, commitSha } = validateDeploymentSourceInputs({
    releaseTag: params.releaseTag,
    commitSha: params.commitSha,
  });

  if (
    !params.masterConvexUrl?.trim() ||
    !params.provisioningSecret?.trim() ||
    !params.managementToken?.trim() ||
    !params.teamId?.trim()
  ) {
    throw new Error(
      "Server misconfiguration: MASTER_CONVEX_URL, PROVISIONING_SECRET, CONVEX_MANAGEMENT_TOKEN, and CONVEX_TEAM_ID are required."
    );
  }

  const masterBaseUrl = params.masterConvexUrl.trim().replace(/\/$/, "");
  const provisioningSecret = params.provisioningSecret.trim();
  const managementToken = params.managementToken.trim();
  const teamId = params.teamId.trim();

  // 2. Verify checked-out commit matches approved commitSha
  const actualHeadSha = (params.expectedHeadSha ?? getGitHeadSha(cwd)).trim().toLowerCase();
  if (actualHeadSha !== commitSha) {
    throw new Error(
      `Checked-out commit SHA mismatch: expected ${commitSha}, but HEAD is ${actualHeadSha}.`
    );
  }

  // 3. Fetch store target from pos-master
  const targetRes = await fetchImpl(`${masterBaseUrl}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: "organizations:getDeploymentTargetForBridge",
      args: { secret: provisioningSecret, slug: storeSlug },
      format: "json",
    }),
  });
  const targetJson = (await targetRes.json()) as { status?: string; value?: MasterStoreTarget | null; errorMessage?: string };
  if (!targetRes.ok || targetJson.status === "error") {
    throw new Error(targetJson.errorMessage || `Failed to query pos-master for "${storeSlug}" (HTTP ${targetRes.status}).`);
  }
  const store = targetJson.value;
  if (!store) {
    throw new Error(`Store "${storeSlug}" not found in pos-master registry.`);
  }

  // 4. Resolve and validate environment-specific target
  const target = resolveEnvironmentTarget(store, params.environment);

  // 5. Verify via Convex Management API that deploymentId belongs to projectId and matches environment
  const projRes = await fetchImpl(`https://api.convex.dev/v1/teams/${teamId}/projects`, {
    headers: { Authorization: `Bearer ${managementToken}` },
  });
  if (!projRes.ok) {
    throw new Error(`Convex Management API project verification failed (HTTP ${projRes.status}).`);
  }
  const projData = (await projRes.json()) as {
    items?: Array<{ id: number | string; devDeploymentName?: string; prodDeploymentName?: string }>;
  };
  const projects = Array.isArray(projData.items) ? projData.items : [];
  const matchedProject = projects.find((p) => String(p.id) === target.projectId);
  if (!matchedProject) {
    throw new Error(
      `Project "${target.projectId}" for store "${storeSlug}" was not found in Convex team ${teamId}.`
    );
  }

  const expectedEnvDeploymentName =
    params.environment === "prod"
      ? matchedProject.prodDeploymentName
      : matchedProject.devDeploymentName;

  if (!expectedEnvDeploymentName || expectedEnvDeploymentName !== target.deploymentId) {
    throw new Error(
      `Environment/project mismatch for "${storeSlug}" (${params.environment}): registry has "${target.deploymentId}", but Convex project "${target.projectId}" ${params.environment} deployment is "${expectedEnvDeploymentName || "missing"}".`
    );
  }

  const sendCallback = async (
    status: "deploying" | "success" | "failed",
    errorMessage?: string
  ) => {
    const cbRes = await fetchImpl(`${masterBaseUrl}/api/mutation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "organizations:updateStatusFromCallback",
        args: {
          id: store._id,
          status,
          environment: params.environment,
          projectId: target.projectId,
          deploymentId: target.deploymentId,
          deploymentUrl: target.deploymentUrl,
          releaseTag,
          commitSha,
          ...(status === "success" ? { lastDeployedAt: Date.now() } : {}),
          ...(errorMessage ? { errorMessage: sanitizeSecretError(errorMessage) } : {}),
          secret: provisioningSecret,
        },
        format: "json",
      }),
    });
    if (!cbRes.ok) {
      throw new Error(`Failed to send "${status}" callback to pos-master (HTTP ${cbRes.status}).`);
    }
  };

  // 6. Mark deploying
  await sendCallback("deploying");

  try {
    // 7. Mint short-lived deploy key
    const keyRes = await fetchImpl(
      `https://api.convex.dev/v1/deployments/${target.deploymentId}/create_deploy_key`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${managementToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: `gha-${params.environment}-${storeSlug}-${Date.now()}`,
          allowedActions: DEPLOY_KEY_ACTIONS,
        }),
      }
    );
    const keyData = (await keyRes.json().catch(() => ({}))) as { deployKey?: string; message?: string };
    if (!keyRes.ok || !keyData.deployKey) {
      throw new Error(keyData.message || `Failed to mint deploy key for ${target.deploymentId} (HTTP ${keyRes.status}).`);
    }

    // 8. Deploy schema & functions to ONLY the target child deployment
    runConvexCli(["deploy"], keyData.deployKey, cwd);

    // 9. Execute pending migrations safely against the target child deployment
    const migRaw = runConvexCli(["run", "migrations:runPending", "{}"], keyData.deployKey, cwd);
    let migrationsApplied = 0;
    try {
      const parsed = JSON.parse(migRaw) as { applied?: number };
      migrationsApplied = typeof parsed.applied === "number" ? parsed.applied : 0;
    } catch {
      throw new Error("Migration runner returned unparseable output.");
    }

    // 10. Verify target child deployment is reachable
    const healthRes = await fetchImpl(`${target.deploymentUrl}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "organizations:getBySlug",
        args: { slug: storeSlug },
        format: "json",
      }),
    });
    if (!healthRes.ok) {
      throw new Error(`Post-deploy reachability check failed for ${target.deploymentUrl} (HTTP ${healthRes.status}).`);
    }

    // 11. Report success to pos-master
    await sendCallback("success");

    return {
      success: true,
      storeSlug,
      environment: params.environment,
      projectId: target.projectId,
      deploymentId: target.deploymentId,
      deploymentUrl: target.deploymentUrl,
      releaseTag,
      commitSha,
      migrationsApplied,
    };
  } catch (err) {
    const safeMsg = sanitizeSecretError(err);
    await sendCallback("failed", safeMsg).catch(() => {
      // Preserve original deployment failure even if callback fails
    });
    throw new Error(safeMsg);
  }
}
