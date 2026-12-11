import { describe, test, expect, vi, beforeEach } from "vitest";

const mockAuth = vi.fn();
const mockCurrentUser = vi.fn();
const mockVerifyToken = vi.fn();
const mockGetUser = vi.fn();
const mockCreateClerkClient = vi.fn(() => ({ users: { getUser: mockGetUser } }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
  currentUser: () => mockCurrentUser(),
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
  createClerkClient: (...args: unknown[]) => mockCreateClerkClient(...(args as [])),
}));

import { getBearerToken, getRequestAuth, getRequestUserProfile } from "./clerkRequestAuth";

const withBearer = (token: string) =>
  new Request("http://localhost:3000/api/x", { headers: { Authorization: `Bearer ${token}` } });

describe("clerkRequestAuth", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv, CLERK_SECRET_KEY: "sk_test_helper" };
  });

  test("getBearerToken parses the Authorization header", () => {
    expect(getBearerToken(withBearer("abc.def.ghi"))).toBe("abc.def.ghi");
    expect(getBearerToken(new Request("http://x", { headers: { Authorization: "Basic xyz" } }))).toBeNull();
    expect(getBearerToken(new Request("http://x"))).toBeNull();
    expect(getBearerToken()).toBeNull();
  });

  test("uses the cookie session first", async () => {
    mockAuth.mockResolvedValueOnce({ userId: "user_cookie" });
    expect(await getRequestAuth(withBearer("t"))).toEqual({ userId: "user_cookie", source: "cookie" });
    expect(mockVerifyToken).not.toHaveBeenCalled();
  });

  test("falls back to a verified Bearer token", async () => {
    mockAuth.mockResolvedValueOnce({ userId: null });
    mockVerifyToken.mockResolvedValueOnce({ data: { sub: "user_native" } });
    expect(await getRequestAuth(withBearer("t"))).toEqual({ userId: "user_native", source: "bearer" });
    expect(mockVerifyToken).toHaveBeenCalledWith("t", expect.objectContaining({ secretKey: "sk_test_helper" }));
  });

  test("rejects invalid tokens, thrown verification and tokens without a subject", async () => {
    mockAuth.mockResolvedValue({ userId: null });
    mockVerifyToken.mockResolvedValueOnce({ errors: [new Error("expired")] });
    expect(await getRequestAuth(withBearer("t"))).toBeNull();
    mockVerifyToken.mockRejectedValueOnce(new Error("boom"));
    expect(await getRequestAuth(withBearer("t"))).toBeNull();
    mockVerifyToken.mockResolvedValueOnce({ data: {} });
    expect(await getRequestAuth(withBearer("t"))).toBeNull();
  });

  test("returns null without a secret key or when auth() throws and no token is sent", async () => {
    mockAuth.mockRejectedValueOnce(new Error("no middleware"));
    expect(await getRequestAuth(new Request("http://x"))).toBeNull();
    delete process.env.CLERK_SECRET_KEY;
    mockAuth.mockResolvedValueOnce({ userId: null });
    expect(await getRequestAuth(withBearer("t"))).toBeNull();
    expect(mockVerifyToken).not.toHaveBeenCalled();
  });

  test("loads the profile with currentUser() for cookies and the Clerk API for Bearer", async () => {
    mockCurrentUser.mockResolvedValueOnce({ firstName: "Web" });
    expect(await getRequestUserProfile({ userId: "u1", source: "cookie" })).toEqual({ firstName: "Web" });
    expect(mockGetUser).not.toHaveBeenCalled();

    mockGetUser.mockResolvedValueOnce({ firstName: "Native" });
    expect(await getRequestUserProfile({ userId: "u2", source: "bearer" })).toEqual({ firstName: "Native" });
    expect(mockCreateClerkClient).toHaveBeenCalledWith({ secretKey: "sk_test_helper" });
    expect(mockGetUser).toHaveBeenCalledWith("u2");

    mockGetUser.mockRejectedValueOnce(new Error("not found"));
    expect(await getRequestUserProfile({ userId: "u3", source: "bearer" })).toBeNull();
  });
});
