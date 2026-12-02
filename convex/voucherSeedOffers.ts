import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { resolveStoreOrganization } from "./organizationUsers";

export const SEEDED_OFFER_DEFINITIONS = [
  {
    offerId: "VO-VEDANT-DINING-4500",
    internalName: "Dining Gift Voucher",
    customerDisplayName: "Dining Gift Voucher",
    customerDescription: "Spend ₹4,500 for just ₹4,000 with courtesy bonus. Usable across Table QR & Cashier POS.",
    category: "gift",
    purchasePrice: 400000, // ₹4,000
    baseVoucherValue: 400000,
    bonusValue: 50000, // ₹500
    totalVoucherValue: 450000, // ₹4,500
    currency: "INR",
  },
  {
    offerId: "VO-VEDANT-FESTIVE-5750",
    internalName: "Festive Dining Voucher",
    customerDisplayName: "Festive Dining Voucher",
    customerDescription: "Festive celebration credit. Spend ₹5,750 for ₹5,000 with seasonal grant courtesy bonus.",
    category: "seasonal",
    purchasePrice: 500000, // ₹5,000
    baseVoucherValue: 500000,
    bonusValue: 75000, // ₹750
    totalVoucherValue: 575000, // ₹5,750
    currency: "INR",
  },
  {
    offerId: "VO-VEDANT-LUXURY-10000",
    internalName: "Premium Luxury Concierge",
    customerDisplayName: "Premium Luxury Concierge",
    customerDescription: "VIP Concierge dining pass. Spend ₹10,000 for ₹9,000 with ₹1,000 courtesy bonus.",
    category: "gift",
    purchasePrice: 900000, // ₹9,000
    baseVoucherValue: 900000,
    bonusValue: 100000, // ₹1,000
    totalVoucherValue: 1000000, // ₹10,000
    currency: "INR",
  },
];

