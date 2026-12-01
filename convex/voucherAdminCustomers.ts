import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireMember } from "./organizationUsers";
import { paginateArray } from "./voucherTypes";

export interface CustomerVoucherSummary {
  customerName: string;
  mobileNumber: string;
  email?: string;
  vouchersPurchased: number;
  vouchersGifted: number;
  vouchersReceived: number;
  vouchersRedeemed: number;
  totalPurchaseAmount: number;
  totalRedeemedValue: number;
  remainingBalance: number;
  lastActivity: number;
}

/**
 * Normalizes customer mobile phone strings
 */
function normalizePhone(phone?: string | null): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "");
}

/**
 * Lists all customers who have interacted with vouchers in any role
 * (buyer, gift sender, recipient, owner, redeemer), aggregated accurately.
 */
export const listVoucherCustomers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    searchQuery: v.optional(v.string()),
    sortBy: v.optional(
      v.union(
        v.literal("activity_desc"),
        v.literal("purchased_desc"),
        v.literal("redeemed_desc"),
        v.literal("balance_desc"),
        v.literal("name_asc")
      )
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const [purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    // Map keyed by normalized mobile phone
    const customerMap = new Map<string, CustomerVoucherSummary>();

    function getOrCreate(phone: string, name: string, email?: string): CustomerVoucherSummary {
      const norm = normalizePhone(phone);
      if (!customerMap.has(norm)) {
        customerMap.set(norm, {
          customerName: name || "Guest Customer",
          mobileNumber: phone,
          email,
          vouchersPurchased: 0,
          vouchersGifted: 0,
          vouchersReceived: 0,
          vouchersRedeemed: 0,
          totalPurchaseAmount: 0,
          totalRedeemedValue: 0,
          remainingBalance: 0,
          lastActivity: 0,
        });
      }
      const entry = customerMap.get(norm)!;
      if (name && (!entry.customerName || entry.customerName === "Guest Customer")) {
        entry.customerName = name;
      }
      if (email && !entry.email) {
        entry.email = email;
      }
      return entry;
    }

    // 1. Process purchases
    for (const p of purchases) {
      if (p.paymentStatus === "successful") {
        const c = getOrCreate(p.buyerPhone, p.buyerName, p.buyerEmail);
        c.vouchersPurchased++;
        c.totalPurchaseAmount += p.purchaseAmount;
        c.lastActivity = Math.max(c.lastActivity, p.purchasedAt);
      }
    }

    // 2. Process vouchers for gifting, receiving, and remaining balance
    for (const v of vouchers) {
      // Buyer/Owner balance
      const buyer = getOrCreate(v.buyerPhone, v.buyerName, v.buyerEmail);
      buyer.lastActivity = Math.max(buyer.lastActivity, v.issuedAt);

      if (v.isGift && v.recipientPhone) {
        buyer.vouchersGifted++;

        // Recipient
        const recipient = getOrCreate(
          v.recipientPhone,
          v.recipientName || "Gift Recipient",
          v.recipientEmail
        );
        recipient.vouchersReceived++;
        recipient.lastActivity = Math.max(recipient.lastActivity, v.claimedAt || v.issuedAt);

        // Remaining balance belongs to recipient if claimed or current owner
        const currentOwnerPhone = v.currentOwnerPhone || v.recipientPhone;
        const owner = getOrCreate(currentOwnerPhone, v.currentOwnerName || v.recipientName || "");
        owner.remainingBalance += Math.max(0, v.remainingBalance);
      } else {
        // Self-purchased voucher: remaining balance belongs to buyer
        buyer.remainingBalance += Math.max(0, v.remainingBalance);
      }
    }

    // 3. Process redemptions
    for (const r of redemptions) {
      if (r.status === "completed") {
        const redeemer = getOrCreate(r.redeemedByPhone, r.redeemedByName);
        redeemer.vouchersRedeemed++;
        redeemer.totalRedeemedValue += r.redeemedAmount;
        redeemer.lastActivity = Math.max(redeemer.lastActivity, r.redeemedAt);
      }
    }

    let customers = Array.from(customerMap.values());

    // Search query filter
    if (args.searchQuery) {
      const q = args.searchQuery.toLowerCase().trim();
      customers = customers.filter(
        (c) =>
          c.customerName.toLowerCase().includes(q) ||
          c.mobileNumber.toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q))
      );
    }

    // Sorting
    const sort = args.sortBy || "activity_desc";
    customers.sort((a, b) => {
      switch (sort) {
        case "purchased_desc":
          return b.vouchersPurchased - a.vouchersPurchased;
        case "redeemed_desc":
          return b.totalRedeemedValue - a.totalRedeemedValue;
        case "balance_desc":
          return b.remainingBalance - a.remainingBalance;
        case "name_asc":
          return a.customerName.localeCompare(b.customerName);
        case "activity_desc":
        default:
          return b.lastActivity - a.lastActivity;
      }
    });

    return paginateArray(customers, args.page, args.pageSize);
  },
});

