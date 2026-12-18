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

const REPO_SLUG_REGEX = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

function resolveReleasesToken(): { token: string; source: string } | null {
  const candidates = [
    ["POS_DEFAULT_REPO_PAT", process.env.POS_DEFAULT_REPO_PAT],
    ["POS_DEFAULT_PAT", process.env.POS_DEFAULT_PAT],
    ["GITHUB_TOKEN", process.env.GITHUB_TOKEN],
    ["GITHUB_DISPATCH_TOKEN", process.env.GITHUB_DISPATCH_TOKEN],
  ] as const;

  for (const [source, raw] of candidates) {
    const trimmed = raw?.trim();
    if (trimmed) {
      return { token: trimmed, source };
    }
  }
  return null;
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

  const resolvedToken = resolveReleasesToken();
  if (!resolvedToken) {
    return NextResponse.json(
      {
        error:
          "Server configuration error: POS_DEFAULT_REPO_PAT (or GITHUB_TOKEN) is not configured.",
        code: "MISSING_GITHUB_TOKEN",
      },
      { status: 500 }
    );
  }

  const repo = (
    process.env.POS_DEFAULT_GITHUB_REPOSITORY || EXPECTED_POS_DEFAULT_REPOSITORY
  ).trim();
  if (!REPO_SLUG_REGEX.test(repo)) {
    return NextResponse.json(
      {
        error: "Server configuration error: POS_DEFAULT_GITHUB_REPOSITORY is invalid.",
        code: "INVALID_REPOSITORY_CONFIG",
      },
      { status: 500 }
    );
  }

  const headers = {
    Authorization: `Bearer ${resolvedToken.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "pos-default-superadmin",
  };
  const endpoint = `https://api.github.com/repos/${repo}/releases?per_page=20`;

  try {
    const relRes = await fetch(endpoint, { headers, cache: "no-store" });
    if (!relRes.ok) {
      const errBody = (await relRes.json().catch(() => ({}))) as { message?: string };
      const githubMessage = typeof errBody.message === "string" ? errBody.message : "";
      const hasPosDefaultRepoPat = Boolean(
        process.env.POS_DEFAULT_REPO_PAT?.trim() || process.env.POS_DEFAULT_PAT?.trim()
      );

      console.error("[Superadmin Releases API Error]", {
        repository: repo,
        endpoint,
        httpStatus: relRes.status,
        tokenSource: resolvedToken.source,
        hasPosDefaultRepoPat,
        githubMessage,
      });

      if (relRes.status === 401) {
        return NextResponse.json(
          {
            error:
              "GitHub Releases API authentication failed (HTTP 401). Verify POS_DEFAULT_REPO_PAT on this Worker.",
            code: "GITHUB_UNAUTHORIZED",
            repository: repo,
          },
          { status: 502 }
        );
      }

      if (relRes.status === 403) {
        const rateLimitRemaining = relRes.headers.get("x-ratelimit-remaining");
        const isRateLimit = rateLimitRemaining === "0" || /rate limit/i.test(githubMessage);
        return NextResponse.json(
          {
            error: isRateLimit
              ? "GitHub Releases API rate limit exceeded (HTTP 403). Retry later or verify POS_DEFAULT_REPO_PAT."
              : `GitHub Releases API access forbidden (HTTP 403). Ensure POS_DEFAULT_REPO_PAT has Contents: Read and Metadata: Read access to "${repo}".`,
            code: isRateLimit ? "GITHUB_RATE_LIMITED" : "GITHUB_FORBIDDEN",
            repository: repo,
          },
          { status: 502 }
        );
      }

      if (relRes.status === 404) {
        return NextResponse.json(
          {
            error: `GitHub Releases API returned HTTP 404 for "${repo}". Ensure POS_DEFAULT_REPO_PAT is configured on this Worker with Contents: Read access to "${repo}".`,
            code: "GITHUB_REPO_OR_TOKEN_NOT_FOUND",
            repository: repo,
            hasPosDefaultRepoPat,
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          error: `GitHub Releases API returned HTTP ${relRes.status}.`,
          code: "GITHUB_API_ERROR",
          repository: repo,
        },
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

    const nonDrafts = Array.isArray(rawReleases)
      ? rawReleases.filter((r) => !r.draft && isValidReleaseTag(r.tag_name || ""))
      : [];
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
      { error: "Unable to reach GitHub Releases API.", code: "GITHUB_NETWORK_ERROR" },
      { status: 502 }
    );
  }
}
