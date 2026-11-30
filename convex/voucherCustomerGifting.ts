import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { logVoucherAudit } from "./voucherAudit";

/**
 * Hash utility for 6-digit OTP using Web Crypto API (SHA-256)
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
 * 1. Public query for claim page - returns safe non-sensitive claim details
 */
export const getVoucherClaimDetails = query({
  args: {
    claimToken: v.string(),
  },
  handler: async (ctx, args) => {
    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_claim_token", (q) => q.eq("claimToken", args.claimToken))
      .first();

    if (!voucher) {
      return { found: false, error: "Voucher claim link is invalid or expired." };
    }

    const org = await ctx.db.get(voucher.organizationId);

    return {
      found: true,
      voucherCode: voucher.claimStatus === "claimed" ? voucher.voucherCode : undefined,
      offerName: voucher.offerName,
      totalVoucherValue: voucher.originalValue,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      expiresAt: voucher.expiresAt,
      isGift: voucher.isGift,
      giftMessage: voucher.giftMessage,
      senderName: voucher.buyerName,
      recipientName: voucher.recipientName,
      maskedRecipientPhone: voucher.recipientPhone ? maskPhone(voucher.recipientPhone) : undefined,
      claimStatus: voucher.claimStatus || "unclaimed",
      status: voucher.status,
      isBlocked: voucher.isBlocked,
      organizationName: org?.name || "Restaurant",
    };
  },
});

/**
 * 2. Send 6-digit OTP for claiming
 */
