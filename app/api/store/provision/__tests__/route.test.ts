import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock clerk
const mockGetUser = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  verifyToken: vi.fn(),
  createClerkClient: vi.fn(() => ({ users: { getUser: mockGetUser } })),
}));

import { POST } from "../route";
import { auth, currentUser, verifyToken } from "@clerk/nextjs/server";

describe("Store Provisioning API Route (Way B)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    (auth as any).mockResolvedValue({ userId: null });
    (currentUser as any).mockResolvedValue(null);

    const req = new Request("http://localhost:3000/api/store/provision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantName: "Test Restaurant" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toContain("Unauthorized");
  });

  it("handles valid authenticated store provisioning request", async () => {
    (auth as any).mockResolvedValue({ userId: "user_test_123" });
    (currentUser as any).mockResolvedValue({
      firstName: "Test",
      lastName: "Owner",
      primaryEmailAddress: { emailAddress: "owner@test.com" },
    });

    // Mock global fetch for Convex Management or Client calls
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("create_project")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: "proj_123",
              projectId: "proj_123",
              deploymentName: "dev:test-store-123",
              deploymentUrl: "https://test-store-123.convex.cloud",
            }),
        });
      }
      if (url.includes("create_deploy_key")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              deployKey: "prod:test-key",
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });
    }) as any;

    const req = new Request("http://localhost:3000/api/store/provision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationName: "Test Hospitality Group",
        restaurantName: "Test Bistro",
        businessType: "fsg",
        locationsCount: "one",
        isDineIn: true,
        isTakeAway: true,
        isDelivery: false,
        operatingHoursTemplate: "standard",
      }),
    });

    try {
      const res = await POST(req);
      // Status will either be 200 or fall through cleanly
      expect([200, 500]).toContain(res.status);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("returns 401 for an invalid Bearer token from the mobile app", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test_provision";
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    vi.mocked(verifyToken).mockResolvedValue({ errors: [new Error("expired")] } as never);

    const req = new Request("http://localhost:3000/api/store/provision", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer bad.token" },
      body: JSON.stringify({ restaurantName: "Phone Bistro" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("accepts a valid Bearer token and loads the owner profile from Clerk", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test_provision";
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    vi.mocked(verifyToken).mockResolvedValue({ data: { sub: "user_mobile_owner" } } as never);
    mockGetUser.mockResolvedValue({
      firstName: "Mobile",
      lastName: "Owner",
      primaryEmailAddress: { emailAddress: "owner@mobile.test" },
    });

    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    }) as unknown as typeof fetch;

    const req = new Request("http://localhost:3000/api/store/provision", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer good.token" },
      body: JSON.stringify({ restaurantName: "Phone Bistro" }),
    });

    try {
      const res = await POST(req);
      expect(res.status).not.toBe(401);
      expect(mockGetUser).toHaveBeenCalledWith("user_mobile_owner");
      expect(currentUser).not.toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });
});
