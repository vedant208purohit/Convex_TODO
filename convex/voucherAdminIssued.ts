import { query, mutation, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import { requireAdmin, requireMember } from "./organizationUsers";
import { logVoucherActivity } from "./voucherAudit";
import {
  deriveEffectiveVoucherStatus,
  paginateArray,
} from "./voucherTypes";

/**
 * Resolves an issued voucher by voucherCode or document ID within the organization.
 */
async function resolveIssuedVoucher(
  ctx: QueryCtx | MutationCtx,
  orgId: Id<"organizations">,
  voucherCodeOrId: string
): Promise<Doc<"issuedVouchers">> {
  // Try by voucherCode index
  const byCode = await ctx.db
    .query("issuedVouchers")
    .withIndex("by_org_and_code", (q) =>
      q.eq("organizationId", orgId).eq("voucherCode", voucherCodeOrId)
    )
    .first();

  if (byCode) {
    return byCode;
  }

  // Try by document ID
  try {
    const byDoc = await ctx.db.get(voucherCodeOrId as Id<"issuedVouchers">);
    if (byDoc && byDoc.organizationId === orgId) {
      return byDoc;
    }
  } catch {
    // not a valid convex ID
  }

  throw new Error(`Issued voucher '${voucherCodeOrId}' not found in this organization.`);
}

/**
 * Lists issued vouchers with search, filters, sorting, and pagination.
 */
export const listIssuedVouchers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("active"),
        v.literal("unused"),
        v.literal("partially_redeemed"),
        v.literal("fully_redeemed"),
        v.literal("expired"),
        v.literal("blocked")
      )
    ),
    offerId: v.optional(v.string()),
    searchQuery: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    sortBy: v.optional(
      v.union(
        v.literal("issued_desc"),
        v.literal("issued_asc"),
        v.literal("balance_desc"),
        v.literal("balance_asc"),
        v.literal("code_asc")
      )
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const [all, orgOffers] = await Promise.all([
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherOffers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const offerByDocId = new Map<string, (typeof orgOffers)[number]>();
    const offerByOfferId = new Map<string, (typeof orgOffers)[number]>();
    for (const o of orgOffers) {
      offerByDocId.set(String(o._id), o);
      offerByOfferId.set(o.offerId, o);
    }

    const now = Date.now();

    // Attach real-time effective status & live associated offer metadata
    let processed = all.map((v) => {
      const offer =
        (v.offerDocId ? offerByDocId.get(String(v.offerDocId)) : undefined) ||
        offerByOfferId.get(v.offerId);
      const liveOfferName =
        offer?.customerDisplayName || offer?.internalName || v.offerName;
      return {
        ...v,
        offerName: liveOfferName,
        offerStatus: offer?.status || "deleted",
        offerTotalIssued: offer?.stats?.totalIssued ?? 0,
        offerTotalIssueLimit: offer?.validityConfig?.totalIssueLimit,
        effectiveStatus: deriveEffectiveVoucherStatus(v, now),
      };
    });

    // Filter by status
    if (args.status && args.status !== "all") {
      processed = processed.filter(
        (v) => v.effectiveStatus === args.status || v.status === args.status
      );
    }

    // Filter by offerId
    if (args.offerId) {
      processed = processed.filter((v) => v.offerId === args.offerId);
    }

    // Filter by date range (against issuedAt)
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        processed = processed.filter((v) => v.issuedAt >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        processed = processed.filter((v) => v.issuedAt <= args.dateRange!.to!);
      }
    }

    // Search query across voucher code, buyer name, phone, offer name, purchase ID
    if (args.searchQuery) {
      const q = args.searchQuery.toLowerCase().trim();
      processed = processed.filter(
        (v) =>
          v.voucherCode.toLowerCase().includes(q) ||
          v.buyerName.toLowerCase().includes(q) ||
          v.buyerPhone.toLowerCase().includes(q) ||
          v.currentOwnerName.toLowerCase().includes(q) ||
          v.currentOwnerPhone.toLowerCase().includes(q) ||
          (v.recipientName && v.recipientName.toLowerCase().includes(q)) ||
          (v.recipientPhone && v.recipientPhone.toLowerCase().includes(q)) ||
          v.offerName.toLowerCase().includes(q) ||
          v.purchaseId.toLowerCase().includes(q)
      );
    }

    // Sorting
    const sort = args.sortBy || "issued_desc";
    processed.sort((a, b) => {
      switch (sort) {
        case "issued_asc":
          return a.issuedAt - b.issuedAt;
        case "balance_desc":
          return b.remainingBalance - a.remainingBalance;
        case "balance_asc":
          return a.remainingBalance - b.remainingBalance;
        case "code_asc":
          return a.voucherCode.localeCompare(b.voucherCode);
        case "issued_desc":
        default:
          return b.issuedAt - a.issuedAt;
      }
    });

    return paginateArray(processed, args.page, args.pageSize);
  },
});

/**
 * Retrieves comprehensive details for an individual voucher including
 * purchase info, gift info, claim info, redemption summary, and transaction history.
 */
