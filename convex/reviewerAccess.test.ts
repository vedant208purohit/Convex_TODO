/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeAll, describe, expect, test } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

const TEST_ISSUER = "https://test-store.convex.site";

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toPem(base64: string, label: string): string {
  const lines = base64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
}

function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/").padEnd(
    Math.ceil(str.length / 4) * 4,
    "="
  );
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart(part: string): Record<string, unknown> {
  const text = new TextDecoder().decode(base64UrlToBytes(part));
  return JSON.parse(text);
}

let testPublicKey: CryptoKey;

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );
  testPublicKey = pair.publicKey;
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);

  process.env.CONVEX_SITE_URL = TEST_ISSUER;
  process.env.REVIEWER_CODE_PEPPER = "test-pepper-secret";
  process.env.REVIEWER_JWT_PRIVATE_KEY = toPem(
    arrayBufferToBase64(pkcs8),
    "PRIVATE KEY"
  );
  process.env.REVIEWER_JWT_PUBLIC_JWKS = JSON.stringify({
    keys: [{ ...jwk, kid: "reviewer-key-1", alg: "RS256", use: "sig" }],
  });
});

async function seedOrg(t: ReturnType<typeof convexTest>, slug = "vedant-test") {
  return await t.run(async (ctx) => {
    const now = Date.now();
    return await ctx.db.insert("organizations", {
      name: slug,
      slug,
      published: true,
      isTest: true,
      createdAt: now,
      updatedAt: now,
      isGst: false,
      inclusiveGst: false,
      separateGst: false,
      isFssai: false,
      receiptPrintCount: 1,
      menuBasedPrintToken: false,
      showQrCode: false,
      isDineIn: true,
      isTakeAway: true,
      isDashboard: true,
      isInventory: true,
      isOrders: true,
      isWorkstation: false,
      isCashier: true,
      isSettings: true,
      onlineStore: false,
      isDelivery: false,
      isMenu: true,
      isQueue: false,
      isKds: false,
      isSurveys: false,
      isCustomer: true,
      isCaptain: false,
      isReport: true,
      isVeg: false,
      digitalStoreStatus: false,
    });
  });
}

