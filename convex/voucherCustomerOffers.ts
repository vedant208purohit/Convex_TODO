import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import {
  normalizeSalesChannel,
  normalizeSalesChannels,
} from "./voucherValidation";

/**
 * Customer Voucher Offer Discovery & Purchase Initialization
 * Scoped to organization and store.
 */

function isOrgOrderTypeEnabled(
  settings: { policyConfig?: { applicableOrderTypes?: string[] } } | null | undefined,
  channel: string
): boolean {
  const orderTypes = settings?.policyConfig?.applicableOrderTypes;
  if (!orderTypes) return true;
  if (channel === "Delivery" || channel === "ScheduledDelivery") {
    return orderTypes.includes("delivery");
  }
  if (channel === "TakeAway" || channel === "ScheduledPickup") {
    return orderTypes.includes("takeaway");
  }
  if (channel === "DineIn" || channel === "QROrdering") {
    return orderTypes.includes("dine_in");
  }
  return true;
}

export const listPublishedVoucherOffers = query({
  args: {
    organizationId: v.id("organizations"),
    branchId: v.optional(v.string()),
    category: v.optional(v.string()),
    salesChannel: v.optional(v.string()), // e.g. "web" | "app" | "pos"
  },
  handler: async (ctx, args) => {
    // 1. Verify module is installed and active for the organization
    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .first();

    if (!settings || settings.status !== "active") {
      return [];
    }

    const now = Date.now();
    const rawChannel = args.salesChannel || "web";
    const channel =
      rawChannel.trim().toLowerCase() === "all"
        ? "all"
        : normalizeSalesChannel(rawChannel);

    if (channel !== "all" && !isOrgOrderTypeEnabled(settings, channel)) {
      return [];
    }

    // 2. Fetch all published offers (active or scheduled whose start time has arrived)
    const allOrgOffers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const offers = allOrgOffers.filter(
      (o) => o.status === "active" || o.status === "scheduled"
    );

    // 3. Filter by date validity, category, branch, and sales channel
    const validOffers = offers.filter((offer) => {
      // Must have a published version
      if (!offer.currentPublishedVersion) return false;

      // Validity date checks
      if (offer.validityConfig.offerStartDate > now) return false;
      if (offer.validityConfig.offerEndDate && offer.validityConfig.offerEndDate < now) return false;

      // Category check
      if (args.category && offer.category !== args.category) return false;

      // Sales channel check (empty means all channels)
      const rawSalesChannels = offer.redemptionConfig.applicableSalesChannels;
      const salesChannels =
        rawSalesChannels && rawSalesChannels.length > 0
          ? normalizeSalesChannels(rawSalesChannels)
          : [];
      if (
        salesChannels.length > 0 &&
        channel !== "all" &&
        !salesChannels.includes(channel)
      ) {
        return false;
      }

      // Branch check (empty means all branches)
      const branches = offer.redemptionConfig.applicableBranches;
      if (
        args.branchId &&
        branches &&
        branches.length > 0 &&
        !branches.includes(args.branchId) &&
        !branches.includes("all")
      ) {
        return false;
      }

      // Max total issue limit check
      if (
        offer.validityConfig.totalIssueLimit !== undefined &&
        offer.stats.totalIssued >= offer.validityConfig.totalIssueLimit
      ) {
        return false;
      }

      return true;
    });

    return validOffers.map((o) => ({
      _id: o._id,
      offerId: o.offerId,
      title: o.customerDisplayName || o.internalName,
      description: o.customerDescription || o.internalDescription,
      category: o.category,
      purchasePrice: o.purchasePrice,
      baseVoucherValue: o.baseVoucherValue,
      bonusValue: o.bonusValue,
      totalVoucherValue: o.totalVoucherValue,
      currency: o.currency,
      validityType: o.validityConfig.validityType,
      validityDurationDays: o.validityConfig.validityDurationDays,
      fixedExpiryDate: o.validityConfig.fixedExpiryDate,
      offerStartDate: o.validityConfig.offerStartDate,
      offerEndDate: o.validityConfig.offerEndDate,
      totalIssueLimit: o.validityConfig.totalIssueLimit,
      maxPurchasesPerCustomer: o.validityConfig.maxPurchasesPerCustomer,
      customerEligibility: o.validityConfig.customerEligibility,
      partialRedemption: o.redemptionConfig.partialRedemption,
      multipleRedemptions: o.redemptionConfig.multipleRedemptions,
      minimumOrderValue: o.redemptionConfig.minimumOrderValue,
      maximumRedemptionAmountPerOrder: o.redemptionConfig.maximumRedemptionAmountPerOrder,
      multipleVouchersPerOrder: o.redemptionConfig.multipleVouchersPerOrder,
      allowWithOtherPromotions: o.redemptionConfig.allowWithOtherPromotions,
      allowWithCoupons: o.redemptionConfig.allowWithCoupons,
      entireStoreEligible: o.redemptionConfig.entireStoreEligible,
      applicableBranches: o.redemptionConfig.applicableBranches,
      applicableSalesChannels: o.redemptionConfig.applicableSalesChannels,
      allowGifting: o.giftingConfig.giftingEnabled || o.giftingConfig.bothEnabled,
      selfPurchaseEnabled: o.giftingConfig.selfPurchaseEnabled || o.giftingConfig.bothEnabled,
      voucherImageUrl: o.voucherImageUrl,
      voucherImageAssetId: o.voucherImageAssetId,
      visualTheme: o.visualTheme,
      artworkPresetId: o.artworkPresetId,
      stats: o.stats,
    }));
  },
});