export const getIssuedVoucherDetails = query({
  args: {
    voucherCodeOrId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const voucher = await resolveIssuedVoucher(ctx, org._id, args.voucherCodeOrId);

    const now = Date.now();
    const effectiveStatus = deriveEffectiveVoucherStatus(voucher, now);

    // Fetch related purchase record if available
    let purchase: Doc<"voucherPurchases"> | null = null;
    if (voucher.purchaseDocId) {
      purchase = await ctx.db.get(voucher.purchaseDocId);
    } else {
      purchase = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_purchase_id", (q) =>
          q.eq("organizationId", org._id).eq("purchaseId", voucher.purchaseId)
        )
        .first();
    }

    // Fetch redemption transaction history for this voucher
    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_voucher", (q) =>
        q.eq("organizationId", org._id).eq("voucherCode", voucher.voucherCode)
      )
      .collect();

    redemptions.sort((a, b) => b.redeemedAt - a.redeemedAt);

    return {
      voucher: {
        ...voucher,
        effectiveStatus,
      },
      purchase,
      gift: voucher.isGift
        ? {
            isGift: true,
            giftedByName: voucher.giftedByName || voucher.buyerName,
            recipientName: voucher.recipientName,
            recipientPhone: voucher.recipientPhone,
            recipientEmail: voucher.recipientEmail,
            giftMessage: voucher.giftMessage,
            deliveryStatus: voucher.giftDeliveryStatus || "delivered",
            claimStatus: voucher.claimStatus || "unclaimed",
            claimedAt: voucher.claimedAt,
            claimedByName: voucher.claimedByName,
            claimedByPhone: voucher.claimedByPhone,
          }
        : null,
      redemptions,
    };
  },
});

/**
 * Retrieves the transaction history for a voucher code.
 */
export const getVoucherTransactionHistory = query({
  args: {
    voucherCode: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_voucher", (q) =>
        q.eq("organizationId", org._id).eq("voucherCode", args.voucherCode)
      )
      .collect();

    redemptions.sort((a, b) => b.redeemedAt - a.redeemedAt);
    return redemptions;
  },
});

/**
 * Blocks an issued voucher.
 * Gated by requireAdmin.
 * Prevents future redemptions while strictly preserving remaining balance and historical transactions.
 */
export const blockIssuedVoucher = mutation({
  args: {
    voucherCodeOrId: v.string(),
    reason: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const voucher = await resolveIssuedVoucher(ctx, org._id, args.voucherCodeOrId);

    const trimmedReason = args.reason.trim();
    if (!trimmedReason) {
      throw new Error("A reason must be provided when blocking a voucher.");
    }

    // Idempotent return if already blocked
    if (voucher.isBlocked) {
      return {
        success: true,
        voucherCode: voucher.voucherCode,
        status: "blocked",
        idempotentReplay: true,
      };
    }

    const now = Date.now();
    await ctx.db.patch(voucher._id, {
      status: "blocked",
      isBlocked: true,
      blockedReason: trimmedReason,
      blockedAt: now,
      blockedByUserId: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "voucher_blocked",
      entityType: "voucher",
      entityId: voucher.voucherCode,
      previousState: { status: voucher.status, isBlocked: false },
      newState: { status: "blocked", isBlocked: true, reason: trimmedReason },
      metadata: { voucherCode: voucher.voucherCode, remainingBalance: voucher.remainingBalance },
    });

    return {
      success: true,
      voucherCode: voucher.voucherCode,
      status: "blocked",
    };
  },
});

/**
 * Unblocks an issued voucher.
 * Gated by requireAdmin.
 * Restores voucher to its active/unused/partially_redeemed state without altering balance.
 */
export const unblockIssuedVoucher = mutation({
  args: {
    voucherCodeOrId: v.string(),
    reason: v.optional(v.string()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const voucher = await resolveIssuedVoucher(ctx, org._id, args.voucherCodeOrId);

    // Idempotent return if not blocked
    if (!voucher.isBlocked) {
      return {
        success: true,
        voucherCode: voucher.voucherCode,
        status: voucher.status,
        idempotentReplay: true,
      };
    }

    const now = Date.now();
    // Re-derive status based on balance and expiry
    let restoredStatus: "active" | "unused" | "partially_redeemed" | "fully_redeemed" | "expired" = "active";
    if (voucher.expiresAt && now > voucher.expiresAt) {
      restoredStatus = "expired";
    } else if (voucher.remainingBalance <= 0) {
      restoredStatus = "fully_redeemed";
    } else if (voucher.redeemedValue > 0) {
      restoredStatus = "partially_redeemed";
    } else {
      restoredStatus = "unused";
    }

    await ctx.db.patch(voucher._id, {
      status: restoredStatus,
      isBlocked: false,
      blockedReason: undefined,
      blockedAt: undefined,
      blockedByUserId: undefined,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "voucher_unblocked",
      entityType: "voucher",
      entityId: voucher.voucherCode,
      previousState: { status: "blocked", isBlocked: true },
      newState: { status: restoredStatus, isBlocked: false, reason: args.reason },
      metadata: { voucherCode: voucher.voucherCode, remainingBalance: voucher.remainingBalance },
    });

    return {
      success: true,
      voucherCode: voucher.voucherCode,
      status: restoredStatus,
    };
  },
});
