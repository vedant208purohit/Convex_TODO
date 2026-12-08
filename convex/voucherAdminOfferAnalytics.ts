import { query, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import { requireMember } from "./organizationUsers";
import { deriveEffectiveVoucherStatus, paginateArray } from "./voucherTypes";

/**
 * Resolves offer by offerId or document ID and verifies it belongs to the caller's organization.
 */
async function resolveOffer(
  ctx: QueryCtx,
  orgId: Id<"organizations">,
  offerIdOrDocId: string
): Promise<Doc<"voucherOffers">> {
  const byOfferId = await ctx.db
    .query("voucherOffers")
    .withIndex("by_org_and_offer_id", (q) =>
      q.eq("organizationId", orgId).eq("offerId", offerIdOrDocId)
    )
    .first();

  if (byOfferId) {
    return byOfferId;
  }

  try {
    const byDoc = await ctx.db.get(offerIdOrDocId as Id<"voucherOffers">);
    if (byDoc && byDoc.organizationId === orgId) {
      return byDoc;
    }
  } catch {
    // not convex ID
  }

  throw new Error(`Offer '${offerIdOrDocId}' not found in this organization.`);
}

/**
 * Returns overall performance KPIs for a single selected offer.
 */
export const getVoucherOfferAnalytics = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);
    const now = Date.now();

    const [purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_offer", (q) =>
          q.eq("organizationId", org._id).eq("offerId", offer.offerId)
        )
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_offer", (q) =>
          q.eq("organizationId", org._id).eq("offerId", offer.offerId)
        )
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org_and_offer", (q) =>
          q.eq("organizationId", org._id).eq("offerId", offer.offerId)
        )
        .collect(),
    ]);

    const successfulPurchases = purchases.filter((p) => p.paymentStatus === "successful");
    const totalPurchaseRevenue = successfulPurchases.reduce(
      (sum, p) => sum + p.purchaseAmount,
      0
    );

    let totalVoucherValueIssued = 0;
    let totalBonusValueGiven = 0;
    let remainingBalance = 0;

    let fullyRedeemedCount = 0;
    let partiallyRedeemedCount = 0;
    let unusedCount = 0;
    let expiredCount = 0;
    let blockedCount = 0;

    for (const v of vouchers) {
      const effective = deriveEffectiveVoucherStatus(v, now);
      totalVoucherValueIssued += v.originalValue;
      totalBonusValueGiven += v.bonusValue;
      remainingBalance += Math.max(0, v.remainingBalance);

      switch (effective) {
        case "fully_redeemed":
          fullyRedeemedCount++;
          break;
        case "partially_redeemed":
          partiallyRedeemedCount++;
          break;
        case "unused":
          unusedCount++;
          break;
        case "expired":
          expiredCount++;
          break;
        case "blocked":
          blockedCount++;
          break;
      }
    }

    const completedRedemptions = redemptions.filter((r) => r.status === "completed");
    const totalRedeemedValue = completedRedemptions.reduce(
      (sum, r) => sum + r.redeemedAmount,
      0
    );

    return {
      offerId: offer.offerId,
      offerName: offer.internalName,
      customerDisplayName: offer.customerDisplayName,
      category: offer.category,
      status: offer.status,
      currency: offer.currency,

      totalVouchersSold: successfulPurchases.length,
      totalPurchaseRevenue,
      totalVoucherValueIssued,
      totalBonusValueGiven,
      totalRedeemedValue,
      remainingBalance,

      fullyRedeemedVouchers: fullyRedeemedCount,
      partiallyRedeemedVouchers: partiallyRedeemedCount,
      unusedVouchers: unusedCount,
      expiredVouchers: expiredCount,
      blockedVouchers: blockedCount,
    };
  },
});

/**
 * Returns sales trend over time for the selected offer.
 */
export const getVoucherOfferSalesTrend = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
    days: v.optional(v.number()), // default 30
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);

    const now = Date.now();
    const days = Math.min(365, Math.max(1, args.days || 30));
    const fromTime = now - days * 86400000;

    const purchases = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org_and_offer", (q) =>
        q.eq("organizationId", org._id).eq("offerId", offer.offerId)
      )
      .collect();

    const filtered = purchases.filter(
      (p) => p.paymentStatus === "successful" && p.purchasedAt >= fromTime
    );

    const dailyMap = new Map<
      string,
      { date: string; unitsSold: number; revenue: number }
    >();

    for (const p of filtered) {
      const d = new Date(p.purchasedAt);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, { date: dateKey, unitsSold: 0, revenue: 0 });
      }
      const entry = dailyMap.get(dateKey)!;
      entry.unitsSold++;
      entry.revenue += p.purchaseAmount;
    }

    const series = Array.from(dailyMap.values());
    series.sort((a, b) => a.date.localeCompare(b.date));
    return series;
  },
});

