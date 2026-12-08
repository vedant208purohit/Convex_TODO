import { v } from "convex/values";
import { query } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";
import { getCustomerPhoneCandidates } from "./voucherCustomerWallet";

/**
 * Cashier Customer Voucher History & Individual Voucher Details
 * Unified omnichannel ledger (Cashier POS, QR Ordering, Customer Website)
 */

export const getCashierCustomerVoucherHistory = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    customerPhone: v.string(),
    filter: v.optional(
      v.union(
        v.literal("all"),
        v.literal("purchase"),
        v.literal("redemption"),
        v.literal("gift_sent"),
        v.literal("gift_received")
      )
    ),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = args.customerPhone.trim();
    const phoneCandidates = getCustomerPhoneCandidates(cleanPhone);
    const phoneSet = new Set(phoneCandidates);
    const filter = args.filter || "all";

    // 1. Fetch purchases made by this customer across phone variants
    const purchaseMap = new Map<string, any>();
    for (const candidate of phoneCandidates) {
      const list = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_buyer_phone", (q) =>
          q.eq("organizationId", org._id).eq("buyerPhone", candidate)
        )
        .collect();
      for (const p of list) {
        purchaseMap.set(p._id, p);
      }
    }
    const purchases = Array.from(purchaseMap.values());

    // 2. Fetch vouchers owned by this customer across phone variants
    const voucherMap = new Map<string, any>();
    for (const candidate of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", org._id).eq("currentOwnerPhone", candidate)
        )
        .collect();
      for (const vItem of list) {
        voucherMap.set(vItem._id, vItem);
      }
    }
    const vouchers = Array.from(voucherMap.values());

    // 3. Fetch redemptions on vouchers owned by customer
    const voucherDocIds = new Set(vouchers.map((v) => v._id));
    const allOrgRedemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const customerRedemptions = allOrgRedemptions.filter(
      (r) =>
        voucherDocIds.has(r.voucherDocId) ||
        (r.redeemedByPhone ? phoneSet.has(r.redeemedByPhone) : false)
    );

    // Combine transactions chronologically
    const transactions: Array<{
      id: string;
      transactionType: "purchase" | "redemption" | "gift_sent" | "gift_received";
      title: string;
      voucherCode?: string;
      voucherName: string;
      amount: number;
      currency: string;
      timestamp: number;
      orderId?: string;
      purchaseId?: string;
      paymentReference?: string;
      channel: string;
      status: string;
      previousBalance?: number;
      balanceAfter?: number;
    }> = [];

    // Process Purchases
    for (const p of purchases) {
      if (p.paymentStatus === "successful") {
        if (p.isGift) {
          transactions.push({
            id: p.purchaseId,
            transactionType: "gift_sent",
            title: `Gifted to ${p.recipientName || p.recipientPhone || "Recipient"}`,
            voucherName: p.offerName,
            voucherCode: p.voucherCode,
            amount: p.totalVoucherValue,
            currency: p.currency,
            timestamp: p.purchasedAt,
            purchaseId: p.purchaseId,
            paymentReference: p.paymentReference,
            channel: p.paymentMethod || "POS",
            status: "Completed",
          });
        } else {
          transactions.push({
            id: p.purchaseId,
            transactionType: "purchase",
            title: `Purchased ${p.offerName}`,
            voucherName: p.offerName,
            voucherCode: p.voucherCode,
            amount: p.totalVoucherValue,
            currency: p.currency,
            timestamp: p.purchasedAt,
            purchaseId: p.purchaseId,
            paymentReference: p.paymentReference,
            channel: p.paymentMethod || "POS",
            status: "Completed",
          });
        }
      }
    }

    // Process Claimed Gifts Received
    for (const v of vouchers) {
      if (v.isGift && v.claimStatus === "claimed" && v.currentOwnerPhone === cleanPhone && v.buyerPhone !== cleanPhone) {
        transactions.push({
          id: `CLM-${v._id}`,
          transactionType: "gift_received",
          title: `Gift received from ${v.buyerName}`,
          voucherName: v.offerName,
          voucherCode: v.voucherCode,
          amount: v.originalValue,
          currency: v.currency,
          timestamp: v.claimedAt || v.issuedAt,
          channel: v.deliveryChannel || "POS",
          status: "Claimed",
          balanceAfter: v.remainingBalance,
        });
      }
    }

    // Process Redemptions
    for (const r of customerRedemptions) {
      transactions.push({
        id: r.redemptionId,
        transactionType: "redemption",
        title: `Redeemed at order #${r.orderId || "POS"}`,
        voucherName: r.offerName,
        voucherCode: r.voucherCode,
        amount: -r.redeemedAmount,
        currency: r.currency || "INR",
        timestamp: r.redeemedAt,
        orderId: r.orderId,
        channel: r.channel || "POS",
        status: r.status,
        previousBalance: r.previousBalance,
        balanceAfter: r.remainingBalance,
      });
    }

    // Sort descending by timestamp
    transactions.sort((a, b) => b.timestamp - a.timestamp);

    if (filter === "all") return transactions;
    return transactions.filter((t) => t.transactionType === filter);
  },
});

export const getCashierCustomerVoucherDetails = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = args.voucherCode.trim().toUpperCase();

    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", cleanCode))
      .first();

    if (!voucher || voucher.organizationId !== org._id) {
      return null;
    }

    // Fetch redemptions on this voucher
    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_voucher_doc_id", (q) => q.eq("voucherDocId", voucher._id))
      .collect();

    // Fetch original purchase
    let purchase = null;
    if (voucher.purchaseDocId) {
      purchase = await ctx.db.get(voucher.purchaseDocId);
    }

    return {
      _id: voucher._id,
      voucherCode: voucher.voucherCode,
      offerName: voucher.offerName,
      originalValue: voucher.originalValue,
      baseValue: voucher.baseValue,
      bonusValue: voucher.bonusValue,
      redeemedValue: voucher.redeemedValue,
      remainingBalance: voucher.remainingBalance,
      currency: voucher.currency,
      status: voucher.status,
      isBlocked: voucher.isBlocked,
      blockedReason: voucher.blockedReason,
      expiresAt: voucher.expiresAt,
      issuedAt: voucher.issuedAt,
      buyerName: voucher.buyerName,
      buyerPhone: voucher.buyerPhone,
      isGift: voucher.isGift,
      recipientName: voucher.recipientName,
      recipientPhone: voucher.recipientPhone,
      giftMessage: voucher.giftMessage,
      currentOwnerName: voucher.currentOwnerName,
      currentOwnerPhone: voucher.currentOwnerPhone,
      claimStatus: voucher.claimStatus,
      claimedAt: voucher.claimedAt,
      purchaseDetails: purchase
        ? {
            purchaseId: purchase.purchaseId,
            purchaseAmount: purchase.purchaseAmount,
            paymentMethod: purchase.paymentMethod,
            paymentStatus: purchase.paymentStatus,
            paymentReference: purchase.paymentReference,
            purchasedAt: purchase.purchasedAt,
          }
        : null,
      redemptions: redemptions.map((r) => ({
        redemptionId: r.redemptionId,
        orderId: r.orderId,
        redeemedAmount: r.redeemedAmount,
        previousBalance: r.previousBalance,
        remainingBalance: r.remainingBalance,
        channel: r.channel,
        redeemedByName: r.redeemedByName,
        redeemedAt: r.redeemedAt,
      })),
    };
  },
});
