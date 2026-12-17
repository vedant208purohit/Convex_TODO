import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/superadmin";
import {
  EXPECTED_POS_DEFAULT_REPOSITORY,
  isValidCommitSha,
  isValidReleaseTag,
} from "@/lib/release-verification";

export interface GitHubReleaseItem {
  id: number;
  tagName: string;
  name: string;
  prerelease: boolean;
  publishedAt: string | null;
  htmlUrl: string;
  commitSha: string | null;
  verified: boolean;
}

async function resolveTagCommitSha(
  repo: string,
  tagName: string,
  headers: Record<string, string>
): Promise<string | null> {
  if (!isValidReleaseTag(tagName)) return null;
  const refRes = await fetch(
    `https://api.github.com/repos/${repo}/git/ref/tags/${encodeURIComponent(tagName)}`,
    { headers, cache: "no-store" }
  );
  if (!refRes.ok) return null;
  const refData = (await refRes.json()) as {
    object?: { type?: string; sha?: string };
  };
  let sha = refData.object?.sha?.toLowerCase() ?? null;
  if (refData.object?.type === "tag" && sha) {
    const tagRes = await fetch(
      `https://api.github.com/repos/${repo}/git/tags/${sha}`,
      { headers, cache: "no-store" }
    );
    if (!tagRes.ok) return null;
    const tagObj = (await tagRes.json()) as { object?: { sha?: string } };
    sha = tagObj.object?.sha?.toLowerCase() ?? null;
  }
  return sha && isValidCommitSha(sha) ? sha : null;
}

export async function GET(req: Request) {
  const authCheck = await requireSuperadmin(req, "dev");
  if (!authCheck.ok) {
    return authCheck.response;
  }

  const githubToken = (
    process.env.POS_DEFAULT_REPO_PAT ||
    process.env.GITHUB_TOKEN ||
    process.env.GITHUB_DISPATCH_TOKEN
  )?.trim();
  if (!githubToken) {
    return NextResponse.json(
      { error: "Server configuration error: GITHUB_TOKEN is not configured." },
      { status: 500 }
    );
  }

  const repo = (
    process.env.POS_DEFAULT_GITHUB_REPOSITORY || EXPECTED_POS_DEFAULT_REPOSITORY
  ).trim();
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "pos-default-superadmin",
  };

  try {
    const relRes = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=20`,
      { headers, cache: "no-store" }
    );
    if (!relRes.ok) {
      return NextResponse.json(
        { error: `GitHub Releases API returned HTTP ${relRes.status}.` },
        { status: 502 }
      );
    }

    const rawReleases = (await relRes.json()) as Array<{
      id: number;
      tag_name: string;
      name?: string;
      draft?: boolean;
      prerelease?: boolean;
      published_at?: string | null;
      html_url: string;
    }>;

    const nonDrafts = rawReleases.filter((r) => !r.draft && isValidReleaseTag(r.tag_name || ""));
    const releases: GitHubReleaseItem[] = await Promise.all(
      nonDrafts.map(async (r) => {
        const commitSha = await resolveTagCommitSha(repo, r.tag_name, headers);
        return {
          id: r.id,
          tagName: r.tag_name,
          name: r.name || r.tag_name,
          prerelease: Boolean(r.prerelease),
          publishedAt: r.published_at ?? null,
          htmlUrl: r.html_url,
          commitSha,
          verified: Boolean(commitSha),
        };
      })
    );

    return NextResponse.json({ repository: repo, releases }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach GitHub Releases API." },
      { status: 502 }
    );
  }
}
