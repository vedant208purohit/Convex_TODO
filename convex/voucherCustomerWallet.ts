import { v } from "convex/values";
import { query } from "./_generated/server";

/**
 * Customer Wallet, Voucher List, Details and History
 */

export function getCustomerPhoneCandidates(rawPhone: string): string[] {
  const phone = rawPhone.trim();
  const cleanDigits = phone.replace(/[\s\-\(\)\/\+]/g, "");
  const candidates = new Set<string>([phone]);
  if (cleanDigits) {
    candidates.add(cleanDigits);
    if (cleanDigits.length === 10) {
      candidates.add(`91${cleanDigits}`);
      candidates.add(`+91${cleanDigits}`);
      candidates.add(`+91 ${cleanDigits.slice(0, 5)} ${cleanDigits.slice(5)}`);
    } else if (cleanDigits.length === 12 && cleanDigits.startsWith("91")) {
      const ten = cleanDigits.slice(2);
      candidates.add(ten);
      candidates.add(`+${cleanDigits}`);
      candidates.add(`+91 ${ten.slice(0, 5)} ${ten.slice(5)}`);
    }
  }
  return Array.from(candidates).filter(Boolean);
}

export const getMyVoucherWallet = query({
  args: {
    organizationId: v.id("organizations"),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const phoneCandidates = getCustomerPhoneCandidates(args.customerPhone);

    // 1. Fetch all vouchers currently owned by this customer across phone variants
    const ownedVouchersMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", args.organizationId).eq("currentOwnerPhone", p)
        )
        .collect();
      for (const v of list) {
        ownedVouchersMap.set(v._id, v);
      }
    }
    const ownedVouchers = Array.from(ownedVouchersMap.values());

    // 2. Compute aggregate metrics
    let totalAvailableBalance = 0;
    let activeCount = 0;
    let expiringSoonCount = 0;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    for (const v of ownedVouchers) {
      const isExpired = v.expiresAt && v.expiresAt < now;
      const isActive =
        !v.isBlocked &&
        !isExpired &&
        v.remainingBalance > 0 &&
        (v.status === "active" || v.status === "unused" || v.status === "partially_redeemed");

      if (isActive) {
        totalAvailableBalance += v.remainingBalance;
        activeCount++;

        if (v.expiresAt && v.expiresAt - now <= sevenDaysMs) {
          expiringSoonCount++;
        }
      }
    }

    return {
      totalAvailableBalance,
      activeCount,
      expiringSoonCount,
      totalVouchersCount: ownedVouchers.length,
      currency: ownedVouchers[0]?.currency || "INR",
    };
  },
});

