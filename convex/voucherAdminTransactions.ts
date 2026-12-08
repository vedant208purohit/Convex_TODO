import { query, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import { requireMember } from "./organizationUsers";
import { paginateArray } from "./voucherTypes";

/**
 * Lists customer voucher purchases with filtering, searching, sorting, and pagination.
 */
export const listVoucherPurchases = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("successful"),
        v.literal("pending"),
        v.literal("failed"),
        v.literal("refunded")
      )
    ),
    offerId: v.optional(v.string()),
    customerQuery: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    sortBy: v.optional(
      v.union(
        v.literal("date_desc"),
        v.literal("date_asc"),
        v.literal("amount_desc"),
        v.literal("amount_asc")
      )
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const all = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    let filtered = all;

    // Filter status
    if (args.status && args.status !== "all") {
      filtered = filtered.filter((p) => p.paymentStatus === args.status);
    }

    // Filter offer
    if (args.offerId) {
      filtered = filtered.filter((p) => p.offerId === args.offerId);
    }

    // Filter date range (against purchasedAt)
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        filtered = filtered.filter((p) => p.purchasedAt >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        filtered = filtered.filter((p) => p.purchasedAt <= args.dateRange!.to!);
      }
    }

    // Filter customer query
    if (args.customerQuery) {
      const q = args.customerQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (p) =>
          p.buyerName.toLowerCase().includes(q) ||
          p.buyerPhone.toLowerCase().includes(q) ||
          (p.buyerEmail && p.buyerEmail.toLowerCase().includes(q)) ||
          p.purchaseId.toLowerCase().includes(q) ||
          (p.voucherCode && p.voucherCode.toLowerCase().includes(q))
      );
    }

    // Sorting
    const sort = args.sortBy || "date_desc";
    filtered.sort((a, b) => {
      switch (sort) {
        case "date_asc":
          return a.purchasedAt - b.purchasedAt;
        case "amount_desc":
          return b.purchaseAmount - a.purchaseAmount;
        case "amount_asc":
          return a.purchaseAmount - b.purchaseAmount;
        case "date_desc":
        default:
          return b.purchasedAt - a.purchasedAt;
      }
    });

    return paginateArray(filtered, args.page, args.pageSize);
  },
});

/**
 * Retrieves individual purchase details by purchaseId or document ID.
 */
export const getVoucherPurchaseDetails = query({
  args: {
    purchaseIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    let purchase: Doc<"voucherPurchases"> | null = null;
    const byId = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org_and_purchase_id", (q) =>
        q.eq("organizationId", org._id).eq("purchaseId", args.purchaseIdOrDocId)
      )
      .first();

    if (byId) {
      purchase = byId;
    } else {
      try {
        const byDoc = await ctx.db.get(args.purchaseIdOrDocId as Id<"voucherPurchases">);
        if (byDoc && byDoc.organizationId === org._id) {
          purchase = byDoc;
        }
      } catch {
        // not convex ID
      }
    }

    if (!purchase) {
      throw new Error(`Voucher purchase '${args.purchaseIdOrDocId}' not found.`);
    }

    // Fetch related issued voucher if present
    let issuedVoucher: Doc<"issuedVouchers"> | null = null;
    if (purchase.issuedVoucherId) {
      issuedVoucher = await ctx.db.get(purchase.issuedVoucherId);
    } else if (purchase.voucherCode) {
      issuedVoucher = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_code", (q) =>
          q.eq("organizationId", org._id).eq("voucherCode", purchase!.voucherCode!)
        )
        .first();
    }

    return {
      purchase,
      issuedVoucher,
    };
  },
});

/**
 * Lists voucher redemptions with filtering, searching, sorting, and pagination.
 */
export const listVoucherRedemptions = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("completed"),
        v.literal("pending"),
        v.literal("failed"),
        v.literal("reversed")
      )
    ),
    branch: v.optional(v.string()),
    channel: v.optional(v.string()),
    offerId: v.optional(v.string()),
    voucherCode: v.optional(v.string()),
    customerQuery: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    sortBy: v.optional(
      v.union(
        v.literal("date_desc"),
        v.literal("date_asc"),
        v.literal("amount_desc"),
        v.literal("amount_asc")
      )
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const all = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    let filtered = all;

    if (args.status && args.status !== "all") {
      filtered = filtered.filter((r) => r.status === args.status);
    }
    if (args.branch) {
      filtered = filtered.filter((r) => r.branch === args.branch);
    }
    if (args.channel) {
      filtered = filtered.filter((r) => r.channel === args.channel);
    }
    if (args.offerId) {
      filtered = filtered.filter((r) => r.offerId === args.offerId);
    }
    if (args.voucherCode) {
      filtered = filtered.filter((r) => r.voucherCode === args.voucherCode);
    }
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        filtered = filtered.filter((r) => r.redeemedAt >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        filtered = filtered.filter((r) => r.redeemedAt <= args.dateRange!.to!);
      }
    }
    if (args.customerQuery) {
      const q = args.customerQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (r) =>
          r.redeemedByName.toLowerCase().includes(q) ||
          r.redeemedByPhone.toLowerCase().includes(q) ||
          r.currentOwnerName.toLowerCase().includes(q) ||
          r.currentOwnerPhone.toLowerCase().includes(q) ||
          r.originalBuyerName.toLowerCase().includes(q) ||
          r.voucherCode.toLowerCase().includes(q) ||
          r.redemptionId.toLowerCase().includes(q)
      );
    }

    const sort = args.sortBy || "date_desc";
    filtered.sort((a, b) => {
      switch (sort) {
        case "date_asc":
          return a.redeemedAt - b.redeemedAt;
        case "amount_desc":
          return b.redeemedAmount - a.redeemedAmount;
        case "amount_asc":
          return a.redeemedAmount - b.redeemedAmount;
        case "date_desc":
        default:
          return b.redeemedAt - a.redeemedAt;
      }
    });

    return paginateArray(filtered, args.page, args.pageSize);
  },
});

/**
 * Retrieves individual redemption details by redemptionId or document ID.
 */
export const getVoucherRedemptionDetails = query({
  args: {
    redemptionIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    let redemption: Doc<"voucherRedemptions"> | null = null;
    const byId = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_redemption_id", (q) =>
        q.eq("organizationId", org._id).eq("redemptionId", args.redemptionIdOrDocId)
      )
      .first();

    if (byId) {
      redemption = byId;
    } else {
      try {
        const byDoc = await ctx.db.get(args.redemptionIdOrDocId as Id<"voucherRedemptions">);
        if (byDoc && byDoc.organizationId === org._id) {
          redemption = byDoc;
        }
      } catch {
        // not convex ID
      }
    }

    if (!redemption) {
      throw new Error(`Voucher redemption '${args.redemptionIdOrDocId}' not found.`);
    }

    // Fetch related issued voucher
    const voucher = await ctx.db.get(redemption.voucherDocId);

    return {
      redemption,
      voucher,
    };
  },
});
