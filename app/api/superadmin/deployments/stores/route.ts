import { NextResponse } from "next/server";
import { isSuperadminAuthorized, requireSuperadmin } from "@/lib/superadmin";

export interface SuperadminStoreSummary {
  _id: string;
  name: string;
  slug: string;
  status: string;
  projectId?: string;
  devDeploymentId?: string;
  devDeploymentUrl?: string;
  devStatus?: string;
  devReleaseTag?: string;
  devCommitSha?: string;
  devLastDeployedAt?: number;
  devErrorMessage?: string;
  prodDeploymentId?: string;
  prodDeploymentUrl?: string;
  prodStatus?: string;
  prodReleaseTag?: string;
  prodCommitSha?: string;
  prodLastDeployedAt?: number;
  prodErrorMessage?: string;
  createdAt?: number;
  updatedAt?: number;
}

export async function GET(req: Request) {
  const authCheck = await requireSuperadmin(req, "dev");
  if (!authCheck.ok) {
    return authCheck.response;
  }

  const prodCheck = isSuperadminAuthorized({
    userId: authCheck.userId,
    email: authCheck.email,
    environment: "prod",
  });

  const masterConvexUrl = (
    process.env.MASTER_CONVEX_URL || process.env.NEXT_PUBLIC_MASTER_CONVEX_URL
  )?.trim();
  const provisioningSecret = process.env.PROVISIONING_SECRET?.trim();

  if (!masterConvexUrl || !provisioningSecret) {
    return NextResponse.json(
      {
        error:
          "Server configuration error: MASTER_CONVEX_URL and PROVISIONING_SECRET are required.",
      },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(`${masterConvexUrl.replace(/\/$/, "")}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "organizations:listDeploymentRegistryForBridge",
        args: { secret: provisioningSecret },
        format: "json",
      }),
      cache: "no-store",
    });

    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      value?: any[];
      errorMessage?: string;
    };

    if (!res.ok || data.status === "error" || !Array.isArray(data.value)) {
      return NextResponse.json(
        {
          error:
            data.errorMessage ||
            `Failed to load store registry from pos-master (HTTP ${res.status}).`,
        },
        { status: 502 }
      );
    }

    const stores: SuperadminStoreSummary[] = data.value
      .filter((org) => org && org.status !== "deleted" && org.deletedAt === undefined)
      .map((org) => ({
        _id: String(org._id),
        name: String(org.name || ""),
        slug: String(org.slug || ""),
        status: String(org.status || "provisioning"),
        projectId: org.projectId ? String(org.projectId) : undefined,
        devDeploymentId: org.devDeploymentId ? String(org.devDeploymentId) : undefined,
        devDeploymentUrl: org.devDeploymentUrl ? String(org.devDeploymentUrl) : undefined,
        devStatus: org.devStatus ? String(org.devStatus) : undefined,
        devReleaseTag: org.devReleaseTag ? String(org.devReleaseTag) : undefined,
        devCommitSha: org.devCommitSha ? String(org.devCommitSha) : undefined,
        devLastDeployedAt:
          typeof org.devLastDeployedAt === "number" ? org.devLastDeployedAt : undefined,
        devErrorMessage: org.devErrorMessage ? String(org.devErrorMessage) : undefined,
        prodDeploymentId: org.prodDeploymentId ? String(org.prodDeploymentId) : undefined,
        prodDeploymentUrl: org.prodDeploymentUrl ? String(org.prodDeploymentUrl) : undefined,
        prodStatus: org.prodStatus ? String(org.prodStatus) : undefined,
        prodReleaseTag: org.prodReleaseTag ? String(org.prodReleaseTag) : undefined,
        prodCommitSha: org.prodCommitSha ? String(org.prodCommitSha) : undefined,
        prodLastDeployedAt:
          typeof org.prodLastDeployedAt === "number" ? org.prodLastDeployedAt : undefined,
        prodErrorMessage: org.prodErrorMessage ? String(org.prodErrorMessage) : undefined,
        createdAt: typeof org.createdAt === "number" ? org.createdAt : undefined,
        updatedAt: typeof org.updatedAt === "number" ? org.updatedAt : undefined,
      }));

    const overview = {
      totalStores: stores.length,
      withDevDeployment: stores.filter((s) => Boolean(s.devDeploymentId && s.devDeploymentUrl)).length,
      withProdDeployment: stores.filter((s) => Boolean(s.prodDeploymentId && s.prodDeploymentUrl)).length,
      successfulLatest: stores.filter(
        (s) => s.devStatus === "active" || s.prodStatus === "active"
      ).length,
      failedLatest: stores.filter(
        (s) => s.devStatus === "failed" || s.prodStatus === "failed"
      ).length,
      inProgress: stores.filter(
        (s) =>
          s.devStatus === "deploying" ||
          s.prodStatus === "deploying" ||
          s.devStatus === "provisioning"
      ).length,
    };

    return NextResponse.json(
      {
        stores,
        overview,
        permissions: {
          canDeployDev: true,
          canDeployProd: prodCheck.authorized,
          userEmail: authCheck.email,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to reach pos-master registry." },
      { status: 502 }
    );
  }
}
