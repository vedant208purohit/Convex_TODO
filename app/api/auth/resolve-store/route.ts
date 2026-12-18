import { NextResponse } from "next/server";
import crypto from "crypto";
import { log } from "@/lib/logger";
import { scheduleLogFlush } from "@/lib/posthog-server";
import { getAuthenticatedUserId } from "@/lib/clerkRequestAuth";
import { getMasterAppUrl, resolveServerDeploymentEnvironment } from "@/lib/domainConfig";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function resolveStoreForAuthenticatedUser(request?: Request) {
  scheduleLogFlush();
  const userId = await getAuthenticatedUserId(request);

  if (!userId) {
    log.warn("Store resolution rejected: No active Clerk session");
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized: No active Default Clerk session.",
        code: "UNAUTHORIZED",
      },
      { status: 401 },
    );
  }

  let convexUrl: string | undefined;
  let slug: string | undefined;
  let organizationId: string | undefined;

  if (request) {
    try {
      const url = new URL(request.url);
      convexUrl = url.searchParams.get("convexUrl") || undefined;
      slug = url.searchParams.get("slug") || url.searchParams.get("store") || undefined;
      organizationId =
        url.searchParams.get("organizationId") ||
        url.searchParams.get("orgId") ||
        undefined;
    } catch { }
  }

  const bridgeSecret = process.env.BRIDGE_SECRET;

  const masterBaseUrl = getMasterAppUrl({ url: request?.url });

  let safeMasterHost = "unknown";
  try {
    safeMasterHost = new URL(masterBaseUrl).host;
  } catch {
    safeMasterHost = "invalid-url";
  }

  let safeConvexHost = "none";
  if (process.env.NEXT_PUBLIC_CONVEX_URL) {
    try {
      safeConvexHost = new URL(process.env.NEXT_PUBLIC_CONVEX_URL).host;
    } catch {
      safeConvexHost = "invalid-url";
    }
  }

  console.log("[BRIDGE_DEBUG] resolve-store started");
  console.log("[BRIDGE_DEBUG] runtime:", {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
    VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
  });
  console.log("[BRIDGE_DEBUG] configuration:", {
    MASTER_POS_URL_PRESENT: Boolean(process.env.MASTER_POS_URL),
    MASTER_POS_URL_HOST: safeMasterHost,
    BRIDGE_SECRET_PRESENT: Boolean(bridgeSecret),
    NEXT_PUBLIC_CONVEX_URL_PRESENT: Boolean(process.env.NEXT_PUBLIC_CONVEX_URL),
    NEXT_PUBLIC_CONVEX_URL_HOST: safeConvexHost,
  });

  if (!bridgeSecret) {
    console.error("BRIDGE_SECRET is not configured on Default POS server.");
    return NextResponse.json(
      {
        success: false,
        error: "Server configuration error: Missing BRIDGE_SECRET.",
        code: "BRIDGE_MISCONFIGURED",
      },
      { status: 500 },
    );
  }

  const bridgeUrl = `${masterBaseUrl.replace(/\/$/, "")}/api/bridge/resolve-store`;
  const timestamp = Date.now();
  const signature = crypto
    .createHmac("sha256", bridgeSecret)
    .update(`${userId}:${timestamp}`)
    .digest("hex");

  const targetEnvironment = resolveServerDeploymentEnvironment(request);

  const bridgePayload: Record<string, unknown> = {
    defaultClerkId: userId,
    environment: targetEnvironment,
  };
  if (convexUrl) bridgePayload.convexUrl = convexUrl;
  if (slug) bridgePayload.slug = slug;
  if (organizationId) bridgePayload.organizationId = organizationId;

  console.log("[BRIDGE_DEBUG] calling master bridge:", {
    url: bridgeUrl,
    method: "POST",
    headers: ["Content-Type", "x-bridge-signature", "x-bridge-timestamp"],
    payload: {
      defaultClerkId_present: Boolean(userId),
      defaultClerkId_prefix: userId ? userId.substring(0, 8) + "..." : "none",
      convexUrl_present: Boolean(convexUrl),
      slug_present: Boolean(slug),
    },
  });

  try {
    const res = await fetch(bridgeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bridge-signature": signature,
        "x-bridge-timestamp": timestamp.toString(),
      },
      body: JSON.stringify(bridgePayload),
      signal: AbortSignal.timeout(10000),
      // Short cache lifetime / no-store to prevent stale deployment resolutions
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));

    console.log("[BRIDGE_DEBUG] master bridge response:", {
      status: res.status,
      ok: res.ok,
      contentType: res.headers?.get
        ? res.headers.get("content-type")
        : undefined,
      errorCode: data?.code,
      errorMsg: data?.error,
      hasDeploymentUrl: Boolean(data?.deployment?.url || data?.deploymentUrl),
    });

    if (!res.ok || !data.success) {
      log.warn("Master bridge returned unsuccessful store resolution", {
        status: res.status,
        errorCode: data?.code,
        userId,
      });
      return NextResponse.json(
        {
          success: false,
          error: data.error || "Store resolution failed.",
          code: data.code || "STORE_RESOLUTION_FAILED",
          ...(data.deploymentStatus ? { deploymentStatus: data.deploymentStatus } : {}),
          ...(data.environment ? { environment: data.environment } : {}),
          ...(data.organization ? { organization: data.organization } : {}),
          ...(data.releaseTag ? { releaseTag: data.releaseTag } : {}),
          ...(data.failedStage ? { failedStage: data.failedStage } : {}),
          ...(data.failedAt ? { failedAt: data.failedAt } : {}),
          ...(data.errorMessage ? { errorMessage: data.errorMessage } : {}),
          ...(data.workflowRunUrl ? { workflowRunUrl: data.workflowRunUrl } : {}),
        },
        { status: res.status || 400 },
      );
    }

    console.log("[BRIDGE_DEBUG] resolved store:", {
      userId,
      orgId: data.organization?._id || data.organization?.id,
      slug: data.organization?.slug,
      deploymentUrl: data.deployment?.url || data.deploymentUrl,
    });

    log.info("Store resolved successfully", {
      userId,
      orgId: data.organization?._id || data.organization?.id,
      hasDeploymentUrl: Boolean(data.deployment?.url || data.deploymentUrl),
    });

    return NextResponse.json(
      {
        success: true,
        organization: data.organization,
        deploymentUrl: data.deployment?.url || data.deploymentUrl,
        user: data.user,
        availableStores: data.availableStores || [],
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    log.error("Failed to connect to Master bridge for store resolution", error instanceof Error ? error : undefined, {
      userId,
      bridgeUrl,
    });
    console.error("Failed to connect to Master bridge:", error);
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      {
        success: false,
        error: isTimeout
          ? "Connection to Master store directory timed out. Please try again."
          : "Unable to reach Master control plane to resolve store deployment.",
        code: isTimeout ? "GATEWAY_TIMEOUT" : "BRIDGE_UNREACHABLE",
      },
      { status: isTimeout ? 504 : 502 },
    );
  }
}

export async function GET(request?: Request) {
  return resolveStoreForAuthenticatedUser(request);
}

export async function POST(request?: Request) {
  return resolveStoreForAuthenticatedUser(request);
}