/**
 * Returns redemption trend over time for the selected offer.
 */
export const getVoucherOfferRedemptionTrend = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
    days: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);

    const now = Date.now();
    const days = Math.min(365, Math.max(1, args.days || 30));
    const fromTime = now - days * 86400000;

    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_offer", (q) =>
        q.eq("organizationId", org._id).eq("offerId", offer.offerId)
      )
      .collect();

    const filtered = redemptions.filter(
      (r) => r.status === "completed" && r.redeemedAt >= fromTime
    );

    const dailyMap = new Map<
      string,
      { date: string; redemptionCount: number; amountRedeemed: number }
    >();

    for (const r of filtered) {
      const d = new Date(r.redeemedAt);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, { date: dateKey, redemptionCount: 0, amountRedeemed: 0 });
      }
      const entry = dailyMap.get(dateKey)!;
      entry.redemptionCount++;
      entry.amountRedeemed += r.redeemedAmount;
    }

    const series = Array.from(dailyMap.values());
    series.sort((a, b) => a.date.localeCompare(b.date));
    return series;
  },
});

/**
 * Returns customer purchase insights for the selected offer.
 */
export const getVoucherOfferCustomerInsights = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org_and_offer", (q) =>
        q.eq("organizationId", org._id).eq("offerId", offer.offerId)
      )
      .collect();

    const now = Date.now();
    const insights = vouchers.map((v) => ({
      buyerName: v.buyerName,
      buyerPhone: v.buyerPhone,
      voucherCode: v.voucherCode,
      purchaseId: v.purchaseId,
      originalValue: v.originalValue,
      remainingBalance: v.remainingBalance,
      isGift: v.isGift,
      recipientName: v.recipientName,
      status: deriveEffectiveVoucherStatus(v, now),
      issuedAt: v.issuedAt,
    }));

    insights.sort((a, b) => b.issuedAt - a.issuedAt);
    return paginateArray(insights, args.page, args.pageSize);
  },
});

/**
 * Returns gifting analytics for the selected offer.
 */
export const getVoucherOfferGiftingAnalytics = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org_and_offer", (q) =>
        q.eq("organizationId", org._id).eq("offerId", offer.offerId)
      )
      .collect();

    let totalGifted = 0;
    let purchasedForSelf = 0;
    let claimedCount = 0;
    let unclaimedCount = 0;
    let giftedRedeemedCount = 0;

    for (const v of vouchers) {
      if (v.isGift) {
        totalGifted++;
        if (v.claimStatus === "claimed") {
          claimedCount++;
        } else {
          unclaimedCount++;
        }
        if (v.redeemedValue > 0) {
          giftedRedeemedCount++;
        }
      } else {
        purchasedForSelf++;
      }
    }

    return {
      totalGiftedVouchers: totalGifted,
      purchasedForSelf,
      giftedVouchersClaimed: claimedCount,
      giftedVouchersNotClaimed: unclaimedCount,
      giftedVouchersRedeemed: giftedRedeemedCount,
    };
  },
});

/**
 * Returns branch-wise performance for the selected offer.
 */
export const getVoucherOfferBranchPerformance = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOffer(ctx, org._id, args.offerIdOrDocId);

    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_offer", (q) =>
        q.eq("organizationId", org._id).eq("offerId", offer.offerId)
      )
      .collect();

    const branchMap = new Map<
      string,
      {
        branch: string;
        redemptionCount: number;
        totalRedeemedAmount: number;
        uniqueCustomers: Set<string>;
      }
    >();

    for (const r of redemptions) {
      if (r.status === "completed") {
        const b = r.branch || "Default Outlet";
        if (!branchMap.has(b)) {
          branchMap.set(b, {
            branch: b,
            redemptionCount: 0,
            totalRedeemedAmount: 0,
            uniqueCustomers: new Set<string>(),
          });
        }
        const entry = branchMap.get(b)!;
        entry.redemptionCount++;
        entry.totalRedeemedAmount += r.redeemedAmount;
        entry.uniqueCustomers.add(r.redeemedByPhone);
      }
    }

    return Array.from(branchMap.values()).map((e) => ({
      branch: e.branch,
      redemptionCount: e.redemptionCount,
      totalRedeemedAmount: e.totalRedeemedAmount,
      uniqueCustomersCount: e.uniqueCustomers.size,
      averageRedemptionAmount:
        e.redemptionCount > 0
          ? Math.round(e.totalRedeemedAmount / e.redemptionCount)
          : 0,
    }));
  },
});
