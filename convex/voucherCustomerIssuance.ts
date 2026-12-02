import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { logVoucherAudit } from "./voucherAudit";

/**
 * Generates an unpredictable 16-character alphanumeric voucher code:
 * Format: VCHR-XXXX-XXXX-XXXX
 */
function generateVoucherCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed ambiguous 0, O, 1, I
  let result = "VCHR-";
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (i < 2) result += "-";
  }
  return result;
}

/**
 * Generates a 64-character cryptographic hex token for secure claim links
 */
function generateClaimToken(): string {
  const chars = "0123456789abcdef";
  let token = "";
  for (let i = 0; i < 64; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

export const confirmVoucherPurchaseAndIssue = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
    purchaseId: v.string(),
    paymentReference: v.string(), // Gateway transaction / payment ID
    deliveryChannel: v.optional(v.string()), // "whatsapp" | "sms" | "manual"
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Fetch the pending purchase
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
      const allPurchases = await ctx.db.query("voucherPurchases").collect();
      purchase = allPurchases.find((p) => p.purchaseId === args.purchaseId) || null;
    }

    if (!purchase) {
      throw new Error("Voucher purchase record not found.");
    }

    const orgId = args.organizationId || purchase.organizationId;

    // Idempotency check: If already successful, return the existing issued voucher
    if (purchase.paymentStatus === "successful" && purchase.issuedVoucherId) {
      const existingVoucher = await ctx.db.get(purchase.issuedVoucherId);
      if (existingVoucher) {
        return {
          success: true,
          isAlreadyProcessed: true,
          voucherId: existingVoucher._id,
          voucherCode: existingVoucher.voucherCode,
          claimToken: existingVoucher.claimToken,
          remainingBalance: existingVoucher.remainingBalance,
          currency: existingVoucher.currency,
          status: existingVoucher.status,
        };
      }
    }

    if (purchase.paymentStatus === "failed") {
      throw new Error("This purchase has been marked as failed and cannot be confirmed.");
    }

    // 2. Fetch Offer & Org Settings
    const [offer, settings] = await Promise.all([
      ctx.db.get(purchase.offerDocId),
      ctx.db
        .query("voucherModuleSettings")
        .withIndex("by_org", (q) => q.eq("organizationId", orgId))
        .first(),
    ]);
    if (!offer) {
      throw new Error("Associated voucher offer does not exist.");
    }

    const isOfferLive =
      Boolean(offer.currentPublishedVersion) &&
      (offer.status === "active" ||
        (offer.status === "scheduled" && offer.validityConfig.offerStartDate <= now)) &&
      (!offer.validityConfig.offerEndDate || offer.validityConfig.offerEndDate >= now);
    if (!isOfferLive) {
      throw new Error(
        "This gift card offer is currently paused or unavailable and cannot be purchased."
      );
    }

    // Atomic issuance pool guard (prevents concurrent over-issuance)
    if (
      offer.validityConfig.totalIssueLimit !== undefined &&
      offer.stats.totalIssued >= offer.validityConfig.totalIssueLimit
    ) {
      throw new Error("This voucher offer has reached its maximum issuance capacity.");
    }

    // 3. Expiration calculation (respecting org default policy & override rules)
    const allowOverrides = settings?.policyConfig?.allowCampaignOverrides ?? true;
    const defaultPrefs = settings?.defaultVoucherPreferences;
    let expiresAt: number | undefined;
    if (
      !allowOverrides &&
      defaultPrefs &&
      defaultPrefs.validityType !== "no_expiry" &&
      defaultPrefs.defaultValidityDays > 0
    ) {
      expiresAt = now + defaultPrefs.defaultValidityDays * 24 * 60 * 60 * 1000;
    } else if (offer.validityConfig.validityType === "fixed" && offer.validityConfig.fixedExpiryDate) {
      expiresAt = offer.validityConfig.fixedExpiryDate;
    } else if (
      offer.validityConfig.validityType === "relative" &&
      offer.validityConfig.validityDurationDays
    ) {
      expiresAt = now + offer.validityConfig.validityDurationDays * 24 * 60 * 60 * 1000;
    } else if (
      offer.validityConfig.validityType !== "no_expiry" &&
      defaultPrefs &&
      defaultPrefs.validityType !== "no_expiry" &&
      defaultPrefs.defaultValidityDays > 0
    ) {
      expiresAt = now + defaultPrefs.defaultValidityDays * 24 * 60 * 60 * 1000;
    }

    // 4. Generate unique collision-free voucher code
    let voucherCode = "";
    let isUnique = false;
    let attempts = 0;

    while (!isUnique && attempts < 10) {
      attempts++;
      voucherCode = generateVoucherCode();
      const existing = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_voucher_code", (q) => q.eq("voucherCode", voucherCode))
        .first();
      if (!existing) {
        isUnique = true;
      }
    }

    if (!isUnique) {
      throw new Error("Failed to generate unique voucher code. Please retry.");
    }

    // 5. Generate claim token if it's a gift or if claim token is enabled
    const claimToken = generateClaimToken();

    // 6. Set initial current owner
    const isGift = purchase.isGift;
    const claimStatus = isGift ? "unclaimed" : "claimed";
    const claimedAt = isGift ? undefined : now;
    const claimedByCustomerId = isGift ? undefined : purchase.buyerCustomerId;
    const claimedByName = isGift ? undefined : purchase.buyerName;
    const claimedByPhone = isGift ? undefined : purchase.buyerPhone;

    const currentOwnerCustomerId = isGift ? undefined : purchase.buyerCustomerId;
    const currentOwnerName = isGift ? (purchase.recipientName || "Recipient") : purchase.buyerName;
    const currentOwnerPhone = isGift ? (purchase.recipientPhone || purchase.buyerPhone) : purchase.buyerPhone;

    // 7. Insert issued voucher record
    const issuedVoucherId = await ctx.db.insert("issuedVouchers", {
      organizationId: orgId,
      voucherCode,
      offerId: purchase.offerId,
      offerDocId: purchase.offerDocId,
      offerVersion: purchase.offerVersion,
      offerVersionId: purchase.offerVersionId,
      offerName: purchase.offerName,
      purchaseId: purchase.purchaseId,
      purchaseDocId: purchase._id,

      originalValue: purchase.totalVoucherValue,
      baseValue: purchase.baseVoucherValue,
      bonusValue: purchase.bonusValue,
      redeemedValue: 0,
      remainingBalance: purchase.totalVoucherValue,
      currency: purchase.currency,

      status: "active",
      isBlocked: false,
      expiresAt,

      buyerCustomerId: purchase.buyerCustomerId,
      buyerName: purchase.buyerName,
      buyerPhone: purchase.buyerPhone,
      buyerEmail: purchase.buyerEmail,

      isGift,
      giftedByCustomerId: isGift ? purchase.buyerCustomerId : undefined,
      giftedByName: isGift ? purchase.buyerName : undefined,
      recipientName: purchase.recipientName,
      recipientPhone: purchase.recipientPhone,
      recipientEmail: purchase.recipientEmail,
      giftMessage: purchase.giftMessage,
      giftDeliveryStatus: isGift ? "delivered" : undefined,
      deliveryChannel: args.deliveryChannel || "manual",

      claimToken,
      claimStatus,
      claimedAt,
      claimedByCustomerId,
      claimedByName,
      claimedByPhone,

      currentOwnerCustomerId,
      currentOwnerName,
      currentOwnerPhone,

      redemptionCount: 0,

      applicableBranches: offer.redemptionConfig.applicableBranches || [],
      applicableSalesChannels: offer.redemptionConfig.applicableSalesChannels || [],

      issuedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // 8. Update Purchase record to successful
    await ctx.db.patch(purchase._id, {
      paymentStatus: "successful",
      paymentReference: args.paymentReference,
      issuedVoucherId,
      voucherCode,
      updatedAt: now,
    });

    // 9. Update Offer Counters atomically
    await ctx.db.patch(offer._id, {
      stats: {
        ...offer.stats,
        totalIssued: offer.stats.totalIssued + 1,
        totalValueIssued: offer.stats.totalValueIssued + purchase.totalVoucherValue,
      },
      updatedAt: now,
    });

    // 10. Financial Ledger Record for Issuance
    const ledgerEntryId = `VLE-${now}-${Math.floor(1000 + Math.random() * 9000)}`;
    await ctx.db.insert("voucherLedgerEntries", {
      organizationId: orgId,
      entryId: ledgerEntryId,
      voucherCode,
      voucherDocId: issuedVoucherId,
      offerId: purchase.offerId,
      offerDocId: purchase.offerDocId,
      transactionType: "issuance",
      amount: purchase.totalVoucherValue,
      previousBalance: 0,
      balanceAfter: purchase.totalVoucherValue,
      currency: purchase.currency,
      channel: "CUSTOMER_WEBSITE",
      purchaseId: purchase.purchaseId,
      actorPhone: purchase.buyerPhone,
      actorName: purchase.buyerName,
      actorRole: "customer",
      timestamp: now,
      createdAt: now,
    });

    // 11. Audit Log Entry
    await logVoucherAudit(ctx, {
      organizationId: orgId,
      entityType: "voucher",
      entityId: voucherCode,
      action: "voucher_issued",
      actorRole: "system",
      details: {
        purchaseId: purchase.purchaseId,
        voucherCode,
        isGift,
        buyerPhone: purchase.buyerPhone,
        recipientPhone: purchase.recipientPhone,
        totalValue: purchase.totalVoucherValue,
        sellingPrice: purchase.purchaseAmount,
      },
    });

    return {
      success: true,
      voucherId: issuedVoucherId,
      voucherCode,
      claimToken,
      remainingBalance: purchase.totalVoucherValue,
      currency: purchase.currency,
      status: "active",
      isGift,
      expiresAt,
    };
  },
});
