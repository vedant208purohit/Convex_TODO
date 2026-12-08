import { v } from "convex/values";
import { query, mutation, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { resolveStoreOrganization } from "./organizationUsers";
import { logVoucherAudit } from "./voucherAudit";
import {
  normalizeSalesChannel,
  normalizeSalesChannels,
} from "./voucherValidation";

function checkOrgChannelAndTouchpointPolicy(
  policy:
    | {
        applicableOrderTypes?: string[];
        redemptionTouchpoints?: string[];
      }
    | undefined,
  channel: string
): string | null {
  if (!policy || channel === "all") return null;
  const orderTypes = policy.applicableOrderTypes;
  if (orderTypes) {
    if (
      (channel === "Delivery" || channel === "ScheduledDelivery") &&
      !orderTypes.includes("delivery")
    ) {
      return "Gift voucher redemption is disabled for Delivery orders by store settings.";
    }
    if (
      (channel === "TakeAway" || channel === "ScheduledPickup") &&
      !orderTypes.includes("takeaway")
    ) {
      return "Gift voucher redemption is disabled for Takeaway orders by store settings.";
    }
    if (
      (channel === "DineIn" || channel === "QROrdering") &&
      !orderTypes.includes("dine_in")
    ) {
      return "Gift voucher redemption is disabled for Dine-In orders by store settings.";
    }
  }
  const touchpoints = policy.redemptionTouchpoints;
  if (touchpoints) {
    const isQrOrOnlineChannel =
      channel === "QROrdering" ||
      channel === "DineIn" ||
      channel === "TakeAway" ||
      channel === "Delivery" ||
      channel === "ScheduledPickup" ||
      channel === "ScheduledDelivery";
    if (isQrOrOnlineChannel && !touchpoints.includes("Customer QR Ordering")) {
      return "Gift voucher redemption via Customer QR Ordering is currently disabled by store settings.";
    }
  }
  return null;
}

/**
 * SHA-256 OTP hashing with Web Crypto API
 */
async function hashOtp(otp: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(otp + salt);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return "****";
  const start = phone.slice(0, 2);
  const end = phone.slice(-2);
  return `${start}******${end}`;
}

/**
 * Helper to record an immutable financial ledger entry
 */
export async function recordLedgerEntry(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    voucherCode: string;
    voucherDocId: Id<"issuedVouchers">;
    offerId: string;
    offerDocId: Id<"voucherOffers">;
    transactionType:
      | "purchase"
      | "issuance"
      | "bonus_issuance"
      | "gift_transfer"
      | "claim"
      | "redemption"
      | "partial_redemption"
      | "reversal"
      | "refund"
      | "expiry";
    amount: number;
    previousBalance: number;
    balanceAfter: number;
    currency: string;
    channel: string;
    orderId?: string;
    purchaseId?: string;
    redemptionId?: string;
    reversalReason?: string;
    actorCustomerId?: Id<"customers">;
    actorPhone?: string;
    actorName?: string;
    actorUserId?: string;
    actorRole?: string;
  }
) {
  const now = Date.now();
  const entryId = `VLE-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

  await ctx.db.insert("voucherLedgerEntries", {
    organizationId: args.organizationId,
    entryId,
    voucherCode: args.voucherCode,
    voucherDocId: args.voucherDocId,
    offerId: args.offerId,
    offerDocId: args.offerDocId,
    transactionType: args.transactionType,
    amount: args.amount,
    previousBalance: args.previousBalance,
    balanceAfter: args.balanceAfter,
    currency: args.currency,
    channel: args.channel,
    orderId: args.orderId,
    purchaseId: args.purchaseId,
    redemptionId: args.redemptionId,
    reversalReason: args.reversalReason,
    actorCustomerId: args.actorCustomerId,
    actorPhone: args.actorPhone,
    actorName: args.actorName,
    actorUserId: args.actorUserId,
    actorRole: args.actorRole || "customer",
    timestamp: now,
    createdAt: now,
  });

  return entryId;
}

// =========================================================================
// 1. QR ORDERING & SHARED VOUCHER VALIDATION
// =========================================================================

export const validateVoucherForQrOrder = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.optional(v.string()),
    orderTotalMinorUnits: v.number(), // order subtotal + tax
    branchId: v.optional(v.string()),
    salesChannel: v.optional(v.string()), // "QROrdering" | "DineIn" | "TakeAway" | "Delivery"
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      return {
        isValid: false,
        error: "Voucher code not found for this restaurant.",
      };
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      return {
        isValid: false,
        error: `Voucher is blocked${voucher.blockedReason ? `: ${voucher.blockedReason}` : "."}`,
      };
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      return {
        isValid: false,
        error: "This voucher has expired.",
      };
    }

    if (voucher.status === "fully_redeemed" || voucher.remainingBalance <= 0) {
      return {
        isValid: false,
        error: "This voucher has already been fully redeemed.",
      };
    }

    // Branch restriction check
    if (
      args.branchId &&
      voucher.applicableBranches &&
      voucher.applicableBranches.length > 0 &&
      !voucher.applicableBranches.includes(args.branchId) &&
      !voucher.applicableBranches.includes("all")
    ) {
      return {
        isValid: false,
        error: "This voucher is not applicable at this branch.",
      };
    }

    // Sales channel restriction check
    const rawChannel = args.salesChannel || "QROrdering";
    const channel =
      rawChannel.trim().toLowerCase() === "all"
        ? "all"
        : normalizeSalesChannel(rawChannel);
    const normalizedChannels =
      voucher.applicableSalesChannels && voucher.applicableSalesChannels.length > 0
        ? normalizeSalesChannels(voucher.applicableSalesChannels)
        : [];
    if (
      normalizedChannels.length > 0 &&
      channel !== "all" &&
      !normalizedChannels.includes(channel)
    ) {
      return {
        isValid: false,
        error: `This voucher is not valid for ${channel}.`,
      };
    }

    // Active reservation deduction: verify unreserved available balance
    const activeReservations = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_voucher_doc_and_status", (q) =>
        q.eq("voucherDocId", voucher._id).eq("status", "active")
      )
      .collect();

    let totalReserved = 0;
    for (const r of activeReservations) {
      if (r.expiresAt > now) {
        totalReserved += r.reservedAmount;
      }
    }

    const availableBalance = Math.max(0, voucher.remainingBalance - totalReserved);
    if (availableBalance <= 0) {
      return {
        isValid: false,
        error: "Voucher balance is currently locked in an active checkout session.",
      };
    }

    // Enforce organization-level voucher policy & offer redemption limits
    const [orgSettings, offer] = await Promise.all([
      ctx.db
        .query("voucherModuleSettings")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .first(),
      ctx.db.get(voucher.offerDocId),
    ]);
    const policy = orgSettings?.policyConfig;
    if (orgSettings && orgSettings.status !== "active") {
      return {
        isValid: false,
        error: "Vouchers & Gift Cards module is not active for this store.",
      };
    }
    const channelPolicyError = checkOrgChannelAndTouchpointPolicy(policy, channel);
    if (channelPolicyError) {
      return {
        isValid: false,
        error: channelPolicyError,
      };
    }
    if (policy?.usageType === "single" && (voucher.redemptionCount || 0) > 0) {
      return {
        isValid: false,
        error: "Single-use voucher has already been redeemed.",
      };
    }
    const allowOverrides = policy?.allowCampaignOverrides ?? true;

    const minBillPaise =
      allowOverrides && offer?.redemptionConfig.minimumOrderValue
        ? offer.redemptionConfig.minimumOrderValue
        : policy?.minBillRequirementPaise || 0;

    if (minBillPaise > 0 && args.orderTotalMinorUnits < minBillPaise) {
      return {
        isValid: false,
        error: `Minimum bill of ${(minBillPaise / 100).toFixed(2)} required to redeem this voucher.`,
      };
    }

    const maxCapPaise =
      allowOverrides && offer?.redemptionConfig.maximumRedemptionAmountPerOrder
        ? offer.redemptionConfig.maximumRedemptionAmountPerOrder
        : policy?.maxPerOrderUsagePaise || 0;

    let maxApplicable = Math.min(availableBalance, args.orderTotalMinorUnits);
    if (maxCapPaise > 0) {
      maxApplicable = Math.min(maxApplicable, maxCapPaise);
    }

    const allowPartial =
      orgSettings?.enabledFunctionality?.partialRedemption ??
      policy?.allowPartialRedemption ??
      true;
    if (!allowPartial && availableBalance > args.orderTotalMinorUnits) {
      return {
        isValid: false,
        error: "Partial redemption is disabled; order total must cover the full voucher balance.",
      };
    }

    // Calculate maximum applicable discount
    const applicableDiscount = maxApplicable;
    const remainingCustomerPayable = Math.max(0, args.orderTotalMinorUnits - applicableDiscount);

    return {
      isValid: true,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      remainingBalance: voucher.remainingBalance,
      availableBalance,
      applicableDiscount,
      remainingCustomerPayable,
      currency: voucher.currency,
      expiresAt: voucher.expiresAt,
      ownerName: voucher.currentOwnerName,
    };
  },
});

// =========================================================================
// 2. TRANSACTION-SAFE RESERVATION LIFECYCLE
// =========================================================================

export const createQrVoucherReservation = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.string(),
    orderTotalMinorUnits: v.number(),
    cartSessionId: v.optional(v.string()),
    channel: v.optional(v.string()), // "QROrdering" | "DineIn" | "TakeAway" | "Delivery"
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const cleanPhone = args.customerPhone.trim();
    const now = Date.now();
    const rawChannel = args.channel || "QROrdering";
    const channel =
      rawChannel.trim().toLowerCase() === "all"
        ? "all"
        : normalizeSalesChannel(rawChannel);

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      throw new Error("Voucher not found for this store.");
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("Voucher is blocked.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("Voucher has expired.");
    }

    const normalizedChannels =
      voucher.applicableSalesChannels && voucher.applicableSalesChannels.length > 0
        ? normalizeSalesChannels(voucher.applicableSalesChannels)
        : [];
    if (
      normalizedChannels.length > 0 &&
      channel !== "all" &&
      !normalizedChannels.includes(channel)
    ) {
      throw new Error(`This voucher is not valid for ${channel}.`);
    }

    // Release any stale expired reservations on this voucher first
    const activeReservations = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_voucher_doc_and_status", (q) =>
        q.eq("voucherDocId", voucher._id).eq("status", "active")
      )
      .collect();

    let totalReserved = 0;
    for (const r of activeReservations) {
      if (r.expiresAt <= now) {
        await ctx.db.patch(r._id, { status: "expired", updatedAt: now });
      } else {
        totalReserved += r.reservedAmount;
      }
    }

    const availableBalance = Math.max(0, voucher.remainingBalance - totalReserved);
    if (availableBalance <= 0) {
      throw new Error("Insufficient unreserved voucher balance. A checkout is already holding these funds.");
    }

    // Enforce organization-level voucher policy & offer redemption limits
    const [orgSettings, offer] = await Promise.all([
      ctx.db
        .query("voucherModuleSettings")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .first(),
      ctx.db.get(voucher.offerDocId),
    ]);
    if (orgSettings && orgSettings.status !== "active") {
      throw new Error("Vouchers & Gift Cards module is not active for this store.");
    }
    const policy = orgSettings?.policyConfig;
    const channelPolicyError = checkOrgChannelAndTouchpointPolicy(policy, channel);
    if (channelPolicyError) {
      throw new Error(channelPolicyError);
    }
    if (policy?.usageType === "single" && (voucher.redemptionCount || 0) > 0) {
      throw new Error("Single-use voucher has already been redeemed.");
    }
    const allowOverrides = policy?.allowCampaignOverrides ?? true;

    const minBillPaise =
      allowOverrides && offer?.redemptionConfig.minimumOrderValue
        ? offer.redemptionConfig.minimumOrderValue
        : policy?.minBillRequirementPaise || 0;

    if (minBillPaise > 0 && args.orderTotalMinorUnits < minBillPaise) {
      throw new Error(
        `Minimum bill of ${(minBillPaise / 100).toFixed(2)} required to redeem this voucher.`
      );
    }

    const maxCapPaise =
      allowOverrides && offer?.redemptionConfig.maximumRedemptionAmountPerOrder
        ? offer.redemptionConfig.maximumRedemptionAmountPerOrder
        : policy?.maxPerOrderUsagePaise || 0;

    let maxRedeem = Math.min(availableBalance, args.orderTotalMinorUnits);
    if (maxCapPaise > 0) {
      maxRedeem = Math.min(maxRedeem, maxCapPaise);
    }

    const allowPartial =
      orgSettings?.enabledFunctionality?.partialRedemption ??
      policy?.allowPartialRedemption ??
      true;
    if (!allowPartial && availableBalance > args.orderTotalMinorUnits) {
      throw new Error("Partial redemption is disabled; order total must cover the full voucher balance.");
    }

    const targetRedeem = maxRedeem;
    if (targetRedeem <= 0) {
      throw new Error("Redemption amount must be greater than zero.");
    }

    const reservationId = `RES-QR-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    // QR ordering reservations are automatically authorized for the ordering customer session
    await ctx.db.insert("voucherRedemptionReservations", {
      organizationId: org._id,
      reservationId,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      customerPhone: cleanPhone,
      reservedAmount: targetRedeem,
      currency: voucher.currency,
      channel,
      cartSessionId: args.cartSessionId,
      status: "active",
      otpVerified: true, // Auto-verified for logged-in / phone-verified QR user
      expiresAt: now + 15 * 60 * 1000, // 15 min TTL
      createdAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      reservationId,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      reservedAmount: targetRedeem,
      remainingCustomerPayable: Math.max(0, args.orderTotalMinorUnits - targetRedeem),
      currency: voucher.currency,
      expiresAt: now + 15 * 60 * 1000,
    };
  },
});

