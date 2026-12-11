import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";
import { logVoucherAudit } from "./voucherAudit";
import { getCustomerPhoneCandidates } from "./voucherCustomerWallet";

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

// =========================================================================
// PART C: ADD / CLAIM EXISTING VOUCHER CODE
// =========================================================================

export const validateCashierVoucherCodeForClaim = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const cleanPhone = args.customerPhone.trim();
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      return {
        isValid: false,
        error: "Voucher code not found for this store.",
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

    // Check if customer already owns it
    if (voucher.currentOwnerPhone === cleanPhone) {
      return {
        isValid: true,
        alreadyOwned: true,
        voucherCode: voucher.voucherCode,
        offerName: voucher.offerName,
        remainingBalance: voucher.remainingBalance,
        currency: voucher.currency,
        currentOwnerName: voucher.currentOwnerName,
      };
    }

    // If it's a gift with a designated recipient phone, verify phone match
    if (voucher.recipientPhone) {
      const cleanInputDigits = cleanPhone.replace(/\D/g, "");
      const cleanRecipientDigits = voucher.recipientPhone.replace(/\D/g, "");
      if (!cleanInputDigits.endsWith(cleanRecipientDigits.slice(-10))) {
        return {
          isValid: false,
          error: `This voucher was gifted to a different mobile number (${maskPhone(voucher.recipientPhone)}).`,
        };
      }
    }

    return {
      isValid: true,
      alreadyOwned: false,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      originalValue: voucher.originalValue,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      expiresAt: voucher.expiresAt,
      isGift: voucher.isGift,
      giftMessage: voucher.giftMessage,
      senderName: voucher.buyerName,
      recipientName: voucher.recipientName,
      targetPhone: voucher.recipientPhone || voucher.buyerPhone,
      maskedTargetPhone: maskPhone(voucher.recipientPhone || voucher.buyerPhone),
    };
  },
});

export const sendCashierClaimOtp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const cleanPhone = args.customerPhone.trim();
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      throw new Error("Voucher code not found for this store.");
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("This voucher is blocked.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("This voucher has expired.");
    }

    // Cooldown check
    if (voucher.otpCooldownUntil && voucher.otpCooldownUntil > now) {
      const wait = Math.ceil((voucher.otpCooldownUntil - now) / 1000);
      throw new Error(`Please wait ${wait}s before requesting another OTP.`);
    }

    const rawOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const salt = voucher._id.toString();
    const otpHash = await hashOtp(rawOtp, salt);

    await ctx.db.patch(voucher._id, {
      otpHash,
      otpExpiresAt: now + 10 * 60 * 1000,
      otpAttempts: 0,
      otpCooldownUntil: now + 60 * 1000,
      updatedAt: now,
    });

    return {
      success: true,
      expiresInSeconds: 600,
      maskedPhone: maskPhone(cleanPhone),
      testOtp: process.env.NODE_ENV === "test" || !process.env.PRODUCTION ? rawOtp : undefined,
    };
  },
});

