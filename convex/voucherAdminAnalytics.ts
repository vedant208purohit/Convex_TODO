import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireMember } from "./organizationUsers";
import { deriveEffectiveVoucherStatus } from "./voucherTypes";

/**
 * Resolves filter timestamp boundaries based on preset or custom range.
 */
function resolveTimeWindow(
  preset?: string,
  customRange?: { from?: number; to?: number }
): { from: number; to: number } {
  const now = Date.now();
  if (customRange?.from !== undefined || customRange?.to !== undefined) {
    return {
      from: customRange.from ?? 0,
      to: customRange.to ?? now,
    };
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  switch (preset) {
    case "today":
      return { from: startOfToday.getTime(), to: now };
    case "7d":
    case "last_7_days":
      return { from: now - 7 * 86400000, to: now };
    case "30d":
    case "last_30_days":
      return { from: now - 30 * 86400000, to: now };
    case "90d":
    case "last_90_days":
      return { from: now - 90 * 86400000, to: now };
    case "this_year": {
      const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();
      return { from: startOfYear, to: now };
    }
    default:
      // Default to last 30 days if unspecified, or all time if custom
      return { from: 0, to: now };
  }
}

/**
 * Returns overall organization-level voucher KPI metrics and summary breakdown.
 */
export const getOverallVoucherAnalytics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    timePreset: v.optional(v.string()), // "today" | "7d" | "30d" | "90d" | "this_year" | "all"
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    offerId: v.optional(v.string()),
    branch: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const { from, to } = resolveTimeWindow(args.timePreset, args.dateRange);
    const now = Date.now();

    const [offers, purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherOffers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    // Filter purchases
    let filteredPurchases = purchases.filter(
      (p) => p.purchasedAt >= from && p.purchasedAt <= to
    );
    if (args.offerId) {
      filteredPurchases = filteredPurchases.filter((p) => p.offerId === args.offerId);
    }

    // Filter vouchers
    let filteredVouchers = vouchers.filter(
      (v) => v.issuedAt >= from && v.issuedAt <= to
    );
    if (args.offerId) {
      filteredVouchers = filteredVouchers.filter((v) => v.offerId === args.offerId);
    }
    if (args.branch) {
      filteredVouchers = filteredVouchers.filter((v) =>
        v.applicableBranches.includes(args.branch!)
      );
    }

    // Filter redemptions
    let filteredRedemptions = redemptions.filter(
      (r) => r.redeemedAt >= from && r.redeemedAt <= to
    );
    if (args.offerId) {
      filteredRedemptions = filteredRedemptions.filter((r) => r.offerId === args.offerId);
    }
    if (args.branch) {
      filteredRedemptions = filteredRedemptions.filter((r) => r.branch === args.branch);
    }

    // Financial KPIs (safe integer sums in minor units)
    const successfulPurchases = filteredPurchases.filter(
      (p) => p.paymentStatus === "successful"
    );
    const totalPurchaseRevenue = successfulPurchases.reduce(
      (sum, p) => sum + p.purchaseAmount,
      0
    );

    let totalVoucherValueIssued = 0;
    let totalBonusValueGiven = 0;
    let outstandingActiveBalance = 0;
    let expiredVoucherValue = 0;

    let fullyRedeemedCount = 0;
    let partiallyRedeemedCount = 0;
    let unusedCount = 0;
    let expiredCount = 0;
    let blockedCount = 0;

    for (const v of filteredVouchers) {
      const effective = deriveEffectiveVoucherStatus(v, now);
      totalVoucherValueIssued += v.originalValue;
      totalBonusValueGiven += v.bonusValue;

      switch (effective) {
        case "fully_redeemed":
          fullyRedeemedCount++;
          break;
        case "partially_redeemed":
          partiallyRedeemedCount++;
          outstandingActiveBalance += v.remainingBalance;
          break;
        case "unused":
          unusedCount++;
          outstandingActiveBalance += v.remainingBalance;
          break;
        case "expired":
          expiredCount++;
          expiredVoucherValue += v.remainingBalance;
          break;
        case "blocked":
          blockedCount++;
          break;
        case "active":
          outstandingActiveBalance += v.remainingBalance;
          break;
      }
    }

    const completedRedemptions = filteredRedemptions.filter(
      (r) => r.status === "completed"
    );
    const totalRedeemedValue = completedRedemptions.reduce(
      (sum, r) => sum + r.redeemedAmount,
      0
    );

    const activeOffersCount = offers.filter((o) => o.status === "active").length;

    return {
      timeWindow: { from, to },
      totalOffers: offers.length,
      activeOffers: activeOffersCount,
      totalVouchersPurchased: successfulPurchases.length,
      totalPurchaseRevenue,
      totalVoucherValueIssued,
      totalBonusValueGiven,
      totalRedeemedValue,
      outstandingActiveBalance,
      fullyRedeemedVouchers: fullyRedeemedCount,
      partiallyRedeemedVouchers: partiallyRedeemedCount,
      unusedVouchers: unusedCount,
      expiredVouchers: expiredCount,
      expiredVoucherValue,
      blockedVouchers: blockedCount,
    };
  },
});

