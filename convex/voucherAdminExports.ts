import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireMember } from "./organizationUsers";
import { deriveEffectiveVoucherStatus } from "./voucherTypes";

/**
 * Lists voucher-related audit and activity logs with comprehensive filtering.
 */
export const listVoucherActivityLogs = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    entityType: v.optional(v.string()), // "offer" | "voucher" | "module" | "purchase" | "redemption" | "settings"
    entityId: v.optional(v.string()),
    action: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const logs = await ctx.db
      .query("voucherAuditLogs")
      .withIndex("by_timestamp", (q) => q.eq("organizationId", org._id))
      .order("desc")
      .collect();

    let filtered = logs;

    if (args.entityType) {
      filtered = filtered.filter((l) => l.entityType === args.entityType);
    }
    if (args.entityId) {
      filtered = filtered.filter((l) => l.entityId === args.entityId);
    }
    if (args.action) {
      filtered = filtered.filter((l) => l.action === args.action);
    }
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        filtered = filtered.filter((l) => l.timestamp >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        filtered = filtered.filter((l) => l.timestamp <= args.dateRange!.to!);
      }
    }

    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 200) : 100;
    const sliced = filtered.slice(0, limit);

    if (sliced.length === 0) {
      return [];
    }

    // Batch-resolve organization staff, customers, offers, vouchers, purchases, and redemptions
    const [orgUsers, orgCustomers, orgOffers, orgVouchers, orgPurchases, orgRedemptions] =
      await Promise.all([
        ctx.db
          .query("organizationUsers")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db.query("customers").collect(),
        ctx.db
          .query("voucherOffers")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("issuedVouchers")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("voucherPurchases")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("voucherRedemptions")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
      ]);

    const userByClerkId = new Map<string, string>();
    for (const u of orgUsers) {
      const displayName =
        [u.firstName, u.lastName].filter(Boolean).join(" ").trim() ||
        u.email?.split("@")[0];
      const clerkKey = (u as any).clerkUserId || (u as any).clerkId || (u as any).userId;
      if (clerkKey && displayName) {
        userByClerkId.set(clerkKey, displayName);
      }
    }

    const customerByPhone = new Map<string, string>();
    for (const c of orgCustomers) {
      const cName = [c.firstName, c.lastName].filter(Boolean).join(" ").trim();
      if (c.phone && cName) {
        const digits = c.phone.replace(/\D/g, "");
        customerByPhone.set(c.phone, cName);
        if (digits.length >= 10) customerByPhone.set(digits.slice(-10), cName);
      }
    }

    const offerByKey = new Map<string, string>();
    for (const o of orgOffers) {
      const title = o.customerDisplayName || o.internalName;
      offerByKey.set(o.offerId, title);
      offerByKey.set(String(o._id), title);
    }

    const voucherByCode = new Map<string, any>();
    for (const v of orgVouchers) {
      voucherByCode.set(v.voucherCode, v);
      voucherByCode.set(String(v._id), v);
    }

    const purchaseById = new Map<string, any>();
    for (const p of orgPurchases) {
      purchaseById.set(p.purchaseId, p);
    }

    const redemptionById = new Map<string, any>();
    for (const r of orgRedemptions) {
      redemptionById.set(r.redemptionId, r);
    }

    const isInternalId = (val?: string | null) =>
      !val || val.startsWith("user_") || val.startsWith("clerk_");

    const formatTxType = (action: string) => {
      const a = action.toLowerCase();
      if (a.includes("reconcil") || a.includes("revers") || a.includes("refund")) {
        return "Voucher Reversed / Refunded";
      }
      if (a.includes("redeem")) return "Voucher Redeemed";
      if (a.includes("claim")) return "Voucher Claimed";
      if (a.includes("issu")) return "Gift Card Issued";
      if (a.includes("purchas")) return "Voucher Purchased";
      if (a.includes("expir")) return "Voucher Expired";
      if (a.includes("setting") || a.includes("policy")) return "Voucher Settings Updated";
      if (a.includes("publish")) return "Gift Card Published";
      if (a.includes("create")) return "Gift Card Created";
      if (a.includes("update")) return "Gift Card Updated";
      return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    };

    return sliced.map((log) => {
      const meta: Record<string, any> = (log.metadata as any) || {};
      const linkedRedemption = redemptionById.get(log.entityId);
      const linkedPurchase = purchaseById.get(log.entityId);
      const linkedVoucher =
        voucherByCode.get(meta.voucherCode || log.entityId) ||
        (linkedRedemption ? voucherByCode.get(linkedRedemption.voucherCode) : undefined) ||
        (linkedPurchase?.issuedVoucherCode
          ? voucherByCode.get(linkedPurchase.issuedVoucherCode)
          : undefined);

      // Resolve human-readable actor name (never expose user_3JRT... Clerk IDs)
      const phoneLookup =
        meta.actorPhone ||
        meta.customerPhone ||
        meta.buyerPhone ||
        linkedRedemption?.redeemedByPhone ||
        linkedPurchase?.buyerPhone;
      const phoneDigits = typeof phoneLookup === "string" ? phoneLookup.replace(/\D/g, "").slice(-10) : "";

      let resolvedActorName =
        (!isInternalId(log.actorName) ? log.actorName : null) ||
        meta.customerName ||
        meta.buyerName ||
        meta.recipientName ||
        linkedRedemption?.redeemedByName ||
        linkedRedemption?.currentOwnerName ||
        linkedPurchase?.buyerName ||
        linkedVoucher?.currentOwnerName ||
        (phoneLookup ? customerByPhone.get(phoneLookup) || customerByPhone.get(phoneDigits) : null) ||
        (log.actorUserId ? userByClerkId.get(log.actorUserId) : null) ||
        (log.actorUserId?.startsWith("system") ? "System" : null) ||
        (log.actorRole === "customer" ? "Customer" : "Store Staff");

      if (isInternalId(resolvedActorName)) {
        resolvedActorName = "Store Staff";
      }

      const resolvedOfferName =
        meta.offerName ||
        linkedRedemption?.offerName ||
        linkedPurchase?.offerName ||
        linkedVoucher?.offerName ||
        offerByKey.get(meta.offerId || log.entityId) ||
        (log.entityType === "settings" || log.entityType === "module"
          ? "Voucher Settings"
          : log.entityId);

      const resolvedAmount =
        typeof meta.purchaseAmount === "number"
          ? meta.purchaseAmount
          : typeof meta.redeemedAmount === "number"
            ? meta.redeemedAmount
            : typeof meta.restoredAmount === "number"
              ? meta.restoredAmount
              : typeof meta.amount === "number"
                ? meta.amount
                : linkedRedemption?.redeemedAmount ?? linkedPurchase?.purchaseAmount ?? null;

      const actionLower = log.action.toLowerCase();
      const resolvedStatus =
        actionLower.includes("revers") || actionLower.includes("reconcil")
          ? "Reversed"
          : actionLower.includes("fail")
            ? "Failed"
            : actionLower.includes("pending") || actionLower.includes("init")
              ? "Pending"
              : linkedPurchase?.paymentStatus === "pending"
                ? "Pending"
                : linkedPurchase?.paymentStatus === "failed"
                  ? "Failed"
                  : linkedRedemption?.status === "reversed"
                    ? "Reversed"
                    : "Completed";

      const resolvedReferenceId =
        meta.voucherCode ||
        meta.orderId ||
        linkedRedemption?.orderId ||
        linkedPurchase?.issuedVoucherCode ||
        log.entityId;

      const resolvedChannelOrBranch =
        meta.channel ||
        linkedRedemption?.channel ||
        linkedPurchase?.salesChannel ||
        linkedRedemption?.branch ||
        null;

      return {
        ...log,
        resolvedActorName,
        resolvedOfferName,
        resolvedTransactionType: formatTxType(log.action),
        resolvedAmount,
        resolvedStatus,
        resolvedReferenceId,
        resolvedChannelOrBranch,
      };
    });
  },
});

