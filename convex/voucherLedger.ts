import { v } from "convex/values";
import { query } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";
import { getCustomerPhoneCandidates } from "./voucherCustomerWallet";

/**
 * Omnichannel Voucher Synchronization & Customer Ledger Query
 * Aggregates all transaction types across Customer Website, Cashier POS, and QR Ordering
 */

export const getUnifiedCustomerVoucherLedger = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    customerPhone: v.string(),
    channel: v.optional(v.string()), // "all" | "POS" | "QROrdering" | "CUSTOMER_WEBSITE"
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const phoneCandidates = getCustomerPhoneCandidates(args.customerPhone);
    const filterChannel = args.channel || "all";

    // 1. Fetch vouchers owned by customer across phone variants
    const ownedMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const list = await ctx.db
        .query("issuedVouchers")
        .withIndex("by_org_and_owner_phone", (q) =>
          q.eq("organizationId", org._id).eq("currentOwnerPhone", p)
        )
        .collect();
      for (const v of list) {
        ownedMap.set(v._id, v);
      }
    }
    const ownedVouchers = Array.from(ownedMap.values());
    const voucherDocIds = new Set(ownedVouchers.map((v) => v._id));

    // 2. Fetch authoritative voucherLedgerEntries across phone variants
    const entriesMap = new Map<string, any>();
    for (const p of phoneCandidates) {
      const entries = await ctx.db
        .query("voucherLedgerEntries")
        .withIndex("by_org_and_phone", (q) =>
          q.eq("organizationId", org._id).eq("actorPhone", p)
        )
        .collect();
      for (const e of entries) {
        entriesMap.set(e._id, e);
      }
    }

    // Also get ledger entries for owned vouchers where actorPhone might differ
    const allOrgEntries = await ctx.db
      .query("voucherLedgerEntries")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    for (const e of allOrgEntries) {
      if (voucherDocIds.has(e.voucherDocId)) {
        entriesMap.set(e._id, e);
      }
    }

    const relevantEntries = Array.from(entriesMap.values());

    // Filter by channel if specified
    const filtered = relevantEntries.filter((e) => {
      if (filterChannel === "all") return true;
      return e.channel === filterChannel;
    });

    // Sort descending by timestamp
    filtered.sort((a, b) => b.timestamp - a.timestamp);

    return filtered.map((e) => ({
      entryId: e.entryId,
      voucherCode: e.voucherCode,
      offerId: e.offerId,
      transactionType: e.transactionType,
      amount: e.amount,
      previousBalance: e.previousBalance,
      balanceAfter: e.balanceAfter,
      currency: e.currency,
      channel: e.channel,
      orderId: e.orderId,
      purchaseId: e.purchaseId,
      redemptionId: e.redemptionId,
      reversalReason: e.reversalReason,
      timestamp: e.timestamp,
    }));
  },
});

export const getSynchronizedVoucherBalance = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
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
      return null;
    }

    // Unexpired active reservations hold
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

    return {
      voucherCode: voucher.voucherCode,
      originalValue: voucher.originalValue,
      redeemedValue: voucher.redeemedValue,
      remainingBalance: voucher.remainingBalance,
      availableBalance,
      totalReserved,
      currency: voucher.currency,
      status: voucher.status,
      isBlocked: voucher.isBlocked,
      expiresAt: voucher.expiresAt,
      currentOwnerPhone: voucher.currentOwnerPhone,
      currentOwnerName: voucher.currentOwnerName,
    };
  },
});
