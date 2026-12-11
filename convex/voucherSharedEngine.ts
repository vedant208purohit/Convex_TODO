import { v } from "convex/values";
import { query, mutation, internalMutation, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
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
    if (offer?.validityConfig?.offerStartDate && now < offer.validityConfig.offerStartDate) {
      const startStr = new Date(offer.validityConfig.offerStartDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: (org as any).timeZone || (org as any).timezone || "Asia/Kolkata",
      });
      return {
        isValid: false,
        error: `This gift card is scheduled and not yet active until ${startStr}.`,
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

    const policyCap = policy?.maxPerOrderUsagePaise || 0;
    const offerCap =
      allowOverrides && offer?.redemptionConfig.maximumRedemptionAmountPerOrder
        ? offer.redemptionConfig.maximumRedemptionAmountPerOrder
        : 0;
    const maxCapPaise = allowOverrides && offerCap > 0 ? offerCap : policyCap;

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
    if (offer?.validityConfig?.offerStartDate && now < offer.validityConfig.offerStartDate) {
      const startStr = new Date(offer.validityConfig.offerStartDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: (org as any).timeZone || (org as any).timezone || "Asia/Kolkata",
      });
      throw new Error(`This gift card is scheduled and not yet active until ${startStr}.`);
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

    const policyCap = policy?.maxPerOrderUsagePaise || 0;
    const offerCap =
      allowOverrides && offer?.redemptionConfig.maximumRedemptionAmountPerOrder
        ? offer.redemptionConfig.maximumRedemptionAmountPerOrder
        : 0;
    const maxCapPaise = allowOverrides && offerCap > 0 ? offerCap : policyCap;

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

    if (reservation.status === "released" || reservation.status === "expired") {
      return {
        success: true,
        released: false,
        alreadyReleased: true,
        reservationId: reservation.reservationId,
        voucherCode: reservation.voucherCode,
      };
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

export async function commitReservationInternal(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    reservation: Doc<"voucherRedemptionReservations">;
    orderId: string;
    orderNumber?: string;
    cashierUserId?: string;
    actorRole?: "cashier" | "customer";
    now?: number;
  }
) {
  const now = args.now ?? Date.now();
  const { reservation } = args;
  const effectiveOrderId = args.orderNumber || args.orderId;

  if (reservation.status === "committed") {
    const existingRdm = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_order_id", (q) =>
        q.eq("organizationId", args.organizationId).eq("orderId", effectiveOrderId)
      )
      .first();

    return {
      success: true,
      isAlreadyCommitted: true,
      redemptionId: existingRdm?.redemptionId,
      redeemedAmount: reservation.reservedAmount,
      voucherCode: reservation.voucherCode,
      remainingBalance: existingRdm?.remainingBalance,
    };
  }

  // Idempotency guard: ensure no completed redemption already exists for this order + voucher
  const candidateOrderIds = Array.from(
    new Set([effectiveOrderId, args.orderId, reservation.orderId].filter(Boolean) as string[])
  );
  for (const candOrderId of candidateOrderIds) {
    const existingRedemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_order_id", (q) =>
        q.eq("organizationId", args.organizationId).eq("orderId", candOrderId)
      )
      .collect();
    const alreadyCompleted = existingRedemptions.find(
      (r) => r.voucherDocId === reservation.voucherDocId && r.status === "completed"
    );
    if (alreadyCompleted) {
      await ctx.db.patch(reservation._id, {
        status: "committed",
        orderId: effectiveOrderId,
        updatedAt: now,
      });
      return {
        success: true,
        isAlreadyCommitted: true,
        redemptionId: alreadyCompleted.redemptionId,
        redeemedAmount: alreadyCompleted.redeemedAmount,
        voucherCode: reservation.voucherCode,
        remainingBalance: alreadyCompleted.remainingBalance,
      };
    }
  }

  if (reservation.status !== "active") {
    throw new Error("Redemption reservation has expired or was cancelled.");
  }

  const voucher = await ctx.db.get(reservation.voucherDocId);
  if (!voucher) {
    throw new Error("Voucher not found.");
  }

  if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
    throw new Error("Voucher has expired.");
  }

  const offer = await ctx.db.get(voucher.offerDocId);
  if (offer?.validityConfig?.offerStartDate && now < offer.validityConfig.offerStartDate) {
    throw new Error("This gift card is scheduled and not yet active.");
  }

  if (voucher.remainingBalance < reservation.reservedAmount) {
    throw new Error("Insufficient voucher balance.");
  }

  const newRemainingBalance = voucher.remainingBalance - reservation.reservedAmount;
  const newRedeemedValue = voucher.redeemedValue + reservation.reservedAmount;
  const newStatus = newRemainingBalance === 0 ? "fully_redeemed" : "partially_redeemed";
  const redemptionId = `RDM-QR-${now}-${Math.floor(1000 + Math.random() * 9000)}`;
  const channel = reservation.channel || "QROrdering";
  const actorRole = args.actorRole ?? (args.cashierUserId ? "cashier" : "customer");

  // Resolve actual branch/table/outlet attribution from the linked order (never hardcode "main")
  let resolvedBranch = "Store Outlet";
  const [orgDoc, orgOrdersForBranch] = await Promise.all([
    ctx.db.get(args.organizationId),
    ctx.db
      .query("orders")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .collect(),
  ]);
  const linkedOrderForBranch = orgOrdersForBranch.find(
    (o) => o.orderNumber === effectiveOrderId || o._id.toString() === args.orderId
  );
  if (linkedOrderForBranch?.tableId) {
    const tbl = await ctx.db.get(linkedOrderForBranch.tableId);
    if (tbl) {
      const layout = tbl.layoutId ? await ctx.db.get(tbl.layoutId) : null;
      resolvedBranch = layout?.name
        ? `${layout.name} • Table ${tbl.tableNumber}`
        : `Table ${tbl.tableNumber}`;
    } else {
      resolvedBranch = orgDoc?.name || "Store Outlet";
    }
  } else if (
    linkedOrderForBranch?.orderType === "TakeAway" ||
    linkedOrderForBranch?.orderType === "Delivery" ||
    linkedOrderForBranch?.orderType === "DineIn"
  ) {
    resolvedBranch = `${orgDoc?.name || "Store"} • ${linkedOrderForBranch.orderType}`;
  } else if (orgDoc?.name) {
    resolvedBranch = `${orgDoc.name} • ${channel}`;
  }

  await ctx.db.insert("voucherRedemptions", {
    organizationId: args.organizationId,
    redemptionId,
    voucherCode: voucher.voucherCode,
    voucherDocId: voucher._id,
    offerId: voucher.offerId,
    offerDocId: voucher.offerDocId,
    offerVersion: voucher.offerVersion,
    offerName: voucher.offerName,

    orderId: effectiveOrderId,
    branch: resolvedBranch,
    channel,

    redeemedAmount: reservation.reservedAmount,
    previousBalance: voucher.remainingBalance,
    remainingBalance: newRemainingBalance,
    currency: voucher.currency,

    originalBuyerName: voucher.buyerName,
    originalBuyerPhone: voucher.buyerPhone,
    currentOwnerName: voucher.currentOwnerName,
    currentOwnerPhone: voucher.currentOwnerPhone,
    redeemedByCustomerId: voucher.currentOwnerCustomerId,
    redeemedByName: args.cashierUserId || voucher.currentOwnerName,
    redeemedByPhone: reservation.customerPhone || voucher.currentOwnerPhone,

    status: "completed",
    redeemedAt: now,
    createdAt: now,
  });

  await recordLedgerEntry(ctx, {
    organizationId: args.organizationId,
    voucherCode: voucher.voucherCode,
    voucherDocId: voucher._id,
    offerId: voucher.offerId,
    offerDocId: voucher.offerDocId,
    transactionType: newRemainingBalance === 0 ? "redemption" : "partial_redemption",
    amount: -reservation.reservedAmount,
    previousBalance: voucher.remainingBalance,
    balanceAfter: newRemainingBalance,
    currency: voucher.currency,
    channel,
    orderId: effectiveOrderId,
    redemptionId,
    actorCustomerId: voucher.currentOwnerCustomerId,
    actorPhone: reservation.customerPhone || voucher.currentOwnerPhone,
    actorName: voucher.currentOwnerName,
    actorUserId: args.cashierUserId,
    actorRole,
  });

  await ctx.db.patch(voucher._id, {
    remainingBalance: newRemainingBalance,
    redeemedValue: newRedeemedValue,
    status: newStatus,
    redemptionCount: (voucher.redemptionCount || 0) + 1,
    lastRedeemedAt: now,
    lastRedeemerName: args.cashierUserId || voucher.currentOwnerName,
    updatedAt: now,
  });

  await ctx.db.patch(reservation._id, {
    status: "committed",
    orderId: effectiveOrderId,
    ...(args.cashierUserId ? { cashierUserId: args.cashierUserId } : {}),
    updatedAt: now,
  });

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

  await logVoucherAudit(ctx, {
    organizationId: args.organizationId,
    entityType: "redemption",
    entityId: redemptionId,
    action: "qr_voucher_redeemed",
    actorRole,
    actorPhone: reservation.customerPhone,
    details: {
      orderId: effectiveOrderId,
      voucherCode: voucher.voucherCode,
      redeemedAmount: reservation.reservedAmount,
      remainingBalance: newRemainingBalance,
      channel,
    },
  });

  return {
    success: true,
    isAlreadyCommitted: false,
    redemptionId,
    voucherCode: voucher.voucherCode,
    redeemedAmount: reservation.reservedAmount,
    remainingBalance: newRemainingBalance,
    voucherStatus: newStatus,
    currency: voucher.currency,
  };
}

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

    if (reservation.status === "committed") {
      return await commitReservationInternal(ctx, {
        organizationId: org._id,
        reservation,
        orderId: args.orderId,
        now,
      });
    }

    const isLinkedToOrder = Boolean(
      reservation.orderId &&
        (reservation.orderId === args.orderId || args.orderId === reservation.orderId)
    );
    if (reservation.status !== "active" || (!isLinkedToOrder && now > reservation.expiresAt)) {
      throw new Error("Redemption reservation has expired or was cancelled.");
    }

    // Security & Integrity Check: If order exists, refuse commit unless order paymentStatus === "Paid"
    let linkedOrder: Doc<"orders"> | null = null;
    const normOrderId = ctx.db.normalizeId("orders", args.orderId);
    if (normOrderId) {
      linkedOrder = await ctx.db.get(normOrderId);
    }
    if (!linkedOrder) {
      const orgOrders = await ctx.db
        .query("orders")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect();
      linkedOrder =
        orgOrders.find((o) => o.orderNumber === args.orderId || o._id.toString() === args.orderId) ??
        null;
    }

    if (linkedOrder && linkedOrder.paymentStatus !== "Paid") {
      throw new Error("Cannot commit voucher redemption before order payment is verified as Paid.");
    }

    return await commitReservationInternal(ctx, {
      organizationId: org._id,
      reservation,
      orderId: linkedOrder ? linkedOrder._id.toString() : args.orderId,
      orderNumber: linkedOrder?.orderNumber,
      now,
    });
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