// -------------------------------------------------------------------------
// CSV EXPORT GENERATORS
// Returns headers and formatted row records ready for standard CSV generation
// -------------------------------------------------------------------------

/**
 * Exports voucher customer purchases.
 */
export const exportVoucherPurchases = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(v.string()),
    offerId: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const all = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    let filtered = all;
    if (args.status && args.status !== "all") {
      filtered = filtered.filter((p) => p.paymentStatus === args.status);
    }
    if (args.offerId) {
      filtered = filtered.filter((p) => p.offerId === args.offerId);
    }
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        filtered = filtered.filter((p) => p.purchasedAt >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        filtered = filtered.filter((p) => p.purchasedAt <= args.dateRange!.to!);
      }
    }

    filtered.sort((a, b) => b.purchasedAt - a.purchasedAt);
    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 500) : 500;
    const records = filtered.slice(0, limit);

    const headers = [
      "Purchase ID",
      "Date & Time",
      "Offer Name",
      "Buyer Name",
      "Buyer Mobile",
      "Amount Paid",
      "Currency",
      "Base Value",
      "Bonus Value",
      "Total Voucher Value",
      "Payment Method",
      "Payment Status",
      "Voucher Code",
    ];

    const rows = records.map((p) => [
      p.purchaseId,
      new Date(p.purchasedAt).toISOString(),
      p.offerName,
      p.buyerName,
      p.buyerPhone,
      (p.purchaseAmount / 100).toFixed(2),
      p.currency,
      (p.baseVoucherValue / 100).toFixed(2),
      (p.bonusValue / 100).toFixed(2),
      (p.totalVoucherValue / 100).toFixed(2),
      p.paymentMethod,
      p.paymentStatus,
      p.voucherCode || "N/A",
    ]);

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});