export const seedVedantTestVoucherOffers = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    slug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Resolve Target Organization (Must be vedant-test store)
    let org: any = null;
    if (args.explicitOrgId) {
      org = await ctx.db.get(args.explicitOrgId);
    } else if (args.slug) {
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", args.slug!))
        .first();
    }

    if (!org) {
      // Find by slug "vedant-test"
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", "vedant-test"))
        .first();
    }

    if (!org) {
      // Fallback: search by name or pick the store organization in this database
      const orgs = await ctx.db.query("organizations").collect();
      org = orgs.find(
        (o) =>
          o.slug?.toLowerCase().includes("vedant-test") ||
          o.name?.toLowerCase().includes("vedant-test") ||
          o.name?.toLowerCase().includes("vedant")
      );
      if (!org && orgs.length > 0) {
        org = orgs[0]; // In single-store Convex deployment for vedant-test
      }
    }

    if (!org) {
      throw new Error("Could not find organization for vedant-test.");
    }

    const orgId = org._id as Id<"organizations">;

    // 2. Ensure voucherModuleSettings is active for this store
    let moduleSettings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", orgId))
      .first();

    if (!moduleSettings) {
      await ctx.db.insert("voucherModuleSettings", {
        organizationId: orgId,
        status: "active",
        defaultCurrency: "INR",
        defaultCurrencySymbol: "₹",
        enabledFunctionality: {
          gifting: true,
          promotionalBonus: true,
          partialRedemption: true,
          multiVoucherPerOrder: true,
        },
        defaultVoucherPreferences: {
          validityType: "relative",
          defaultValidityDays: 365,
          allowGifting: true,
        },
        moduleIdentifier: "vouchers-gift-cards",
        purchaseReference: "PUR-MODULE-VEDANT-TEST",
        createdAt: now,
        updatedAt: now,
      });
    } else if (moduleSettings.status !== "active") {
      await ctx.db.patch(moduleSettings._id, {
        status: "active",
        defaultCurrency: "INR",
        defaultCurrencySymbol: "₹",
        enabledFunctionality: {
          gifting: true,
          promotionalBonus: true,
          partialRedemption: true,
          multiVoucherPerOrder: true,
        },
        updatedAt: now,
      });
    }

    // 3. Seed / Reconcile the 3 Active Offers Idempotently
    const seededOfferIds: string[] = [];

    for (const def of SEEDED_OFFER_DEFINITIONS) {
      // Check if offer already exists by offerId or internalName
      let existingOffer = await ctx.db
        .query("voucherOffers")
        .withIndex("by_org_and_offer_id", (q) =>
          q.eq("organizationId", orgId).eq("offerId", def.offerId)
        )
        .first();

      if (!existingOffer) {
        const allOrgOffers = await ctx.db
          .query("voucherOffers")
          .withIndex("by_org", (q) => q.eq("organizationId", orgId))
          .collect();
        existingOffer = allOrgOffers.find((o) => o.internalName === def.internalName) || null;
      }

      const redemptionConfig = {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: true,
        allowWithCoupons: true,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: [
          "DineIn",
          "TakeAway",
          "Delivery",
          "QROrdering",
          "QR Ordering",
          "CashierPOS",
          "Cashier POS",
          "CustomerWebsite",
          "Customer Website",
          "all",
        ],
      };

      const validityConfig = {
        offerStartDate: now - 86400000, // Started yesterday
        validityType: "relative" as const,
        validityDurationDays: 365,
        totalIssueLimit: 1000,
        maxPurchasesPerCustomer: 10,
        customerEligibility: "all",
      };

      const giftingConfig = {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      };

      if (!existingOffer) {
        // Insert new offer
        const offerDocId = await ctx.db.insert("voucherOffers", {
          organizationId: orgId,
          offerId: def.offerId,
          internalName: def.internalName,
          customerDisplayName: def.customerDisplayName,
          customerDescription: def.customerDescription,
          category: def.category,
          status: "active",
          currentPublishedVersion: 1,
          latestDraftVersion: 1,
          purchasePrice: def.purchasePrice,
          baseVoucherValue: def.baseVoucherValue,
          bonusValue: def.bonusValue,
          totalVoucherValue: def.totalVoucherValue,
          currency: def.currency,
          redemptionConfig,
          validityConfig,
          giftingConfig,
          stats: {
            totalIssued: 0,
            totalRedeemed: 0,
            totalValueIssued: 0,
            totalValueRedeemed: 0,
          },
          createdBy: "seed_vedant_test",
          updatedBy: "seed_vedant_test",
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        });

        // Insert version snapshot
        const versionDocId = await ctx.db.insert("voucherOfferVersions", {
          organizationId: orgId,
          offerId: def.offerId,
          offerDocId,
          version: 1,
          publishedAt: now,
          publishedBy: "seed_vedant_test",
          changeSummary: "Initial active seed for vedant-test",
          financialSnapshot: {
            purchasePrice: def.purchasePrice,
            baseVoucherValue: def.baseVoucherValue,
            bonusValue: def.bonusValue,
            totalVoucherValue: def.totalVoucherValue,
            currency: def.currency,
          },
          redemptionConfig,
          validityConfig,
          giftingConfig,
          metadataSnapshot: {
            internalName: def.internalName,
            customerDisplayName: def.customerDisplayName,
            category: def.category,
            customerDescription: def.customerDescription,
          },
          createdAt: now,
        });

        await ctx.db.patch(offerDocId, {
          currentPublishedVersionId: versionDocId,
        });

        seededOfferIds.push(def.offerId);
      } else {
        // Update existing offer to ensure active published state
        await ctx.db.patch(existingOffer._id, {
          offerId: def.offerId,
          internalName: def.internalName,
          customerDisplayName: def.customerDisplayName,
          customerDescription: def.customerDescription,
          category: def.category,
          status: "active",
          currentPublishedVersion: existingOffer.currentPublishedVersion || 1,
          purchasePrice: def.purchasePrice,
          baseVoucherValue: def.baseVoucherValue,
          bonusValue: def.bonusValue,
          totalVoucherValue: def.totalVoucherValue,
          currency: def.currency,
          redemptionConfig,
          validityConfig,
          giftingConfig,
          updatedAt: now,
        });

        seededOfferIds.push(def.offerId);
      }
    }

    return {
      success: true,
      organizationId: orgId,
      organizationName: org.name,
      organizationSlug: org.slug,
      seededOfferIds,
    };
  },
});

export const getVedantTestVoucherOffers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    slug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let org: any = null;
    if (args.explicitOrgId) {
      org = await ctx.db.get(args.explicitOrgId);
    } else if (args.slug) {
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", args.slug!))
        .first();
    }

    if (!org) {
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", "vedant-test"))
        .first();
    }

    if (!org) {
      const orgs = await ctx.db.query("organizations").collect();
      org = orgs.find((o) => o.slug?.includes("vedant-test") || o.name?.includes("vedant-test")) || orgs[0];
    }

    if (!org) return [];

    const offers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    return offers.map((o) => ({
      _id: o._id,
      offerId: o.offerId,
      title: o.customerDisplayName || o.internalName,
      status: o.status,
      purchasePrice: o.purchasePrice,
      baseVoucherValue: o.baseVoucherValue,
      bonusValue: o.bonusValue,
      totalVoucherValue: o.totalVoucherValue,
      currency: o.currency,
    }));
  },
});