/**
 * Retrieves detailed voucher activity for a specific customer,
 * strictly segmented into 5 separate sections:
 * 1. Purchased vouchers
 * 2. Gifted vouchers
 * 3. Received vouchers
 * 4. Claimed vouchers
 * 5. Redeemed vouchers
 */
export const getVoucherCustomerDetails = query({
  args: {
    mobileNumber: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const normTarget = normalizePhone(args.mobileNumber);

    const [purchases, vouchers, redemptions] = await Promise.all([
      ctx.db
        .query("voucherPurchases")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("issuedVouchers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    // 1. Purchased vouchers (where customer is buyerPhone)
    const purchasedVouchers = vouchers.filter(
      (v) => normalizePhone(v.buyerPhone) === normTarget
    );

    // 2. Gifted vouchers (where customer is buyerPhone and isGift is true)
    const giftedVouchers = vouchers.filter(
      (v) => normalizePhone(v.buyerPhone) === normTarget && v.isGift
    );

    // 3. Received vouchers (where customer is recipientPhone)
    const receivedVouchers = vouchers.filter(
      (v) => v.recipientPhone && normalizePhone(v.recipientPhone) === normTarget
    );

    // 4. Claimed vouchers (where customer is claimedByPhone and claimed)
    const claimedVouchers = vouchers.filter(
      (v) =>
        v.claimedByPhone &&
        normalizePhone(v.claimedByPhone) === normTarget &&
        v.claimStatus === "claimed"
    );

    // 5. Redeemed vouchers (where customer is redeemedByPhone)
    const redeemedTransactions = redemptions.filter(
      (r) => normalizePhone(r.redeemedByPhone) === normTarget
    );

    // Summary calculations
    const successfulPurchases = purchases.filter(
      (p) => normalizePhone(p.buyerPhone) === normTarget && p.paymentStatus === "successful"
    );
    const totalPurchaseAmount = successfulPurchases.reduce(
      (sum, p) => sum + p.purchaseAmount,
      0
    );

    const completedRedemptions = redeemedTransactions.filter(
      (r) => r.status === "completed"
    );
    const totalRedeemedValue = completedRedemptions.reduce(
      (sum, r) => sum + r.redeemedAmount,
      0
    );

    // Calculate current owned active balance
    const ownedVouchers = vouchers.filter((v) => {
      const ownerPhone = normalizePhone(v.currentOwnerPhone || v.buyerPhone);
      return ownerPhone === normTarget && !v.isBlocked;
    });
    const remainingBalance = ownedVouchers.reduce(
      (sum, v) => sum + Math.max(0, v.remainingBalance),
      0
    );

    // Customer display name resolution
    const sampleCustomerName =
      purchasedVouchers[0]?.buyerName ||
      receivedVouchers[0]?.recipientName ||
      redeemedTransactions[0]?.redeemedByName ||
      "Customer";

    return {
      customerSummary: {
        customerName: sampleCustomerName,
        mobileNumber: args.mobileNumber,
        vouchersPurchasedCount: purchasedVouchers.length,
        vouchersGiftedCount: giftedVouchers.length,
        vouchersReceivedCount: receivedVouchers.length,
        vouchersClaimedCount: claimedVouchers.length,
        vouchersRedeemedCount: completedRedemptions.length,
        totalPurchaseAmount,
        totalRedeemedValue,
        remainingBalance,
      },
      purchasedVouchers,
      giftedVouchers,
      receivedVouchers,
      claimedVouchers,
      redeemedTransactions,
    };
  },
});
