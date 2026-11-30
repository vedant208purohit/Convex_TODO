import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./organizationUsers";

/**
 * Test & Integration Seeder: Inserts validated, financially consistent voucher transaction
 * records (purchases, issued vouchers, and redemptions) for an offer.
 * Used for automated verification of monitoring, analytics, customer aggregation, and CSV exports.
 */
export const seedTestVoucherActivity = mutation({
  args: {
    offerId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);

    const offer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org_and_offer_id", (q) =>
        q.eq("organizationId", org._id).eq("offerId", args.offerId)
      )
      .first();

    if (!offer) {
      throw new Error(`Offer '${args.offerId}' not found.`);
    }

    const now = Date.now();
    const currency = offer.currency;
    const baseVal = offer.baseVoucherValue;
    const bonusVal = offer.bonusValue;
    const totalVal = offer.totalVoucherValue;
    const purchaseAmt = offer.purchasePrice;

    // 1. Purchase 1: Self-purchase, partially redeemed
    const purId1 = `PUR-${now}-1001`;
    const vCode1 = `VCHR-${now}-1001`;
    const purDocId1 = await ctx.db.insert("voucherPurchases", {
      organizationId: org._id,
      purchaseId: purId1,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      buyerName: "Rahul Sharma",
      buyerPhone: "+919876543210",
      buyerEmail: "rahul@example.com",
      purchaseAmount: purchaseAmt,
      baseVoucherValue: baseVal,
      bonusValue: bonusVal,
      totalVoucherValue: totalVal,
      currency,
      paymentMethod: "upi",
      paymentStatus: "successful",
      paymentReference: "UPI-RZP-12345",
      voucherCode: vCode1,
      isGift: false,
      purchasedAt: now - 5 * 86400000,
      createdAt: now - 5 * 86400000,
      updatedAt: now - 5 * 86400000,
    });

    const redeemedAmt1 = Math.round(totalVal * 0.4); // 40% redeemed
    const remBal1 = totalVal - redeemedAmt1;

    const vDocId1 = await ctx.db.insert("issuedVouchers", {
      organizationId: org._id,
      voucherCode: vCode1,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      purchaseId: purId1,
      purchaseDocId: purDocId1,
      originalValue: totalVal,
      baseValue: baseVal,
      bonusValue: bonusVal,
      redeemedValue: redeemedAmt1,
      remainingBalance: remBal1,
      currency,
      status: "partially_redeemed",
      isBlocked: false,
      expiresAt: now + 30 * 86400000,
      buyerName: "Rahul Sharma",
      buyerPhone: "+919876543210",
      buyerEmail: "rahul@example.com",
      isGift: false,
      currentOwnerName: "Rahul Sharma",
      currentOwnerPhone: "+919876543210",
      redemptionCount: 1,
      lastRedeemedAt: now - 2 * 86400000,
      lastRedeemerName: "Rahul Sharma",
      applicableBranches: ["main-bistro", "rooftop"],
      applicableSalesChannels: ["DineIn", "TakeAway"],
      issuedAt: now - 5 * 86400000,
      createdAt: now - 5 * 86400000,
      updatedAt: now - 2 * 86400000,
    });

    await ctx.db.insert("voucherRedemptions", {
      organizationId: org._id,
      redemptionId: `RDM-${now}-1001`,
      voucherCode: vCode1,
      voucherDocId: vDocId1,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      orderId: "ORD-998811",
      redeemedAmount: redeemedAmt1,
      previousBalance: totalVal,
      remainingBalance: remBal1,
      currency,
      originalBuyerName: "Rahul Sharma",
      originalBuyerPhone: "+919876543210",
      currentOwnerName: "Rahul Sharma",
      currentOwnerPhone: "+919876543210",
      redeemedByName: "Rahul Sharma",
      redeemedByPhone: "+919876543210",
      branch: "main-bistro",
      channel: "DineIn",
      status: "completed",
      redeemedAt: now - 2 * 86400000,
      createdAt: now - 2 * 86400000,
    });

    // 2. Purchase 2: Gifted voucher (Buyer: Priya -> Recipient: Sneha, fully redeemed by Sneha)
    const purId2 = `PUR-${now}-2002`;
    const vCode2 = `VCHR-${now}-2002`;
    const purDocId2 = await ctx.db.insert("voucherPurchases", {
      organizationId: org._id,
      purchaseId: purId2,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      buyerName: "Priya Patel",
      buyerPhone: "+919811223344",
      buyerEmail: "priya@example.com",
      purchaseAmount: purchaseAmt,
      baseVoucherValue: baseVal,
      bonusValue: bonusVal,
      totalVoucherValue: totalVal,
      currency,
      paymentMethod: "card",
      paymentStatus: "successful",
      paymentReference: "CARD-AUTH-8822",
      voucherCode: vCode2,
      isGift: true,
      purchasedAt: now - 10 * 86400000,
      createdAt: now - 10 * 86400000,
      updatedAt: now - 10 * 86400000,
    });

    const vDocId2 = await ctx.db.insert("issuedVouchers", {
      organizationId: org._id,
      voucherCode: vCode2,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      purchaseId: purId2,
      purchaseDocId: purDocId2,
      originalValue: totalVal,
      baseValue: baseVal,
      bonusValue: bonusVal,
      redeemedValue: totalVal, // 100% redeemed
      remainingBalance: 0,
      currency,
      status: "fully_redeemed",
      isBlocked: false,
      expiresAt: now + 60 * 86400000,
      buyerName: "Priya Patel",
      buyerPhone: "+919811223344",
      buyerEmail: "priya@example.com",
      isGift: true,
      giftedByName: "Priya Patel",
      recipientName: "Sneha Roy",
      recipientPhone: "+919822334455",
      recipientEmail: "sneha@example.com",
      giftMessage: "Happy Birthday Sneha!",
      giftDeliveryStatus: "delivered",
      claimStatus: "claimed",
      claimedAt: now - 8 * 86400000,
      claimedByName: "Sneha Roy",
      claimedByPhone: "+919822334455",
      currentOwnerName: "Sneha Roy",
      currentOwnerPhone: "+919822334455",
      redemptionCount: 1,
      lastRedeemedAt: now - 1 * 86400000,
      lastRedeemerName: "Sneha Roy",
      applicableBranches: ["main-bistro"],
      applicableSalesChannels: ["DineIn"],
      issuedAt: now - 10 * 86400000,
      createdAt: now - 10 * 86400000,
      updatedAt: now - 1 * 86400000,
    });

    await ctx.db.insert("voucherRedemptions", {
      organizationId: org._id,
      redemptionId: `RDM-${now}-2002`,
      voucherCode: vCode2,
      voucherDocId: vDocId2,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      orderId: "ORD-998822",
      redeemedAmount: totalVal,
      previousBalance: totalVal,
      remainingBalance: 0,
      currency,
      originalBuyerName: "Priya Patel",
      originalBuyerPhone: "+919811223344",
      currentOwnerName: "Sneha Roy",
      currentOwnerPhone: "+919822334455",
      redeemedByName: "Sneha Roy",
      redeemedByPhone: "+919822334455",
      branch: "main-bistro",
      channel: "DineIn",
      status: "completed",
      redeemedAt: now - 1 * 86400000,
      createdAt: now - 1 * 86400000,
    });

    // 3. Purchase 3: Expired voucher
    const purId3 = `PUR-${now}-3003`;
    const vCode3 = `VCHR-${now}-3003`;
    await ctx.db.insert("voucherPurchases", {
      organizationId: org._id,
      purchaseId: purId3,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      buyerName: "Amit Verma",
      buyerPhone: "+919700112233",
      buyerEmail: "amit@example.com",
      purchaseAmount: purchaseAmt,
      baseVoucherValue: baseVal,
      bonusValue: bonusVal,
      totalVoucherValue: totalVal,
      currency,
      paymentMethod: "upi",
      paymentStatus: "successful",
      paymentReference: "UPI-RZP-99001",
      voucherCode: vCode3,
      isGift: false,
      purchasedAt: now - 40 * 86400000,
      createdAt: now - 40 * 86400000,
      updatedAt: now - 40 * 86400000,
    });

    await ctx.db.insert("issuedVouchers", {
      organizationId: org._id,
      voucherCode: vCode3,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      purchaseId: purId3,
      originalValue: totalVal,
      baseValue: baseVal,
      bonusValue: bonusVal,
      redeemedValue: 0,
      remainingBalance: totalVal,
      currency,
      status: "expired",
      isBlocked: false,
      expiresAt: now - 5 * 86400000, // expired 5 days ago
      buyerName: "Amit Verma",
      buyerPhone: "+919700112233",
      buyerEmail: "amit@example.com",
      isGift: false,
      currentOwnerName: "Amit Verma",
      currentOwnerPhone: "+919700112233",
      redemptionCount: 0,
      applicableBranches: ["main-bistro"],
      applicableSalesChannels: ["DineIn"],
      issuedAt: now - 40 * 86400000,
      createdAt: now - 40 * 86400000,
      updatedAt: now - 5 * 86400000,
    });

    // 4. Purchase 4: Pending / Failed purchase (must NOT count as revenue)
    await ctx.db.insert("voucherPurchases", {
      organizationId: org._id,
      purchaseId: `PUR-${now}-4004`,
      offerId: offer.offerId,
      offerDocId: offer._id,
      offerVersion: offer.currentPublishedVersion || 1,
      offerName: offer.internalName,
      buyerName: "Failed Diner",
      buyerPhone: "+919999888877",
      purchaseAmount: purchaseAmt,
      baseVoucherValue: baseVal,
      bonusValue: bonusVal,
      totalVoucherValue: totalVal,
      currency,
      paymentMethod: "card",
      paymentStatus: "failed", // Failed transaction
      isGift: false,
      purchasedAt: now - 1 * 86400000,
      createdAt: now - 1 * 86400000,
      updatedAt: now - 1 * 86400000,
    });

    return {
      success: true,
      seededVoucherCodes: [vCode1, vCode2, vCode3],
    };
  },
});
