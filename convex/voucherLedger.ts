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

    // 3. Reconcile any completed voucherRedemptions that were committed via orders/cashier without a ledger row
    const [orgRedemptions, orgOffers, orgPurchases] = await Promise.all([
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherOffers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const phoneSet = new Set(phoneCandidates);
    const seenRedemptionIds = new Set<string>();
    for (const e of entriesMap.values()) {
      if (e.redemptionId) seenRedemptionIds.add(e.redemptionId);
    }

    const relevantEntries: any[] = Array.from(entriesMap.values());
    for (const r of orgRedemptions) {
      if (r.status !== "completed") continue;
      if (seenRedemptionIds.has(r.redemptionId)) continue;
      const belongsToCustomer =
        voucherDocIds.has(r.voucherDocId) ||
        (r.redeemedByPhone && phoneSet.has(r.redeemedByPhone)) ||
        (r.currentOwnerPhone && phoneSet.has(r.currentOwnerPhone));
      if (!belongsToCustomer) continue;

      seenRedemptionIds.add(r.redemptionId);
      relevantEntries.push({
        _id: `RDM-SYNTH-${r._id}`,
        entryId: r.redemptionId,
        voucherCode: r.voucherCode,
        voucherDocId: r.voucherDocId,
        offerId: r.offerId,
        offerDocId: r.offerDocId,
        offerName: r.offerName,
        transactionType: r.remainingBalance === 0 ? "redemption" : "partial_redemption",
        amount: -Math.abs(r.redeemedAmount),
        previousBalance: r.previousBalance,
        balanceAfter: r.remainingBalance,
        currency: r.currency,
        channel: r.channel,
        orderId: r.orderId,
        redemptionId: r.redemptionId,
        timestamp: r.redeemedAt || r.createdAt,
      });
    }

    // Filter by channel if specified
    const filtered = relevantEntries.filter((e) => {
      if (filterChannel === "all") return true;
      return e.channel === filterChannel;
    });

    // Deduplicate by entryId or (voucherCode + transactionType + ref)
    const dedupMap = new Map<string, (typeof filtered)[number]>();
    for (const e of filtered) {
      const refKey = e.redemptionId || e.purchaseId || e.orderId || e.entryId;
      const dedupKey = e.entryId
        ? `${e.voucherCode}:${e.transactionType}:${refKey}:${e.timestamp}`
        : String(e._id);
      if (!dedupMap.has(dedupKey)) {
        dedupMap.set(dedupKey, e);
      }
    }
    const deduped = Array.from(dedupMap.values());

    // Enrich with live offerName from voucherOffers / issuedVouchers / voucherPurchases
    const allIssuedForEntries = await Promise.all(
      Array.from(new Set(deduped.map((e) => e.voucherDocId))).map((id) =>
        ctx.db.get(id as any)
      )
    );

    const offerNameByDocId = new Map<string, string>();
    const offerNameByOfferId = new Map<string, string>();
    for (const o of orgOffers) {
      const name = o.customerDisplayName || o.internalName;
      offerNameByDocId.set(String(o._id), name);
      offerNameByOfferId.set(o.offerId, name);
    }

    const purchaseOfferNameById = new Map<string, string>();
    for (const p of orgPurchases) {
      if (p.offerName) purchaseOfferNameById.set(p.purchaseId, p.offerName);
    }

    const voucherByDocId = new Map<string, any>();
    const voucherByCode = new Map<string, any>();
    for (const v of ownedVouchers) {
      voucherByDocId.set(String(v._id), v);
      voucherByCode.set(v.voucherCode, v);
    }
    for (const v of allIssuedForEntries) {
      const vDoc = v as any;
      if (vDoc) {
        voucherByDocId.set(String(vDoc._id), vDoc);
        if (vDoc.voucherCode) voucherByCode.set(vDoc.voucherCode, vDoc);
      }
    }

    // Sort ascending by timestamp first to verify/normalize per-voucher running balance
    deduped.sort((a, b) => a.timestamp - b.timestamp);
    const runningByVoucher = new Map<string, number>();
    const normalizedEntries = deduped.map((e) => {
      const vKey = String(e.voucherDocId);
      const tType = (e.transactionType || "").toLowerCase();
      const isDebit =
        tType.includes("redemption") || tType === "expiration" || tType === "block";
      const signedAmount = isDebit ? -Math.abs(e.amount) : Math.abs(e.amount);
      const prev =
        typeof e.previousBalance === "number"
          ? e.previousBalance
          : runningByVoucher.get(vKey) ?? 0;
      const computedAfter = Math.max(0, prev + signedAmount);
      const balAfter =
        typeof e.balanceAfter === "number" && e.balanceAfter >= 0
          ? e.balanceAfter
          : computedAfter;
      runningByVoucher.set(vKey, balAfter);

      const voucherDoc = voucherByDocId.get(vKey) || voucherByCode.get(e.voucherCode);
      const liveOfferName =
        (e.offerDocId ? offerNameByDocId.get(String(e.offerDocId)) : undefined) ||
        offerNameByOfferId.get(e.offerId) ||
        (e.purchaseId ? purchaseOfferNameById.get(e.purchaseId) : undefined) ||
        voucherDoc?.offerName ||
        e.offerName ||
        "Gift Voucher";

      return {
        entryId: e.entryId,
        voucherCode: e.voucherCode,
        offerId: e.offerId,
        offerName: liveOfferName,
        transactionType: e.transactionType,
        status: tType === "reversal" ? "reversed" : "completed",
        amount: signedAmount,
        previousBalance: prev,
        balanceAfter: balAfter,
        currency: e.currency || org.defaultCurrency || "INR",
        channel: e.channel,
        orderId: e.orderId,
        purchaseId: e.purchaseId,
        redemptionId: e.redemptionId,
        referenceId: e.orderId || e.purchaseId || e.redemptionId || e.entryId,
        reversalReason: e.reversalReason,
        timestamp: e.timestamp,
      };
    });

    // Return descending by timestamp (newest first)
    normalizedEntries.sort((a, b) => b.timestamp - a.timestamp);
    return normalizedEntries;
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