/**
 * Returns time-series trends for purchase revenue, voucher value issued,
 * redemption value, and quantities sold (daily, weekly, or monthly).
 */
export const getVoucherAnalyticsTrends = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    granularity: v.optional(
      v.union(v.literal("daily"), v.literal("weekly"), v.literal("monthly"))
    ),
    days: v.optional(v.number()), // default 30
    offerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const now = Date.now();
    const days = Math.min(365, Math.max(1, args.days || 30));
    const fromTime = now - days * 86400000;

    const [purchases, redemptions] = await Promise.all([
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const successfulPurchases = purchases.filter(
      (p) =>
        p.paymentStatus === "successful" &&
        p.purchasedAt >= fromTime &&
        (!args.offerId || p.offerId === args.offerId)
    );

    const completedRedemptions = redemptions.filter(
      (r) =>
        r.status === "completed" &&
        r.redeemedAt >= fromTime &&
        (!args.offerId || r.offerId === args.offerId)
    );

    // Grouping helper
    const granularity = args.granularity || "daily";
    function formatBucketKey(timestamp: number): string {
      const d = new Date(timestamp);
      if (granularity === "monthly") {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      }
      if (granularity === "weekly") {
        // Round to Monday
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
      }
      // Daily
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    const bucketMap = new Map<
      string,
      {
        date: string;
        purchaseRevenue: number;
        voucherValueIssued: number;
        redemptionValue: number;
        vouchersSold: number;
      }
    >();

    for (const p of successfulPurchases) {
      const key = formatBucketKey(p.purchasedAt);
      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          date: key,
          purchaseRevenue: 0,
          voucherValueIssued: 0,
          redemptionValue: 0,
          vouchersSold: 0,
        });
      }
      const b = bucketMap.get(key)!;
      b.purchaseRevenue += p.purchaseAmount;
      b.voucherValueIssued += p.totalVoucherValue;
      b.vouchersSold += 1;
    }

    for (const r of completedRedemptions) {
      const key = formatBucketKey(r.redeemedAt);
      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          date: key,
          purchaseRevenue: 0,
          voucherValueIssued: 0,
          redemptionValue: 0,
          vouchersSold: 0,
        });
      }
      const b = bucketMap.get(key)!;
      b.redemptionValue += r.redeemedAmount;
    }

    const series = Array.from(bucketMap.values());
    series.sort((a, b) => a.date.localeCompare(b.date));

    return series;
  },
});

/**
 * Returns comparison of performance across all offers in the organization.
 */