export const verifyCashierClaimOtpAndAssociate = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.string(),
    customerName: v.string(),
    otp: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const cleanPhone = args.customerPhone.trim();
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      throw new Error("Voucher code not found.");
    }

    if (voucher.currentOwnerPhone === cleanPhone) {
      return {
        success: true,
        alreadyOwned: true,
        voucherCode: voucher.voucherCode,
        remainingBalance: voucher.remainingBalance,
      };
    }

    if (!voucher.otpHash || !voucher.otpExpiresAt) {
      throw new Error("No active OTP request found. Please request an OTP.");
    }

    if (now > voucher.otpExpiresAt) {
      throw new Error("OTP has expired. Please request a new OTP.");
    }

    const attempts = (voucher.otpAttempts || 0) + 1;
    if (attempts > 5) {
      await ctx.db.patch(voucher._id, {
        otpHash: undefined,
        otpExpiresAt: undefined,
        updatedAt: now,
      });
      throw new Error("Too many incorrect OTP attempts. Please request a new OTP.");
    }

    const salt = voucher._id.toString();
    const candidateHash = await hashOtp(args.otp.trim(), salt);

    if (candidateHash !== voucher.otpHash) {
      await ctx.db.patch(voucher._id, {
        otpAttempts: attempts,
        updatedAt: now,
      });
      const remaining = 5 - attempts;
      throw new Error(`Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`);
    }

    // Link customer record if exists
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", cleanPhone))
      .first();

    // Atomically transfer ownership
    await ctx.db.patch(voucher._id, {
      claimStatus: "claimed",
      claimedAt: now,
      claimedByCustomerId: customer?._id,
      claimedByName: args.customerName,
      claimedByPhone: cleanPhone,

      currentOwnerCustomerId: customer?._id,
      currentOwnerName: args.customerName,
      currentOwnerPhone: cleanPhone,

      otpHash: undefined,
      otpExpiresAt: undefined,
      otpAttempts: 0,
      updatedAt: now,
    });

    await logVoucherAudit(ctx, {
      organizationId: org._id,
      entityType: "voucher",
      entityId: voucher.voucherCode,
      action: "cashier_voucher_claimed",
      actorRole: "cashier",
      actorPhone: cleanPhone,
      details: {
        method: "cashier_code_entry",
        voucherCode: voucher.voucherCode,
        newOwnerPhone: cleanPhone,
        newOwnerName: args.customerName,
      },
    });

    return {
      success: true,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      expiresAt: voucher.expiresAt,
    };
  },
});

// =========================================================================
// PART D: VOUCHER REDEMPTION RESERVATION ENGINE
// =========================================================================

/**
 * 1. Calculate and send OTP for redemption
 */
export const requestCashierVoucherRedemptionOtp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    customerPhone: v.string(),
    orderTotalMinorUnits: v.number(),
    requestedRedeemAmount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();
    const cleanPhone = args.customerPhone.trim();
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      throw new Error("Voucher not found for this store.");
    }

    const phoneCandidates = new Set(getCustomerPhoneCandidates(cleanPhone));
    if (!phoneCandidates.has(voucher.currentOwnerPhone)) {
      throw new Error("Voucher does not belong to the identified customer.");
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("Cannot redeem a blocked voucher.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("Cannot redeem an expired voucher.");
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

    // Calculate maximum permitted deduction
    let maxRedeem = Math.min(voucher.remainingBalance, args.orderTotalMinorUnits);
    if (maxCapPaise > 0) {
      maxRedeem = Math.min(maxRedeem, maxCapPaise);
    }

    const allowPartial =
      orgSettings?.enabledFunctionality?.partialRedemption ??
      policy?.allowPartialRedemption ??
      true;
    if (!allowPartial && voucher.remainingBalance > args.orderTotalMinorUnits) {
      throw new Error(
        "Partial redemption is disabled; order total must cover the full voucher balance."
      );
    }

    const targetRedeem = args.requestedRedeemAmount
      ? Math.min(args.requestedRedeemAmount, maxRedeem)
      : maxRedeem;

    if (targetRedeem <= 0) {
      throw new Error("Redemption amount must be greater than zero.");
    }

    // Generate 6-digit OTP
    const rawOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const salt = `${voucher._id}_RDM_${now}`;
    const otpHash = await hashOtp(rawOtp, salt);

    // Save temporary hold reservation
    const reservationId = `RES-${now}-${Math.floor(1000 + Math.random() * 9000)}`;
    await ctx.db.insert("voucherRedemptionReservations", {
      organizationId: org._id,
      reservationId,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      customerPhone: cleanPhone,
      reservedAmount: targetRedeem,
      currency: voucher.currency,
      channel: "POS",
      status: "active",
      otpVerified: false,
      otpHash,
      otpExpiresAt: now + 10 * 60 * 1000,
      otpAttempts: 0,
      expiresAt: now + 15 * 60 * 1000, // 15 min TTL
      createdAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      reservationId,
      voucherCode: voucher.voucherCode,
      requestedRedeemAmount: targetRedeem,
      remainingCustomerPayable: Math.max(0, args.orderTotalMinorUnits - targetRedeem),
      maskedPhone: maskPhone(cleanPhone),
      expiresInSeconds: 600,
      testOtp: process.env.NODE_ENV === "test" || !process.env.PRODUCTION ? rawOtp : undefined,
    };
  },
});

