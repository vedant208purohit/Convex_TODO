import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";

/**
 * App Store / Play Store reviewer accounts.
 *
 * Mirrors vastu-web-backend's Api::V1::ReviewerSessionsController +
 * lib/tasks/reviewer_accounts.rake, adapted for Convex:
 * - Frontend app calls the public action `api.reviewerAccess.createSession({ email, code })`
 *   to exchange a rotating code for a 14-day RS256 JWT (capped at access expiry).
 * - Convex verifies that JWT natively via OIDC/JWKS routes in `convex/http.ts`
 *   and `convex/auth.config.ts`.
 * - Disabling a reviewer account immediately revokes already-issued tokens via
 *   the check in `convex/rbac.ts`.
 *
 * Lifecycle via CLI (internal functions only — never exposed to clients):
 *   npx convex run reviewerAccess:setup '{"platform":"apple"}'
 *   npx convex run reviewerAccess:enable '{"platform":"apple"}'
 *   npx convex run reviewerAccess:disable '{"platform":"apple"}'
 *   npx convex run reviewerAccess:status '{}'
 *   npx convex run reviewerAccess:setOrg '{"platform":"apple","orgSlug":"other-store"}'
 */

export const REVIEWER_ACCOUNTS = {
  apple: {
    email: "hello+reviewer@defx.in",
    userId: "reviewer_apple",
    firstName: "Apple",
    lastName: "Reviewer",
    phone: "+910000000001",
    countryCode: "+91",
  },
  google: {
    email: "hello+reviewer@defx.in",
    userId: "reviewer_google",
    firstName: "Google",
    lastName: "Reviewer",
    phone: "+910000000002",
    countryCode: "+91",
  },
} as const;

export type ReviewerPlatform = keyof typeof REVIEWER_ACCOUNTS;

export const DEFAULT_REVIEWER_ORG_SLUG = "nishith-s-cafe";
export const REVIEWER_PRIMARY_DESIGNATION = "cashier";
export const REVIEWER_ENABLED_MODULES = ["menu", "orders", "dashboard"];
export const REVIEWER_USER_TYPES = ["cashier", "menu", "orders", "dashboard"];

const MAX_FAILED_ATTEMPTS = 10;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_ACCESS_TTL_DAYS = 14;
const ALPHANUMERIC =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

const platformValidator = v.union(v.literal("apple"), v.literal("google"));