export const getMyVouchers = query({
  args: {
    organizationId: v.id("organizations"),
    customerPhone: v.string(),
    filter: v.optional(v.union(v.literal("active"), v.literal("used"), v.literal("expired"), v.literal("all"))),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const phoneCandidates = getCustomerPhoneCandidates(args.customerPhone);
    const filter = args.filter || "active";

    // Fetch vouchers where customer is current owner across phone variants
    const ownedMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", args.organizationId).eq("currentOwnerPhone", p)
        )
        .collect();
      for (const v of list) {
        ownedMap.set(v._id, v);
      }
    }

    // Also fetch vouchers purchased as gifts by this customer
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_buyer_phone", (q) =>
          q.eq("organizationId", args.organizationId).eq("buyerPhone", p)
        )
        .collect();
      for (const v of list) {
        if (!ownedMap.has(v._id)) {
          ownedMap.set(v._id, v);
        }
      }
    }
    const owned = Array.from(ownedMap.values());

    // Batch-resolve offer metadata (artwork & redemption config) once per distinct offerDocId
    const offerMap = new Map<string, any>();
    for (const v of owned) {
      const key = String(v.offerDocId);
      if (!offerMap.has(key)) {
        const offer = await ctx.db.get(v.offerDocId);
        offerMap.set(key, offer || null);
      }
    }

    const orgDoc = await ctx.db.get(args.organizationId);
    const orgTimeZone = (orgDoc as any)?.timeZone || (orgDoc as any)?.timezone || "Asia/Kolkata";
    const result = owned.map((v) => {
      const offer = offerMap.get(String(v.offerDocId));
      const validFrom = offer?.validityConfig?.offerStartDate ?? null;
      const isScheduled = Boolean(validFrom && now < validFrom);
      const isExpired = v.expiresAt ? v.expiresAt < now : false;
      let displayStatus: string = v.status;
      if (isExpired && v.status !== "fully_redeemed") {
        displayStatus = "expired";
      } else if (isScheduled && v.status === "active") {
        displayStatus = "scheduled";
      }
      const isSentGift = Boolean(v.isGift && phoneCandidates.includes(v.buyerPhone) && !phoneCandidates.includes(v.currentOwnerPhone || ""));

      return {
        _id: v._id,
        voucherCode: v.voucherCode,
        offerName: v.offerName,
        offerId: v.offerId,
        voucherImageUrl: offer?.voucherImageUrl,
        voucherImageAssetId: offer?.voucherImageAssetId,
        visualTheme: offer?.visualTheme,
        artworkPresetId: offer?.artworkPresetId,
        offerDescription: offer?.customerDescription || offer?.internalDescription,
        validFrom,
        isScheduled,
        timezone: orgTimeZone,
        applicableSalesChannels:
          v.applicableSalesChannels ?? offer?.redemptionConfig?.applicableSalesChannels,
        applicableBranches:
          v.applicableBranches ?? offer?.redemptionConfig?.applicableBranches,
        entireStoreEligible: offer?.redemptionConfig?.entireStoreEligible,
        partialRedemption: offer?.redemptionConfig?.partialRedemption,
        minimumOrderValue: offer?.redemptionConfig?.minimumOrderValue,
        maximumRedemptionAmountPerOrder:
          offer?.redemptionConfig?.maximumRedemptionAmountPerOrder,
        originalValue: v.originalValue,
        baseValue: v.baseValue,
        bonusValue: v.bonusValue,
        redeemedValue: v.redeemedValue,
        remainingBalance: v.remainingBalance,
        currency: v.currency,
        status: displayStatus,
        isBlocked: v.isBlocked,
        expiresAt: v.expiresAt,
        issuedAt: v.issuedAt,
        isGift: v.isGift,
        isSentGift,
        recipientName: v.recipientName,
        recipientPhone: v.recipientPhone,
        claimStatus: v.claimStatus,
        claimToken: v.claimToken,
        giftMessage: v.giftMessage,
        currentOwnerPhone: v.currentOwnerPhone,
      };
    });

    if (filter === "active") {
      return result.filter(
        (v) =>
          !v.isBlocked &&
          v.status !== "expired" &&
          v.status !== "fully_redeemed" &&
          v.remainingBalance > 0
      );
    } else if (filter === "used") {
      return result.filter((v) => v.status === "fully_redeemed" || v.remainingBalance === 0);
    } else if (filter === "expired") {
      return result.filter((v) => v.status === "expired");
    }

    return result;
  },
});

export const getMyVoucherDetails = query({
  args: {
    organizationId: v.id("organizations"),
    voucherCode: v.string(),
  },
  handler: async (ctx, args) => {
    const voucher = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", args.organizationId).eq("voucherCode", args.voucherCode.trim())
      )
      .first();

    if (!voucher) return null;

    // Fetch redemptions for this voucher
    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_voucher_doc_id", (q) => q.eq("voucherDocId", voucher._id))
      .collect();

    // Fetch offer terms
    const offer = await ctx.db.get(voucher.offerDocId);

    return {
      ...voucher,
      offerDetails: offer
        ? {
            title: offer.customerDisplayName || offer.internalName,
            description: offer.customerDescription || offer.internalDescription,
            applicableBranches: offer.redemptionConfig.applicableBranches,
            applicableSalesChannels: offer.redemptionConfig.applicableSalesChannels,
            voucherImageUrl: offer.voucherImageUrl,
          }
        : null,
      redemptions: redemptions.map((r) => ({
        redemptionId: r.redemptionId,
        redeemedAmount: r.redeemedAmount,
        redeemedAt: r.redeemedAt,
        orderId: r.orderId,
        channel: r.channel,
        redeemerName: r.redeemedByName,
      })),
    };
  },
});

