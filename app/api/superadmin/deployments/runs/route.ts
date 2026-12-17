import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/superadmin";

export type WorkflowDisplayStatus =
  | "queued"
  | "in_progress"
  | "success"
  | "failed"
  | "cancelled";

export interface GitHubWorkflowRunItem {
  id: number;
  displayTitle: string;
  status: string;
  conclusion: string | null;
  displayStatus: WorkflowDisplayStatus;
  headSha: string;
  createdAt: string;
  runStartedAt: string | null;
  updatedAt: string;
  htmlUrl: string;
  actorLogin: string | null;
}

export function mapWorkflowRunStatus(
  status: string,
  conclusion: string | null
): WorkflowDisplayStatus {
  if (status === "queued" || status === "waiting" || status === "pending") {
    return "queued";
  }
  if (status === "in_progress") {
    return "in_progress";
  }
  if (conclusion === "success") return "success";
  if (conclusion === "cancelled" || conclusion === "skipped") return "cancelled";
  return "failed";
}

const EXPECTED_POS_MASTER_REPOSITORY = "joshidhruv/pos-master";

export async function GET(req: Request) {
  const authCheck = await requireSuperadmin(req, "dev");
  if (!authCheck.ok) {
    return authCheck.response;
  }

  const githubToken = (
    process.env.POS_MASTER_DISPATCH_TOKEN ||
    process.env.GITHUB_TOKEN ||
    process.env.GITHUB_DISPATCH_TOKEN
  )?.trim();
  if (!githubToken) {
    return NextResponse.json(
      {
        error:
          "Server configuration error: POS_MASTER_DISPATCH_TOKEN is not configured.",
      },
      { status: 500 }
    );
  }

  const repo = (
    process.env.POS_MASTER_GITHUB_REPOSITORY || EXPECTED_POS_MASTER_REPOSITORY
  ).trim();
  if (repo !== EXPECTED_POS_MASTER_REPOSITORY) {
    return NextResponse.json(
      {
        error: `Invalid repository "${repo}": expected "${EXPECTED_POS_MASTER_REPOSITORY}".`,
      },
      { status: 400 }
    );
  }

  const endpointPath = `/repos/${repo}/actions/runs?per_page=25`;

  try {
    const res = await fetch(`https://api.github.com${endpointPath}`, {
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "pos-default-superadmin",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      console.error("[superadmin/deployments/runs] GitHub Actions API error", {
        repository: repo,
        endpointPath,
        status: res.status,
        message: errBody.message || res.statusText || "Unknown GitHub API error",
      });
      return NextResponse.json(
        { error: `GitHub Actions API returned HTTP ${res.status}.` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      workflow_runs?: Array<{
        id: number;
        display_title?: string;
        name?: string;
        path?: string;
        status: string;
        conclusion: string | null;
        head_sha: string;
        created_at: string;
        run_started_at?: string | null;
        updated_at: string;
        html_url: string;
        actor?: { login?: string };
      }>;
    };

    const runs: GitHubWorkflowRunItem[] = (data.workflow_runs || [])
      .filter((r) => !r.path || r.path.endsWith("/deploy-child-store.yml"))
      .map((r) => ({
      id: r.id,
      displayTitle: r.display_title || r.name || `Run #${r.id}`,
      status: r.status,
      conclusion: r.conclusion,
      displayStatus: mapWorkflowRunStatus(r.status, r.conclusion),
      headSha: r.head_sha,
      createdAt: r.created_at,
      runStartedAt: r.run_started_at ?? null,
      updatedAt: r.updated_at,
      htmlUrl: r.html_url,
      actorLogin: r.actor?.login ?? null,
    }));

    return NextResponse.json({ repository: repo, runs }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach GitHub Actions API." },
      { status: 502 }
    );
  }
}