export const getVoucherOfferComparison = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const [offers, purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherOffers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const successfulPurchases = purchases.filter((p) => p.paymentStatus === "successful");
    const completedRedemptions = redemptions.filter((r) => r.status === "completed");

    return offers.map((offer) => {
      const offerPurchases = successfulPurchases.filter((p) => p.offerId === offer.offerId);
      const offerVouchers = vouchers.filter((v) => v.offerId === offer.offerId);
      const offerRedemptions = completedRedemptions.filter((r) => r.offerId === offer.offerId);

      const totalSold = offerPurchases.length;
      const purchaseRevenue = offerPurchases.reduce((sum, p) => sum + p.purchaseAmount, 0);
      const voucherValueIssued = offerVouchers.reduce((sum, v) => sum + v.originalValue, 0);
      const bonusValue = offerVouchers.reduce((sum, v) => sum + v.bonusValue, 0);
      const redeemedValue = offerRedemptions.reduce((sum, r) => sum + r.redeemedAmount, 0);
      const remainingBalance = offerVouchers.reduce(
        (sum, v) => sum + Math.max(0, v.remainingBalance),
        0
      );

      const redemptionRate =
        voucherValueIssued > 0
          ? Math.round((redeemedValue / voucherValueIssued) * 10000) / 100
          : 0;

      return {
        offerId: offer.offerId,
        offerName: offer.internalName,
        customerDisplayName: offer.customerDisplayName,
        category: offer.category,
        status: offer.status,
        totalSold,
        purchaseRevenue,
        voucherValueIssued,
        bonusValue,
        redeemedValue,
        remainingBalance,
        redemptionRate,
      };
    });
  },
});

/**
 * Returns unique customer metrics (buyers, recipients, redeemers, repeat purchasers).
 */
export const getVoucherCustomerAnalytics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const [purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const buyerPhones = new Map<string, number>();
    for (const p of purchases) {
      if (p.paymentStatus === "successful") {
        buyerPhones.set(p.buyerPhone, (buyerPhones.get(p.buyerPhone) || 0) + 1);
      }
    }

    const recipientPhones = new Set<string>();
    let selfPurchasedCount = 0;
    let giftedCount = 0;

    for (const v of vouchers) {
      if (v.isGift) {
        giftedCount++;
        if (v.recipientPhone) recipientPhones.add(v.recipientPhone);
      } else {
        selfPurchasedCount++;
      }
    }

    const redeemerPhones = new Set<string>();
    for (const r of redemptions) {
      if (r.status === "completed") {
        redeemerPhones.add(r.redeemedByPhone);
      }
    }

    let repeatPurchasersCount = 0;
    for (const count of buyerPhones.values()) {
      if (count > 1) repeatPurchasersCount++;
    }

    return {
      uniqueBuyers: buyerPhones.size,
      uniqueRecipients: recipientPhones.size,
      uniqueRedeemers: redeemerPhones.size,
      selfPurchasedVouchers: selfPurchasedCount,
      giftedVouchers: giftedCount,
      repeatPurchasers: repeatPurchasersCount,
    };
  },
});

/**
 * Returns vouchers expiring soon and expired balances.
 */
export const getVoucherExpiryAnalytics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const now = Date.now();

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const sevenDaysMs = 7 * 86400000;
    const thirtyDaysMs = 30 * 86400000;

    let expiring7DaysCount = 0;
    let expiring7DaysValue = 0;
    let expiring30DaysCount = 0;
    let expiring30DaysValue = 0;
    let expiredCount = 0;
    let expiredValue = 0;

    for (const v of vouchers) {
      if (v.remainingBalance <= 0 || v.isBlocked) continue;

      if (v.expiresAt) {
        if (v.expiresAt < now) {
          expiredCount++;
          expiredValue += v.remainingBalance;
        } else {
          const timeLeft = v.expiresAt - now;
          if (timeLeft <= sevenDaysMs) {
            expiring7DaysCount++;
            expiring7DaysValue += v.remainingBalance;
          }
          if (timeLeft <= thirtyDaysMs) {
            expiring30DaysCount++;
            expiring30DaysValue += v.remainingBalance;
          }
        }
      }
    }

    return {
      vouchersExpiringIn7Days: expiring7DaysCount,
      valueExpiringIn7Days: expiring7DaysValue,
      vouchersExpiringIn30Days: expiring30DaysCount,
      valueExpiringIn30Days: expiring30DaysValue,
      expiredVouchersCount: expiredCount,
      expiredValue,
      outstandingExpiredBalance: expiredValue,
    };
  },
});

/**
 * Returns branch-wise redemption metrics.
 */
export const getVoucherBranchAnalytics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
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