/**
 * 2. Verify redemption OTP and lock reservation
 */
export const verifyCashierRedemptionOtp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    reservationId: v.string(),
    otp: v.string(),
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

    if (!reservation || reservation.status !== "active") {
      throw new Error("Redemption reservation not found or no longer active.");
    }

    if (now > reservation.expiresAt || (reservation.otpExpiresAt && now > reservation.otpExpiresAt)) {
      await ctx.db.patch(reservation._id, { status: "expired", updatedAt: now });
      throw new Error("Redemption OTP has expired. Please request a new redemption.");
    }

    const attempts = (reservation.otpAttempts || 0) + 1;
    if (attempts > 5) {
      await ctx.db.patch(reservation._id, { status: "expired", updatedAt: now });
      throw new Error("Maximum OTP attempts exceeded.");
    }

    const salt = `${reservation.voucherDocId}_RDM_${reservation.createdAt}`;
    const candidateHash = await hashOtp(args.otp.trim(), salt);

    if (candidateHash !== reservation.otpHash) {
      await ctx.db.patch(reservation._id, {
        otpAttempts: attempts,
        updatedAt: now,
      });
      const remaining = 5 - attempts;
      throw new Error(`Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`);
    }

    // Verified!
    await ctx.db.patch(reservation._id, {
      otpVerified: true,
      updatedAt: now,
    });

    return {
      success: true,
      verified: true,
      reservationId: reservation.reservationId,
      voucherCode: reservation.voucherCode,
      reservedAmount: reservation.reservedAmount,
      currency: reservation.currency,
    };
  },
});

/**
 * 3. Commit Voucher Redemption (called when cashier confirms the food order payment)
 */
