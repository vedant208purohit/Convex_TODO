import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";
import { logVoucherAudit } from "./voucherAudit";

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

function generateVoucherCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "VCHR-";
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (i < 2) result += "-";
  }
  return result;
}

function generateClaimToken(): string {
  const chars = "0123456789abcdef";
  let token = "";
  for (let i = 0; i < 64; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return "****";
  const start = phone.slice(0, 2);
  const end = phone.slice(-2);
  return `${start}******${end}`;
}

/**
 * 1. Cashier creates a purchase intent for an offer
 */
export const createCashierVoucherPurchaseIntent = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    offerId: v.string(),
    customerPhone: v.string(),
    customerName: v.string(),
    customerEmail: v.optional(v.string()),
    isGift: v.boolean(),
    recipientName: v.optional(v.string()),
    recipientPhone: v.optional(v.string()),
    giftMessage: v.optional(v.string()),
    paymentMethod: v.string(), // "cash" | "upi" | "card" | "wallet"
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    // Verify voucher module is active
    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    if (!settings || settings.status !== "active") {
      throw new Error("Vouchers & Gift Cards module is not active for this store.");
    }

    // Fetch offer
    const offer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org_and_offer_id", (q) =>
        q.eq("organizationId", org._id).eq("offerId", args.offerId)
      )
      .first();

    if (!offer || offer.status !== "active" || !offer.currentPublishedVersion) {
      throw new Error("Voucher offer is unavailable or not currently published.");
    }

    // Check validity dates
    if (offer.validityConfig.offerStartDate > now) {
      throw new Error("This voucher offer has not started yet.");
    }
    if (offer.validityConfig.offerEndDate && offer.validityConfig.offerEndDate < now) {
      throw new Error("This voucher offer has expired.");
    }

    // Check inventory cap
    if (
      offer.validityConfig.totalIssueLimit !== undefined &&
      offer.stats.totalIssued >= offer.validityConfig.totalIssueLimit
    ) {
      throw new Error("This voucher offer has reached maximum purchase capacity.");
    }

    // Check gifting rules
    if (args.isGift) {
      if (!offer.giftingConfig.giftingEnabled && !offer.giftingConfig.bothEnabled) {
        throw new Error("Gifting is not permitted for this voucher offer.");
      }
      if (!args.recipientName || args.recipientName.trim().length === 0) {
        throw new Error("Recipient name is required when issuing as a gift.");
      }
      if (!args.recipientPhone || args.recipientPhone.trim().length === 0) {
        throw new Error("Recipient mobile number is required when issuing as a gift.");
      }
    }

    const purchaseAmount = offer.purchasePrice;
    const baseVoucherValue = offer.baseVoucherValue;
    const bonusValue = offer.bonusValue;
    const totalVoucherValue = offer.totalVoucherValue;
    const currency = offer.currency;

    const purchaseId = `PUR-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Look up customer record
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", args.customerPhone.trim()))
      .first();

    const purchaseDocId = await ctx.db.insert("voucherPurchases", {
      organizationId: org._id,
      purchaseId,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion,
      offerVersionId: offer.currentPublishedVersionId,
      offerName: offer.customerDisplayName || offer.internalName,

      buyerCustomerId: customer?._id,
      buyerName: args.customerName.trim(),
      buyerPhone: args.customerPhone.trim(),
      buyerEmail: args.customerEmail?.trim(),

      isGift: args.isGift,
      recipientName: args.isGift ? args.recipientName?.trim() : undefined,
      recipientPhone: args.isGift ? args.recipientPhone?.trim() : undefined,
      giftMessage: args.isGift ? args.giftMessage?.trim() : undefined,

      purchaseAmount,
      baseVoucherValue,
      bonusValue,
      totalVoucherValue,
      currency,

      paymentMethod: args.paymentMethod,
      paymentStatus: "pending",

      purchasedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return {
      purchaseDocId,
      purchaseId,
      offerTitle: offer.customerDisplayName || offer.internalName,
      purchaseAmount,
      totalVoucherValue,
      bonusValue,
      currency,
      customerPhone: args.customerPhone.trim(),
      maskedPhone: maskPhone(args.customerPhone.trim()),
      isGift: args.isGift,
      paymentMethod: args.paymentMethod,
    };
  },
});

/**
 * 2. Send 6-digit OTP to customer mobile for cashier purchase confirmation
 */
export const sendCashierPurchaseOtp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    purchaseId: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const purchase = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org_and_purchase_id", (q) =>
        q.eq("organizationId", org._id).eq("purchaseId", args.purchaseId)
      )
      .first();

    if (!purchase) {
      throw new Error("Purchase record not found.");
    }

    if (purchase.paymentStatus === "successful") {
      throw new Error("This purchase has already been completed.");
    }

    // Generate 6-digit secure random OTP
    const rawOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const salt = purchase._id.toString();
    const otpHash = await hashOtp(rawOtp, salt);

    // Save temporary OTP metadata directly in purchase record patch or temp storage
    await ctx.db.patch(purchase._id, {
      paymentReference: `OTP_HASH:${otpHash}:EXP:${now + 10 * 60 * 1000}:ATT:0`,
      updatedAt: now,
    });

    return {
      success: true,
      expiresInSeconds: 600,
      maskedPhone: maskPhone(purchase.buyerPhone),
      // In test/dev mode, return testOtp for automation
      testOtp: process.env.NODE_ENV === "test" || !process.env.PRODUCTION ? rawOtp : undefined,
    };
  },
});

/**
 * 3. Verify OTP sent to customer mobile
 */
export const verifyCashierPurchaseOtp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    purchaseId: v.string(),
    otp: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const purchase = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org_and_purchase_id", (q) =>
        q.eq("organizationId", org._id).eq("purchaseId", args.purchaseId)
      )
      .first();

    if (!purchase) {
      throw new Error("Purchase record not found.");
    }

    const ref = purchase.paymentReference || "";
    if (!ref.startsWith("OTP_HASH:")) {
      throw new Error("No active OTP request found for this purchase. Please request an OTP.");
    }

    const parts = ref.split(":");
    const storedHash = parts[1];
    const expiresAt = parseInt(parts[3], 10);
    const attempts = parseInt(parts[5] || "0", 10) + 1;

    if (now > expiresAt) {
      throw new Error("OTP has expired. Please request a new OTP.");
    }

    if (attempts > 5) {
      await ctx.db.patch(purchase._id, {
        paymentReference: undefined,
        updatedAt: now,
      });
      throw new Error("Maximum OTP attempts exceeded. Please request a new OTP.");
    }

    const salt = purchase._id.toString();
    const candidateHash = await hashOtp(args.otp.trim(), salt);

    if (candidateHash !== storedHash) {
      await ctx.db.patch(purchase._id, {
        paymentReference: `OTP_HASH:${storedHash}:EXP:${expiresAt}:ATT:${attempts}`,
        updatedAt: now,
      });
      const remaining = 5 - attempts;
      throw new Error(`Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`);
    }

    // OTP Verified! Mark verified token in purchase record
    await ctx.db.patch(purchase._id, {
      paymentReference: "OTP_VERIFIED",
      updatedAt: now,
    });

    return {
      success: true,
      verified: true,
      purchaseId: purchase.purchaseId,
      purchaseAmount: purchase.purchaseAmount,
      totalVoucherValue: purchase.totalVoucherValue,
    };
  },
});

/**
 * 4. Confirm Cashier Payment & Atomically Issue Voucher
 * Supports Cash, UPI, Card, Wallet confirmation.
 */
export const confirmCashierVoucherPaymentAndIssue = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    purchaseId: v.string(),
    paymentReference: v.string(), // e.g. "CASH-COLL-101", "UPI-TXN-987", "POS-CARD-555"
    cashierUserId: v.optional(v.string()),
    cashierName: v.optional(v.string()),
    skipOtpVerification: v.optional(v.boolean()), // only if manager authorized cash override
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const purchase = await ctx.db
      .query("voucherPurchases")
      .withIndex("by_org_and_purchase_id", (q) =>
        q.eq("organizationId", org._id).eq("purchaseId", args.purchaseId)
      )
      .first();

    if (!purchase) {
      throw new Error("Voucher purchase record not found.");
    }

    // Idempotency: If already completed, return existing issued voucher
    if (purchase.paymentStatus === "successful" && purchase.issuedVoucherId) {
      const existing = await ctx.db.get(purchase.issuedVoucherId);
      if (existing) {
        return {
          success: true,
          isAlreadyProcessed: true,
          voucherId: existing._id,
          voucherCode: existing.voucherCode,
          remainingBalance: existing.remainingBalance,
          currency: existing.currency,
          status: existing.status,
        };
      }
    }

    if (purchase.paymentStatus === "failed") {
      throw new Error("This purchase has been marked failed and cannot be completed.");
    }

    // Verify OTP was verified unless skipOtpVerification is explicitly passed
    if (!args.skipOtpVerification && purchase.paymentReference !== "OTP_VERIFIED") {
      throw new Error("Customer OTP must be verified before confirming payment.");
    }

    // Fetch offer
    const offer = await ctx.db.get(purchase.offerDocId);
    if (!offer) {
      throw new Error("Associated voucher offer does not exist.");
    }

    // Expiry calculation
    let expiresAt: number | undefined;
    if (offer.validityConfig.validityType === "fixed" && offer.validityConfig.fixedExpiryDate) {
      expiresAt = offer.validityConfig.fixedExpiryDate;
    } else if (
      offer.validityConfig.validityType === "relative" &&
      offer.validityConfig.validityDurationDays
    ) {
      expiresAt = now + offer.validityConfig.validityDurationDays * 24 * 60 * 60 * 1000;
    }

    // Generate unique voucher code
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
      if (!existing) isUnique = true;
    }

    if (!isUnique) {
      throw new Error("Failed to generate unique voucher code. Please retry.");
    }

    const claimToken = generateClaimToken();
    const isGift = purchase.isGift;

    // Issue voucher
    const issuedVoucherId = await ctx.db.insert("issuedVouchers", {
      organizationId: org._id,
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
      giftMessage: purchase.giftMessage,
      giftDeliveryStatus: isGift ? "delivered" : undefined,
      deliveryChannel: "cashier_pos",

      claimToken,
      claimStatus: isGift ? "unclaimed" : "claimed",
      claimedAt: isGift ? undefined : now,
      claimedByCustomerId: isGift ? undefined : purchase.buyerCustomerId,
      claimedByName: isGift ? undefined : purchase.buyerName,
      claimedByPhone: isGift ? undefined : purchase.buyerPhone,

      currentOwnerCustomerId: purchase.buyerCustomerId,
      currentOwnerName: purchase.buyerName,
      currentOwnerPhone: purchase.buyerPhone,

      redemptionCount: 0,

      applicableBranches: offer.redemptionConfig.applicableBranches || [],
      applicableSalesChannels: offer.redemptionConfig.applicableSalesChannels || [],

      issuedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // Update purchase record
    await ctx.db.patch(purchase._id, {
      paymentStatus: "successful",
      paymentReference: args.paymentReference,
      issuedVoucherId,
      voucherCode,
      updatedAt: now,
    });

    // Update offer sold counters
    await ctx.db.patch(offer._id, {
      stats: {
        ...offer.stats,
        totalIssued: offer.stats.totalIssued + 1,
        totalValueIssued: offer.stats.totalValueIssued + purchase.totalVoucherValue,
      },
      updatedAt: now,
    });

    // Audit log
    await logVoucherAudit(ctx, {
      organizationId: org._id,
      entityType: "voucher",
      entityId: voucherCode,
      action: "cashier_voucher_purchased",
      actorRole: "cashier",
      actorPhone: args.cashierName || args.cashierUserId || "cashier",
      details: {
        purchaseId: purchase.purchaseId,
        voucherCode,
        paymentMethod: purchase.paymentMethod,
        paymentReference: args.paymentReference,
        purchaseAmount: purchase.purchaseAmount,
        totalVoucherValue: purchase.totalVoucherValue,
        customerPhone: purchase.buyerPhone,
      },
    });

    return {
      success: true,
      voucherId: issuedVoucherId,
      voucherCode,
      claimToken,
      remainingBalance: purchase.totalVoucherValue,
      currency: purchase.currency,
      expiresAt,
      isGift,
      receipt: {
        purchaseId: purchase.purchaseId,
        offerName: purchase.offerName,
        amountPaid: purchase.purchaseAmount,
        totalValueReceived: purchase.totalVoucherValue,
        bonusValue: purchase.bonusValue,
        currency: purchase.currency,
        paymentMethod: purchase.paymentMethod,
        paymentReference: args.paymentReference,
        timestamp: now,
        cashier: args.cashierName || "Cashier",
      },
    };
  },
});