export const releaseQrVoucherReservation = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    reservationId: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const reservation = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_org_and_reservation_id", (q) =>
        q.eq("organizationId", org._id).eq("reservationId", args.reservationId)
      )
      .first();

    if (!reservation) {
      return { success: true, released: false };
    }

    if (reservation.status === "committed") {
      throw new Error("Cannot release a committed voucher redemption.");
    }

    await ctx.db.patch(reservation._id, {
      status: "released",
      updatedAt: now,
    });

    return {
      success: true,
      released: true,
      reservationId: reservation.reservationId,
      voucherCode: reservation.voucherCode,
      unlockedAmount: reservation.reservedAmount,
    };
  },
});

// =========================================================================
// 3. ATOMIC COMMIT WITH FINANCIAL LEDGER RECORDING
// =========================================================================

export const commitQrVoucherRedemption = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    reservationId: v.string(),
    orderId: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const reservation = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_org_and_reservation_id", (q) =>
        q.eq("organizationId", org._id).eq("reservationId", args.reservationId)
      )
      .first();

    if (!reservation) {
      throw new Error("Redemption reservation not found.");
    }

    // Idempotency: If already committed for this order
    if (reservation.status === "committed") {
      const existingRdm = await ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org_and_order_id", (q) =>
          q.eq("organizationId", org._id).eq("orderId", args.orderId)
        )
        .first();

      return {
        success: true,
        isAlreadyCommitted: true,
        redemptionId: existingRdm?.redemptionId,
        redeemedAmount: reservation.reservedAmount,
        voucherCode: reservation.voucherCode,
      };
    }

    if (reservation.status !== "active" || now > reservation.expiresAt) {
      throw new Error("Redemption reservation has expired or was cancelled.");
    }

    const voucher = await ctx.db.get(reservation.voucherDocId);
    if (!voucher) {
      throw new Error("Voucher not found.");
    }

    if (voucher.remainingBalance < reservation.reservedAmount) {
      throw new Error("Insufficient voucher balance.");
    }

    const newRemainingBalance = voucher.remainingBalance - reservation.reservedAmount;
    const newRedeemedValue = voucher.redeemedValue + reservation.reservedAmount;
    const newStatus = newRemainingBalance === 0 ? "fully_redeemed" : "partially_redeemed";
    const redemptionId = `RDM-QR-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    // 1. Insert voucherRedemptions record
    await ctx.db.insert("voucherRedemptions", {
      organizationId: org._id,
      redemptionId,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      offerId: voucher.offerId,
      offerDocId: voucher.offerDocId,
      offerVersion: voucher.offerVersion,
      offerName: voucher.offerName,

      orderId: args.orderId,
      branch: "main",
      channel: reservation.channel || "QROrdering",

      redeemedAmount: reservation.reservedAmount,
      previousBalance: voucher.remainingBalance,
      remainingBalance: newRemainingBalance,
      currency: voucher.currency,

      originalBuyerName: voucher.buyerName,
      originalBuyerPhone: voucher.buyerPhone,
      currentOwnerName: voucher.currentOwnerName,
      currentOwnerPhone: voucher.currentOwnerPhone,
      redeemedByCustomerId: voucher.currentOwnerCustomerId,
      redeemedByName: voucher.currentOwnerName,
      redeemedByPhone: reservation.customerPhone,

      status: "completed",
      redeemedAt: now,
      createdAt: now,
    });

    // 2. Insert authoritative voucher ledger entry
    await recordLedgerEntry(ctx, {
      organizationId: org._id,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      offerId: voucher.offerId,
      offerDocId: voucher.offerDocId,
      transactionType: newRemainingBalance === 0 ? "redemption" : "partial_redemption",
      amount: -reservation.reservedAmount,
      previousBalance: voucher.remainingBalance,
      balanceAfter: newRemainingBalance,
      currency: voucher.currency,
      channel: reservation.channel || "QROrdering",
      orderId: args.orderId,
      redemptionId,
      actorPhone: reservation.customerPhone,
      actorName: voucher.currentOwnerName,
      actorRole: "customer",
    });

    // 3. Atomically update voucher balance
    await ctx.db.patch(voucher._id, {
      remainingBalance: newRemainingBalance,
      redeemedValue: newRedeemedValue,
      status: newStatus,
      redemptionCount: (voucher.redemptionCount || 0) + 1,
      lastRedeemedAt: now,
      lastRedeemerName: voucher.currentOwnerName,
      updatedAt: now,
    });

    // 4. Update reservation
    await ctx.db.patch(reservation._id, {
      status: "committed",
      orderId: args.orderId,
      updatedAt: now,
    });

    // 5. Update offer stats
    const offer = await ctx.db.get(voucher.offerDocId);
    if (offer) {
      await ctx.db.patch(offer._id, {
        stats: {
          ...offer.stats,
          totalRedeemed: offer.stats.totalRedeemed + 1,
          totalValueRedeemed: offer.stats.totalValueRedeemed + reservation.reservedAmount,
        },
        updatedAt: now,
      });
    }

    // 6. Audit log
    await logVoucherAudit(ctx, {
      organizationId: org._id,
      entityType: "redemption",
      entityId: redemptionId,
      action: "qr_voucher_redeemed",
      actorRole: "customer",
      actorPhone: reservation.customerPhone,
      details: {
        orderId: args.orderId,
        voucherCode: voucher.voucherCode,
        redeemedAmount: reservation.reservedAmount,
        remainingBalance: newRemainingBalance,
        channel: reservation.channel,
      },
    });

    return {
      success: true,
      redemptionId,
      voucherCode: voucher.voucherCode,
      redeemedAmount: reservation.reservedAmount,
      remainingBalance: newRemainingBalance,
      voucherStatus: newStatus,
      currency: voucher.currency,
    };
  },
});

// =========================================================================
// 4. REFUND & REVERSAL ENGINE
// =========================================================================

export const reverseVoucherRedemption = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    orderId: v.string(),
    reason: v.string(),
    reversalAmount: v.optional(v.number()), // if partial refund
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    // 1. Locate redemption for this order
    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_order_id", (q) =>
        q.eq("organizationId", org._id).eq("orderId", args.orderId)
      )
      .collect();

    if (!redemptions || redemptions.length === 0) {
      throw new Error(`No voucher redemption found for order ${args.orderId}`);
    }

    const redemption = redemptions[0];
    if (redemption.status === "reversed") {
      return {
        success: true,
        alreadyReversed: true,
        message: "Redemption has already been reversed for this order.",
      };
    }

    const voucher = await ctx.db.get(redemption.voucherDocId);
    if (!voucher) {
      throw new Error("Associated voucher record not found.");
    }

    const restoreAmount = args.reversalAmount
      ? Math.min(args.reversalAmount, redemption.redeemedAmount)
      : redemption.redeemedAmount;

    const newRemainingBalance = voucher.remainingBalance + restoreAmount;
    const newRedeemedValue = Math.max(0, voucher.redeemedValue - restoreAmount);
    const newStatus = "active";

    // 2. Mark redemption record as reversed
    await ctx.db.patch(redemption._id, {
      status: "reversed",
    });

    // 3. Atomically restore voucher balance
    await ctx.db.patch(voucher._id, {
      remainingBalance: newRemainingBalance,
      redeemedValue: newRedeemedValue,
      status: newStatus,
      updatedAt: now,
    });

    // 4. Record authoritative ledger entry for reversal
    await recordLedgerEntry(ctx, {
      organizationId: org._id,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      offerId: voucher.offerId,
      offerDocId: voucher.offerDocId,
      transactionType: "reversal",
      amount: restoreAmount, // positive adjustment
      previousBalance: voucher.remainingBalance,
      balanceAfter: newRemainingBalance,
      currency: voucher.currency,
      channel: redemption.channel,
      orderId: args.orderId,
      redemptionId: redemption.redemptionId,
      reversalReason: args.reason,
      actorRole: "system",
    });

    // 5. Audit log
    await logVoucherAudit(ctx, {
      organizationId: org._id,
      entityType: "redemption",
      entityId: redemption.redemptionId,
      action: "voucher_redemption_reversed",
      actorRole: "system",
      details: {
        orderId: args.orderId,
        voucherCode: voucher.voucherCode,
        restoredAmount: restoreAmount,
        newBalance: newRemainingBalance,
        reason: args.reason,
      },
    });

    return {
      success: true,
      reversed: true,
      orderId: args.orderId,
      voucherCode: voucher.voucherCode,
      restoredAmount: restoreAmount,
      newRemainingBalance,
    };
  },
});