export const getVoucherOfferDetails = query({
  args: {
    organizationId: v.id("organizations"),
    offerId: v.string(),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org_and_offer_id", (q) =>
        q.eq("organizationId", args.organizationId).eq("offerId", args.offerId)
      )
      .first();

    if (!offer) {
      return null;
    }

    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .first();

    const isModuleActive = settings && settings.status === "active";

    return {
      ...offer,
      isModuleActive: !!isModuleActive,
    };
  },
});

export const createCustomerVoucherPurchase = mutation({
  args: {
    organizationId: v.id("organizations"),
    offerId: v.string(),
    isGift: v.boolean(),
    buyerName: v.string(),
    buyerPhone: v.string(),
    buyerEmail: v.optional(v.string()),
    recipientName: v.optional(v.string()),
    recipientPhone: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    giftMessage: v.optional(v.string()),
    paymentMethod: v.optional(v.string()), // "razorpay" | "stripe" | "mock" | "upi"
    salesChannel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Verify module is active
    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .first();

    if (!settings || settings.status !== "active") {
      throw new Error("Voucher module is not active for this store.");
    }

    const purchaseMode = settings.policyConfig?.purchaseMode || "both";
    const giftingEnabled =
      settings.enabledFunctionality?.gifting !== false && purchaseMode !== "self";
    if (args.isGift && !giftingEnabled) {
      throw new Error("Gifting vouchers is currently disabled by store policy.");
    }
    if (!args.isGift && purchaseMode === "gifting") {
      throw new Error("Self-purchase is currently disabled by store policy; only gifting is enabled.");
    }

    const purchaseChannel = args.salesChannel
      ? args.salesChannel.trim().toLowerCase() === "all"
        ? "all"
        : normalizeSalesChannel(args.salesChannel.trim())
      : null;
    if (purchaseChannel && purchaseChannel !== "all" && !isOrgOrderTypeEnabled(settings, purchaseChannel)) {
      throw new Error(`Gift vouchers are not enabled for ${purchaseChannel} orders.`);
    }

    // 2. Fetch published offer
    const offer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org_and_offer_id", (q) =>
        q.eq("organizationId", args.organizationId).eq("offerId", args.offerId)
      )
      .first();

    if (!offer || !offer.currentPublishedVersion) {
      throw new Error("Voucher offer is unavailable or not published.");
    }
    const isLiveBySchedule =
      offer.status === "active" ||
      (offer.status === "scheduled" && offer.validityConfig.offerStartDate <= now);

    if (!isLiveBySchedule) {
      throw new Error("Voucher offer is unavailable or not published.");
    }

    if (purchaseChannel && purchaseChannel !== "all") {
      const offerChannels =
        offer.redemptionConfig.applicableSalesChannels &&
        offer.redemptionConfig.applicableSalesChannels.length > 0
          ? normalizeSalesChannels(offer.redemptionConfig.applicableSalesChannels)
          : [];
      if (offerChannels.length > 0 && !offerChannels.includes(purchaseChannel)) {
        throw new Error(`This voucher offer is not available for ${purchaseChannel}.`);
      }
    }

    // Check validity dates
    if (offer.validityConfig.offerStartDate > now) {
      throw new Error("This voucher offer has not started yet.");
    }
    if (offer.validityConfig.offerEndDate && offer.validityConfig.offerEndDate < now) {
      throw new Error("This voucher offer has expired.");
    }

    // Check inventory cap (including active pending checkouts in last 10 mins to prevent overselling)
    if (offer.validityConfig.totalIssueLimit !== undefined) {
      const recentPendingThreshold = now - 10 * 60 * 1000;
      const offerPurchases = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_offer", (q) =>
          q.eq("organizationId", args.organizationId).eq("offerId", args.offerId)
        )
        .collect();
      const activePendingCount = offerPurchases.filter(
        (p) => p.paymentStatus === "pending" && p.purchasedAt >= recentPendingThreshold
      ).length;
      if (offer.stats.totalIssued + activePendingCount >= offer.validityConfig.totalIssueLimit) {
        throw new Error("This voucher offer has reached maximum purchase capacity.");
      }
    }

    // Check per-customer limit (normalized phone digits to prevent bypass)
    const maxPerCustomer = offer.validityConfig.maxPurchasesPerCustomer;
    if (maxPerCustomer && maxPerCustomer > 0) {
      const cleanTargetDigits = args.buyerPhone.replace(/\D/g, "").slice(-10);
      const allOrgPurchases = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_offer", (q) =>
          q.eq("organizationId", args.organizationId).eq("offerId", args.offerId)
        )
        .collect();

      const customerPurchaseCount = allOrgPurchases.filter((p) => {
        if (p.paymentStatus !== "successful") return false;
        const pDigits = (p.buyerPhone || "").replace(/\D/g, "").slice(-10);
        return cleanTargetDigits
          ? pDigits === cleanTargetDigits
          : p.buyerPhone === args.buyerPhone;
      }).length;

      if (customerPurchaseCount >= maxPerCustomer) {
        throw new Error(
          `You have reached the limit of ${maxPerCustomer} voucher(s) for this offer.`
        );
      }
    }

    // 3. Validate Gifting Fields
    if (args.isGift) {
      if (!offer.giftingConfig.giftingEnabled && !offer.giftingConfig.bothEnabled) {
        throw new Error("Gifting is not permitted for this voucher offer.");
      }
      if (!args.recipientName || args.recipientName.trim().length === 0) {
        throw new Error("Recipient name is required when sending as a gift.");
      }
      if (!args.recipientPhone || args.recipientPhone.trim().length === 0) {
        throw new Error("Recipient phone number is required when sending as a gift.");
      }
    }

    // 4. Calculate Financial Values Server-Side (Minor units, zero trust on client)
    const purchaseAmount = offer.purchasePrice;
    const baseVoucherValue = offer.baseVoucherValue;
    const bonusValue = offer.bonusValue;
    const totalVoucherValue = offer.totalVoucherValue;
    const currency = offer.currency;

    // 5. Generate Unique Purchase ID
    const purchaseId = `PUR-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    // 6. Look up customer profile if exists
    let buyerCustomerId: Id<"customers"> | undefined;
    const existingCustomer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", args.buyerPhone))
      .first();

    if (existingCustomer) {
      buyerCustomerId = existingCustomer._id;
    }

    // 7. Insert purchase record with status "pending"
    const purchaseDocId = await ctx.db.insert("voucherPurchases", {
      organizationId: args.organizationId,
      purchaseId,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion,
      offerVersionId: offer.currentPublishedVersionId,
      offerName: offer.customerDisplayName || offer.internalName,

      buyerCustomerId,
      buyerName: args.buyerName.trim(),
      buyerPhone: args.buyerPhone.trim(),
      buyerEmail: args.buyerEmail?.trim(),

      isGift: args.isGift,
      recipientName: args.isGift ? args.recipientName?.trim() : undefined,
      recipientPhone: args.isGift ? args.recipientPhone?.trim() : undefined,
      recipientEmail: args.isGift ? args.recipientEmail?.trim() : undefined,
      giftMessage: args.isGift ? args.giftMessage?.trim() : undefined,

      purchaseAmount,
      baseVoucherValue,
      bonusValue,
      totalVoucherValue,
      currency,

      paymentMethod: args.paymentMethod || "razorpay",
      paymentStatus: "pending",

      purchasedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return {
      purchaseDocId,
      purchaseId,
      purchaseAmount,
      currency,
      totalVoucherValue,
      offerTitle: offer.customerDisplayName || offer.internalName,
      isGift: args.isGift,
      paymentMethod: args.paymentMethod || "razorpay",
    };
  },
});

export const getVoucherPurchase = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
    purchaseId: v.string(),
  },
  handler: async (ctx, args) => {
    let purchase = null;
    if (args.organizationId) {
      purchase = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_purchase_id", (q) =>
          q.eq("organizationId", args.organizationId!).eq("purchaseId", args.purchaseId)
        )
        .first();
    }
    if (!purchase) {
      const all = await ctx.db.query("voucherPurchases").collect();
      purchase = all.find((p) => p.purchaseId === args.purchaseId) || null;
    }

    if (!purchase) return null;

    let issuedVoucher = null;
    if (purchase.issuedVoucherId) {
      issuedVoucher = await ctx.db.get(purchase.issuedVoucherId);
    }

    const offer = purchase.offerDocId ? await ctx.db.get(purchase.offerDocId) : null;
    const now = Date.now();
    const isOfferAvailable = Boolean(
      offer &&
        offer.currentPublishedVersion &&
        (offer.status === "active" ||
          (offer.status === "scheduled" && offer.validityConfig.offerStartDate <= now)) &&
        (!offer.validityConfig.offerEndDate || offer.validityConfig.offerEndDate >= now)
    );

    return {
      ...purchase,
      offerDetails: offer
        ? {
            offerStatus: offer.status,
            isOfferAvailable,
            title: offer.customerDisplayName || offer.internalName,
            description: offer.customerDescription || offer.internalDescription,
            category: offer.category,
            voucherImageUrl: offer.voucherImageUrl,
            voucherImageAssetId: offer.voucherImageAssetId,
            visualTheme: offer.visualTheme,
            artworkPresetId: offer.artworkPresetId,
            validityType: offer.validityConfig?.validityType,
            validityDurationDays: offer.validityConfig?.validityDurationDays,
            fixedExpiryDate: offer.validityConfig?.fixedExpiryDate,
            partialRedemption: offer.redemptionConfig?.partialRedemption,
            multipleRedemptions: offer.redemptionConfig?.multipleRedemptions,
            minimumOrderValue: offer.redemptionConfig?.minimumOrderValue,
            maximumRedemptionAmountPerOrder:
              offer.redemptionConfig?.maximumRedemptionAmountPerOrder,
            entireStoreEligible: offer.redemptionConfig?.entireStoreEligible,
            applicableBranches: offer.redemptionConfig?.applicableBranches,
            applicableSalesChannels: offer.redemptionConfig?.applicableSalesChannels,
          }
        : null,
      issuedVoucher: issuedVoucher
        ? {
            voucherCode: issuedVoucher.voucherCode,
            status: issuedVoucher.status,
            remainingBalance: issuedVoucher.remainingBalance,
            claimToken: issuedVoucher.claimToken,
            claimStatus: issuedVoucher.claimStatus,
            expiresAt: issuedVoucher.expiresAt,
          }
        : null,
    };
  },
});
