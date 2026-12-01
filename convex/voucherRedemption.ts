import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { logVoucherAudit } from "./voucherAudit";

/**
 * POS & Online Order Voucher Redemption Integration
 */

export const validateVoucherForRedemption = query({
  args: {
    organizationId: v.id("organizations"),
    voucherCode: v.string(),
    orderTotalMinorUnits: v.number(), // In minor units (paise/cents)
    branch: v.optional(v.string()),
    channel: v.optional(v.string()), // "DineIn" | "TakeAway" | "Delivery" | "QROrdering" | "POS"
    customerPhone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const cleanCode = args.voucherCode.trim().toUpperCase();

    // 1. Fetch voucher
    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", args.organizationId).eq("voucherCode", cleanCode)
      )
      .first();

    if (!voucher) {
      return {
        isValid: false,
        error: "Voucher not found for this restaurant.",
      };
    }

    // 2. Status checks
    if (voucher.isBlocked || voucher.status === "blocked") {
      return {
        isValid: false,
        error: `Voucher is blocked${voucher.blockedReason ? `: ${voucher.blockedReason}` : "."}`,
      };
    }

    if (voucher.status === "fully_redeemed" || voucher.remainingBalance <= 0) {
      return {
        isValid: false,
        error: "Voucher has already been fully redeemed.",
      };
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      return {
        isValid: false,
        error: "Voucher has expired.",
      };
    }

    // 3. Branch scope check
    if (
      args.branch &&
      voucher.applicableBranches &&
      voucher.applicableBranches.length > 0 &&
      !voucher.applicableBranches.includes(args.branch) &&
      !voucher.applicableBranches.includes("all")
    ) {
      return {
        isValid: false,
        error: "Voucher is not applicable at this branch.",
      };
    }

    // 4. Sales channel scope check
    const currentChannel = args.channel || "POS";
    if (
      voucher.applicableSalesChannels &&
      voucher.applicableSalesChannels.length > 0 &&
      !voucher.applicableSalesChannels.includes(currentChannel) &&
      !voucher.applicableSalesChannels.includes("all")
    ) {
      return {
        isValid: false,
        error: `Voucher is not applicable on the '${currentChannel}' sales channel.`,
      };
    }

    // 5. Calculate max usable redemption amount
    const applicableDiscount = Math.min(voucher.remainingBalance, args.orderTotalMinorUnits);

    return {
      isValid: true,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      applicableDiscount,
      expiresAt: voucher.expiresAt,
      ownerName: voucher.currentOwnerName,
    };
  },
});

export const redeemVoucherForOrder = mutation({
  args: {
    organizationId: v.id("organizations"),
    voucherCode: v.string(),
    redeemAmountMinorUnits: v.number(), // Amount to deduct in minor units
    orderId: v.string(),
    branch: v.optional(v.string()),
    channel: v.optional(v.string()), // "DineIn" | "TakeAway" | "Delivery" | "QROrdering" | "POS"
    redeemerPhone: v.optional(v.string()),
    redeemerName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const cleanCode = args.voucherCode.trim().toUpperCase();

    if (args.redeemAmountMinorUnits <= 0) {
      throw new Error("Redemption amount must be greater than zero.");
    }

    // 1. Fetch voucher
    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", args.organizationId).eq("voucherCode", cleanCode)
      )
      .first();

    if (!voucher) {
      throw new Error("Voucher not found.");
    }

    // Idempotency: Check if this order was already redeemed with this voucher
    const existingRedemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_voucher_doc_id", (q) => q.eq("voucherDocId", voucher._id))
      .collect();

    const duplicate = existingRedemptions.find((r) => r.orderId === args.orderId);
    if (duplicate) {
      return {
        success: true,
        isDuplicate: true,
        redemptionId: duplicate.redemptionId,
        redeemedAmount: duplicate.redeemedAmount,
        remainingBalance: duplicate.remainingBalance,
        voucherStatus: voucher.status,
      };
    }

    // 2. Validate status and validity
    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("Cannot redeem a blocked voucher.");
    }

    if (voucher.status === "fully_redeemed" || voucher.remainingBalance <= 0) {
      throw new Error("Voucher has already been fully redeemed.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("Voucher has expired.");
    }

    if (args.redeemAmountMinorUnits > voucher.remainingBalance) {
      throw new Error(
        `Insufficient voucher balance. Available: ${voucher.remainingBalance}, requested: ${args.redeemAmountMinorUnits}.`
      );
    }

    // 3. Compute new balances
    const newRemainingBalance = voucher.remainingBalance - args.redeemAmountMinorUnits;
    const newRedeemedValue = voucher.redeemedValue + args.redeemAmountMinorUnits;
    const newStatus = newRemainingBalance === 0 ? "fully_redeemed" : "partially_redeemed";
    const redemptionId = `RDM-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    const effectiveRedeemerName =
      args.redeemerName || voucher.currentOwnerName || "Guest Customer";
    const effectiveRedeemerPhone =
      args.redeemerPhone || voucher.currentOwnerPhone;

    // 4. Insert redemption record
    await ctx.db.insert("voucherRedemptions", {
      organizationId: args.organizationId,
      redemptionId,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      offerId: voucher.offerId,
      offerDocId: voucher.offerDocId,
      offerVersion: voucher.offerVersion,
      offerName: voucher.offerName,

      orderId: args.orderId,
      branch: args.branch || "main",
      channel: args.channel || "POS",

      redeemedAmount: args.redeemAmountMinorUnits,
      previousBalance: voucher.remainingBalance,
      remainingBalance: newRemainingBalance,
      currency: voucher.currency,

      originalBuyerName: voucher.buyerName,
      originalBuyerPhone: voucher.buyerPhone,
      currentOwnerName: voucher.currentOwnerName,
      currentOwnerPhone: voucher.currentOwnerPhone,
      redeemedByCustomerId: voucher.currentOwnerCustomerId,
      redeemedByName: effectiveRedeemerName,
      redeemedByPhone: effectiveRedeemerPhone,

      status: "completed",
      redeemedAt: now,
      createdAt: now,
    });

    // 5. Update issued voucher record
    await ctx.db.patch(voucher._id, {
      remainingBalance: newRemainingBalance,
      redeemedValue: newRedeemedValue,
      status: newStatus,
      redemptionCount: (voucher.redemptionCount || 0) + 1,
      lastRedeemedAt: now,
      lastRedeemerName: effectiveRedeemerName,
      updatedAt: now,
    });

    // 6. Update Offer Counters
    const offer = await ctx.db.get(voucher.offerDocId);
    if (offer) {
      await ctx.db.patch(offer._id, {
        stats: {
          ...offer.stats,
          totalRedeemed: offer.stats.totalRedeemed + 1,
          totalValueRedeemed: offer.stats.totalValueRedeemed + args.redeemAmountMinorUnits,
        },
        updatedAt: now,
      });
    }

    // 7. Audit log
    await logVoucherAudit(ctx, {
      organizationId: args.organizationId,
      entityType: "redemption",
      entityId: redemptionId,
      action: "voucher_redeemed",
      actorRole: "pos_agent",
      details: {
        voucherCode: voucher.voucherCode,
        orderId: args.orderId,
        redeemedAmount: args.redeemAmountMinorUnits,
        remainingBalance: newRemainingBalance,
      },
    });

    return {
      success: true,
      redemptionId,
      redeemedAmount: args.redeemAmountMinorUnits,
      remainingBalance: newRemainingBalance,
      voucherStatus: newStatus,
      currency: voucher.currency,
    };
  },
});
