import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/clerkRequestAuth", () => ({
  getRequestAuth: vi.fn(),
  getRequestUserProfile: vi.fn(),
}));

import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";
import { POST } from "./route";

const VALID_SHA = "0123456789abcdef0123456789abcdef01234567";

describe("POST /api/superadmin/deployments/dispatch", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUPERADMIN_EMAILS = "admin@get-prest.com";
    process.env.SUPERADMIN_USER_IDS = "user_super_1";
    process.env.GITHUB_TOKEN = "ghp_test_token";
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("1. Fails closed (500) when Superadmin allowlist is not configured", async () => {
    delete process.env.SUPERADMIN_EMAILS;
    delete process.env.SUPERADMIN_USER_IDS;

    const req = new Request("http://localhost/api/superadmin/deployments/dispatch", {
      method: "POST",
      body: JSON.stringify({
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
  });

  it("2. Rejects unauthenticated (401) and non-superadmin (403) requests", async () => {
    vi.mocked(getRequestAuth).mockResolvedValueOnce(null);
    const req1 = new Request("http://localhost/api/superadmin/deployments/dispatch", {
      method: "POST",
      body: JSON.stringify({
        storeSlug: "gts",
        environment: "prod",
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
      }),
    });
    expect((await POST(req1)).status).toBe(401);

    vi.mocked(getRequestAuth).mockResolvedValueOnce({ userId: "store_owner_99", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValueOnce({
      primaryEmailAddress: { emailAddress: "owner@restaurant.com" },
    } as any);
    const req2 = new Request("http://localhost/api/superadmin/deployments/dispatch", {
      method: "POST",
      body: JSON.stringify({
        storeSlug: "gts",
        environment: "prod",
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
      }),
    });
    expect((await POST(req2)).status).toBe(403);
  });

  it("3. Authorized superadmin verifies release+SHA on pos-default and dispatches pos-master workflow", async () => {
    vi.mocked(getRequestAuth).mockResolvedValueOnce({ userId: "user_super_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValueOnce({
      primaryEmailAddress: { emailAddress: "admin@get-prest.com" },
    } as any);

    const calls: Array<{ url: string; body?: string; auth?: string }> = [];
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const s = String(url);
      calls.push({
        url: s,
        body: init?.body ? String(init.body) : undefined,
        auth: (init?.headers as Record<string, string> | undefined)?.Authorization,
      });
      if (s.includes("repos/joshidhruv/pos-default/releases/tags/v1.2.0")) {
        return new Response(JSON.stringify({ draft: false, tag_name: "v1.2.0" }), { status: 200 });
      }
      if (s.includes("repos/joshidhruv/pos-default/git/ref/tags/v1.2.0")) {
        return new Response(
          JSON.stringify({ object: { type: "commit", sha: VALID_SHA } }),
          { status: 200 }
        );
      }
      if (s.includes("repos/joshidhruv/pos-master/actions/workflows/deploy-child-store.yml/dispatches")) {
        return new Response(null, { status: 204 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const req = new Request("http://localhost/api/superadmin/deployments/dispatch", {
      method: "POST",
      body: JSON.stringify({
        storeSlug: "gts",
        environment: "prod",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(202);
    const data = await res.json();
    expect(data.dispatched).toBe(true);
    expect(data.environment).toBe("prod");
    expect(data.commitSha).toBe(VALID_SHA);

    const dispatchCall = calls.find((c) => c.url.includes("/dispatches"));
    expect(dispatchCall?.url).toBe(
      "https://api.github.com/repos/joshidhruv/pos-master/actions/workflows/deploy-child-store.yml/dispatches"
    );
    expect(JSON.parse(dispatchCall!.body!)).toEqual({
      ref: "main",
      inputs: {
        storeSlug: "gts",
        environment: "prod",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
      },
    });

    fetchSpy.mockRestore();
  });

  it("4. Uses environment-aware POS_MASTER_DISPATCH_REF and POS_MASTER_DISPATCH_TOKEN for dev", async () => {
    process.env.POS_MASTER_DISPATCH_TOKEN = "ghp_master_dispatch";
    process.env.POS_MASTER_DEV_DISPATCH_REF = "Superadmin-dev-prod";

    vi.mocked(getRequestAuth).mockResolvedValueOnce({ userId: "user_super_1", source: "cookie" });
    vi.mocked(getRequestUserProfile).mockResolvedValueOnce({
      primaryEmailAddress: { emailAddress: "admin@get-prest.com" },
    } as any);

    const calls: Array<{ url: string; body?: string; auth?: string }> = [];
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const s = String(url);
      calls.push({
        url: s,
        body: init?.body ? String(init.body) : undefined,
        auth: (init?.headers as Record<string, string> | undefined)?.Authorization,
      });
      if (s.includes("repos/joshidhruv/pos-default/releases/tags/v1.2.0")) {
        return new Response(JSON.stringify({ draft: false, tag_name: "v1.2.0" }), { status: 200 });
      }
      if (s.includes("repos/joshidhruv/pos-default/git/ref/tags/v1.2.0")) {
        return new Response(
          JSON.stringify({ object: { type: "commit", sha: VALID_SHA } }),
          { status: 200 }
        );
      }
      if (s.includes("repos/joshidhruv/pos-master/actions/workflows/deploy-child-store.yml/dispatches")) {
        return new Response(null, { status: 204 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const req = new Request("http://localhost/api/superadmin/deployments/dispatch", {
      method: "POST",
      body: JSON.stringify({
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(202);
    const dispatchCall = calls.find((c) => c.url.includes("/dispatches"));
    expect(dispatchCall?.auth).toBe("Bearer ghp_master_dispatch");
    expect(JSON.parse(dispatchCall!.body!)).toEqual({
      ref: "Superadmin-dev-prod",
      inputs: {
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
      },
    });

    fetchSpy.mockRestore();
  });
});
