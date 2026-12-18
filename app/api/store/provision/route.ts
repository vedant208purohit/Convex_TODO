import { NextResponse } from "next/server";
import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";
import { ConvexHttpClient } from "convex/browser";
import { exec, execFileSync } from "child_process";
import os from "os";
import path from "path";
import util from "util";
import fs from "fs";
import { resolvePosDefaultCommitSha } from "@/lib/release-verification";

const execPromise = util.promisify(exec);

/**
 * Convex CLI requires Node >= 22.0. When the Next.js server runs under an older
 * Node (e.g. nvm v20), locate a >= 22 Node binary (Homebrew, nvm, or env override)
 * so provisioning commands succeed without restarting the entire dev server.
 */
function resolveConvexNodeBinary(): string {
  const currentMajor = Number(process.versions.node.split(".")[0] || 0);
  if (currentMajor >= 22) {
    return process.execPath;
  }

  const candidates: string[] = [];
  if (process.env.CONVEX_NODE_PATH) {
    candidates.push(process.env.CONVEX_NODE_PATH);
  }
  candidates.push("/opt/homebrew/bin/node", "/usr/local/bin/node");

  try {
    const nvmDir = path.join(os.homedir(), ".nvm", "versions", "node");
    if (fs.existsSync(nvmDir)) {
      const versions = fs
        .readdirSync(nvmDir)
        .filter((v) => /^v\d+/.test(v))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const v of versions) {
        candidates.push(path.join(nvmDir, v, "bin", "node"));
      }
    }
  } catch {
    // Ignore nvm directory lookup errors
  }

  for (const candidate of candidates) {
    if (!candidate || !fs.existsSync(candidate)) continue;
    try {
      const ver = execFileSync(candidate, ["-p", "process.versions.node"], {
        encoding: "utf8",
        timeout: 3000,
      }).trim();
      const major = Number(ver.split(".")[0] || 0);
      if (major >= 22) {
        return candidate;
      }
    } catch {
      // Try next candidate
    }
  }

  return process.execPath;
}

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Helper: HMAC SHA-256 Signature Generator
async function generateHmacSha256(
  secret: string,
  message: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(message);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign("HMAC", cryptoKey, messageData);
  const hashArray = Array.from(new Uint8Array(signature));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function POST(req: Request) {
  try {
    // Web sends the Clerk session cookie; the mobile app sends a Bearer token.
    const requestAuth = await getRequestAuth(req);
    if (!requestAuth) {
      return NextResponse.json(
        { error: "Unauthorized: Please sign in." },
        { status: 401 },
      );
    }
    const { userId } = requestAuth;
    const user = await getRequestUserProfile(requestAuth);

    const managementToken =
      process.env.CONVEX_MANAGEMENT_TOKEN ||
      process.env.CONVEX_MANAGEMENT_API_KEY;
    const teamId = process.env.CONVEX_TEAM_ID;
    const provisioningSecret = process.env.PROVISIONING_SECRET?.trim();
    if (!provisioningSecret) {
      return NextResponse.json(
        { error: "Server configuration error: PROVISIONING_SECRET is not configured." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as Record<string, any>;
    const {
      organizationName,
      restaurantName,
      businessType,
      locationsCount,
      addressLine1,
      suiteUnit,
      city,
      state,
      zipCode,
      country,
      phone,
      currency,
      language,
      organizationTimeZone,
      isDineIn,
      isTakeAway,
      isDelivery,
      deliveryFleetType,
      operatingHoursTemplate,
      operationTiming,
    } = body;

    const targetName = (
      restaurantName ||
      organizationName ||
      "My Restaurant"
    ).trim();
    const baseSlug = targetName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = baseSlug || "store";

    // 1. If Convex Management Token & Team ID are configured, spin up real Convex project
    if (managementToken && teamId) {
      console.log(
        `[Store Provisioning] Creating new Convex project for team ${teamId}, slug: ${slug}...`,
      );

      const createProjectRes = await fetch(
        `https://api.convex.dev/v1/teams/${teamId}/create_project`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${managementToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectName: slug,
            deploymentType:
              process.env.CONVEX_STORE_DEPLOYMENT_TYPE?.trim() === "dev"
                ? "dev"
                : process.env.CONVEX_STORE_DEPLOYMENT_TYPE?.trim() === "prod" ||
                    process.env.GITHUB_DISPATCH_REF?.trim() === "main"
                  ? "prod"
                  : "dev",
          }),
        },
      );

      const projectData = (await createProjectRes.json()) as Record<
        string,
        any
      >;
      if (!createProjectRes.ok) {
        console.error("[Store Provisioning Error]", projectData);
        return NextResponse.json(
          {
            error:
              projectData.message ||
              "Failed to create dedicated Convex backend project.",
          },
          { status: 500 },
        );
      }

      const projectId = String(projectData.projectId || projectData.id || "");
      const deploymentName = projectData.deploymentName;
      const deploymentUrl = projectData.deploymentUrl;
      if (!projectId || !deploymentName || !deploymentUrl) {
        return NextResponse.json(
          { error: "Convex project created, but required projectId/deployment metadata was missing." },
          { status: 500 }
        );
      }

      // Create deploy key for the new deployment
      const createKeyRes = await fetch(
        `https://api.convex.dev/v1/deployments/${deploymentName}/create_deploy_key`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${managementToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: `store-key-${Date.now()}`,
            allowedActions: [
              "deployment:deploy",
              "deployment:logs:view",
              "deployment:env:view",
              "deployment:env:write",
              "deployment:data:view",
              "deployment:data:write",
            ],
          }),
        },
      );

      const keyData = (await createKeyRes.json()) as Record<string, any>;
      const deployKey = keyData.deployKey;

      if (!deployKey) {
        console.error(
          "[Store Provisioning Error] Failed to generate deployKey:",
          keyData,
        );
        return NextResponse.json(
          {
            error: keyData.message || "Failed to create deployment access key.",
          },
          { status: 500 },
        );
      }

      // On Cloudflare Workers (where child_process.exec is unavailable), dispatch
      // schema deployment + store initialization via GitHub Actions when GITHUB_TOKEN is set.
      const githubToken =
        process.env.GITHUB_TOKEN || process.env.GITHUB_DISPATCH_TOKEN;
      if (githubToken) {
        const masterConvexUrl =
          process.env.MASTER_CONVEX_URL ||
          process.env.NEXT_PUBLIC_MASTER_CONVEX_URL ||
          "https://majestic-fox-670.convex.cloud";

        let masterOrgId: string | undefined;
        try {
          const masterClient = new ConvexHttpClient(masterConvexUrl);
          const prodDeploymentName =
            typeof projectData.prodDeploymentName === "string" &&
            projectData.prodDeploymentName.trim()
              ? projectData.prodDeploymentName.trim()
              : undefined;
          const prodDeploymentUrl = prodDeploymentName
            ? `https://${prodDeploymentName}.convex.cloud`
            : undefined;

          masterOrgId = await masterClient.mutation(
            "organizations:registerStoreForBridge" as any,
            {
              secret: provisioningSecret,
              name: targetName,
              slug,
              projectId,
              deploymentId: deploymentName,
              deploymentUrl,
              ...(prodDeploymentName && prodDeploymentUrl
                ? {
                    prodDeploymentId: prodDeploymentName,
                    prodDeploymentUrl,
                    prodStatus: "provisioning",
                  }
                : {}),
              ownerClerkId: userId,
              country: country || undefined,
              state: state || undefined,
              city: city || undefined,
              phone: phone || undefined,
            },
          );

          if (!masterOrgId) {
            throw new Error("Master registry did not return an organization ID.");
          }

          if (userId) {
            await masterClient.mutation("users:create" as any, {
              organizationId: masterOrgId,
              defaultClerkId: userId,
              firstName: user?.firstName || "",
              lastName: user?.lastName || "",
              email: user?.primaryEmailAddress?.emailAddress || "",
              role: "owner",
              status: "active",
              secret: provisioningSecret,
            });
          }
          console.log(
            `[Store Provisioning] Registered store and owner in Master POS (org: ${masterOrgId})`,
          );
        } catch (masterErr: any) {
          console.error(
            "[Store Provisioning Error] Master POS registration failed:",
            masterErr?.message || masterErr,
          );
          return NextResponse.json(
            {
              error:
                masterErr?.message ||
                "Failed to register store and owner membership in Master POS.",
            },
            { status: 500 },
          );
        }

        const githubRepo =
          process.env.GITHUB_REPOSITORY?.trim() || "joshidhruv/pos-master";
        const targetRef =
          process.env.GITHUB_DISPATCH_REF?.trim() ||
          process.env.GITHUB_REF_NAME?.trim() ||
          "development";
        const targetEnvironment: "dev" | "prod" =
          targetRef === "main" ||
          process.env.DEFX_ENVIRONMENT === "production"
            ? "prod"
            : "dev";
        const releaseToken = (
          process.env.POS_DEFAULT_REPO_PAT ||
          process.env.POS_DEFAULT_PAT ||
          githubToken
        ).trim();

        let resolvedSource: { branch: string; commitSha: string; repository: string };
        try {
          resolvedSource = await resolvePosDefaultCommitSha({
            environment: targetEnvironment,
            requestedRef: process.env.POS_DEFAULT_DISPATCH_REF,
            githubToken: releaseToken,
          });
        } catch (resolveErr: any) {
          console.error(
            `[Store Provisioning Error] ${resolveErr?.message || "Failed to resolve pos-default SHA"}`
          );
          return NextResponse.json(
            {
              error:
                resolveErr?.message ||
                "Failed to resolve pos-default branch to an immutable 40-char commit SHA.",
            },
            { status: 500 },
          );
        }

        const posDefaultRef = resolvedSource.commitSha;
        const provisioningPayload = JSON.stringify({
          ownerClerkId: userId,
          phone: phone || "",
          addressLine1: addressLine1 || "",
          city: city || "",
          state: state || "",
          country: country || "",
          zipCode: zipCode || "",
          organizationTimeZone: organizationTimeZone || "",
        });

        const workflowUrl = `https://api.github.com/repos/${githubRepo}/actions/workflows/deploy-store-backend.yml/dispatches`;
        const dispatchRes = await fetch(workflowUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "pos-default-app",
          },
          body: JSON.stringify({
            ref: targetRef,
            inputs: {
              masterOrgId: String(masterOrgId || slug),
              name: targetName,
              slug,
              projectId,
              deploymentId: deploymentName,
              deploymentUrl,
              posDefaultRef,
              environment: targetEnvironment,
              masterConvexUrl,
              releaseTag: process.env.POS_DEFAULT_RELEASE_TAG?.trim() || "",
              provisioning_payload: provisioningPayload,
            },
          }),
        });

        if (!dispatchRes.ok) {
          const errText = await dispatchRes.text();
          console.error(
            `[Store Provisioning Error] GitHub workflow_dispatch failed (${dispatchRes.status}): ${errText}`,
          );
          return NextResponse.json(
            {
              error: `GitHub workflow_dispatch returned HTTP ${dispatchRes.status}: ${errText}`,
            },
            { status: 500 },
          );
        }

        console.log(
          `[Store Provisioning] Dispatched deploy-store-backend.yml to ${githubRepo} (ref: ${targetRef}, posDefaultRef: ${posDefaultRef}) for ${deploymentName}.`,
        );

        return NextResponse.json({
          success: true,
          status: "provisioning",
          deploymentUrl,
          deploymentName,
          slug,
          organizationId: masterOrgId,
          redirectUrl: `/?convexUrl=${encodeURIComponent(deploymentUrl)}`,
        });
      }

      // Deploy Convex backend schema and functions to the new project deployment
      console.log(
        `[Store Provisioning] Deploying backend schema and functions to ${deploymentName}...`,
      );
      const defaultAppPath = process.cwd();
      const nodeBin = resolveConvexNodeBinary();
      const nodeBinDir = path.dirname(nodeBin);
      const cliPath = path.resolve(
        defaultAppPath,
        "node_modules/convex/bin/main.js",
      );
      const convexCmd = fs.existsSync(cliPath)
        ? `"${nodeBin}" "${cliPath}"`
        : "npx convex";

      const clerkIssuer =
        process.env.CLERK_JWT_ISSUER_DOMAIN ||
        "https://modest-raptor-18.clerk.accounts.dev";

      // Pass deploy key via custom env object so it doesn't touch local .env.local
      const execOptions: any = {
        cwd: defaultAppPath,
        env: {
          ...process.env,
          PATH: `${nodeBinDir}${path.delimiter}${process.env.PATH || ""}`,
          CONVEX_DEPLOY_KEY: deployKey,
          CLERK_JWT_ISSUER_DOMAIN: clerkIssuer,
          PROVISIONING_SECRET: provisioningSecret,
        },
      };

      if (process.platform === "win32" && process.env.ComSpec) {
        execOptions.shell = process.env.ComSpec;
      }

      // 1. Set required environment variables on the new deployment
      try {
        await execPromise(
          `${convexCmd} env set CLERK_JWT_ISSUER_DOMAIN ${clerkIssuer}`,
          execOptions,
        );
      } catch (envErr: any) {
        console.warn(
          `[Store Provisioning Warning] Could not set CLERK_JWT_ISSUER_DOMAIN: ${envErr.message}`,
        );
      }

      try {
        await execPromise(
          `${convexCmd} env set PROVISIONING_SECRET ${provisioningSecret}`,
          execOptions,
        );
      } catch (envErr: any) {
        console.warn(
          `[Store Provisioning Warning] Could not set PROVISIONING_SECRET: ${envErr.message}`,
        );
      }

      // 2. Deploy schema and functions
      try {
        await execPromise(
          `${convexCmd} deploy --typecheck=disable`,
          execOptions,
        );
        console.log(
          `[Store Provisioning] Deployment push succeeded via 'convex deploy'.`,
        );
      } catch (deployErr: any) {
        console.error(
          "[Store Provisioning Error] Schema deployment failed:",
          deployErr.stderr || deployErr.message,
        );
        return NextResponse.json(
          {
            error: `Database schema setup failed: ${deployErr.stderr || deployErr.message}`,
          },
          { status: 500 },
        );
      }

      // Seed & initialize the new deployment
      const timestamp = Date.now();
      const provisioningToken = await generateHmacSha256(
        provisioningSecret,
        `${slug}:${timestamp}`,
      );

      const storeClient = new ConvexHttpClient(deploymentUrl);

      // Create the organization record in the new deployment
      const storeOrgId: any = await storeClient.mutation(
        "organizations:create" as any,
        {
          name: targetName,
          slug,
          legalEntityName: organizationName || targetName,
          country: country || "US",
          state: state || "",
          city: city || "",
          phone: phone || "",
          ownerClerkId: userId,
          provisioningToken,
          timestamp,
        },
      );

      // Save complete Onboarding details (step: 4, completed: false so they go to Step 4 Checklist)
      await storeClient.mutation("organizations:saveOnboarding" as any, {
        id: storeOrgId,
        step: 4,
        completed: false,
        organizationName,
        restaurantName: targetName,
        businessType,
        locationsCount,
        addressLine1,
        suiteUnit,
        city,
        state,
        zipCode,
        country,
        phone,
        currency,
        language,
        organizationTimeZone,
        isDineIn: isDineIn ?? true,
        isTakeAway: isTakeAway ?? true,
        isDelivery: isDelivery ?? false,
        deliveryFleetType: deliveryFleetType ?? "blended",
        operatingHoursTemplate: operatingHoursTemplate ?? "standard",
        operationTiming,
      });

      // Add user as Owner in organizationUsers using server-to-server authenticated create mutation
      try {
        await storeClient.mutation("organizationUsers:create" as any, {
          organizationId: storeOrgId,
          userId,
          firstName: user?.firstName || "",
          lastName: user?.lastName || "",
          email: user?.primaryEmailAddress?.emailAddress || "",
          userType: ["admin", "cashier"],
          status: "active",
          provisioningToken,
          timestamp,
        });
      } catch (userErr: any) {
        console.warn(
          "[Store Provisioning Warning] Owner creation warning:",
          userErr?.message || userErr,
        );
      }

      // Initialize store default tables, stations, payment modes, layouts and processes
      try {
        await storeClient.mutation("organizations:initializeStore" as any, {
          id: storeOrgId,
          slug,
          name: targetName,
          country: country || undefined,
          state: state || undefined,
          city: city || undefined,
          phone: phone || undefined,
          organizationTimeZone: organizationTimeZone || undefined,
          provisioningToken,
          timestamp,
        });
      } catch (initErr) {
        console.warn(
          "[Store Provisioning Warning] initializeStore warning:",
          initErr,
        );
      }

      // Register store & owner in Master POS directory for cross-device resolution
      const masterConvexUrl = (
        process.env.MASTER_CONVEX_URL ||
        process.env.NEXT_PUBLIC_MASTER_CONVEX_URL
      )?.trim();
      if (!masterConvexUrl) {
        return NextResponse.json(
          { error: "Server configuration error: MASTER_CONVEX_URL is not configured." },
          { status: 500 }
        );
      }

      try {
        const masterClient = new ConvexHttpClient(masterConvexUrl);
        const masterOrgId: any = await masterClient.mutation(
          "organizations:registerStoreForBridge" as any,
          {
            secret: provisioningSecret,
            name: targetName,
            slug,
            projectId,
            deploymentId: deploymentName,
            deploymentUrl,
            ownerClerkId: userId,
            country: country || undefined,
            state: state || undefined,
            city: city || undefined,
            phone: phone || undefined,
          },
        );

        if (masterOrgId && userId) {
          await masterClient.mutation("users:create" as any, {
            organizationId: masterOrgId,
            defaultClerkId: userId,
            firstName: user?.firstName || "",
            lastName: user?.lastName || "",
            email: user?.primaryEmailAddress?.emailAddress || "",
            role: "owner",
            status: "active",
            secret: provisioningSecret,
          });
          console.log(
            `[Store Provisioning] Registered store and owner in Master POS (org: ${masterOrgId})`,
          );
        }
      } catch (masterErr: any) {
        console.warn(
          "[Store Provisioning Warning] Master POS registration failed:",
          masterErr?.message || masterErr,
        );
      }

      return NextResponse.json({
        success: true,
        deploymentUrl,
        deploymentName,
        slug,
        organizationId: storeOrgId,
        redirectUrl: `/?convexUrl=${encodeURIComponent(deploymentUrl)}`,
      });
    }

    // 2. Fallback if Management Token not configured: Initialize on current deployment
    const currentConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!currentConvexUrl) {
      return NextResponse.json(
        { error: "No Convex deployment URL configured." },
        { status: 500 },
      );
    }

    const storeClient = new ConvexHttpClient(currentConvexUrl);
    const timestamp = Date.now();
    const provisioningToken = await generateHmacSha256(
      provisioningSecret,
      `${slug}:${timestamp}`,
    );

    const storeOrgId: any = await storeClient.mutation(
      "organizations:create" as any,
      {
        name: targetName,
        slug,
        legalEntityName: organizationName || targetName,
        country: country || "US",
        state: state || "",
        city: city || "",
        phone: phone || "",
        ownerClerkId: userId,
        provisioningToken,
        timestamp,
      },
    );

    await storeClient.mutation("organizations:saveOnboarding" as any, {
      id: storeOrgId,
      step: 4,
      completed: false,
      organizationName,
      restaurantName: targetName,
      businessType,
      locationsCount,
      addressLine1,
      suiteUnit,
      city,
      state,
      zipCode,
      country,
      phone,
      currency,
      language,
      organizationTimeZone,
      isDineIn: isDineIn ?? true,
      isTakeAway: isTakeAway ?? true,
      isDelivery: isDelivery ?? false,
      deliveryFleetType: deliveryFleetType ?? "blended",
      operatingHoursTemplate: operatingHoursTemplate ?? "standard",
      operationTiming,
    });

    try {
      await storeClient.mutation("organizationUsers:create" as any, {
        organizationId: storeOrgId,
        userId,
        firstName: user?.firstName || "",
        lastName: user?.lastName || "",
        email: user?.primaryEmailAddress?.emailAddress || "",
        userType: ["admin", "cashier"],
        status: "active",
      });
    } catch (uErr) {
      console.warn("Owner user creation warning:", uErr);
    }

    // Register store and owner in Master POS so resolve-store finds it immediately
    const masterConvexUrl = (
      process.env.MASTER_CONVEX_URL ||
      process.env.NEXT_PUBLIC_MASTER_CONVEX_URL
    )?.trim();
    if (!masterConvexUrl) {
      return NextResponse.json(
        { error: "Server configuration error: MASTER_CONVEX_URL is not configured." },
        { status: 500 }
      );
    }

    try {
      const masterClient = new ConvexHttpClient(masterConvexUrl);
      const masterOrgId: any = await masterClient.mutation(
        "organizations:registerStoreForBridge" as any,
        {
          secret: provisioningSecret,
          name: targetName,
          slug,
          deploymentUrl: currentConvexUrl,
          ownerClerkId: userId,
          country: country || undefined,
          state: state || undefined,
          city: city || undefined,
          phone: phone || undefined,
        },
      );

      if (masterOrgId && userId) {
        await masterClient.mutation("users:create" as any, {
          organizationId: masterOrgId,
          defaultClerkId: userId,
          firstName: user?.firstName || "",
          lastName: user?.lastName || "",
          email: user?.primaryEmailAddress?.emailAddress || "",
          role: "owner",
          status: "active",
          secret: provisioningSecret,
        });
        console.log(
          `[Store Provisioning] Registered store and owner in Master POS (org: ${masterOrgId})`,
        );
      }
    } catch (masterErr: any) {
      console.warn(
        "[Store Provisioning Warning] Master POS registration failed:",
        masterErr?.message || masterErr,
      );
    }

    return NextResponse.json({
      success: true,
      deploymentUrl: currentConvexUrl,
      slug,
      organizationId: storeOrgId,
      redirectUrl: `/onboarding`,
    });
  } catch (error: any) {
    console.error("[Store Provisioning Route Error]:", error);
    return NextResponse.json(
      { error: error.message || "Failed to provision new store deployment." },
      { status: 500 },
    );
  }
}