export const getMyVoucherTransactions = query({
  args: {
    organizationId: v.id("organizations"),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const phoneCandidates = getCustomerPhoneCandidates(args.customerPhone);

    // Purchases made by customer
    const purchasesMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("voucherPurchases")
        .withIndex("by_org_and_buyer_phone", (q) =>
          q.eq("organizationId", args.organizationId).eq("buyerPhone", p)
        )
        .collect();
      for (const pur of list) {
        purchasesMap.set(pur._id, pur);
      }
    }
    const purchases = Array.from(purchasesMap.values());

    // Vouchers owned by customer
    const vouchersMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", args.organizationId).eq("currentOwnerPhone", p)
        )
        .collect();
      for (const v of list) {
        vouchersMap.set(v._id, v);
      }
    }
    const vouchers = Array.from(vouchersMap.values());

    // Collect redemptions on owned vouchers
    const voucherDocIds = new Set(vouchers.map((v) => v._id));
    const allRedemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .collect();

    const customerRedemptions = allRedemptions.filter((r) => voucherDocIds.has(r.voucherDocId));

    // Combine transactions chronologically
    const transactions: Array<{
      id: string;
      type: "purchase" | "gift_sent" | "gift_received" | "redemption";
      title: string;
      amount: number;
      currency: string;
      timestamp: number;
      voucherCode?: string;
      reference?: string;
      balanceAfter?: number;
    }> = [];

    // 1. Purchases
    for (const p of purchases) {
      if (p.paymentStatus === "successful") {
        if (p.isGift) {
          transactions.push({
            id: p.purchaseId,
            type: "gift_sent",
            title: `Gifted voucher to ${p.recipientName || p.recipientPhone || "Recipient"}`,
            amount: p.totalVoucherValue,
            currency: p.currency,
            timestamp: p.purchasedAt,
            reference: p.purchaseId,
          });
        } else {
          transactions.push({
            id: p.purchaseId,
            type: "purchase",
            title: `Purchased ${p.offerName}`,
            amount: p.totalVoucherValue,
            currency: p.currency,
            timestamp: p.purchasedAt,
            reference: p.purchaseId,
          });
        }
      }
    }

    // 2. Claimed gifts (received)
    for (const v of vouchers) {
      if (
        v.isGift &&
        v.claimStatus === "claimed" &&
        phoneCandidates.includes(v.currentOwnerPhone) &&
        !phoneCandidates.includes(v.buyerPhone)
      ) {
        transactions.push({
          id: `CLM-${v._id}`,
          type: "gift_received",
          title: `Gift received from ${v.buyerName}`,
          amount: v.originalValue,
          currency: v.currency,
          timestamp: v.claimedAt || v.issuedAt,
          voucherCode: v.voucherCode,
        });
      }
    }

    // 3. Redemptions
    for (const r of customerRedemptions) {
      transactions.push({
        id: r.redemptionId,
        type: "redemption",
        title: `Redeemed at order #${r.orderId || "POS"}`,
        amount: -r.redeemedAmount,
        currency: r.currency || "INR",
        timestamp: r.redeemedAt,
        voucherCode: r.voucherCode,
        balanceAfter: r.remainingBalance,
      });
    }

    // Sort descending by timestamp
    transactions.sort((a, b) => b.timestamp - a.timestamp);

    return transactions;
  },
});
