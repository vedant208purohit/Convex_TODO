import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/clerkRequestAuth", () => ({
  getRequestAuth: vi.fn(),
  getRequestUserProfile: vi.fn(),
}));

import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";
import { GET as getReleases } from "./route";

const SHA_1 = "1111111111111111111111111111111111111111";

describe("Superadmin GitHub Releases API (/api/superadmin/deployments/releases)", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUPERADMIN_EMAILS = "super@get-prest.com";
    delete process.env.POS_DEFAULT_REPO_PAT;
    delete process.env.POS_DEFAULT_PAT;
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_DISPATCH_TOKEN;
    delete process.env.POS_DEFAULT_GITHUB_REPOSITORY;

    vi.mocked(getRequestAuth).mockResolvedValue({ userId: "super_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValue({
      primaryEmailAddress: { emailAddress: "super@get-prest.com" },
    } as any);
  });

  afterEach(() => {
    process.env = { ...prevEnv };
    vi.restoreAllMocks();
  });

  it("uses POS_DEFAULT_REPO_PAT over GITHUB_TOKEN against joshidhruv/pos-default and filters drafts", async () => {
    process.env.POS_DEFAULT_REPO_PAT = "pat_pos_default_only";
    process.env.GITHUB_TOKEN = "pat_pos_master_wrong";

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 101,
              tag_name: "v1.0.0",
              name: "v1.0.0",
              draft: false,
              prerelease: false,
              published_at: "2026-12-16T00:00:00Z",
              html_url: "https://github.com/joshidhruv/pos-default/releases/tag/v1.0.0",
            },
            {
              id: 102,
              tag_name: "v1.1.0-draft",
              name: "Draft",
              draft: true,
              prerelease: false,
              published_at: null,
              html_url: "https://github.com/joshidhruv/pos-default/releases/tag/v1.1.0-draft",
            },
            {
              id: 103,
              tag_name: "v1.1.0-rc.1",
              name: "RC 1",
              draft: false,
              prerelease: true,
              published_at: "2026-12-17T00:00:00Z",
              html_url: "https://github.com/joshidhruv/pos-default/releases/tag/v1.1.0-rc.1",
            },
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ object: { type: "commit", sha: SHA_1 } }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ object: { type: "commit", sha: SHA_1 } }), { status: 200 })
      );

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.repository).toBe("joshidhruv/pos-default");
    expect(body.releases).toHaveLength(2);
    expect(body.releases[0]).toMatchObject({
      tagName: "v1.0.0",
      prerelease: false,
      commitSha: SHA_1,
      verified: true,
    });
    expect(body.releases[1]).toMatchObject({
      tagName: "v1.1.0-rc.1",
      prerelease: true,
      commitSha: SHA_1,
      verified: true,
    });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toBe("https://api.github.com/repos/joshidhruv/pos-default/releases?per_page=20");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer pat_pos_default_only");
  });

  it("returns 500 MISSING_GITHUB_TOKEN when no GitHub token is configured", async () => {
    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("MISSING_GITHUB_TOKEN");
  });

  it("returns 502 GITHUB_UNAUTHORIZED on 401 without exposing the PAT", async () => {
    process.env.POS_DEFAULT_REPO_PAT = "secret_pat_never_expose";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401 })
    );

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(502);
    const raw = await res.text();
    const body = JSON.parse(raw);
    expect(body.code).toBe("GITHUB_UNAUTHORIZED");
    expect(raw).not.toContain("secret_pat_never_expose");
  });

  it("returns 502 GITHUB_REPO_OR_TOKEN_NOT_FOUND with hasPosDefaultRepoPat=false when 404 occurs without POS_DEFAULT_REPO_PAT", async () => {
    process.env.GITHUB_TOKEN = "master_only_pat";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })
    );

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.code).toBe("GITHUB_REPO_OR_TOKEN_NOT_FOUND");
    expect(body.hasPosDefaultRepoPat).toBe(false);
  });

  it("returns 502 GITHUB_RATE_LIMITED when GitHub returns 403 with remaining=0", async () => {
    process.env.POS_DEFAULT_REPO_PAT = "pat_valid";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: { "x-ratelimit-remaining": "0" },
      })
    );

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.code).toBe("GITHUB_RATE_LIMITED");
  });

  it("returns 200 with empty releases array separately from 404", async () => {
    process.env.POS_DEFAULT_REPO_PAT = "pat_valid";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([]), { status: 200 })
    );

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.repository).toBe("joshidhruv/pos-default");
    expect(body.releases).toEqual([]);
  });
});