export const sendVoucherClaimOtp = mutation({
  args: {
    claimToken: v.string(),
    phone: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_claim_token", (q) => q.eq("claimToken", args.claimToken))
      .first();

    if (!voucher) {
      throw new Error("Voucher not found for this claim token.");
    }

    if (voucher.claimStatus === "claimed") {
      throw new Error("This voucher has already been claimed.");
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("This voucher is blocked and cannot be claimed.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("This voucher has expired.");
    }

    // Phone match check (normalize clean phone number)
    const cleanInputPhone = args.phone.replace(/\D/g, "");
    const cleanRecipientPhone = voucher.recipientPhone?.replace(/\D/g, "");
    const cleanBuyerPhone = voucher.buyerPhone.replace(/\D/g, "");

    // Either recipientPhone matches or if unassigned, buyer phone
    const isTarget =
      (cleanRecipientPhone && cleanInputPhone.endsWith(cleanRecipientPhone.slice(-10))) ||
      cleanInputPhone.endsWith(cleanBuyerPhone.slice(-10));

    if (!isTarget) {
      throw new Error("The entered mobile number does not match the designated recipient.");
    }

    // Cooldown check (60 seconds)
    if (voucher.otpCooldownUntil && voucher.otpCooldownUntil > now) {
      const waitSec = Math.ceil((voucher.otpCooldownUntil - now) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting another OTP.`);
    }

    // Generate random 6-digit OTP
    const rawOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const salt = voucher._id.toString();
    const otpHash = await hashOtp(rawOtp, salt);

    // Expiry: 10 minutes
    const otpExpiresAt = now + 10 * 60 * 1000;
    const otpCooldownUntil = now + 60 * 1000;

    await ctx.db.patch(voucher._id, {
      otpHash,
      otpExpiresAt,
      otpAttempts: 0,
      otpCooldownUntil,
      updatedAt: now,
    });

    // In production, integrate with SMS/WhatsApp provider
    // In dev/test/staging mode, return mock delivery status
    return {
      success: true,
      expiresInSeconds: 600,
      maskedPhone: maskPhone(args.phone),
      // For automated end-to-end testing environments:
      testOtp: process.env.NODE_ENV === "test" || !process.env.PRODUCTION ? rawOtp : undefined,
    };
  },
});

/**
 * 3. Verify OTP and claim voucher into customer wallet
 */
export const verifyVoucherClaimOtp = mutation({
  args: {
    claimToken: v.string(),
    phone: v.string(),
    otp: v.string(),
    claimedByName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_claim_token", (q) => q.eq("claimToken", args.claimToken))
      .first();

    if (!voucher) {
      throw new Error("Voucher not found.");
    }

    if (voucher.claimStatus === "claimed") {
      return {
        success: true,
        isAlreadyClaimed: true,
        voucherCode: voucher.voucherCode,
        remainingBalance: voucher.remainingBalance,
      };
    }

    if (!voucher.otpHash || !voucher.otpExpiresAt) {
      throw new Error("No active OTP request found. Please request an OTP first.");
    }

    if (voucher.otpExpiresAt < now) {
      throw new Error("OTP has expired. Please request a new OTP.");
    }

    // Rate-limit attempt brute force protection (max 5 attempts)
    const attempts = (voucher.otpAttempts || 0) + 1;
    if (attempts > 5) {
      // Invalidate OTP
      await ctx.db.patch(voucher._id, {
        otpHash: undefined,
        otpExpiresAt: undefined,
        updatedAt: now,
      });
      throw new Error("Too many incorrect attempts. Please request a new OTP.");
    }

    const salt = voucher._id.toString();
    const candidateHash = await hashOtp(args.otp.trim(), salt);

    if (candidateHash !== voucher.otpHash) {
      await ctx.db.patch(voucher._id, {
        otpAttempts: attempts,
        updatedAt: now,
      });
      const remainingAttempts = 5 - attempts;
      throw new Error(
        `Invalid OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining.`
      );
    }

    // OTP is valid! Link customer profile if exists
    const customer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", args.phone.trim()))
      .first();

    const claimerName = args.claimedByName || voucher.recipientName || voucher.buyerName;

    // Atomically transfer ownership
    await ctx.db.patch(voucher._id, {
      claimStatus: "claimed",
      claimedAt: now,
      claimedByCustomerId: customer?._id,
      claimedByName: claimerName,
      claimedByPhone: args.phone.trim(),

      currentOwnerCustomerId: customer?._id,
      currentOwnerName: claimerName,
      currentOwnerPhone: args.phone.trim(),

      otpHash: undefined,
      otpExpiresAt: undefined,
      otpAttempts: 0,
      updatedAt: now,
    });

    // Audit log
    await logVoucherAudit(ctx, {
      organizationId: voucher.organizationId,
      entityType: "voucher",
      entityId: voucher.voucherCode,
      action: "voucher_claimed",
      actorRole: "customer",
      actorPhone: args.phone.trim(),
      details: {
        claimedByPhone: args.phone.trim(),
        claimedByName: claimerName,
        voucherCode: voucher.voucherCode,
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

/**
 * 4. Claim voucher directly by entering code in "My Vouchers" wallet
 */
export const claimVoucherByCode = mutation({
  args: {
    organizationId: v.id("organizations"),
    voucherCode: v.string(),
    customerPhone: v.string(),
    customerName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const cleanCode = args.voucherCode.trim().toUpperCase();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== args.organizationId) {
      throw new Error("Invalid voucher code or not found for this restaurant.");
    }

    if (voucher.isBlocked || voucher.status === "blocked") {
      throw new Error("This voucher is blocked.");
    }

    if (voucher.status === "expired" || (voucher.expiresAt && voucher.expiresAt < now)) {
      throw new Error("This voucher has expired.");
    }

    // Check if customer already owns it
    if (voucher.currentOwnerPhone === args.customerPhone.trim()) {
      return {
        success: true,
        alreadyOwned: true,
        voucherCode: voucher.voucherCode,
        remainingBalance: voucher.remainingBalance,
      };
    }

    // If it's a gift with a designated recipient phone
    if (voucher.recipientPhone) {
      const cleanInput = args.customerPhone.replace(/\D/g, "");
      const cleanRecipient = voucher.recipientPhone.replace(/\D/g, "");
      if (!cleanInput.endsWith(cleanRecipient.slice(-10))) {
        throw new Error("This voucher was sent to a different phone number.");
      }
    }

    const customer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", args.customerPhone.trim()))
      .first();

    const claimerName = args.customerName || voucher.recipientName || "Valued Customer";

    await ctx.db.patch(voucher._id, {
      claimStatus: "claimed",
      claimedAt: now,
      claimedByCustomerId: customer?._id,
      claimedByName: claimerName,
      claimedByPhone: args.customerPhone.trim(),

      currentOwnerCustomerId: customer?._id,
      currentOwnerName: claimerName,
      currentOwnerPhone: args.customerPhone.trim(),
      updatedAt: now,
    });

    await logVoucherAudit(ctx, {
      organizationId: voucher.organizationId,
      entityType: "voucher",
      entityId: voucher.voucherCode,
      action: "voucher_claimed",
      actorRole: "customer",
      actorPhone: args.customerPhone.trim(),
      details: {
        method: "code_entry",
        claimedByPhone: args.customerPhone.trim(),
        voucherCode: voucher.voucherCode,
      },
    });

    return {
      success: true,
      voucherCode: voucher.voucherCode,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      expiresAt: voucher.expiresAt,
    };
  },
});
