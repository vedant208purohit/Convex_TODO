import { internalMutation, mutation, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { requireStaffMember } from "./customers";

/**
 * Customer "My QR" identification.
 *
 * A signed-in customer (pos-user storefront, later a customer app) asks for a
 * short-lived random token and shows it as a QR code. Staff scan it from the
 * POS (mobile Cashier / Queue) and resolve it to the customer record.
 *
 * Security model:
 *  - The QR never carries the customer id, phone or email; only 24 random bytes.
 *  - Only a SHA-256 hash of the token is stored, so a DB read can't replay it.
 *  - Tokens expire after CUSTOMER_QR_TTL_MS; the customer UI re-issues before then,
 *    so a screenshot or forwarded QR goes stale within ~90 seconds.
 *  - Resolving requires an authenticated staff member with customer_data:read.
 */

export const CUSTOMER_QR_PREFIX = "PRESTCQR1.";
export const CUSTOMER_QR_TTL_MS = 90 * 1000;
const TOKEN_BYTES = 24;

function toBase64Url(bytes: Uint8Array): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
      alphabet[(n >> 18) & 63] +
      alphabet[(n >> 12) & 63] +
      alphabet[(n >> 6) & 63] +
      alphabet[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63];
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out +=
      alphabet[(n >> 18) & 63] +
      alphabet[(n >> 12) & 63] +
      alphabet[(n >> 6) & 63];
  }
  return out;
}

export async function hashCustomerQrToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(`customer-qr:${token}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Pulls the raw token out of whatever the scanner read. Accepts the bare
 * payload ("PRESTCQR1.<token>") or a URL carrying it as ?cqr=<payload>.
 */
export function parseCustomerQrPayload(raw: string): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      value = url.searchParams.get("cqr") || "";
    } catch {
      return null;
    }
  }
  if (!value.startsWith(CUSTOMER_QR_PREFIX)) return null;
  const token = value.slice(CUSTOMER_QR_PREFIX.length);
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  return token;
}

async function findCallerCustomer(
  ctx: MutationCtx
): Promise<Doc<"customers"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  const linked = await ctx.db
    .query("customers")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", identity.subject))
    .filter((q) => q.eq(q.field("deletedAt"), undefined))
    .first();
  if (linked) return linked;

  // Same fallback as customers.getCurrentCustomer: a phone-verified customer
  // record that shares the signed-in email.
  const email = identity.email?.toLowerCase().trim();
  if (!email) return null;
  const byEmail = await ctx.db
    .query("customers")
    .withIndex("by_email", (q) => q.eq("email", email))
    .filter((q) => q.eq(q.field("deletedAt"), undefined))
    .first();
  return byEmail && byEmail.isPhoneVerified ? byEmail : null;
}

/**
 * Issues a fresh QR payload for the signed-in customer. The client should call
 * this again shortly before `expiresAt` (it returns `refreshAfterMs` as a hint).
 */
export const issueMyCustomerQr = mutation({
  args: {},
  returns: v.union(
    v.object({
      status: v.literal("ok"),
      payload: v.string(),
      expiresAt: v.number(),
      refreshAfterMs: v.number(),
      displayName: v.optional(v.string()),
    }),
    v.object({
      status: v.union(
        v.literal("unauthenticated"),
        v.literal("no_customer_profile")
      ),
    })
  ),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { status: "unauthenticated" as const };

    const customer = await findCallerCustomer(ctx);
    if (!customer) return { status: "no_customer_profile" as const };

    const now = Date.now();

    // Drop this customer's expired tokens so the table stays tiny.
    const existing = await ctx.db
      .query("customerQrTokens")
      .withIndex("by_customer", (q) => q.eq("customerId", customer._id))
      .collect();
    for (const row of existing) {
      if (row.expiresAt <= now) await ctx.db.delete(row._id);
    }

    const bytes = new Uint8Array(TOKEN_BYTES);
    crypto.getRandomValues(bytes);
    const token = toBase64Url(bytes);
    const expiresAt = now + CUSTOMER_QR_TTL_MS;

    await ctx.db.insert("customerQrTokens", {
      customerId: customer._id,
      tokenHash: await hashCustomerQrToken(token),
      expiresAt,
      createdAt: now,
    });

    const displayName =
      [customer.firstName, customer.lastName].filter(Boolean).join(" ") ||
      identity.name ||
      undefined;

    return {
      status: "ok" as const,
      payload: `${CUSTOMER_QR_PREFIX}${token}`,
      expiresAt,
      refreshAfterMs: CUSTOMER_QR_TTL_MS - 20 * 1000,
      displayName,
    };
  },
});

/**
 * Staff: resolve a scanned customer QR to the customer record. A mutation (not
 * a query) so expiry is checked against the real clock and scans are recorded.
 * A token can be scanned more than once while valid (e.g. Queue, then Cashier).
 */
export const resolveCustomerQr = mutation({
  args: {
    payload: v.string(),
    organizationId: v.optional(v.id("organizations")),
  },
  returns: v.union(
    v.object({
      status: v.literal("ok"),
      customer: v.object({
        _id: v.id("customers"),
        firstName: v.optional(v.string()),
        lastName: v.optional(v.string()),
        phone: v.string(),
        countryCode: v.optional(v.string()),
        email: v.optional(v.string()),
        isPhoneVerified: v.boolean(),
      }),
    }),
    v.object({
      status: v.union(
        v.literal("invalid"),
        v.literal("expired"),
        v.literal("not_found")
      ),
    })
  ),
  handler: async (ctx, args) => {
    await requireStaffMember(ctx, args.organizationId);

    const token = parseCustomerQrPayload(args.payload);
    if (!token) return { status: "invalid" as const };

    const tokenHash = await hashCustomerQrToken(token);
    const row = await ctx.db
      .query("customerQrTokens")
      .withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!row) return { status: "invalid" as const };

    const now = Date.now();
    if (row.expiresAt <= now) {
      await ctx.db.delete(row._id);
      return { status: "expired" as const };
    }

    const customer = await ctx.db.get(row.customerId);
    if (!customer || customer.deletedAt !== undefined) {
      return { status: "not_found" as const };
    }

    await ctx.db.patch(row._id, {
      lastScannedAt: now,
      scanCount: (row.scanCount ?? 0) + 1,
    });

    return {
      status: "ok" as const,
      customer: {
        _id: customer._id,
        firstName: customer.firstName,
        lastName: customer.lastName,
        phone: customer.phone,
        countryCode: customer.countryCode,
        email: customer.email,
        isPhoneVerified: Boolean(customer.isPhoneVerified),
      },
    };
  },
});

/**
 * Hourly cleanup of expired tokens left by customers who never re-opened their QR.
 */
export const purgeExpiredCustomerQrTokens = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("customerQrTokens")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(500);
    for (const row of expired) await ctx.db.delete(row._id);
    return expired.length;
  },
});
