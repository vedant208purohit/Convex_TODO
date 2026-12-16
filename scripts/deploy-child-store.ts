import { deployChildStore, sanitizeSecretError } from "../lib/child-store-deployer";
import type { DeploymentEnvironment } from "../lib/superadmin";

async function main() {
  const storeSlug = process.env.TARGET_STORE_SLUG?.trim() || "";
  const environment = (process.env.TARGET_ENVIRONMENT?.trim() || "") as DeploymentEnvironment;
  const releaseTag = process.env.TARGET_RELEASE_TAG?.trim() || "";
  const commitSha = process.env.TARGET_COMMIT_SHA?.trim() || "";

  const masterConvexUrl = process.env.MASTER_CONVEX_URL?.trim() || "";
  const provisioningSecret = process.env.PROVISIONING_SECRET?.trim() || "";
  const managementToken = (
    process.env.CONVEX_MANAGEMENT_TOKEN || process.env.CONVEX_MANAGEMENT_API_KEY || ""
  ).trim();
  const teamId = process.env.CONVEX_TEAM_ID?.trim() || "";

  console.log(
    `[Child Store Deploy] Starting deployment for store="${storeSlug}", env="${environment}", release="${releaseTag}", sha="${commitSha}"`
  );

  const result = await deployChildStore({
    storeSlug,
    environment,
    releaseTag,
    commitSha,
    masterConvexUrl,
    provisioningSecret,
    managementToken,
    teamId,
    repoDir: process.cwd(),
  });

  console.log(
    JSON.stringify({
      success: result.success,
      storeSlug: result.storeSlug,
      environment: result.environment,
      projectId: result.projectId,
      deploymentId: result.deploymentId,
      deploymentUrl: result.deploymentUrl,
      releaseTag: result.releaseTag,
      commitSha: result.commitSha,
      migrationsApplied: result.migrationsApplied,
    })
  );
}

main().catch((err) => {
  console.error("[Child Store Deploy] Failed:", sanitizeSecretError(err));
  process.exit(1);
});
