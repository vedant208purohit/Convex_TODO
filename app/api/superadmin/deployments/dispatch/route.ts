import { NextResponse } from "next/server";
import { requireSuperadmin, type DeploymentEnvironment } from "@/lib/superadmin";
import { verifyGitHubReleaseAndSha } from "@/lib/release-verification";

export async function POST(req: Request) {
  let body: {
    storeSlug?: unknown;
    environment?: unknown;
    releaseTag?: unknown;
    commitSha?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const environment =
    typeof body.environment === "string" ? body.environment.trim() : "";
  if (environment !== "dev" && environment !== "prod") {
    return NextResponse.json(
      { error: 'Invalid environment: must be "dev" or "prod".' },
      { status: 400 }
    );
  }

  const authCheck = await requireSuperadmin(req, environment as DeploymentEnvironment);
  if (!authCheck.ok) {
    return authCheck.response;
  }

  const storeSlug = typeof body.storeSlug === "string" ? body.storeSlug.trim() : "";
  const releaseTag = typeof body.releaseTag === "string" ? body.releaseTag.trim() : "";
  const commitSha = typeof body.commitSha === "string" ? body.commitSha.trim() : "";

  if (!storeSlug || !releaseTag || !commitSha) {
    return NextResponse.json(
      { error: "storeSlug, environment, releaseTag, and commitSha are required." },
      { status: 400 }
    );
  }

  const githubToken = process.env.GITHUB_TOKEN?.trim() || process.env.GITHUB_DISPATCH_TOKEN?.trim();
  if (!githubToken) {
    return NextResponse.json(
      { error: "Server configuration error: GITHUB_TOKEN is not configured." },
      { status: 500 }
    );
  }

  let verified: { releaseTag: string; commitSha: string; repository: string };
  try {
    verified = await verifyGitHubReleaseAndSha({
      releaseTag,
      commitSha,
      githubToken,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Release verification failed." },
      { status: 400 }
    );
  }

  const masterRepo = (
    process.env.POS_MASTER_GITHUB_REPOSITORY || "joshidhruv/pos-master"
  ).trim();
  const dispatchRef =
    environment === "prod"
      ? process.env.POS_MASTER_PROD_DISPATCH_REF?.trim() ||
        process.env.POS_MASTER_DISPATCH_REF?.trim() ||
        "main"
      : process.env.POS_MASTER_DEV_DISPATCH_REF?.trim() ||
        process.env.POS_MASTER_DISPATCH_REF?.trim() ||
        "development";
  const dispatchToken = process.env.POS_MASTER_DISPATCH_TOKEN?.trim() || githubToken;

  const dispatchRes = await fetch(
    `https://api.github.com/repos/${masterRepo}/actions/workflows/deploy-child-store.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${dispatchToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "pos-default-superadmin",
      },
      body: JSON.stringify({
        ref: dispatchRef,
        inputs: {
          storeSlug,
          environment,
          releaseTag: verified.releaseTag,
          commitSha: verified.commitSha,
        },
      }),
    }
  );

  if (!dispatchRes.ok) {
    return NextResponse.json(
      { error: `GitHub Actions dispatch failed (HTTP ${dispatchRes.status}).` },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      dispatched: true,
      storeSlug,
      environment,
      releaseTag: verified.releaseTag,
      commitSha: verified.commitSha,
      triggeredBy: authCheck.userId,
    },
    { status: 202 }
  );
}