/**
 * Safely reconciles any "completed" voucherRedemptions whose linked order has NOT
 * been paid (e.g. paymentStatus !== "Paid" and no captured/Credit payment exists).
 * Idempotent: marks the redemption "reversed" and records an auditable reversal entry
 * so re-running never credits the voucher twice.
 */
export const internalReconcileUnpaidOrderVoucherRedemptions = internalMutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const redemptions = args.organizationId
      ? await ctx.db
          .query("voucherRedemptions")
          .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId!))
          .collect()
      : await ctx.db.query("voucherRedemptions").collect();

    const reconciled: Array<{
      redemptionId: string;
      orderId: string;
      voucherCode: string;
      restoredAmount: number;
    }> = [];

    for (const rdm of redemptions) {
      if (rdm.status !== "completed" || !rdm.orderId) continue;

      const orgOrders = await ctx.db
        .query("orders")
        .withIndex("by_org", (q) => q.eq("organizationId", rdm.organizationId))
        .collect();
      const order = orgOrders.find(
        (o) => o.orderNumber === rdm.orderId || o._id.toString() === rdm.orderId
      );
      if (!order || order.paymentStatus === "Paid") continue;

      const orderPayments = await ctx.db
        .query("orderPayments")
        .withIndex("by_order", (q) => q.eq("orderId", order._id))
        .collect();
      if (orderPayments.some((p) => p.paymentType === "Credit" && p.amount > 0)) {
        continue;
      }

      const voucher = await ctx.db.get(rdm.voucherDocId);
      if (!voucher) continue;

      const restoreAmount = rdm.redeemedAmount;
      const newRemainingBalance = Math.min(
        voucher.originalValue,
        voucher.remainingBalance + restoreAmount
      );
      const newRedeemedValue = Math.max(0, voucher.redeemedValue - restoreAmount);
      const newStatus =
        newRemainingBalance >= voucher.originalValue
          ? "active"
          : newRemainingBalance > 0
            ? "partially_redeemed"
            : voucher.status;

      await ctx.db.patch(rdm._id, {
        status: "reversed",
      });

      await ctx.db.patch(voucher._id, {
        remainingBalance: newRemainingBalance,
        redeemedValue: newRedeemedValue,
        status: newStatus,
        updatedAt: now,
      });

      const offer = await ctx.db.get(voucher.offerDocId);
      if (offer) {
        await ctx.db.patch(offer._id, {
          stats: {
            ...offer.stats,
            totalRedeemed: Math.max(0, offer.stats.totalRedeemed - 1),
            totalValueRedeemed: Math.max(0, offer.stats.totalValueRedeemed - restoreAmount),
          },
          updatedAt: now,
        });
      }

      await recordLedgerEntry(ctx, {
        organizationId: rdm.organizationId,
        voucherCode: voucher.voucherCode,
        voucherDocId: voucher._id,
        offerId: voucher.offerId,
        offerDocId: voucher.offerDocId,
        transactionType: "reversal",
        amount: restoreAmount,
        previousBalance: voucher.remainingBalance,
        balanceAfter: newRemainingBalance,
        currency: voucher.currency,
        channel: rdm.channel || "QROrdering",
        orderId: rdm.orderId,
        redemptionId: rdm.redemptionId,
        actorRole: "system",
      });

      const linkedReservations = await ctx.db
        .query("voucherRedemptionReservations")
        .withIndex("by_org_and_order_id", (q) =>
          q.eq("organizationId", rdm.organizationId).eq("orderId", rdm.orderId!)
        )
        .collect();
      for (const res of linkedReservations) {
        if (res.voucherDocId === voucher._id && res.status === "committed") {
          await ctx.db.patch(res._id, {
            status: "released",
            updatedAt: now,
          });
        }
      }

      await logVoucherAudit(ctx, {
        organizationId: rdm.organizationId,
        entityType: "redemption",
        entityId: rdm.redemptionId,
        action: "unpaid_order_voucher_reconciled",
        actorRole: "system",
        details: {
          orderId: rdm.orderId,
          orderPaymentStatus: order.paymentStatus,
          voucherCode: voucher.voucherCode,
          restoredAmount: restoreAmount,
          newRemainingBalance,
        },
      });

      reconciled.push({
        redemptionId: rdm.redemptionId,
        orderId: rdm.orderId,
        voucherCode: voucher.voucherCode,
        restoredAmount: restoreAmount,
      });
    }

    return {
      success: true,
      reconciledCount: reconciled.length,
      reconciled,
    };
  },
});