/**
 * Exports voucher redemptions.
 */
export const exportVoucherRedemptions = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(v.string()),
    branch: v.optional(v.string()),
    offerId: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    limit: v.optional(v.number()),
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
    if (args.offerId) {
      filtered = filtered.filter((r) => r.offerId === args.offerId);
    }
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        filtered = filtered.filter((r) => r.redeemedAt >= args.dateRange!.from!);
      }
      if (args.dateRange.to !== undefined) {
        filtered = filtered.filter((r) => r.redeemedAt <= args.dateRange!.to!);
      }
    }

    filtered.sort((a, b) => b.redeemedAt - a.redeemedAt);
    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 500) : 500;
    const records = filtered.slice(0, limit);

    const headers = [
      "Redemption ID",
      "Date & Time",
      "Voucher Code",
      "Offer Name",
      "Original Buyer",
      "Current Owner",
      "Redeemed By",
      "Redeemed Mobile",
      "Redeemed Amount",
      "Previous Balance",
      "Remaining Balance",
      "Currency",
      "Branch",
      "Channel",
      "Order ID",
      "Status",
    ];

    const rows = records.map((r) => [
      r.redemptionId,
      new Date(r.redeemedAt).toISOString(),
      r.voucherCode,
      r.offerName,
      r.originalBuyerName,
      r.currentOwnerName,
      r.redeemedByName,
      r.redeemedByPhone,
      (r.redeemedAmount / 100).toFixed(2),
      (r.previousBalance / 100).toFixed(2),
      (r.remainingBalance / 100).toFixed(2),
      r.currency,
      r.branch,
      r.channel,
      r.orderId || "N/A",
      r.status,
    ]);

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});

/**
 * Exports customer voucher activity.
 */
export const exportVoucherCustomerActivity = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    limit: v.optional(v.number()),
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

    const customerMap = new Map<
      string,
      {
        name: string;
        mobile: string;
        purchased: number;
        gifted: number;
        received: number;
        redeemed: number;
        totalSpent: number;
        totalRedeemed: number;
        remainingBalance: number;
        lastActivity: number;
      }
    >();

    function getEntry(phone: string, name: string) {
      const norm = phone.replace(/\D/g, "");
      if (!customerMap.has(norm)) {
        customerMap.set(norm, {
          name: name || "Customer",
          mobile: phone,
          purchased: 0,
          gifted: 0,
          received: 0,
          redeemed: 0,
          totalSpent: 0,
          totalRedeemed: 0,
          remainingBalance: 0,
          lastActivity: 0,
        });
      }
      return customerMap.get(norm)!;
    }

    for (const p of purchases) {
      if (p.paymentStatus === "successful") {
        const c = getEntry(p.buyerPhone, p.buyerName);
        c.purchased++;
        c.totalSpent += p.purchaseAmount;
        c.lastActivity = Math.max(c.lastActivity, p.purchasedAt);
      }
    }

    for (const v of vouchers) {
      const buyer = getEntry(v.buyerPhone, v.buyerName);
      buyer.lastActivity = Math.max(buyer.lastActivity, v.issuedAt);
      if (v.isGift && v.recipientPhone) {
        buyer.gifted++;
        const rec = getEntry(v.recipientPhone, v.recipientName || "Recipient");
        rec.received++;
        rec.lastActivity = Math.max(rec.lastActivity, v.claimedAt || v.issuedAt);
        const owner = getEntry(
          v.currentOwnerPhone || v.recipientPhone,
          v.currentOwnerName || v.recipientName || ""
        );
        owner.remainingBalance += Math.max(0, v.remainingBalance);
      } else {
        buyer.remainingBalance += Math.max(0, v.remainingBalance);
      }
    }

    for (const r of redemptions) {
      if (r.status === "completed") {
        const red = getEntry(r.redeemedByPhone, r.redeemedByName);
        red.redeemed++;
        red.totalRedeemed += r.redeemedAmount;
        red.lastActivity = Math.max(red.lastActivity, r.redeemedAt);
      }
    }

    const records = Array.from(customerMap.values());
    records.sort((a, b) => b.lastActivity - a.lastActivity);

    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 500) : 500;
    const sliced = records.slice(0, limit);

    const headers = [
      "Customer Name",
      "Mobile Number",
      "Vouchers Purchased",
      "Vouchers Gifted",
      "Vouchers Received",
      "Redemptions",
      "Total Purchased Amount",
      "Total Redeemed Value",
      "Active Balance",
      "Last Activity Date",
    ];

    const rows = sliced.map((c) => [
      c.name,
      c.mobile,
      String(c.purchased),
      String(c.gifted),
      String(c.received),
      String(c.redeemed),
      (c.totalSpent / 100).toFixed(2),
      (c.totalRedeemed / 100).toFixed(2),
      (c.remainingBalance / 100).toFixed(2),
      c.lastActivity > 0 ? new Date(c.lastActivity).toISOString() : "N/A",
    ]);

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});