describe("reviewerAccess", () => {
  test("setup creates restricted reviewer memberships for apple and google", async () => {
    const t = convexTest(schema, modules);
    const orgId = await seedOrg(t, "vedant-test");

    const apple = await t.mutation(internal.reviewerAccess.setup, {
      platform: "apple",
    });
    const google = await t.mutation(internal.reviewerAccess.setup, {
      platform: "google",
    });

    expect(apple.email).toBe("hello+reviewer@defx.in");
    expect(apple.organizationId).toBe(orgId);
    expect(apple.enabled).toBe(false);

    expect(google.email).toBe("hello+reviewer@defx.in");
    expect(google.organizationId).toBe(orgId);
    expect(google.enabled).toBe(false);

    const member = await t.run(async (ctx) => {
      return await ctx.db
        .query("organizationUsers")
        .withIndex("by_user_and_org", (q) =>
          q.eq("userId", "reviewer_apple").eq("organizationId", orgId)
        )
        .first();
    });

    expect(member?.primaryDesignation).toBe("cashier");
    expect(member?.enabledModules).toEqual(["menu", "orders", "dashboard"]);
    expect(member?.isUnrestrictedAdmin).toBe(false);
    expect(member?.status).toBe("active");
  });

  test("enable + createSession issues a verifiable RS256 JWT", async () => {
    const t = convexTest(schema, modules);
    const orgId = await seedOrg(t, "vedant-test");
    await t.mutation(internal.reviewerAccess.setup, { platform: "apple" });

    const enabled = await t.mutation(internal.reviewerAccess.enable, {
      platform: "apple",
      code: "999666",
    });
    expect(enabled.code).toBe("999666");

    const session = await t.action(api.reviewerAccess.createSession, {
      email: "  HELLO+REVIEWER@defx.in ",
      code: "999666",
    });

    expect(session.organizationId).toBe(orgId);
    const parts = session.token.split(".");
    expect(parts).toHaveLength(3);

    const header = decodeJwtPart(parts[0]);
    const payload = decodeJwtPart(parts[1]);
    expect(header.alg).toBe("RS256");
    expect(payload.iss).toBe(TEST_ISSUER);
    expect(payload.aud).toBe("convex");
    expect(payload.sub).toBe("reviewer_apple");
    expect(payload.email).toBe("hello+reviewer@defx.in");
    expect(session.expiresAt).toBe(enabled.expiresAt);
    expect(payload.exp).toBe(Math.floor(enabled.expiresAt / 1000));

    const verified = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      testPublicKey,
      base64UrlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    expect(verified).toBe(true);
  });

  test("wrong code increments failedAttempts and locks out at 10", async () => {
    const t = convexTest(schema, modules);
    await seedOrg(t, "vedant-test");
    await t.mutation(internal.reviewerAccess.setup, { platform: "google" });
    const enabled = await t.mutation(internal.reviewerAccess.enable, {
      platform: "google",
      code: "999666",
    });

    for (let i = 0; i < 10; i++) {
      await expect(
        t.action(api.reviewerAccess.createSession, {
          email: "hello+reviewer@defx.in",
          code: "WRONGCODE1",
        })
      ).rejects.toThrow("Invalid credentials");
    }

    // Even the real code now fails because the account is locked out.
    await expect(
      t.action(api.reviewerAccess.createSession, {
        email: "hello+reviewer@defx.in",
        code: enabled.code,
      })
    ).rejects.toThrow("Invalid credentials");

    const statuses = await t.query(internal.reviewerAccess.status, {});
    const googleStatus = statuses.find((s) => s.platform === "google");
    expect(googleStatus?.failedAttempts).toBe(10);
  });

  test("disable revokes active reviewer sessions immediately in RBAC", async () => {
    const t = convexTest(schema, modules);
    const orgId = await seedOrg(t, "vedant-test");
    await t.mutation(internal.reviewerAccess.setup, { platform: "apple" });
    await t.mutation(internal.reviewerAccess.enable, { platform: "apple" });

    const reviewerCaller = t.withIdentity({
      issuer: TEST_ISSUER,
      subject: "reviewer_apple",
      email: "hello+reviewer@defx.in",
    });

    // While enabled, authenticated read works.
    const before = await reviewerCaller.query(api.organizations.getWithSecrets, {
      id: orgId,
    });
    expect(before?._id).toBe(orgId);

    // Disable immediately revokes access.
    await t.mutation(internal.reviewerAccess.disable, { platform: "apple" });
    await expect(
      reviewerCaller.query(api.organizations.getWithSecrets, { id: orgId })
    ).rejects.toThrow("Reviewer access has been disabled or expired");

    // Clerk users are unaffected.
    const clerkCaller = t.withIdentity({
      issuer: "https://modest-raptor-18.clerk.accounts.dev",
      subject: "user_clerk_real",
      email: "owner@defx.com",
    });
    const clerkRes = await clerkCaller.query(api.organizations.getWithSecrets, {
      id: orgId,
    });
    expect(clerkRes?._id).toBe(orgId);
  });

  test("setOrg moves reviewer account to a new organization", async () => {
    const t = convexTest(schema, modules);
    await seedOrg(t, "vedant-test");
    const newOrgId = await seedOrg(t, "other-store");

    await t.mutation(internal.reviewerAccess.setup, { platform: "apple" });
    const moved = await t.mutation(internal.reviewerAccess.setOrg, {
      platform: "apple",
      orgSlug: "other-store",
    });

    expect(moved.organizationId).toBe(newOrgId);
    expect(moved.orgSlug).toBe("other-store");
  });
});
