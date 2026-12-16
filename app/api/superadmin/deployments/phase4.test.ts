import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/clerkRequestAuth", () => ({
  getRequestAuth: vi.fn(),
  getRequestUserProfile: vi.fn(),
}));

import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";
import { GET as getStores } from "./stores/route";
import { GET as getReleases } from "./releases/route";
import { GET as getRuns, mapWorkflowRunStatus } from "./runs/route";
import { POST as postDispatch } from "./dispatch/route";

const SHA_1 = "1111111111111111111111111111111111111111";

describe("Phase 4 — Superadmin Deployment Manager APIs", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUPERADMIN_EMAILS = "super@get-prest.com,devonly@get-prest.com";
    process.env.SUPERADMIN_PROD_EMAILS = "super@get-prest.com";
    process.env.MASTER_CONVEX_URL = "https://master.convex.cloud";
    process.env.PROVISIONING_SECRET = "prov-secret";
    process.env.GITHUB_TOKEN = "ghp_test_token";
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("1. Rejects non-superadmin users on stores, releases, and runs endpoints", async () => {
    vi.mocked(getRequestAuth).mockResolvedValue({ userId: "owner_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValue({
      primaryEmailAddress: { emailAddress: "owner@store.com" },
    } as any);

    expect((await getStores(new Request("http://localhost/api/superadmin/deployments/stores"))).status).toBe(403);
    expect((await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"))).status).toBe(403);
    expect((await getRuns(new Request("http://localhost/api/superadmin/deployments/runs"))).status).toBe(403);
  });

  it("2. Enforces Production allowlist separately from Development allowlist", async () => {
    vi.mocked(getRequestAuth).mockResolvedValue({ userId: "dev_user", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValue({
      primaryEmailAddress: { emailAddress: "devonly@get-prest.com" },
    } as any);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "success",
          value: [
            {
              _id: "org_1",
              name: "GTS",
              slug: "gts",
              status: "active",
              projectId: "3624307",
              devDeploymentId: "wooden-husky-604",
              devDeploymentUrl: "https://wooden-husky-604.convex.cloud",
              devStatus: "active",
            },
          ],
        }),
        { status: 200 }
      )
    );

    const storesRes = await getStores(new Request("http://localhost/api/superadmin/deployments/stores"));
    expect(storesRes.status).toBe(200);
    const storesBody = await storesRes.json();
    expect(storesBody.permissions.canDeployDev).toBe(true);
    expect(storesBody.permissions.canDeployProd).toBe(false);
    expect(storesBody.overview.totalStores).toBe(1);
    expect(storesBody.overview.withDevDeployment).toBe(1);
    expect(storesBody.overview.withProdDeployment).toBe(0);

    // Attempting Production dispatch or redeploy must return 403
    const prodRes = await postDispatch(
      new Request("http://localhost/api/superadmin/deployments/dispatch", {
        method: "POST",
        body: JSON.stringify({
          storeSlug: "gts",
          environment: "prod",
          releaseTag: "v1.0.0",
          commitSha: SHA_1,
        }),
      })
    );
    expect(prodRes.status).toBe(403);
    fetchSpy.mockRestore();
  });

  it("3. Lists GitHub Releases excluding drafts, marking prereleases, and resolving SHAs", async () => {
    vi.mocked(getRequestAuth).mockResolvedValue({ userId: "super_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValue({
      primaryEmailAddress: { emailAddress: "super@get-prest.com" },
    } as any);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const s = String(url);
      if (s.includes("/releases?")) {
        return new Response(
          JSON.stringify([
            { id: 1, tag_name: "v1.2.0", name: "v1.2.0", draft: false, prerelease: false, html_url: "https://github.com/r/1" },
            { id: 2, tag_name: "v1.3.0-rc.1", name: "RC 1", draft: false, prerelease: true, html_url: "https://github.com/r/2" },
            { id: 3, tag_name: "v1.4.0-draft", name: "Draft", draft: true, prerelease: false, html_url: "https://github.com/r/3" },
          ]),
          { status: 200 }
        );
      }
      if (s.includes("/git/ref/tags/")) {
        return new Response(JSON.stringify({ object: { type: "commit", sha: SHA_1 } }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const res = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.releases).toHaveLength(2);
    expect(data.releases[0].tagName).toBe("v1.2.0");
    expect(data.releases[0].commitSha).toBe(SHA_1);
    expect(data.releases[1].prerelease).toBe(true);

    // GitHub API failure returns 502 without fabricated releases
    fetchSpy.mockResolvedValueOnce(new Response("Service Unavailable", { status: 503 }));
    const errRes = await getReleases(new Request("http://localhost/api/superadmin/deployments/releases"));
    expect(errRes.status).toBe(502);

    fetchSpy.mockRestore();
  });

  it("4. Maps GitHub Actions workflow run states accurately", async () => {
    expect(mapWorkflowRunStatus("queued", null)).toBe("queued");
    expect(mapWorkflowRunStatus("in_progress", null)).toBe("in_progress");
    expect(mapWorkflowRunStatus("completed", "success")).toBe("success");
    expect(mapWorkflowRunStatus("completed", "failure")).toBe("failed");
    expect(mapWorkflowRunStatus("completed", "cancelled")).toBe("cancelled");

    vi.mocked(getRequestAuth).mockResolvedValue({ userId: "super_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValue({
      primaryEmailAddress: { emailAddress: "super@get-prest.com" },
    } as any);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          workflow_runs: [
            {
              id: 9001,
              display_title: "Deploy gts (prod) @ v1.2.0",
              status: "completed",
              conclusion: "success",
              head_sha: SHA_1,
              created_at: "2026-12-15T08:00:00Z",
              run_started_at: "2026-12-15T08:00:05Z",
              updated_at: "2026-12-15T08:01:30Z",
              html_url: "https://github.com/joshidhruv/pos-master/actions/runs/9001",
              actor: { login: "superadmin" },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await getRuns(new Request("http://localhost/api/superadmin/deployments/runs"));
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.github.com/repos/joshidhruv/pos-master/actions/workflows/deploy-child-store.yml/runs?per_page=25",
      expect.any(Object)
    );
    const data = await res.json();
    expect(data.runs[0].displayStatus).toBe("success");
    expect(data.runs[0].displayTitle).toBe("Deploy gts (prod) @ v1.2.0");
    fetchSpy.mockRestore();
  });
});