export const commitVoucherRedemptionForOrder = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    reservationId: v.string(),
    orderId: v.string(),
    cashierUserId: v.optional(v.string()),
    cashierName: v.optional(v.string()),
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

    if (!reservation.otpVerified) {
      throw new Error("Cannot commit redemption: Customer OTP was not verified.");
    }

    if (reservation.status !== "active" || now > reservation.expiresAt) {
      throw new Error("Redemption reservation has expired or been cancelled.");
    }

    // Fetch voucher to deduct balance atomically
    const voucher = await ctx.db.get(reservation.voucherDocId);
    if (!voucher) {
      throw new Error("Voucher not found.");
    }

    if (voucher.remainingBalance < reservation.reservedAmount) {
      throw new Error(
        `Insufficient balance. Available: ${voucher.remainingBalance}, Reserved: ${reservation.reservedAmount}`
      );
    }

    const newRemainingBalance = voucher.remainingBalance - reservation.reservedAmount;
    const newRedeemedValue = voucher.redeemedValue + reservation.reservedAmount;
    const newStatus = newRemainingBalance === 0 ? "fully_redeemed" : "partially_redeemed";
    const redemptionId = `RDM-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Insert voucherRedemptions record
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
      channel: "POS",

      redeemedAmount: reservation.reservedAmount,
      previousBalance: voucher.remainingBalance,
      remainingBalance: newRemainingBalance,
      currency: voucher.currency,

      originalBuyerName: voucher.buyerName,
      originalBuyerPhone: voucher.buyerPhone,
      currentOwnerName: voucher.currentOwnerName,
      currentOwnerPhone: voucher.currentOwnerPhone,
      redeemedByCustomerId: voucher.currentOwnerCustomerId,
      redeemedByName: args.cashierName || voucher.currentOwnerName,
      redeemedByPhone: voucher.currentOwnerPhone,

      status: "completed",
      redeemedAt: now,
      createdAt: now,
    });

    // Insert authoritative ledger entry
    await ctx.db.insert("voucherLedgerEntries", {
      organizationId: org._id,
      entryId: `VLE-${now}-${Math.floor(1000 + Math.random() * 9000)}`,
      voucherCode: voucher.voucherCode,
      voucherDocId: voucher._id,
      offerId: voucher.offerId,
      offerDocId: voucher.offerDocId,
      transactionType: newRemainingBalance === 0 ? "redemption" : "partial_redemption",
      amount: -reservation.reservedAmount,
      previousBalance: voucher.remainingBalance,
      balanceAfter: newRemainingBalance,
      currency: voucher.currency,
      channel: "POS",
      orderId: args.orderId,
      redemptionId,
      actorCustomerId: voucher.currentOwnerCustomerId,
      actorPhone: reservation.customerPhone || voucher.currentOwnerPhone,
      actorName: voucher.currentOwnerName,
      actorUserId: args.cashierUserId,
      actorRole: "cashier",
      timestamp: now,
      createdAt: now,
    });

    // Update voucher balances
    await ctx.db.patch(voucher._id, {
      remainingBalance: newRemainingBalance,
      redeemedValue: newRedeemedValue,
      status: newStatus,
      redemptionCount: (voucher.redemptionCount || 0) + 1,
      lastRedeemedAt: now,
      lastRedeemerName: args.cashierName || voucher.currentOwnerName,
      updatedAt: now,
    });

    // Update reservation status to committed
    await ctx.db.patch(reservation._id, {
      status: "committed",
      orderId: args.orderId,
      cashierUserId: args.cashierUserId,
      cashierName: args.cashierName,
      updatedAt: now,
    });

    // Update offer stats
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

    // Audit log
    await logVoucherAudit(ctx, {
      organizationId: org._id,
      entityType: "redemption",
      entityId: redemptionId,
      action: "cashier_redemption_committed",
      actorRole: "cashier",
      actorPhone: args.cashierName || "cashier",
      details: {
        orderId: args.orderId,
        voucherCode: voucher.voucherCode,
        redeemedAmount: reservation.reservedAmount,
        remainingBalance: newRemainingBalance,
      },
    });

    return {
      success: true,
      redemptionId,
      voucherCode: voucher.voucherCode,
      redeemedAmount: reservation.reservedAmount,
      remainingBalance: newRemainingBalance,
      voucherStatus: newStatus,
    };
  },
});

/**
 * 4. Release Reservation (if cashier cancels the order or changes payment method)
 */
export const releaseVoucherRedemptionReservation = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    reservationId: v.string(),
    reason: v.optional(v.string()),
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
      return { success: true, released: false, message: "Reservation not found." };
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

/**
 * 5. Query Authoritative Voucher Redemption Details for Confirmed Order (Screen 2)
 */
export const getOrderVoucherRedemptionDetails = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    orderId: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const redemption = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_order_id", (q) =>
        q.eq("organizationId", org._id).eq("orderId", args.orderId)
      )
      .first();

    if (!redemption) {
      return null;
    }

    const voucher = await ctx.db.get(redemption.voucherDocId);

    return {
      redemptionId: redemption.redemptionId,
      voucherCode: redemption.voucherCode,
      offerName: redemption.offerName,
      redeemedAmount: redemption.redeemedAmount,
      previousBalance: redemption.previousBalance,
      remainingBalance: redemption.remainingBalance,
      liveVoucherBalance: voucher ? voucher.remainingBalance : redemption.remainingBalance,
      currency: redemption.currency,
      redeemedAt: redemption.redeemedAt,
      customerName: redemption.currentOwnerName || redemption.redeemedByName,
      customerPhone: redemption.currentOwnerPhone || redemption.redeemedByPhone,
      status: redemption.status,
    };
  },
});