/**
 * Exports offer performance comparison.
 */
export const exportVoucherOfferPerformance = query({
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

    const headers = [
      "Offer ID",
      "Internal Name",
      "Customer Display Name",
      "Category",
      "Status",
      "Total Sold",
      "Purchase Revenue",
      "Voucher Value Issued",
      "Bonus Value",
      "Redeemed Value",
      "Remaining Balance",
      "Redemption Rate (%)",
    ];

    const rows = offers.map((offer) => {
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
          ? ((redeemedValue / voucherValueIssued) * 100).toFixed(2)
          : "0.00";

      return [
        offer.offerId,
        offer.internalName,
        offer.customerDisplayName,
        offer.category,
        offer.status,
        String(totalSold),
        (purchaseRevenue / 100).toFixed(2),
        (voucherValueIssued / 100).toFixed(2),
        (bonusValue / 100).toFixed(2),
        (redeemedValue / 100).toFixed(2),
        (remainingBalance / 100).toFixed(2),
        `${redemptionRate}%`,
      ];
    });

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});

/**
 * Exports outstanding active voucher balances.
 */
export const exportOutstandingVoucherBalances = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const now = Date.now();

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const activeVouchers = vouchers.filter((v) => {
      const effective = deriveEffectiveVoucherStatus(v, now);
      return (
        v.remainingBalance > 0 &&
        !v.isBlocked &&
        effective !== "expired" &&
        effective !== "fully_redeemed"
      );
    });

    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 500) : 500;
    const sliced = activeVouchers.slice(0, limit);

    const headers = [
      "Voucher Code",
      "Offer Name",
      "Current Owner",
      "Owner Mobile",
      "Original Value",
      "Redeemed Value",
      "Remaining Balance",
      "Currency",
      "Status",
      "Expiry Date",
    ];

    const rows = sliced.map((v) => [
      v.voucherCode,
      v.offerName,
      v.currentOwnerName,
      v.currentOwnerPhone,
      (v.originalValue / 100).toFixed(2),
      (v.redeemedValue / 100).toFixed(2),
      (v.remainingBalance / 100).toFixed(2),
      v.currency,
      deriveEffectiveVoucherStatus(v, now),
      v.expiresAt ? new Date(v.expiresAt).toISOString() : "No Expiry",
    ]);

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});

/**
 * Exports expired vouchers with unused balance.
 */
export const exportExpiredVouchers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const now = Date.now();

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const expiredVouchers = vouchers.filter((v) => {
      const effective = deriveEffectiveVoucherStatus(v, now);
      return effective === "expired";
    });

    const limit = args.limit && args.limit > 0 ? Math.min(args.limit, 500) : 500;
    const sliced = expiredVouchers.slice(0, limit);

    const headers = [
      "Voucher Code",
      "Offer Name",
      "Buyer Name",
      "Buyer Mobile",
      "Original Value",
      "Unused Expired Balance",
      "Currency",
      "Expiry Date",
    ];

    const rows = sliced.map((v) => [
      v.voucherCode,
      v.offerName,
      v.buyerName,
      v.buyerPhone,
      (v.originalValue / 100).toFixed(2),
      (v.remainingBalance / 100).toFixed(2),
      v.currency,
      v.expiresAt ? new Date(v.expiresAt).toISOString() : "Expired",
    ]);

    return {
      headers,
      rows,
      count: rows.length,
    };
  },
});
