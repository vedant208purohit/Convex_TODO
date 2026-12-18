export const EXPECTED_POS_DEFAULT_REPOSITORY = "joshidhruv/pos-default";

const COMMIT_SHA_REGEX = /^[0-9a-f]{40}$/i;
const RELEASE_TAG_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const FORBIDDEN_REFS = new Set(["main", "master", "development", "develop", "head"]);

export function isValidCommitSha(sha: string): boolean {
  return COMMIT_SHA_REGEX.test(sha.trim());
}

export function isValidReleaseTag(tag: string): boolean {
  const trimmed = tag.trim();
  if (!trimmed) return false;
  if (FORBIDDEN_REFS.has(trimmed.toLowerCase())) return false;
  if (trimmed.includes("..") || trimmed.includes("/")) return false;
  return RELEASE_TAG_REGEX.test(trimmed);
}

export function validateDeploymentSourceInputs(params: {
  repository?: string;
  releaseTag: string;
  commitSha: string;
}): { releaseTag: string; commitSha: string; repository: string } {
  const expectedRepo = (
    process.env.POS_DEFAULT_GITHUB_REPOSITORY || EXPECTED_POS_DEFAULT_REPOSITORY
  ).trim();

  if (params.repository && params.repository.trim() !== expectedRepo) {
    throw new Error(
      `Invalid repository "${params.repository}": only "${expectedRepo}" is permitted.`
    );
  }

  const releaseTag = params.releaseTag.trim();
  if (!isValidReleaseTag(releaseTag)) {
    throw new Error(
      `Invalid releaseTag "${params.releaseTag}": must be an immutable release tag (branches and paths are forbidden).`
    );
  }

  const commitSha = params.commitSha.trim().toLowerCase();
  if (!isValidCommitSha(commitSha)) {
    throw new Error(
      `Invalid commitSha "${params.commitSha}": must be a full 40-character hexadecimal Git commit SHA.`
    );
  }

  return { releaseTag, commitSha, repository: expectedRepo };
}

export async function verifyGitHubReleaseAndSha(params: {
  repository?: string;
  releaseTag: string;
  commitSha: string;
  githubToken: string;
  fetchFn?: typeof fetch;
}): Promise<{ releaseTag: string; commitSha: string; repository: string }> {
  const { releaseTag, commitSha, repository } = validateDeploymentSourceInputs({
    repository: params.repository,
    releaseTag: params.releaseTag,
    commitSha: params.commitSha,
  });

  const token = params.githubToken.trim();
  if (!token) {
    throw new Error("Server misconfiguration: GitHub token is required for release verification.");
  }

  const fetchImpl = params.fetchFn ?? fetch;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "pos-default-deployer",
  };

  // 1. Verify approved GitHub Release exists and is not a draft
  const releaseRes = await fetchImpl(
    `https://api.github.com/repos/${repository}/releases/tags/${encodeURIComponent(releaseTag)}`,
    { headers }
  );
  if (!releaseRes.ok) {
    throw new Error(
      `Release "${releaseTag}" not found in "${repository}" (HTTP ${releaseRes.status}).`
    );
  }
  const releaseData = (await releaseRes.json()) as { draft?: boolean; tag_name?: string };
  if (releaseData.draft) {
    throw new Error(`Release "${releaseTag}" is a draft and cannot be deployed.`);
  }

  // 2. Resolve the tag ref to its actual commit SHA (handling annotated tags)
  const refRes = await fetchImpl(
    `https://api.github.com/repos/${repository}/git/ref/tags/${encodeURIComponent(releaseTag)}`,
    { headers }
  );
  if (!refRes.ok) {
    throw new Error(
      `Git tag ref "${releaseTag}" not found in "${repository}" (HTTP ${refRes.status}).`
    );
  }
  const refData = (await refRes.json()) as {
    object?: { type?: string; sha?: string };
  };

  let resolvedSha = refData.object?.sha?.toLowerCase();
  if (refData.object?.type === "tag" && resolvedSha) {
    const tagObjRes = await fetchImpl(
      `https://api.github.com/repos/${repository}/git/tags/${resolvedSha}`,
      { headers }
    );
    if (!tagObjRes.ok) {
      throw new Error(`Failed to dereference annotated tag "${releaseTag}" (HTTP ${tagObjRes.status}).`);
    }
    const tagObj = (await tagObjRes.json()) as { object?: { sha?: string } };
    resolvedSha = tagObj.object?.sha?.toLowerCase();
  }

  if (!resolvedSha || !isValidCommitSha(resolvedSha)) {
    throw new Error(`Could not resolve commit SHA for release tag "${releaseTag}".`);
  }

  if (resolvedSha !== commitSha) {
    throw new Error(
      `Commit SHA mismatch for release "${releaseTag}": expected ${resolvedSha}, got ${commitSha}.`
    );
  }

  return { releaseTag, commitSha, repository };
}

/**
 * Resolves a branch name (`development` for dev, `main` for prod) in
 * `joshidhruv/pos-default` to its immutable 40-character commit SHA so GitHub
 * Actions never receives a moving branch name as `posDefaultRef`.
 */
export async function resolvePosDefaultCommitSha(params: {
  environment: "dev" | "prod";
  requestedRef?: string;
  githubToken: string;
  repository?: string;
  fetchFn?: typeof fetch;
}): Promise<{ branch: string; commitSha: string; repository: string }> {
  const repository = (
    params.repository ||
    process.env.POS_DEFAULT_GITHUB_REPOSITORY ||
    EXPECTED_POS_DEFAULT_REPOSITORY
  ).trim();
  const branch =
    params.requestedRef?.trim() || (params.environment === "prod" ? "main" : "development");

  if (isValidCommitSha(branch)) {
    const commitSha = branch.toLowerCase();
    console.log("[Store Provisioning] Using explicit immutable pos-default SHA", {
      repository,
      environment: params.environment,
      branch,
      commitSha,
    });
    return { branch, commitSha, repository };
  }

  const token = params.githubToken.trim();
  if (!token) {
    throw new Error(
      "Server configuration error: POS_DEFAULT_REPO_PAT (or GITHUB_TOKEN) is required to resolve pos-default commit SHA."
    );
  }

  const fetchImpl = params.fetchFn ?? fetch;
  const res = await fetchImpl(
    `https://api.github.com/repos/${repository}/git/ref/heads/${encodeURIComponent(branch)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "pos-default-provisioner",
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error(
      `Failed to resolve branch "${branch}" in "${repository}" to an immutable commit SHA (HTTP ${res.status}).`
    );
  }

  const data = (await res.json()) as { object?: { sha?: string } };
  const commitSha = data.object?.sha?.trim().toLowerCase() || "";
  if (!isValidCommitSha(commitSha)) {
    throw new Error(
      `GitHub returned invalid commit SHA for branch "${branch}" in "${repository}".`
    );
  }

  console.log("[Store Provisioning] Resolved pos-default branch to immutable SHA", {
    repository,
    environment: params.environment,
    branch,
    commitSha,
  });

  return { branch, commitSha, repository };
}