/**
 * Seeds actual test vouchers and ledger entries for test customer in vedant-test ONLY.
 * Reconciles to:
 * - Test Voucher 1: PREST Royal Gift Voucher (GTS-GIFT-8K92-45PX) - Original ₹5,000, Redeemed ₹2,000, Remaining ₹3,000
 * - Test Voucher 2: Festival Dining Voucher (FEST-2026-9901-XYZ) - Original ₹2,000, Redeemed ₹0, Remaining ₹2,000
 * Total Available: ₹5,000.00 (500000 paise)
 * Active Count: 2
 * Total Redeemed: ₹2,000.00 (200000 paise)
 */
export const seedVedantTestCustomerVouchers = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    slug: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    customerName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Resolve Target Organization (STRICT: vedant-test store ONLY)
    let org: any = null;
    if (args.explicitOrgId) {
      org = await ctx.db.get(args.explicitOrgId);
    } else if (args.slug) {
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", args.slug!))
        .first();
    }

    if (!org) {
      org = await ctx.db
        .query("organizations")
        .withIndex("by_slug", (q) => q.eq("slug", "vedant-test"))
        .first();
    }

    if (!org) {
      const orgs = await ctx.db.query("organizations").collect();
      org = orgs.find((o) => o.slug === "vedant-test" || o.name?.toLowerCase().includes("vedant-test"));
    }

    if (!org) {
      throw new Error("Target organization vedant-test not found.");
    }

    if (org.slug !== "vedant-test" && !org.name?.toLowerCase().includes("vedant-test")) {
      throw new Error("Seeding customer vouchers is strictly restricted to vedant-test organization only.");
    }

    const orgId = org._id as Id<"organizations">;
    const phoneInput = (args.customerPhone || "9820144512").trim();
    const cleanPhone = phoneInput.replace(/[\s\-\(\)\/\+]/g, "");
    const primaryPhone = cleanPhone.length === 12 && cleanPhone.startsWith("91") ? cleanPhone.slice(2) : cleanPhone;
    const customerDisplayName = (args.customerName || "Vedant Purohit").trim();

    // 2. Resolve Customer ID via existing customer database without duplicating
    let customer = await ctx.db
      .query("customers")
      .withIndex("by_phone", (q) => q.eq("phone", primaryPhone))
      .first();

    if (!customer) {
      const allCustomers = await ctx.db.query("customers").collect();
      customer = allCustomers.find(
        (c) =>
          c.deletedAt === undefined &&
          (c.phone === primaryPhone ||
            c.phone === `91${primaryPhone}` ||
            c.phone === `+91${primaryPhone}` ||
            c.phone?.endsWith(primaryPhone))
      ) || null;
    }

    let customerId: Id<"customers">;
    if (!customer) {
      customerId = await ctx.db.insert("customers", {
        phone: primaryPhone,
        countryCode: "+91",
        firstName: "Vedant",
        lastName: "Purohit",
        createdAt: now,
        updatedAt: now,
      });
    } else {
      customerId = customer._id;
      if (!customer.firstName || !customer.lastName) {
        await ctx.db.patch(customer._id, {
          firstName: "Vedant",
          lastName: "Purohit",
          updatedAt: now,
        });
      }
    }

    // 3. Ensure Voucher Offers exist for the 2 seeded vouchers
    let royalOffer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", orgId))
      .filter((q) =>
        q.or(
          q.eq(q.field("offerId"), "VO-SEED-ROYAL-5000"),
          q.eq(q.field("internalName"), "PREST Royal Gift Voucher"),
          q.eq(q.field("customerDisplayName"), "PREST Royal Gift Voucher")
        )
      )
      .first();

    if (!royalOffer) {
      const royalOfferDocId = await ctx.db.insert("voucherOffers", {
        organizationId: orgId,
        offerId: "VO-SEED-ROYAL-5000",
        internalName: "PREST Royal Gift Voucher",
        customerDisplayName: "PREST Royal Gift Voucher",
        customerDescription: "Spend ₹5,000 across GTS dining salons with complimentary courtesy bonus.",
        category: "gift",
        status: "active",
        currentPublishedVersion: 1,
        latestDraftVersion: 1,
        purchasePrice: 450000,
        baseVoucherValue: 450000,
        bonusValue: 50000,
        totalVoucherValue: 500000,
        currency: "INR",
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: true,
          allowWithOtherPromotions: true,
          allowWithCoupons: true,
          entireStoreEligible: true,
          applicableBranches: ["all"],
          applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        },
        validityConfig: {
          offerStartDate: now - 30 * 24 * 3600 * 1000,
          validityType: "relative",
          validityDurationDays: 365,
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: true,
          bothEnabled: true,
        },
        stats: { totalIssued: 1, totalRedeemed: 2, totalValueIssued: 500000, totalValueRedeemed: 200000 },
        createdBy: "seed_vedant_test",
        updatedBy: "seed_vedant_test",
        publishedAt: now - 30 * 24 * 3600 * 1000,
        createdAt: now - 30 * 24 * 3600 * 1000,
        updatedAt: now,
      });
      royalOffer = (await ctx.db.get(royalOfferDocId))!;
    }

    let festOffer = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", orgId))
      .filter((q) =>
        q.or(
          q.eq(q.field("offerId"), "VO-VEDANT-FESTIVE-5750"),
          q.eq(q.field("offerId"), "VO-SEED-FEST-2000"),
          q.eq(q.field("internalName"), "Festival Dining Voucher"),
          q.eq(q.field("customerDisplayName"), "Festival Dining Voucher")
        )
      )
      .first();

    if (!festOffer) {
      const festOfferDocId = await ctx.db.insert("voucherOffers", {
        organizationId: orgId,
        offerId: "VO-SEED-FEST-2000",
        internalName: "Festival Dining Voucher",
        customerDisplayName: "Festival Dining Voucher",
        customerDescription: "Festive celebration credit. Usable across Table QR & POS.",
        category: "seasonal",
        status: "active",
        currentPublishedVersion: 1,
        latestDraftVersion: 1,
        purchasePrice: 200000,
        baseVoucherValue: 200000,
        bonusValue: 0,
        totalVoucherValue: 200000,
        currency: "INR",
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: true,
          allowWithOtherPromotions: true,
          allowWithCoupons: true,
          entireStoreEligible: true,
          applicableBranches: ["all"],
          applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        },
        validityConfig: {
          offerStartDate: now - 30 * 24 * 3600 * 1000,
          validityType: "relative",
          validityDurationDays: 365,
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: true,
          bothEnabled: true,
        },
        stats: { totalIssued: 1, totalRedeemed: 0, totalValueIssued: 200000, totalValueRedeemed: 0 },
        createdBy: "seed_vedant_test",
        updatedBy: "seed_vedant_test",
        publishedAt: now - 30 * 24 * 3600 * 1000,
        createdAt: now - 30 * 24 * 3600 * 1000,
        updatedAt: now,
      });
      festOffer = (await ctx.db.get(festOfferDocId))!;
    }

    // 4. Seed Test Voucher 1 (PREST Royal Gift Voucher - GTS-GIFT-8K92-45PX)
    const code1 = "GTS-GIFT-8K92-45PX";
    const existingV1 = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", code1))
      .first();

    let v1DocId: Id<"issuedVouchers">;
    if (existingV1) {
      v1DocId = existingV1._id;
      await ctx.db.patch(v1DocId, {
        originalValue: 500000,
        baseValue: 450000,
        bonusValue: 50000,
        redeemedValue: 200000,
        remainingBalance: 300000,
        currency: "INR",
        status: "partially_redeemed",
        isBlocked: false,
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        currentOwnerCustomerId: customerId,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redemptionCount: 2,
        lastRedeemedAt: now - 8 * 24 * 3600 * 1000,
        lastRedeemerName: customerDisplayName,
        applicableBranches: ["all"],
        applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        expiresAt: now + 339 * 24 * 3600 * 1000,
        updatedAt: now,
      });
    } else {
      const purDocId1 = await ctx.db.insert("voucherPurchases", {
        organizationId: orgId,
        purchaseId: "PUR-SEED-ROYAL-5000",
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        offerVersion: 1,
        offerName: "PREST Royal Gift Voucher",
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        isGift: false,
        purchaseAmount: 450000,
        baseVoucherValue: 450000,
        bonusValue: 50000,
        totalVoucherValue: 500000,
        currency: "INR",
        paymentMethod: "upi",
        paymentStatus: "successful",
        paymentReference: "PAY-SEED-ROYAL-1",
        voucherCode: code1,
        purchasedAt: now - 26 * 24 * 3600 * 1000,
        createdAt: now - 26 * 24 * 3600 * 1000,
        updatedAt: now - 26 * 24 * 3600 * 1000,
      });

      v1DocId = await ctx.db.insert("issuedVouchers", {
        organizationId: orgId,
        voucherCode: code1,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        offerVersion: 1,
        offerName: "PREST Royal Gift Voucher",
        purchaseId: "PUR-SEED-ROYAL-5000",
        purchaseDocId: purDocId1,
        originalValue: 500000,
        baseValue: 450000,
        bonusValue: 50000,
        redeemedValue: 200000,
        remainingBalance: 300000,
        currency: "INR",
        status: "partially_redeemed",
        isBlocked: false,
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        isGift: false,
        currentOwnerCustomerId: customerId,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redemptionCount: 2,
        lastRedeemedAt: now - 8 * 24 * 3600 * 1000,
        lastRedeemerName: customerDisplayName,
        applicableBranches: ["all"],
        applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        issuedAt: now - 26 * 24 * 3600 * 1000,
        expiresAt: now + 339 * 24 * 3600 * 1000,
        createdAt: now - 26 * 24 * 3600 * 1000,
        updatedAt: now,
      });

      await ctx.db.patch(purDocId1, {
        issuedVoucherId: v1DocId,
      });
    }

    // Ensure Redemptions & Ledger for Voucher 1
    const existingRdm1 = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org_and_voucher", (q) =>
        q.eq("organizationId", orgId).eq("voucherCode", code1)
      )
      .collect();

    if (existingRdm1.length === 0) {
      await ctx.db.insert("voucherRedemptions", {
        organizationId: orgId,
        redemptionId: "RDM-SEED-QR-9042",
        voucherCode: code1,
        voucherDocId: v1DocId,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        offerVersion: 1,
        offerName: "PREST Royal Gift Voucher",
        orderId: "ORDER-QR-9042",
        redeemedAmount: 100000,
        previousBalance: 500000,
        remainingBalance: 400000,
        currency: "INR",
        originalBuyerName: customerDisplayName,
        originalBuyerPhone: primaryPhone,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redeemedByName: customerDisplayName,
        redeemedByPhone: primaryPhone,
        branch: org.name || "Store Outlet",
        channel: "QROrdering",
        status: "completed",
        redeemedAt: now - 15 * 24 * 3600 * 1000,
        createdAt: now - 15 * 24 * 3600 * 1000,
      });

      await ctx.db.insert("voucherRedemptions", {
        organizationId: orgId,
        redemptionId: "RDM-SEED-POS-4891",
        voucherCode: code1,
        voucherDocId: v1DocId,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        offerVersion: 1,
        offerName: "PREST Royal Gift Voucher",
        orderId: "ORDER-POS-4891",
        redeemedAmount: 100000,
        previousBalance: 400000,
        remainingBalance: 300000,
        currency: "INR",
        originalBuyerName: customerDisplayName,
        originalBuyerPhone: primaryPhone,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redeemedByName: customerDisplayName,
        redeemedByPhone: primaryPhone,
        branch: org.name || "Main Outlet",
        channel: "POS",
        status: "completed",
        redeemedAt: now - 8 * 24 * 3600 * 1000,
        createdAt: now - 8 * 24 * 3600 * 1000,
      });
    }

    // Ensure Ledger Entries for Voucher 1
    const v1Ledger = await ctx.db
      .query("voucherLedgerEntries")
      .withIndex("by_voucher_doc", (q) => q.eq("voucherDocId", v1DocId))
      .collect();

    if (v1Ledger.length === 0) {
      await ctx.db.insert("voucherLedgerEntries", {
        organizationId: orgId,
        entryId: "VLE-SEED-ROYAL-ISSUE",
        voucherCode: code1,
        voucherDocId: v1DocId,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        transactionType: "issuance",
        amount: 500000,
        previousBalance: 0,
        balanceAfter: 500000,
        currency: "INR",
        channel: "CUSTOMER_WEBSITE",
        purchaseId: "PUR-SEED-ROYAL-5000",
        actorCustomerId: customerId,
        actorPhone: primaryPhone,
        actorName: customerDisplayName,
        actorRole: "customer",
        timestamp: now - 26 * 24 * 3600 * 1000,
        createdAt: now - 26 * 24 * 3600 * 1000,
      });

      await ctx.db.insert("voucherLedgerEntries", {
        organizationId: orgId,
        entryId: "VLE-SEED-ROYAL-RDM-1",
        voucherCode: code1,
        voucherDocId: v1DocId,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        transactionType: "redemption",
        amount: -100000,
        previousBalance: 500000,
        balanceAfter: 400000,
        currency: "INR",
        channel: "QROrdering",
        orderId: "ORDER-QR-9042",
        redemptionId: "RDM-SEED-QR-9042",
        actorCustomerId: customerId,
        actorPhone: primaryPhone,
        actorName: customerDisplayName,
        actorRole: "customer",
        timestamp: now - 15 * 24 * 3600 * 1000,
        createdAt: now - 15 * 24 * 3600 * 1000,
      });

      await ctx.db.insert("voucherLedgerEntries", {
        organizationId: orgId,
        entryId: "VLE-SEED-ROYAL-RDM-2",
        voucherCode: code1,
        voucherDocId: v1DocId,
        offerId: royalOffer.offerId,
        offerDocId: royalOffer._id,
        transactionType: "redemption",
        amount: -100000,
        previousBalance: 400000,
        balanceAfter: 300000,
        currency: "INR",
        channel: "POS",
        orderId: "ORDER-POS-4891",
        redemptionId: "RDM-SEED-POS-4891",
        actorCustomerId: customerId,
        actorPhone: primaryPhone,
        actorName: customerDisplayName,
        actorRole: "cashier",
        timestamp: now - 8 * 24 * 3600 * 1000,
        createdAt: now - 8 * 24 * 3600 * 1000,
      });
    }

    // 5. Seed Test Voucher 2 (Festival Dining Voucher - FEST-2026-9901-XYZ)
    const code2 = "FEST-2026-9901-XYZ";
    const existingV2 = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_voucher_code", (q) => q.eq("voucherCode", code2))
      .first();

    let v2DocId: Id<"issuedVouchers">;
    if (existingV2) {
      v2DocId = existingV2._id;
      await ctx.db.patch(v2DocId, {
        originalValue: 200000,
        baseValue: 200000,
        bonusValue: 0,
        redeemedValue: 0,
        remainingBalance: 200000,
        currency: "INR",
        status: "active",
        isBlocked: false,
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        currentOwnerCustomerId: customerId,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redemptionCount: 0,
        applicableBranches: ["all"],
        applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        expiresAt: now + 345 * 24 * 3600 * 1000,
        updatedAt: now,
      });
    } else {
      const purDocId2 = await ctx.db.insert("voucherPurchases", {
        organizationId: orgId,
        purchaseId: "PUR-SEED-FEST-2000",
        offerId: festOffer.offerId,
        offerDocId: festOffer._id,
        offerVersion: 1,
        offerName: "Festival Dining Voucher",
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        isGift: false,
        purchaseAmount: 200000,
        baseVoucherValue: 200000,
        bonusValue: 0,
        totalVoucherValue: 200000,
        currency: "INR",
        paymentMethod: "upi",
        paymentStatus: "successful",
        paymentReference: "PAY-SEED-FEST-1",
        voucherCode: code2,
        purchasedAt: now - 20 * 24 * 3600 * 1000,
        createdAt: now - 20 * 24 * 3600 * 1000,
        updatedAt: now - 20 * 24 * 3600 * 1000,
      });

      v2DocId = await ctx.db.insert("issuedVouchers", {
        organizationId: orgId,
        voucherCode: code2,
        offerId: festOffer.offerId,
        offerDocId: festOffer._id,
        offerVersion: 1,
        offerName: "Festival Dining Voucher",
        purchaseId: "PUR-SEED-FEST-2000",
        purchaseDocId: purDocId2,
        originalValue: 200000,
        baseValue: 200000,
        bonusValue: 0,
        redeemedValue: 0,
        remainingBalance: 200000,
        currency: "INR",
        status: "active",
        isBlocked: false,
        buyerCustomerId: customerId,
        buyerName: customerDisplayName,
        buyerPhone: primaryPhone,
        isGift: false,
        currentOwnerCustomerId: customerId,
        currentOwnerName: customerDisplayName,
        currentOwnerPhone: primaryPhone,
        redemptionCount: 0,
        applicableBranches: ["all"],
        applicableSalesChannels: ["all", "POS", "QROrdering", "CUSTOMER_WEBSITE"],
        issuedAt: now - 20 * 24 * 3600 * 1000,
        expiresAt: now + 345 * 24 * 3600 * 1000,
        createdAt: now - 20 * 24 * 3600 * 1000,
        updatedAt: now,
      });

      await ctx.db.patch(purDocId2, {
        issuedVoucherId: v2DocId,
      });
    }

    // Ensure Ledger for Voucher 2
    const v2Ledger = await ctx.db
      .query("voucherLedgerEntries")
      .withIndex("by_voucher_doc", (q) => q.eq("voucherDocId", v2DocId))
      .collect();

    if (v2Ledger.length === 0) {
      await ctx.db.insert("voucherLedgerEntries", {
        organizationId: orgId,
        entryId: "VLE-SEED-FEST-ISSUE",
        voucherCode: code2,
        voucherDocId: v2DocId,
        offerId: festOffer.offerId,
        offerDocId: festOffer._id,
        transactionType: "issuance",
        amount: 200000,
        previousBalance: 0,
        balanceAfter: 200000,
        currency: "INR",
        channel: "CUSTOMER_WEBSITE",
        purchaseId: "PUR-SEED-FEST-2000",
        actorCustomerId: customerId,
        actorPhone: primaryPhone,
        actorName: customerDisplayName,
        actorRole: "customer",
        timestamp: now - 20 * 24 * 3600 * 1000,
        createdAt: now - 20 * 24 * 3600 * 1000,
      });
    }

    return {
      success: true,
      organizationId: orgId,
      organizationSlug: org.slug,
      customerId,
      customerPhone: primaryPhone,
      customerName: customerDisplayName,
      totalAvailableBalance: 500000, // ₹5,000.00
      activeVouchersCount: 2,
      totalRedeemed: 200000, // ₹2,000.00
      voucherCodes: [code1, code2],
    };
  },
});