export function getReviewerIssuer(): string | null {
  const raw = process.env.CONVEX_SITE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

function getCodePepper(): string {
  const pepper = process.env.REVIEWER_CODE_PEPPER;
  if (!pepper) {
    throw new Error("REVIEWER_CODE_PEPPER is not configured");
  }
  return pepper;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function stringToBase64Url(str: string): string {
  return bytesToBase64Url(new TextEncoder().encode(str));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, "\n");
  const body = normalized
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function digestCode(rawCode: string): Promise<string> {
  const pepper = getCodePepper();
  const data = new TextEncoder().encode(`${rawCode}${pepper}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(hash));
}

function generateCode(length = 10): string {
  const random = new Uint8Array(length);
  crypto.getRandomValues(random);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHANUMERIC[random[i] % ALPHANUMERIC.length];
  }
  return out;
}

export async function signReviewerJwt(
  payload: Record<string, unknown>,
  privateKeyPem: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const header = { alg: "RS256", typ: "JWT", kid: "reviewer-key-1" };
  const signingInput = `${stringToBase64Url(JSON.stringify(header))}.${stringToBase64Url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );

  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

async function findOrgBySlug(
  ctx: { db: any },
  orgSlug: string
): Promise<{ _id: Id<"organizations">; slug: string; name: string }> {
  const normalized = orgSlug.trim().toLowerCase();
  const org = await ctx.db
    .query("organizations")
    .filter((q: any) =>
      q.and(q.eq(q.field("slug"), normalized), q.eq(q.field("deletedAt"), undefined))
    )
    .first();

  if (!org) {
    throw new Error(`Organization with slug "${orgSlug}" not found`);
  }
  return org;
}

async function upsertReviewerMembership(
  ctx: { db: any },
  organizationId: Id<"organizations">,
  cfg: (typeof REVIEWER_ACCOUNTS)[ReviewerPlatform],
  now: number
) {
  const existing = await ctx.db
    .query("organizationUsers")
    .withIndex("by_user_and_org", (q: any) =>
      q.eq("userId", cfg.userId).eq("organizationId", organizationId)
    )
    .first();

  const patch = {
    firstName: cfg.firstName,
    lastName: cfg.lastName,
    email: cfg.email,
    userType: [...REVIEWER_USER_TYPES],
    primaryDesignation: REVIEWER_PRIMARY_DESIGNATION,
    enabledModules: [...REVIEWER_ENABLED_MODULES],
    isUnrestrictedAdmin: false,
    status: "active",
    deletedAt: undefined,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch("organizationUsers", existing._id, patch);
    return existing._id;
  }

  return await ctx.db.insert("organizationUsers", {
    organizationId,
    userId: cfg.userId,
    ...patch,
    createdAt: now,
  });
}

async function upsertReviewerCustomer(
  ctx: { db: any },
  cfg: (typeof REVIEWER_ACCOUNTS)[ReviewerPlatform],
  now: number,
  customPhone?: string
) {
  const phone = customPhone?.trim() || cfg.phone;
  const existingByClerk = await ctx.db
    .query("customers")
    .withIndex("by_clerk_user_id", (q: any) => q.eq("clerkUserId", cfg.userId))
    .first();

  const existingByPhone = existingByClerk
    ? null
    : await ctx.db
        .query("customers")
        .withIndex("by_phone", (q: any) => q.eq("phone", phone))
        .first();

  const existing = existingByClerk ?? existingByPhone;
  const patch = {
    firstName: cfg.firstName,
    lastName: cfg.lastName,
    phone,
    countryCode: cfg.countryCode,
    email: cfg.email,
    clerkUserId: cfg.userId,
    isPhoneVerified: true,
    phoneVerifiedAt: existing?.phoneVerifiedAt ?? now,
    deletedAt: undefined,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch("customers", existing._id, patch);
    return existing._id;
  }

  return await ctx.db.insert("customers", {
    ...patch,
    createdAt: now,
  });
}

/**
 * One-time (and idempotent) setup for a reviewer account.
 * Creates/updates the restricted organizationUsers row, a pre-verified
 * customers row (so getCurrentCustomer returns isPhoneVerified: true for
 * order history), and initializes a disabled reviewerAccesses record.
 */
export const setup = internalMutation({
  args: {
    platform: platformValidator,
    orgSlug: v.optional(v.string()),
    phone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cfg = REVIEWER_ACCOUNTS[args.platform];
    const orgSlug = args.orgSlug ?? DEFAULT_REVIEWER_ORG_SLUG;
    const org = await findOrgBySlug(ctx, orgSlug);
    const now = Date.now();

    const membershipId = await upsertReviewerMembership(ctx, org._id, cfg, now);
    const customerId = await upsertReviewerCustomer(ctx, cfg, now, args.phone);

    const existing = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_platform", (q) => q.eq("platform", args.platform))
      .first();

    if (existing) {
      await ctx.db.patch("reviewerAccesses", existing._id, {
        organizationId: org._id,
        userId: cfg.userId,
        email: cfg.email,
        updatedAt: now,
      });
      return {
        platform: args.platform,
        email: cfg.email,
        organizationId: org._id,
        orgSlug: org.slug,
        membershipId,
        customerId,
        enabled: existing.expiresAt > now,
      };
    }

    const initialCodeDigest = await digestCode(generateCode(16));
    await ctx.db.insert("reviewerAccesses", {
      platform: args.platform,
      organizationId: org._id,
      userId: cfg.userId,
      email: cfg.email,
      codeDigest: initialCodeDigest,
      expiresAt: now - 60_000, // disabled until enable is called
      failedAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    return {
      platform: args.platform,
      email: cfg.email,
      organizationId: org._id,
      orgSlug: org.slug,
      membershipId,
      customerId,
      enabled: false,
    };
  },
});

/**
 * Re-point an existing reviewer account to a different organization later.
 */
export const setOrg = internalMutation({
  args: {
    platform: platformValidator,
    orgSlug: v.string(),
  },
  handler: async (ctx, args) => {
    const cfg = REVIEWER_ACCOUNTS[args.platform];
    const org = await findOrgBySlug(ctx, args.orgSlug);
    const access = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_platform", (q) => q.eq("platform", args.platform))
      .first();

    if (!access) {
      throw new Error(
        `Reviewer access for "${args.platform}" is not set up. Run reviewerAccess:setup first.`
      );
    }

    const now = Date.now();
    await upsertReviewerMembership(ctx, org._id, cfg, now);
    await ctx.db.patch("reviewerAccesses", access._id, {
      organizationId: org._id,
      updatedAt: now,
    });

    return {
      platform: args.platform,
      email: cfg.email,
      organizationId: org._id,
      orgSlug: org.slug,
    };
  },
});

/**
 * Enable (or rotate) the reviewer code for a submission cycle.
 * Returns the raw code ONCE — copy it into App Store / Play Store review notes.
 */
export const enable = internalMutation({
  args: {
    platform: platformValidator,
    code: v.optional(v.string()),
    ttlDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const access = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_platform", (q) => q.eq("platform", args.platform))
      .first();

    if (!access) {
      throw new Error(
        `Reviewer access for "${args.platform}" is not set up. Run reviewerAccess:setup first.`
      );
    }

    const ttlDays = args.ttlDays ?? DEFAULT_ACCESS_TTL_DAYS;
    if (ttlDays <= 0 || ttlDays > 60) {
      throw new Error("ttlDays must be between 1 and 60");
    }

    const customCode = args.code?.trim();
    if (args.code !== undefined && !customCode) {
      throw new Error("code cannot be empty");
    }

    const now = Date.now();
    const code = customCode || generateCode(10);
    const codeDigest = await digestCode(code);
    const expiresAt = now + ttlDays * 24 * 60 * 60 * 1000;

    await ctx.db.patch("reviewerAccesses", access._id, {
      codeDigest,
      expiresAt,
      failedAttempts: 0,
      updatedAt: now,
    });

    return {
      platform: args.platform,
      email: access.email,
      code,
      expiresAt,
      organizationId: access.organizationId,
    };
  },
});

/**
 * Immediately disable a reviewer account, invalidating the code AND revoking
 * any already-issued session tokens.
 */
export const disable = internalMutation({
  args: {
    platform: platformValidator,
  },
  handler: async (ctx, args) => {
    const access = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_platform", (q) => q.eq("platform", args.platform))
      .first();

    if (!access) {
      throw new Error(`Reviewer access for "${args.platform}" is not set up.`);
    }

    const now = Date.now();
    await ctx.db.patch("reviewerAccesses", access._id, {
      expiresAt: now,
      updatedAt: now,
    });

    return {
      platform: args.platform,
      email: access.email,
      disabledAt: now,
    };
  },
});

/**
 * Show current status of all configured reviewer accounts.
 */
export const status = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("reviewerAccesses").take(20);
    return rows.map((row) => ({
      platform: row.platform,
      email: row.email,
      userId: row.userId,
      organizationId: row.organizationId,
      expiresAt: row.expiresAt,
      failedAttempts: row.failedAttempts,
      updatedAt: row.updatedAt,
    }));
  },
});

type VerifyResult =
  | { ok: false }
  | {
      ok: true;
      userId: string;
      email: string;
      organizationId: Id<"organizations">;
      accessExpiresAt: number;
    };

/**
 * Internal credential check called by `createSession`.
 * Tracks failed attempts and disables access after MAX_FAILED_ATTEMPTS.
 */
export const verifyCredentials = internalMutation({
  args: {
    email: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args): Promise<VerifyResult> => {
    const normalizedEmail = args.email.trim().toLowerCase();
    const candidates = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .take(5);

    const now = Date.now();
    const active = candidates.filter((row) => row.expiresAt > now);
    if (active.length === 0) {
      return { ok: false };
    }

    const providedDigest = await digestCode(args.code);
    const matched = active.find((row) =>
      constantTimeEqual(row.codeDigest, providedDigest)
    );

    if (!matched) {
      for (const row of active) {
        const nextAttempts = row.failedAttempts + 1;
        await ctx.db.patch("reviewerAccesses", row._id, {
          failedAttempts: nextAttempts,
          expiresAt: nextAttempts >= MAX_FAILED_ATTEMPTS ? now : row.expiresAt,
          updatedAt: now,
        });
      }
      return { ok: false };
    }

    if (matched.failedAttempts > 0) {
      await ctx.db.patch("reviewerAccesses", matched._id, {
        failedAttempts: 0,
        updatedAt: now,
      });
    }

    return {
      ok: true,
      userId: matched.userId,
      email: matched.email,
      organizationId: matched.organizationId,
      accessExpiresAt: matched.expiresAt,
    };
  },
});

/**
 * Public action called by the app's reviewer sign-in screen.
 * Exchanges `{ email, code }` for a 14-day RS256 JWT (capped at access expiry)
 * accepted natively by Convex's `ctx.auth.getUserIdentity()`.
 */
export const createSession = action({
  args: {
    email: v.string(),
    code: v.string(),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    token: string;
    expiresAt: number;
    organizationId: Id<"organizations">;
  }> => {
    const result: VerifyResult = await ctx.runMutation(
      internal.reviewerAccess.verifyCredentials,
      {
        email: args.email,
        code: args.code,
      }
    );

    if (!result.ok) {
      throw new Error("Invalid credentials");
    }

    const issuer = getReviewerIssuer();
    if (!issuer) {
      throw new Error("CONVEX_SITE_URL is not configured");
    }

    const privateKeyPem = process.env.REVIEWER_JWT_PRIVATE_KEY;
    if (!privateKeyPem) {
      throw new Error("REVIEWER_JWT_PRIVATE_KEY is not configured");
    }

    const nowMs = Date.now();
    const iat = Math.floor(nowMs / 1000);
    const expiresAt = Math.min(nowMs + SESSION_TTL_MS, result.accessExpiresAt);
    const exp = Math.floor(expiresAt / 1000);

    const payload = {
      iss: issuer,
      aud: "convex",
      sub: result.userId,
      email: result.email,
      sid: crypto.randomUUID(),
      iat,
      exp,
    };

    const token = await signReviewerJwt(payload, privateKeyPem);
    return { token, expiresAt, organizationId: result.organizationId };
  },
});
