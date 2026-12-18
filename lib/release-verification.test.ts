import { describe, expect, it, vi } from "vitest";
import { resolvePosDefaultCommitSha } from "./release-verification";

const DEV_SHA = "1111111111111111111111111111111111111111";
const PROD_SHA = "2222222222222222222222222222222222222222";

describe("resolvePosDefaultCommitSha", () => {
  it("resolves 'development' branch in joshidhruv/pos-default to its immutable 40-char SHA for dev", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ object: { sha: DEV_SHA } }), { status: 200 })
    ) as unknown as typeof fetch;

    const result = await resolvePosDefaultCommitSha({
      environment: "dev",
      githubToken: "pat_read_pos_default",
      fetchFn,
    });

    expect(result).toEqual({
      branch: "development",
      commitSha: DEV_SHA,
      repository: "joshidhruv/pos-default",
    });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.github.com/repos/joshidhruv/pos-default/git/ref/heads/development",
      expect.any(Object)
    );
  });

  it("resolves 'main' branch in joshidhruv/pos-default to its immutable 40-char SHA for prod", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ object: { sha: PROD_SHA } }), { status: 200 })
    ) as unknown as typeof fetch;

    const result = await resolvePosDefaultCommitSha({
      environment: "prod",
      githubToken: "pat_read_pos_default",
      fetchFn,
    });

    expect(result).toEqual({
      branch: "main",
      commitSha: PROD_SHA,
      repository: "joshidhruv/pos-default",
    });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.github.com/repos/joshidhruv/pos-default/git/ref/heads/main",
      expect.any(Object)
    );
  });

  it("accepts an explicit 40-char SHA without calling GitHub API", async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const result = await resolvePosDefaultCommitSha({
      environment: "dev",
      requestedRef: DEV_SHA.toUpperCase(),
      githubToken: "pat_read_pos_default",
      fetchFn,
    });

    expect(result.commitSha).toBe(DEV_SHA);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("fails closed when branch resolution returns 404 or an invalid SHA", async () => {
    const fetch404 = vi.fn(async () =>
      new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })
    ) as unknown as typeof fetch;

    await expect(
      resolvePosDefaultCommitSha({
        environment: "dev",
        githubToken: "pat_read_pos_default",
        fetchFn: fetch404,
      })
    ).rejects.toThrow(/Failed to resolve branch "development"/);

    const fetchInvalid = vi.fn(async () =>
      new Response(JSON.stringify({ object: { sha: "not-a-sha" } }), { status: 200 })
    ) as unknown as typeof fetch;

    await expect(
      resolvePosDefaultCommitSha({
        environment: "prod",
        githubToken: "pat_read_pos_default",
        fetchFn: fetchInvalid,
      })
    ).rejects.toThrow(/invalid commit SHA/);
  });
});
