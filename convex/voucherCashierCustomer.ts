import { v } from "convex/values";
import { query } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";
import { getCustomerPhoneCandidates } from "./voucherCustomerWallet";

/**
 * Cashier Customer Identification & Voucher Summary Backend
 * Organization-scoped lookup by customer phone number.
 */

export const getCashierCustomerVoucherSummary = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    customerPhone: v.string(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = args.customerPhone.trim();
    const phoneCandidates = getCustomerPhoneCandidates(cleanPhone);

    // 1. Look up customer profile in the organization across phone variants
    let customer = null;
    for (const candidate of phoneCandidates) {
      customer = await ctx.db
        .query("customers")
        .withIndex("by_phone", (q) => q.eq("phone", candidate))
        .first();
      if (customer) break;
    }

    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    // 2. Fetch all vouchers currently owned by this customer in this org across phone variants
    const ownedMap = new Map<string, any>();
    for (const candidate of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", org._id).eq("currentOwnerPhone", candidate)
        )
        .collect();
      for (const item of list) {
        ownedMap.set(item._id, item);
      }
    }
    const ownedVouchers = Array.from(ownedMap.values());

    // 3. Fetch active reservations on these vouchers to compute true available balance
    const voucherDocIds = new Set(ownedVouchers.map((v) => v._id));
    const allActiveReservations = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const activeReservations = allActiveReservations.filter(
      (r) =>
        voucherDocIds.has(r.voucherDocId) &&
        r.status === "active" &&
        r.expiresAt > now
    );

    const reservedAmountByVoucher = new Map<string, number>();
    for (const res of activeReservations) {
      const current = reservedAmountByVoucher.get(res.voucherDocId) || 0;
      reservedAmountByVoucher.set(res.voucherDocId, current + res.reservedAmount);
    }

    // 4. Compute metrics
    let totalOriginalValue = 0;
    let totalRemainingBalance = 0;
    let totalAvailableBalance = 0; // remainingBalance - active reservedAmount
    let activeVouchersCount = 0;
    let expiringSoonCount = 0;

    for (const v of ownedVouchers) {
      const isExpired = v.expiresAt && v.expiresAt < now;
      const isActive =
        !v.isBlocked &&
        !isExpired &&
        v.remainingBalance > 0 &&
        (v.status === "active" || v.status === "unused" || v.status === "partially_redeemed");

      if (isActive) {
        const reserved = reservedAmountByVoucher.get(v._id) || 0;
        const available = Math.max(0, v.remainingBalance - reserved);

        totalOriginalValue += v.originalValue;
        totalRemainingBalance += v.remainingBalance;
        totalAvailableBalance += available;
        activeVouchersCount++;

        if (v.expiresAt && v.expiresAt - now <= sevenDaysMs) {
          expiringSoonCount++;
        }
      }
    }

    return {
      organizationId: org._id,
      customer: customer
        ? {
            customerId: customer._id,
            firstName: customer.firstName,
            lastName: customer.lastName,
            name: `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "Valued Patron",
            phone: customer.phone,
            email: customer.email,
          }
        : {
            customerId: null,
            firstName: "",
            lastName: "",
            name: "Guest Patron",
            phone: cleanPhone,
            email: null,
          },
      totalOriginalValue,
      totalRemainingBalance,
      totalAvailableBalance,
      activeVouchersCount,
      expiringSoonCount,
      totalOwnedVouchersCount: ownedVouchers.length,
      currency: ownedVouchers[0]?.currency || org.defaultCurrency || "INR",
      currencySymbol: org.defaultCurrencySymbol || "₹",
    };
  },
});

export const listCashierCustomerVouchers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    customerPhone: v.string(),
    filter: v.optional(
      v.union(
        v.literal("active"),
        v.literal("redeemed"),
        v.literal("expired"),
        v.literal("blocked"),
        v.literal("all")
      )
    ),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = args.customerPhone.trim();
    const phoneCandidates = getCustomerPhoneCandidates(cleanPhone);
    const now = Date.now();
    const filter = args.filter || "active";

    // Fetch owned vouchers in organization across phone variants
    const voucherMap = new Map<string, any>();
    for (const candidate of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", org._id).eq("currentOwnerPhone", candidate)
        )
        .collect();
      for (const item of list) {
        voucherMap.set(item._id, item);
      }
    }
    const vouchers = Array.from(voucherMap.values());

    // Fetch active reservations
    const allActiveReservations = await ctx.db
      .query("voucherRedemptionReservations")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const activeReservationsMap = new Map<string, number>();
    for (const r of allActiveReservations) {
      if (r.status === "active" && r.expiresAt > now) {
        const cur = activeReservationsMap.get(r.voucherDocId) || 0;
        activeReservationsMap.set(r.voucherDocId, cur + r.reservedAmount);
      }
    }

    const items = vouchers.map((v) => {
      const isExpired = v.expiresAt ? v.expiresAt < now : false;
      const reservedAmount = activeReservationsMap.get(v._id) || 0;
      const availableBalance = Math.max(0, v.remainingBalance - reservedAmount);

      let effectiveStatus = v.status;
      if (v.isBlocked) effectiveStatus = "blocked";
      else if (isExpired && v.status !== "fully_redeemed") effectiveStatus = "expired";

      return {
        _id: v._id,
        voucherCode: v.voucherCode,
        offerName: v.offerName,
        offerId: v.offerId,
        originalValue: v.originalValue,
        baseValue: v.baseValue,
        bonusValue: v.bonusValue,
        redeemedValue: v.redeemedValue,
        remainingBalance: v.remainingBalance,
        reservedAmount,
        availableBalance,
        currency: v.currency,
        status: effectiveStatus,
        isBlocked: v.isBlocked,
        blockedReason: v.blockedReason,
        expiresAt: v.expiresAt,
        issuedAt: v.issuedAt,
        isGift: v.isGift,
        recipientName: v.recipientName,
        recipientPhone: v.recipientPhone,
        claimStatus: v.claimStatus,
        currentOwnerName: v.currentOwnerName,
        currentOwnerPhone: v.currentOwnerPhone,
        applicableBranches: v.applicableBranches,
        applicableSalesChannels: v.applicableSalesChannels,
      };
    });

    // Sort newest issued vouchers first
    items.sort((a, b) => (b.issuedAt || 0) - (a.issuedAt || 0));

    if (filter === "active") {
      return items.filter(
        (v) =>
          !v.isBlocked &&
          v.status !== "expired" &&
          v.status !== "fully_redeemed" &&
          (v.status === "active" ||
            v.status === "unused" ||
            v.status === "partially_redeemed") &&
          v.availableBalance > 0
      );
    } else if (filter === "redeemed") {
      return items.filter((v) => v.status === "fully_redeemed" || v.remainingBalance === 0);
    } else if (filter === "expired") {
      return items.filter((v) => v.status === "expired");
    } else if (filter === "blocked") {
      return items.filter((v) => v.isBlocked || v.status === "blocked");
    }

    return items;
  },
});