/**
 * Replaces any legacy hardcoded "Table T12" or "GTS Main Floor" branch/table references
 * in voucherRedemptions, issuedVouchers, and voucherOffers with the store's actual org name / table.
 */
export const cleanupSeededStoreReferences = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const tables = await ctx.db.query("organizationTables").collect();
    const firstTable = tables.find((t) => t.deletedAt === undefined);
    const tableLabel = firstTable ? `Table ${firstTable.tableNumber}` : org.name;
    const storeBranchLabel = org.name;

    let updatedRedemptions = 0;
    let updatedVouchers = 0;
    let updatedOffers = 0;

    const redemptions = await ctx.db
      .query("voucherRedemptions")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    for (const r of redemptions) {
      if (r.branch === "Table T12") {
        await ctx.db.patch(r._id, { branch: tableLabel });
        updatedRedemptions++;
      } else if (r.branch === "GTS Main Floor" || r.branch.includes("GTS")) {
        await ctx.db.patch(r._id, { branch: storeBranchLabel });
        updatedRedemptions++;
      }
    }

    const vouchers = await ctx.db
      .query("issuedVouchers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    for (const iv of vouchers) {
      if (
        iv.applicableBranches.includes("Table T12") ||
        iv.applicableBranches.includes("GTS Main Floor")
      ) {
        const cleaned = iv.applicableBranches.filter(
          (b) => b !== "Table T12" && b !== "GTS Main Floor"
        );
        await ctx.db.patch(iv._id, {
          applicableBranches: cleaned.length > 0 ? cleaned : ["all"],
        });
        updatedVouchers++;
      }
    }

    const offers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    for (const o of offers) {
      if (
        o.redemptionConfig.applicableBranches.includes("Table T12") ||
        o.redemptionConfig.applicableBranches.includes("GTS Main Floor")
      ) {
        const cleaned = o.redemptionConfig.applicableBranches.filter(
          (b) => b !== "Table T12" && b !== "GTS Main Floor"
        );
        await ctx.db.patch(o._id, {
          redemptionConfig: {
            ...o.redemptionConfig,
            applicableBranches: cleaned.length > 0 ? cleaned : ["all"],
          },
        });
        updatedOffers++;
      }
    }

    return {
      organizationName: org.name,
      tableLabel,
      updatedRedemptions,
      updatedVouchers,
      updatedOffers,
    };
  },
});
