import { describe, test, expect, vi, beforeEach } from "vitest";
import { GET, POST } from "./route";
import crypto from "crypto";

// Mock @clerk/nextjs/server
const mockAuth = vi.fn();
const mockVerifyToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
}));

describe("Phase 4 — Default POS Store Resolution Route (/api/auth/resolve-store)", () => {
  const originalEnv = process.env;
  const TEST_BRIDGE_SECRET = "default-pos-bridge-secret-test-99";

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
    process.env = {
      ...originalEnv,
      BRIDGE_SECRET: TEST_BRIDGE_SECRET,
      MASTER_POS_URL: "http://localhost:3001",
      CLERK_SECRET_KEY: "sk_test_resolve_store",
    };
  });

  test("returns 401 UNAUTHORIZED when no active Clerk session exists", async () => {
    mockAuth.mockResolvedValueOnce({ userId: null });

    const res = await GET();
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("UNAUTHORIZED");
  });

  test("returns 500 BRIDGE_MISCONFIGURED when BRIDGE_SECRET is missing", async () => {
    delete process.env.BRIDGE_SECRET;
    delete (process.env as Record<string, string | undefined>).NODE_ENV;
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_1" });

    const res = await GET();
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("BRIDGE_MISCONFIGURED");
  });

  test("generates valid HMAC signature and calls Master bridge endpoint", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_123" });

    let capturedUrl = "";
    let capturedOptions: any = {};

    vi.mocked(global.fetch).mockImplementationOnce(async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedOptions = init || {};
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          success: true,
          organization: {
            id: "org_curry_1",
            slug: "curry-bistro",
            name: "Curry Bistro",
          },
          deployment: {
            url: "https://curry-bistro-prod.convex.cloud",
          },
          user: {
            role: "cashier",
            status: "active",
          },
        }),
      } as Response;
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.deploymentUrl).toBe("https://curry-bistro-prod.convex.cloud");
    expect(data.organization.name).toBe("Curry Bistro");
    expect(data.user.role).toBe("cashier");

    // Verify Master Bridge request parameters
    expect(capturedUrl).toBe("http://localhost:3001/api/bridge/resolve-store");
    expect(capturedOptions?.method).toBe("POST");
    const headers = capturedOptions?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");

    const sentTimestamp = headers["x-bridge-timestamp"];
    const sentSignature = headers["x-bridge-signature"];
    const sentBody = JSON.parse(String(capturedOptions?.body));

    expect(sentBody.defaultClerkId).toBe("user_clerk_b_123");

    // Verify HMAC signature validity
    const expectedSig = crypto
      .createHmac("sha256", TEST_BRIDGE_SECRET)
      .update(`user_clerk_b_123:${sentTimestamp}`)
      .digest("hex");
    expect(sentSignature).toBe(expectedSig);
  });

  test("POST handler works identically to GET", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_post" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        success: true,
        organization: { id: "org_1", slug: "store-1", name: "Store 1" },
        deployment: { url: "https://store-1.convex.cloud" },
        user: { role: "admin", status: "active" },
      }),
    } as Response);

    const res = await POST();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.deploymentUrl).toBe("https://store-1.convex.cloud");
  });

  test("handles 404 STORE_NOT_ASSIGNED from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_unassigned" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "Store not assigned for this user.",
        code: "STORE_NOT_ASSIGNED",
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("STORE_NOT_ASSIGNED");
  });

  test("handles 403 ACCOUNT_INACTIVE from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_inactive" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: false,
      status: 403,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "User account is inactive.",
        code: "ACCOUNT_INACTIVE",
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("ACCOUNT_INACTIVE");
  });

  test("handles 503 DEPLOYMENT_UNAVAILABLE from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_waiting_deployment" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "Store deployment is not ready.",
        code: "DEPLOYMENT_UNAVAILABLE",
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("DEPLOYMENT_UNAVAILABLE");
  });

  test("handles 500 BRIDGE_MISCONFIGURED relayed from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_1" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "Server configuration error.",
        code: "BRIDGE_MISCONFIGURED",
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.error).toBe("Server configuration error.");
    expect(data.code).toBe("BRIDGE_MISCONFIGURED");
  });

  test("handles 401 INVALID_SIGNATURE relayed from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_1" });

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        error: "Unauthorized: Invalid request signature.",
        code: "INVALID_SIGNATURE",
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("INVALID_SIGNATURE");
  });

  test("handles network failures to Master bridge (502 BRIDGE_UNREACHABLE)", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_1" });

    vi.mocked(global.fetch).mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const res = await GET();
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe("BRIDGE_UNREACHABLE");
  });

  test("forwards convexUrl, slug, and organizationId searchParams to Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_target" });

    let capturedBody: any = {};
    vi.mocked(global.fetch).mockImplementationOnce(async (_url: any, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          success: true,
          organization: { id: "org_rose", slug: "rose", name: "Rose Store" },
          deployment: { url: "https://rose.convex.cloud" },
          user: { role: "admin", status: "active" },
        }),
      } as Response;
    });

    const req = new Request(
      "http://localhost:3000/api/auth/resolve-store?convexUrl=https%3A%2F%2Frose.convex.cloud&slug=rose"
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.organization.slug).toBe("rose");
    expect(data.deploymentUrl).toBe("https://rose.convex.cloud");

    expect(capturedBody.defaultClerkId).toBe("user_clerk_b_target");
    expect(capturedBody.convexUrl).toBe("https://rose.convex.cloud");
    expect(capturedBody.slug).toBe("rose");
  });

  test("forwards multi-store availableStores list from Master bridge", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_clerk_b_multi" });

    const stores = [
      {
        id: "org_a",
        slug: "store-a",
        name: "Store A",
        role: "cashier",
        status: "active",
        location: "Austin, TX",
      },
      {
        id: "org_b",
        slug: "store-b",
        name: "Store B",
        role: "admin",
        status: "active",
        location: "Seattle, WA",
      },
    ];

    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        success: true,
        organization: { id: "org_a", slug: "store-a", name: "Store A" },
        deployment: { url: "https://store-a.convex.cloud" },
        user: { role: "cashier", status: "active" },
        availableStores: stores,
      }),
    } as Response);

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.availableStores).toEqual(stores);
  });

  describe("native Bearer token (mobile app)", () => {
    const bridgeOk = () =>
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          success: true,
          organization: { id: "org_m", slug: "mobile-store", name: "Mobile Store" },
          deployment: { url: "https://mobile-store.convex.cloud" },
          user: { role: "captain", status: "active" },
        }),
      } as Response);

    test("resolves the store from a valid Bearer token when there is no cookie session", async () => {
      mockAuth.mockResolvedValueOnce({ userId: null });
      mockVerifyToken.mockResolvedValueOnce({ data: { sub: "user_native_1" } });
      let capturedBody: { defaultClerkId?: string } = {};
      vi.mocked(global.fetch).mockImplementationOnce(async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            success: true,
            organization: { id: "org_m", slug: "mobile-store", name: "Mobile Store" },
            deployment: { url: "https://mobile-store.convex.cloud" },
            user: { role: "captain", status: "active" },
          }),
        } as Response;
      });

      const req = new Request("http://localhost:3000/api/auth/resolve-store", {
        headers: { Authorization: "Bearer native.jwt.token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.deploymentUrl).toBe("https://mobile-store.convex.cloud");
      expect(capturedBody.defaultClerkId).toBe("user_native_1");
      expect(mockVerifyToken).toHaveBeenCalledWith(
        "native.jwt.token",
        expect.objectContaining({ secretKey: "sk_test_resolve_store" })
      );
    });

    test("prefers the cookie session and skips Bearer verification", async () => {
      mockAuth.mockResolvedValueOnce({ userId: "user_cookie_1" });
      bridgeOk();
      const req = new Request("http://localhost:3000/api/auth/resolve-store", {
        headers: { Authorization: "Bearer other.jwt.token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(mockVerifyToken).not.toHaveBeenCalled();
    });

    test("returns 401 UNAUTHORIZED for an invalid Bearer token", async () => {
      mockAuth.mockResolvedValueOnce({ userId: null });
      mockVerifyToken.mockResolvedValueOnce({ errors: [new Error("Token expired")] });
      const req = new Request("http://localhost:3000/api/auth/resolve-store", {
        headers: { Authorization: "Bearer expired.jwt.token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
      expect((await res.json()).code).toBe("UNAUTHORIZED");
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test("returns 401 when auth() throws and no Bearer header is sent", async () => {
      mockAuth.mockRejectedValueOnce(new Error("clerkMiddleware not detected"));
      const res = await GET(new Request("http://localhost:3000/api/auth/resolve-store"));
      expect(res.status).toBe(401);
      expect(mockVerifyToken).not.toHaveBeenCalled();
    });

    test("returns 401 when CLERK_SECRET_KEY is missing", async () => {
      delete process.env.CLERK_SECRET_KEY;
      mockAuth.mockResolvedValueOnce({ userId: null });
      const req = new Request("http://localhost:3000/api/auth/resolve-store", {
        headers: { Authorization: "Bearer native.jwt.token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
      expect(mockVerifyToken).not.toHaveBeenCalled();
    });
  });
});
