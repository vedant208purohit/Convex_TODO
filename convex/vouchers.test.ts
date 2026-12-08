/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import {
  normalizeSalesChannel,
  normalizeSalesChannels,
  validateOfferConfig,
} from "./voucherValidation";

const modules = import.meta.glob("./**/*.*s");

describe("Vouchers & Gift Cards Backend Engine (Subtask 01)", () => {
  // Helper to create an organization and admin user
  async function setupOrg(t: any, name: string, currency = "INR", country = "India") {
    const orgId = await t.mutation(api.organizations.create, {
      name,
    });

    const admin = t.withIdentity({
      name: `${name} Admin`,
      email: `admin@${name.toLowerCase().replace(/\s+/g, "")}.com`,
      subject: `clerk_admin_${name.toLowerCase().replace(/\s+/g, "_")}`,
    });

    // Set currency and country
    await admin.mutation(api.organizations.update, {
      id: orgId,
      defaultCurrency: currency,
      defaultCurrencySymbol: currency === "USD" ? "$" : currency === "AED" ? "AED" : "₹",
      country,
    });

    const cashier = t.withIdentity({
      name: `${name} Cashier`,
      email: `cashier@${name.toLowerCase().replace(/\s+/g, "")}.com`,
      subject: `clerk_cashier_${name.toLowerCase().replace(/\s+/g, "_")}`,
    });

    // Create cashier membership
    await t.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: `clerk_cashier_${name.toLowerCase().replace(/\s+/g, "_")}`,
      email: `cashier@${name.toLowerCase().replace(/\s+/g, "")}.com`,
      userType: ["cashier"],
      status: "active",
      userPermission: {
        cashier: { create: false, read: true, update: false, delete: false },
      },
    });

    return { orgId, admin, cashier };
  }

  // Helper to fund wallet and activate the voucher module for an org
  async function activateModuleForOrg(t: any, admin: any, orgId: any) {
    // 1. Initialize marketplace wallet
    await admin.mutation(api.marketplace.initializeMarketplace, {
      explicitOrgId: orgId,
    });

    // 2. Deposit funds to wallet (15,000)
    await admin.mutation(api.marketplace.topupWallet, {
      amount: 15000,
      paymentMethod: "upi",
      explicitOrgId: orgId,
    });

    // 3. Initiate module purchase via wallet
    const initRes = await admin.mutation(api.voucherModule.initiateModulePurchase, {
      paymentMethod: "wallet",
      explicitOrgId: orgId,
    });

    // 4. Verify module purchase
    await admin.mutation(api.voucherModule.verifyModulePurchase, {
      purchaseReference: initRes.purchaseReference,
      explicitOrgId: orgId,
    });

    // 5. Activate module
    const activateRes = await admin.mutation(api.voucherModule.activateVoucherModule, {
      purchaseReference: initRes.purchaseReference,
      explicitOrgId: orgId,
    });

    expect(activateRes.success).toBe(true);
    expect(activateRes.status).toBe("active");
    return initRes.purchaseReference;
  }

  // -----------------------------------------------------------------------
  // TEST 1: Module installation eligibility & details
  // -----------------------------------------------------------------------
  test("1. Module installation eligibility & details", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin, cashier } = await setupOrg(t, "Eligibility Bistro");

    // Retrieve module details
    const details = await admin.query(api.voucherModule.getModuleDetails, {
      explicitOrgId: orgId,
    });

    expect(details.module.slug).toBe("vouchers-gift-cards");
    expect(details.module.title).toBe("DEFX Vouchers & Gift Cards");
    expect(details.pricing.currency).toBe("INR");
    expect(details.installationStatus.isInstalled).toBe(false);
    expect(details.installationStatus.isActive).toBe(false);

    // Cashier cannot initiate purchase
    await expect(
      cashier.mutation(api.voucherModule.initiateModulePurchase, {
        paymentMethod: "wallet",
        explicitOrgId: orgId,
      })
    ).rejects.toThrow();
  });

  // -----------------------------------------------------------------------
  // TEST 2: Unverified payment cannot activate module
  // -----------------------------------------------------------------------
  test("2. Unverified payment cannot activate module", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Unverified Payment Bistro");

    await admin.mutation(api.marketplace.initializeMarketplace, {
      explicitOrgId: orgId,
    });

    // Attempting to activate with a fake or unverified purchase reference fails
    await expect(
      admin.mutation(api.voucherModule.activateVoucherModule, {
        purchaseReference: "FAKE-PURCHASE-REF-999",
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Cannot activate module: No verified successful purchase found/);

    // External gateway verification without signature fails
    const initRes = await admin.mutation(api.voucherModule.initiateModulePurchase, {
      paymentMethod: "razorpay",
      explicitOrgId: orgId,
    });

    await expect(
      admin.mutation(api.voucherModule.verifyModulePurchase, {
        purchaseReference: initRes.purchaseReference,
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/requires valid gateway payment ID and signature/);

    // Module remains unactivated
    const status = await admin.query(api.voucherModule.getModuleInstallationStatus, {
      explicitOrgId: orgId,
    });
    expect(status.isActive).toBe(false);
  });

  // -----------------------------------------------------------------------
  // TEST 3: Duplicate installation prevention
  // -----------------------------------------------------------------------
  test("3. Duplicate installation prevention", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Duplicate Prevention Cafe");

    await activateModuleForOrg(t, admin, orgId);

    // Attempting to initiate purchase again when already active throws error
    await expect(
      admin.mutation(api.voucherModule.initiateModulePurchase, {
        paymentMethod: "wallet",
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/already purchased and active/);
  });

  // -----------------------------------------------------------------------
  // TEST 4: Organization isolation
  // -----------------------------------------------------------------------
  test("4. Organization isolation", async () => {
    const t = convexTest(schema, modules);
    const orgA = await setupOrg(t, "Store Alpha");
    const orgB = await setupOrg(t, "Store Beta");

    await activateModuleForOrg(t, orgA.admin, orgA.orgId);
    await activateModuleForOrg(t, orgB.admin, orgB.orgId);

    // Org A creates an offer
    const offerA = await orgA.admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Alpha Exclusive 100",
      customerDisplayName: "Alpha Voucher ₹100",
      category: "promotional",
      purchasePrice: 8000,
      baseVoucherValue: 10000,
      bonusValue: 2000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: true,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["alpha-main"],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 10000,
        validityType: "relative",
        validityDurationDays: 30,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgA.orgId,
    });

    // Org B admin cannot access Org A's offer
    await expect(
      orgB.admin.query(api.voucherOffers.getVoucherOffer, {
        offerIdOrDocId: offerA.offerId,
        explicitOrgId: orgB.orgId,
      })
    ).rejects.toThrow();

    // Org B's offer list does NOT include Org A's offer
    const bList = await orgB.admin.query(api.voucherOffers.listVoucherOffers, {
      explicitOrgId: orgB.orgId,
    });
    expect(bList.offers.some((o: any) => o.offerId === offerA.offerId)).toBe(false);
  });

  // -----------------------------------------------------------------------
  // TEST 5: Offer creation
  // -----------------------------------------------------------------------
  test("5. Offer creation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Creation Store");
    await activateModuleForOrg(t, admin, orgId);

    const now = Date.now();
    const result = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Welcome Foodie Card",
      customerDisplayName: "₹500 Dining Gift Card",
      internalDescription: "New diner promotion",
      customerDescription: "Get ₹500 value for only ₹400",
      category: "promotional",
      purchasePrice: 40000,
      baseVoucherValue: 40000,
      bonusValue: 10000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        minimumOrderValue: 20000,
        minimumRedemptionAmount: 10000,
        maximumRedemptionAmountPerOrder: 50000,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: false,
        allowWithCoupons: true,
        entireStoreEligible: true,
        applicableBranches: ["main"],
        applicableSalesChannels: ["DineIn", "TakeAway"],
      },
      validityConfig: {
        offerStartDate: now,
        offerEndDate: now + 30 * 86400000,
        validityType: "relative",
        validityDurationDays: 60,
        totalIssueLimit: 500,
        maxPurchasesPerCustomer: 2,
        maxVouchersPerOrder: 2,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    expect(result.success).toBe(true);
    expect(result.offerId).toMatch(/^VO-\d+-\d+$/);

    const fetchResult = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: result.offerId,
      explicitOrgId: orgId,
    });

    expect(fetchResult.offer.status).toBe("draft");
    expect(fetchResult.offer.totalVoucherValue).toBe(50000); // 40000 + 10000
    expect(fetchResult.offer.internalName).toBe("Welcome Foodie Card");
  });

  // -----------------------------------------------------------------------
  // TEST 6: Draft updates
  // -----------------------------------------------------------------------
  test("6. Draft updates", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Draft Updates Store");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Initial Draft Title",
      customerDisplayName: "Initial Display Name",
      category: "general",
      purchasePrice: 10000,
      baseVoucherValue: 10000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now(),
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Update draft
    await admin.mutation(api.voucherOffers.saveVoucherOfferDraft, {
      offerIdOrDocId: created.offerId,
      internalName: "Updated Draft Title",
      bonusValue: 5000,
      explicitOrgId: orgId,
    });

    const updated = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    expect(updated.offer.internalName).toBe("Updated Draft Title");
    expect(updated.offer.totalVoucherValue).toBe(15000); // 10000 + 5000
    expect(updated.offer.latestDraftVersion).toBe(2);
  });

  // -----------------------------------------------------------------------
  // TEST 7: Total voucher value calculation (Backend invariant)
  // -----------------------------------------------------------------------
  test("7. Total voucher value calculation (Backend invariant)", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Calculation Store");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Math Invariant Check",
      customerDisplayName: "Value Test",
      category: "promotional",
      purchasePrice: 50000,
      baseVoucherValue: 60000,
      bonusValue: 15000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now(),
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    const fetched = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    // Invariant: total = base (60000) + bonus (15000) = 75000
    expect(fetched.offer.totalVoucherValue).toBe(75000);
  });

  // -----------------------------------------------------------------------
  // TEST 8: Invalid monetary values
  // -----------------------------------------------------------------------
  test("8. Invalid monetary values", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Monetary Test Store");
    await activateModuleForOrg(t, admin, orgId);

    // A. Rejects negative purchase price
    await expect(
      admin.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: "Negative Price",
        customerDisplayName: "Negative Price",
        category: "promotional",
        purchasePrice: -100,
        baseVoucherValue: 1000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: Date.now(),
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/non-negative integer/);

    // B. Rejects customer purchase price exceeding total voucher value
    await expect(
      admin.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: "Overpriced Voucher",
        customerDisplayName: "Overpriced Voucher",
        category: "promotional",
        purchasePrice: 20000, // Pays 20000 for 10000 value
        baseVoucherValue: 10000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: Date.now(),
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/cannot exceed total voucher value/);
  });

  // -----------------------------------------------------------------------
  // TEST 9: Invalid date ranges
  // -----------------------------------------------------------------------
  test("9. Invalid date ranges", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Date Validation Store");
    await activateModuleForOrg(t, admin, orgId);

    const now = Date.now();
    // End date before start date
    await expect(
      admin.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: "Inverted Dates",
        customerDisplayName: "Inverted Dates",
        category: "seasonal",
        purchasePrice: 5000,
        baseVoucherValue: 5000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: now + 50000,
          offerEndDate: now + 10000, // Earlier than start date!
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/cannot be earlier than offer start date/);
  });

  // -----------------------------------------------------------------------
  // TEST 10: Invalid redemption configurations
  // -----------------------------------------------------------------------
  test("10. Invalid redemption configurations", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Redemption Config Store");
    await activateModuleForOrg(t, admin, orgId);

    // Partial redemption false but multiple redemptions true
    await expect(
      admin.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: "Conflicting Redemptions",
        customerDisplayName: "Conflicting Redemptions",
        category: "general",
        purchasePrice: 10000,
        baseVoucherValue: 10000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: false,
          multipleRedemptions: true, // Contradiction!
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: Date.now(),
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Multiple redemptions cannot be enabled when partial redemption is disabled/);
  });

  // -----------------------------------------------------------------------
  // TEST 11: Publishing validation
  // -----------------------------------------------------------------------
  test("11. Publishing validation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Publish Validation Store");
    await activateModuleForOrg(t, admin, orgId);

    // Create a draft with zero base value
    const draft = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Incomplete Draft",
      customerDisplayName: "Incomplete Draft",
      category: "promotional",
      purchasePrice: 0,
      baseVoucherValue: 0, // Incomplete!
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now(),
        validityType: "relative",
        validityDurationDays: 0, // Missing duration!
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Publishing incomplete draft must fail
    await expect(
      admin.mutation(api.voucherOffers.publishVoucherOffer, {
        offerIdOrDocId: draft.offerId,
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Cannot publish incomplete offer/);

    // Fix draft terms
    await admin.mutation(api.voucherOffers.saveVoucherOfferDraft, {
      offerIdOrDocId: draft.offerId,
      baseVoucherValue: 50000,
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "relative",
        validityDurationDays: 30,
        customerEligibility: "all",
      },
      explicitOrgId: orgId,
    });

    // Publish succeeds and transitions to active
    const publishRes = await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: draft.offerId,
      explicitOrgId: orgId,
    });

    expect(publishRes.success).toBe(true);
    expect(publishRes.status).toBe("active");
    expect(publishRes.version).toBe(1);
  });

  // -----------------------------------------------------------------------
  // TEST 12: Scheduled offer activation
  // -----------------------------------------------------------------------
  test("12. Scheduled offer activation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Scheduled Activation Store");
    await activateModuleForOrg(t, admin, orgId);

    const now = Date.now();
    const futureStart = now + 10000; // 10 seconds in the future

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "New Year Celebration Pass",
      customerDisplayName: "New Year Pass",
      category: "seasonal",
      purchasePrice: 20000,
      baseVoucherValue: 25000,
      bonusValue: 5000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: futureStart,
        validityType: "relative",
        validityDurationDays: 60,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    // Schedule offer
    const scheduleRes = await admin.mutation(api.voucherOffers.scheduleVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    expect(scheduleRes.status).toBe("scheduled");

    // Fast-forward or trigger cron: set offer start date to past
    await admin.mutation(api.voucherOffers.updateVoucherOffer, {
      offerIdOrDocId: created.offerId,
      validityConfig: {
        offerStartDate: now - 5000, // now past
        validityType: "relative",
        validityDurationDays: 60,
        customerEligibility: "all",
      },
      explicitOrgId: orgId,
    });

    // Manually run cron lifecycle processing
    const cronResult = await t.mutation(internal.voucherOffers.processScheduledOfferLifecycle, {});
    expect(cronResult.activatedCount).toBeGreaterThanOrEqual(1);

    const updated = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(updated.offer.status).toBe("active");
  });

  // -----------------------------------------------------------------------
  // TEST 13: Pausing and resuming
  // -----------------------------------------------------------------------
  test("13. Pausing and resuming", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Pause Resume Store");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Pauseable Offer",
      customerDisplayName: "Pauseable Voucher",
      category: "promotional",
      purchasePrice: 10000,
      baseVoucherValue: 12000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    // Pause offer
    const pauseRes = await admin.mutation(api.voucherOffers.pauseVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(pauseRes.status).toBe("paused");

    const paused = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(paused.effectiveStatus).toBe("paused");

    // Resume offer
    const resumeRes = await admin.mutation(api.voucherOffers.resumeVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(resumeRes.status).toBe("active");
  });

  // -----------------------------------------------------------------------
  // TEST 14: Expired offer restrictions
  // -----------------------------------------------------------------------
  test("14. Expired offer restrictions", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Expired Offer Store");
    await activateModuleForOrg(t, admin, orgId);

    const now = Date.now();
    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Flash Sale Voucher",
      customerDisplayName: "Flash Voucher",
      category: "promotional",
      purchasePrice: 5000,
      baseVoucherValue: 10000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: now - 10000,
        offerEndDate: now - 1000, // Sales period already ended!
        validityType: "relative",
        validityDurationDays: 30,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Publish offer so it is an active published offer
    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    const offer = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(offer.effectiveStatus).toBe("expired");

    // Trigger cron
    await t.mutation(internal.voucherOffers.processScheduledOfferLifecycle, {});

    // Cannot update expired offer
    await expect(
      admin.mutation(api.voucherOffers.updateVoucherOffer, {
        offerIdOrDocId: created.offerId,
        internalName: "Try Updating Expired",
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Cannot update an expired offer/);
  });

  // -----------------------------------------------------------------------
  // TEST 15: Archived offer restrictions
  // -----------------------------------------------------------------------
  test("15. Archived offer restrictions", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Archived Offer Store");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Old Holiday Promo",
      customerDisplayName: "Old Promo",
      category: "seasonal",
      purchasePrice: 10000,
      baseVoucherValue: 10000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 5000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Archive
    const archRes = await admin.mutation(api.voucherOffers.archiveVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(archRes.status).toBe("archived");

    // Cannot publish an archived offer
    await expect(
      admin.mutation(api.voucherOffers.publishVoucherOffer, {
        offerIdOrDocId: created.offerId,
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Cannot publish an archived offer/);

    // Cannot update an archived offer
    await expect(
      admin.mutation(api.voucherOffers.updateVoucherOffer, {
        offerIdOrDocId: created.offerId,
        internalName: "Try Update Archived",
        explicitOrgId: orgId,
      })
    ).rejects.toThrow(/Cannot update an archived offer/);
  });

  // -----------------------------------------------------------------------
  // TEST 16: Offer duplication
  // -----------------------------------------------------------------------
  test("16. Offer duplication", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Duplication Store");
    await activateModuleForOrg(t, admin, orgId);

    const source = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Template Festival Voucher",
      customerDisplayName: "Diwali Special ₹1,000",
      category: "event",
      purchasePrice: 80000,
      baseVoucherValue: 100000,
      bonusValue: 20000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: true,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["branch-a"],
        applicableSalesChannels: ["DineIn", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now(),
        validityType: "relative",
        validityDurationDays: 45,
        customerEligibility: "vip",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    // Duplicate
    const dupResult = await admin.mutation(api.voucherOffers.duplicateVoucherOffer, {
      offerIdOrDocId: source.offerId,
      newInternalName: "Holi Special 2027",
      explicitOrgId: orgId,
    });

    expect(dupResult.success).toBe(true);
    expect(dupResult.offerId).not.toBe(source.offerId);

    const duplicated = await admin.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: dupResult.offerId,
      explicitOrgId: orgId,
    });

    expect(duplicated.offer.status).toBe("draft");
    expect(duplicated.offer.internalName).toBe("Holi Special 2027");
    expect(duplicated.offer.totalVoucherValue).toBe(120000); // 100000 + 20000
    expect(duplicated.offer.redemptionConfig.applicableSalesChannels).toContain("QROrdering");
  });

  // -----------------------------------------------------------------------
  // TEST 17: Published version immutability
  // -----------------------------------------------------------------------
  test("17. Published version immutability", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Immutability Store");
    await activateModuleForOrg(t, admin, orgId);

    // 1. Create and publish Version 1
    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Immutable Terms Voucher",
      customerDisplayName: "Original Terms Card",
      category: "promotional",
      purchasePrice: 50000,
      baseVoucherValue: 50000,
      bonusValue: 10000,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "relative",
        validityDurationDays: 30,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    const pub1 = await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });
    expect(pub1.version).toBe(1);

    // 2. Edit published offer -> automatically creates Version 2
    const editRes = await admin.mutation(api.voucherOffers.updateVoucherOffer, {
      offerIdOrDocId: created.offerId,
      baseVoucherValue: 70000, // increased base value
      bonusValue: 20000, // increased bonus
      changeSummary: "Upgraded benefits to v2",
      explicitOrgId: orgId,
    });
    expect(editRes.version).toBe(2);

    // 3. Version history inspection
    const history = await admin.query(api.voucherOffers.getVoucherOfferVersionHistory, {
      offerIdOrDocId: created.offerId,
      explicitOrgId: orgId,
    });

    expect(history.length).toBe(2);

    const v1 = history.find((h: any) => h.version === 1);
    const v2 = history.find((h: any) => h.version === 2);

    // Version 1 financial snapshot remains 100% frozen
    expect(v1?.financialSnapshot.baseVoucherValue).toBe(50000);
    expect(v1?.financialSnapshot.bonusValue).toBe(10000);
    expect(v1?.financialSnapshot.totalVoucherValue).toBe(60000);

    // Version 2 reflects updated values
    expect(v2?.financialSnapshot.baseVoucherValue).toBe(70000);
    expect(v2?.financialSnapshot.bonusValue).toBe(20000);
    expect(v2?.financialSnapshot.totalVoucherValue).toBe(90000);
  });

  // -----------------------------------------------------------------------
  // TEST 18: Audit log creation
  // -----------------------------------------------------------------------
  test("18. Audit log creation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Audit Log Store");
    await activateModuleForOrg(t, admin, orgId);

    // Create offer
    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Audited Voucher",
      customerDisplayName: "Audit Test",
      category: "general",
      purchasePrice: 10000,
      baseVoucherValue: 10000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 500,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Pause offer
    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: offer.offerId,
      explicitOrgId: orgId,
    });
    await admin.mutation(api.voucherOffers.pauseVoucherOffer, {
      offerIdOrDocId: offer.offerId,
      explicitOrgId: orgId,
    });

    // Query audit logs
    const logs = await admin.query(api.voucherAudit.listVoucherAuditLogs, {
      explicitOrgId: orgId,
    });

    const actions = logs.map((l: any) => l.action);
    expect(actions).toContain("module_purchase_initiated");
    expect(actions).toContain("module_activated");
    expect(actions).toContain("offer_created");
    expect(actions).toContain("offer_published");
    expect(actions).toContain("offer_paused");
  });

  // -----------------------------------------------------------------------
  // TEST 19: Unauthorized staff operations
  // -----------------------------------------------------------------------
  test("19. Unauthorized staff operations", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin, cashier } = await setupOrg(t, "RBAC Security Store");
    await activateModuleForOrg(t, admin, orgId);

    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Privileged Offer",
      customerDisplayName: "Privileged Offer",
      category: "promotional",
      purchasePrice: 5000,
      baseVoucherValue: 5000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now(),
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
      explicitOrgId: orgId,
    });

    // Cashier cannot create offers
    await expect(
      cashier.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: "Cashier Rogue Offer",
        customerDisplayName: "Rogue",
        category: "promotional",
        purchasePrice: 1000,
        baseVoucherValue: 1000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: Date.now(),
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      })
    ).rejects.toThrow();

    // Cashier cannot pause offers
    await expect(
      cashier.mutation(api.voucherOffers.pauseVoucherOffer, {
        offerIdOrDocId: offer.offerId,
        explicitOrgId: orgId,
      })
    ).rejects.toThrow();

    // Cashier CAN view offers (member read permission)
    const cashierView = await cashier.query(api.voucherOffers.getVoucherOffer, {
      offerIdOrDocId: offer.offerId,
      explicitOrgId: orgId,
    });
    expect(cashierView.offer.internalName).toBe("Privileged Offer");
  });

  // -----------------------------------------------------------------------
  // TEST 20: Pagination and filtering
  // -----------------------------------------------------------------------
  test("20. Pagination and filtering", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Pagination Store");
    await activateModuleForOrg(t, admin, orgId);

    // Create 5 offers with different categories and prices
    for (let i = 1; i <= 5; i++) {
      await admin.mutation(api.voucherOffers.createVoucherOffer, {
        internalName: `Offer Number ${i}`,
        customerDisplayName: `Card ${i}`,
        category: i % 2 === 0 ? "seasonal" : "promotional",
        purchasePrice: i * 10000,
        baseVoucherValue: i * 10000,
        bonusValue: 0,
        redemptionConfig: {
          partialRedemption: true,
          multipleRedemptions: true,
          multipleVouchersPerOrder: false,
          allowWithOtherPromotions: false,
          allowWithCoupons: false,
          entireStoreEligible: true,
          applicableBranches: [],
          applicableSalesChannels: ["DineIn"],
        },
        validityConfig: {
          offerStartDate: Date.now() + i * 1000,
          validityType: "no_expiry",
          customerEligibility: "all",
        },
        giftingConfig: {
          selfPurchaseEnabled: true,
          giftingEnabled: false,
          bothEnabled: false,
        },
        explicitOrgId: orgId,
      });
    }

    // 1. Pagination check (pageSize = 2, page = 1)
    const p1 = await admin.query(api.voucherOffers.listVoucherOffers, {
      explicitOrgId: orgId,
      page: 1,
      pageSize: 2,
    });
    expect(p1.offers.length).toBe(2);
    expect(p1.total).toBe(5);
    expect(p1.totalPages).toBe(3);

    // 2. Category filtering
    const seasonal = await admin.query(api.voucherOffers.listVoucherOffers, {
      explicitOrgId: orgId,
      category: "seasonal",
    });
    expect(seasonal.offers.length).toBe(2); // Offers 2 and 4

    // 3. Search filtering
    const search = await admin.query(api.voucherOffers.listVoucherOffers, {
      explicitOrgId: orgId,
      searchQuery: "Number 3",
    });
    expect(search.offers.length).toBe(1);
    expect(search.offers[0].internalName).toBe("Offer Number 3");

    // 4. Sorting (price_asc)
    const sorted = await admin.query(api.voucherOffers.listVoucherOffers, {
      explicitOrgId: orgId,
      sortBy: "price_asc",
    });
    expect(sorted.offers[0].purchasePrice).toBe(10000);
    expect(sorted.offers[4].purchasePrice).toBe(50000);

    // 5. Analytics query check
    const analytics = await admin.query(api.voucherOffers.getVoucherOverviewAnalytics, {
      explicitOrgId: orgId,
    });
    expect(analytics.totalOffersCount).toBe(5);
    expect(analytics.draftOffersCount).toBe(5);
    expect(analytics.totalVouchersSold).toBe(0); // Real record derived = 0
  });

  test("21. Canonical sales channel normalization and exact channel matching", async () => {
    expect(normalizeSalesChannel("Dine In")).toBe("DineIn");
    expect(normalizeSalesChannel("dine_in")).toBe("DineIn");
    expect(normalizeSalesChannel("dine-in")).toBe("DineIn");
    expect(normalizeSalesChannel("Takeaway")).toBe("TakeAway");
    expect(normalizeSalesChannel("Take Away")).toBe("TakeAway");
    expect(normalizeSalesChannel("take_away")).toBe("TakeAway");
    expect(normalizeSalesChannel("Delivery")).toBe("Delivery");
    expect(normalizeSalesChannel("Scheduled Pickup")).toBe("ScheduledPickup");
    expect(normalizeSalesChannel("scheduled_pickup")).toBe("ScheduledPickup");
    expect(normalizeSalesChannel("Scheduled Delivery")).toBe("ScheduledDelivery");
    expect(normalizeSalesChannel("scheduled_delivery")).toBe("ScheduledDelivery");
    expect(normalizeSalesChannel("QR Ordering")).toBe("QROrdering");
    expect(normalizeSalesChannel("qr_ordering")).toBe("QROrdering");
    expect(normalizeSalesChannel("CustomerWebsite")).toBe("QROrdering");
    expect(normalizeSalesChannel("Customer Website")).toBe("QROrdering");
    expect(normalizeSalesChannel("web")).toBe("QROrdering");
    expect(normalizeSalesChannel("CashierPOS")).toBe("POS");
    expect(normalizeSalesChannel("Cashier POS")).toBe("POS");
    expect(normalizeSalesChannel("cashier_pos")).toBe("POS");
    expect(normalizeSalesChannel("pos")).toBe("POS");

    expect(
      normalizeSalesChannels(["Dine In", "dine_in", "Takeaway", "Customer Website", "pos"])
    ).toEqual(["DineIn", "TakeAway", "QROrdering", "POS"]);

    expect(normalizeSalesChannels(["all"])).toEqual([
      "DineIn",
      "TakeAway",
      "Delivery",
      "QROrdering",
      "POS",
    ]);

    const unknownValidation = validateOfferConfig({
      redemptionConfig: {
        applicableSalesChannels: normalizeSalesChannels(["Dine In", "UnknownChannel"]),
      },
    });
    expect(unknownValidation.isValid).toBe(false);
    expect(unknownValidation.errors).toContain("Invalid sales channel: 'UnknownChannel'.");

    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Channel Norm Org");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "QR Only Offer",
      customerDisplayName: "QR Only Gift Card",
      category: "gift",
      purchasePrice: 50000,
      baseVoucherValue: 50000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["Customer Website", "qr_ordering", "Cashier POS"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
    });

    const fetched = await admin.query(api.voucherOffers.getVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });
    expect(fetched.offer.redemptionConfig.applicableSalesChannels).toEqual([
      "QROrdering",
      "POS",
    ]);

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });

    // QROrdering should match, TakeAway and Delivery should NOT match
    const qrOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "QROrdering",
    });
    expect(qrOffers.length).toBe(1);

    const takeawayOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "TakeAway",
    });
    expect(takeawayOffers.length).toBe(0);

    const deliveryOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "Delivery",
    });
    expect(deliveryOffers.length).toBe(0);
  });

  // -----------------------------------------------------------------------
  // TEST 19: Org-level applicableOrderTypes & bill/cap limits enforcement
  // -----------------------------------------------------------------------
  test("19. Enforces org applicableOrderTypes, minBillRequirementPaise, and maxPerOrderUsagePaise", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Policy Enforcement Bistro");
    await activateModuleForOrg(t, admin, orgId);

    // Disable Delivery, keep Dine-In & Takeaway, set Min Bill ₹500 (50000) & Max Cap ₹2,000 (200000)
    await admin.mutation(api.voucherModule.updateOrganizationVoucherSettings, {
      explicitOrgId: orgId,
      policyConfig: {
        validityUnit: "days",
        allowCampaignOverrides: true,
        usageType: "multiple",
        purchaseMode: "self",
        redemptionTouchpoints: ["Customer QR Ordering", "POS Cashier"],
        minBillRequirementPaise: 50000,
        maxPerOrderUsagePaise: 200000,
        allowStacking: false,
        allowMultipleVouchers: false,
        allowPartialRedemption: true,
        applicableOrderTypes: ["dine_in", "takeaway"],
        branchScope: "all",
        selectedBranches: [],
        menuScope: "entire",
      },
    });

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "All Channel Offer",
      customerDisplayName: "All Channel Gift Card",
      category: "gift",
      purchasePrice: 300000,
      baseVoucherValue: 300000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });

    // 1. Delivery is disabled at org level -> listPublishedVoucherOffers returns []
    const deliveryOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "Delivery",
    });
    expect(deliveryOffers.length).toBe(0);

    // DineIn & TakeAway remain visible
    const dineInOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "DineIn",
    });
    expect(dineInOffers.length).toBe(1);

    const takeawayOffers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "TakeAway",
    });
    expect(takeawayOffers.length).toBe(1);

    // 2. Purchase on Delivery is rejected
    await expect(
      t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
        organizationId: orgId,
        offerId: created.offerId,
        isGift: false,
        buyerName: "Test Guest",
        buyerPhone: "+919876543210",
        salesChannel: "Delivery",
      })
    ).rejects.toThrow(/Delivery/i);

    // 3. Seed an issued voucher and test validateVoucherForQrOrder + createQrVoucherReservation
    const offerDoc = await t.run(async (ctx) => {
      return await ctx.db
        .query("voucherOffers")
        .withIndex("by_org_and_offer_id", (q) =>
          q.eq("organizationId", orgId).eq("offerId", created.offerId)
        )
        .first();
    });
    expect(offerDoc).toBeTruthy();

    await t.run(async (ctx) => {
      const purDocId = await ctx.db.insert("voucherPurchases", {
        organizationId: orgId,
        purchaseId: "PUR-POLICY-001",
        offerId: created.offerId,
        offerDocId: offerDoc!._id,
        offerVersion: 1,
        offerName: "All Channel Gift Card",
        buyerName: "Test Guest",
        buyerPhone: "+919876543210",
        isGift: false,
        purchaseAmount: 300000,
        baseVoucherValue: 300000,
        bonusValue: 0,
        totalVoucherValue: 300000,
        currency: "INR",
        paymentStatus: "successful",
        paymentMethod: "mock",
        purchasedAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      await ctx.db.insert("issuedVouchers", {
        organizationId: orgId,
        offerDocId: offerDoc!._id,
        offerId: created.offerId,
        offerVersion: 1,
        offerName: "All Channel Gift Card",
        voucherCode: "GFT-POLICY-001",
        purchaseId: "PUR-POLICY-001",
        purchaseDocId: purDocId,
        originalValue: 300000,
        baseValue: 300000,
        bonusValue: 0,
        redeemedValue: 0,
        remainingBalance: 300000,
        currency: "INR",
        status: "active",
        isBlocked: false,
        redemptionCount: 0,
        currentOwnerPhone: "+919876543210",
        currentOwnerName: "Test Guest",
        buyerPhone: "+919876543210",
        buyerName: "Test Guest",
        isGift: false,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery"],
        issuedAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    // Delivery validation fails due to org applicableOrderTypes
    const deliveryValidation = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: "GFT-POLICY-001",
      customerPhone: "+919876543210",
      orderTotalMinorUnits: 100000,
      salesChannel: "Delivery",
    });
    expect(deliveryValidation.isValid).toBe(false);
    expect(deliveryValidation.error).toMatch(/Delivery/i);

    // Delivery reservation throws
    await expect(
      t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
        explicitOrgId: orgId,
        voucherCode: "GFT-POLICY-001",
        customerPhone: "+919876543210",
        orderTotalMinorUnits: 100000,
        channel: "Delivery",
      })
    ).rejects.toThrow(/Delivery/i);

    // Min bill ₹500: ₹400 (40000) fails
    const belowMinBill = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: "GFT-POLICY-001",
      customerPhone: "+919876543210",
      orderTotalMinorUnits: 40000,
      salesChannel: "DineIn",
    });
    expect(belowMinBill.isValid).toBe(false);
    expect(belowMinBill.error).toMatch(/Minimum bill/i);

    // Max cap ₹2,000: ₹2,500 (250000) caps applicableDiscount at 200000
    const cappedValidation = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: "GFT-POLICY-001",
      customerPhone: "+919876543210",
      orderTotalMinorUnits: 250000,
      salesChannel: "TakeAway",
    });
    expect(cappedValidation.isValid).toBe(true);
    expect(cappedValidation.applicableDiscount).toBe(200000);
    expect(cappedValidation.remainingCustomerPayable).toBe(50000);

    const reservation = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode: "GFT-POLICY-001",
      customerPhone: "+919876543210",
      orderTotalMinorUnits: 250000,
      channel: "TakeAway",
    });
    expect(reservation.reservedAmount).toBe(200000);
  });

  // -----------------------------------------------------------------------
  // TEST 20: Paused offer exclusion & checkout blocking + reactivation sync
  // -----------------------------------------------------------------------
  test("20. Paused gift cards are excluded from customer listings, rejected at purchase/issuance, and restored on resume", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Pause Sync Bistro");
    await activateModuleForOrg(t, admin, orgId);

    const created = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "Pause Test Card",
      customerDisplayName: "Pause Test Gift Card",
      category: "gift",
      purchasePrice: 100000,
      baseVoucherValue: 100000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });

    // 1. Active offer appears in customer listing
    const activeListings = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "DineIn",
    });
    expect(activeListings.length).toBe(1);
    expect(activeListings[0].offerId).toBe(created.offerId);

    // Customer initiates pending checkout before pause
    const pendingPurchase = await t.mutation(
      api.voucherCustomerOffers.createCustomerVoucherPurchase,
      {
        organizationId: orgId,
        offerId: created.offerId,
        isGift: false,
        buyerName: "Guest One",
        buyerPhone: "+919876543210",
        salesChannel: "DineIn",
      }
    );

    // 2. Admin pauses offer -> disappears from customer listing, blocks new purchase & pending confirmation
    await admin.mutation(api.voucherOffers.pauseVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });

    const pausedListings = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "DineIn",
    });
    expect(pausedListings.length).toBe(0);

    await expect(
      t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
        organizationId: orgId,
        offerId: created.offerId,
        isGift: false,
        buyerName: "Guest Two",
        buyerPhone: "+919876543211",
        salesChannel: "DineIn",
      })
    ).rejects.toThrow(/unavailable|not published/i);

    const purchaseStatus = await t.query(api.voucherCustomerOffers.getVoucherPurchase, {
      organizationId: orgId,
      purchaseId: pendingPurchase.purchaseId,
    });
    expect(purchaseStatus?.offerDetails?.offerStatus).toBe("paused");
    expect(purchaseStatus?.offerDetails?.isOfferAvailable).toBe(false);

    await expect(
      t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
        organizationId: orgId,
        purchaseId: pendingPurchase.purchaseId,
        paymentReference: "PAY-PAUSED-001",
      })
    ).rejects.toThrow(/paused|unavailable/i);

    // 3. Admin resumes offer -> reappears and issuance succeeds
    await admin.mutation(api.voucherOffers.resumeVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: created.offerId,
    });

    const resumedListings = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "DineIn",
    });
    expect(resumedListings.length).toBe(1);

    const issued = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: pendingPurchase.purchaseId,
      paymentReference: "PAY-RESUMED-001",
    });
    expect(issued.success).toBe(true);
    expect(issued.voucherCode).toBeTruthy();
  });

  // -----------------------------------------------------------------------
  // TEST 21: View All Issued Vouchers sync with live offers & org isolation
  // -----------------------------------------------------------------------
  test("21. listIssuedVouchers syncs live offer name, status, issued count, and isolates stores", async () => {
    const t = convexTest(schema, modules);
    const storeA = await setupOrg(t, "Store Alpha Issued");
    const storeB = await setupOrg(t, "Store Beta Issued");
    await activateModuleForOrg(t, storeA.admin, storeA.orgId);
    await activateModuleForOrg(t, storeB.admin, storeB.orgId);

    const offerA = await storeA.admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: storeA.orgId,
      internalName: "Alpha Card",
      customerDisplayName: "Alpha Original Name",
      category: "gift",
      purchasePrice: 50000,
      baseVoucherValue: 50000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });
    await storeA.admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: storeA.orgId,
      offerIdOrDocId: offerA.offerId,
    });

    const offerB = await storeB.admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: storeB.orgId,
      internalName: "Beta Card",
      customerDisplayName: "Beta Secret Card",
      category: "gift",
      purchasePrice: 50000,
      baseVoucherValue: 50000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });
    await storeB.admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: storeB.orgId,
      offerIdOrDocId: offerB.offerId,
    });

    // Issue one voucher in Store A and one in Store B
    const purA = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: storeA.orgId,
      offerId: offerA.offerId,
      isGift: false,
      buyerName: "Alice A",
      buyerPhone: "+919000000001",
    });
    await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: storeA.orgId,
      purchaseId: purA.purchaseId,
      paymentReference: "PAY-A-1",
    });

    const purB = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: storeB.orgId,
      offerId: offerB.offerId,
      isGift: false,
      buyerName: "Bob B",
      buyerPhone: "+919000000002",
    });
    await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: storeB.orgId,
      purchaseId: purB.purchaseId,
      paymentReference: "PAY-B-1",
    });

    // Edit & pause Store A's offer
    await storeA.admin.mutation(api.voucherOffers.updateVoucherOffer, {
      explicitOrgId: storeA.orgId,
      offerIdOrDocId: offerA.offerId,
      customerDisplayName: "Alpha Updated Name",
    });
    await storeA.admin.mutation(api.voucherOffers.pauseVoucherOffer, {
      explicitOrgId: storeA.orgId,
      offerIdOrDocId: offerA.offerId,
    });

    const issuedA = await storeA.admin.query(api.voucherAdminIssued.listIssuedVouchers, {
      explicitOrgId: storeA.orgId,
      offerId: offerA.offerId,
    });
    expect(issuedA.total).toBe(1);
    expect(issuedA.items[0].offerName).toBe("Alpha Updated Name");
    expect(issuedA.items[0].offerStatus).toBe("paused");
    expect(issuedA.items[0].offerTotalIssued).toBe(1);

    // Store B isolation check
    const issuedB = await storeB.admin.query(api.voucherAdminIssued.listIssuedVouchers, {
      explicitOrgId: storeB.orgId,
    });
    expect(issuedB.total).toBe(1);
    expect(issuedB.items[0].offerName).toBe("Beta Secret Card");
  });

  // -----------------------------------------------------------------------
  // TEST 22: Unified Customer Voucher Ledger accuracy, deduplication & isolation
  // -----------------------------------------------------------------------
  test("22. getUnifiedCustomerVoucherLedger returns real offerName, signed amounts, accurate running balances, and store isolation", async () => {
    const t = convexTest(schema, modules);
    const storeA = await setupOrg(t, "Ledger Store Alpha");
    const storeB = await setupOrg(t, "Ledger Store Beta");
    await activateModuleForOrg(t, storeA.admin, storeA.orgId);
    await activateModuleForOrg(t, storeB.admin, storeB.orgId);

    const offerA = await storeA.admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: storeA.orgId,
      internalName: "Chef Tasting Pass",
      customerDisplayName: "Chef Tasting Pass",
      category: "gift",
      purchasePrice: 100000,
      baseVoucherValue: 100000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });
    await storeA.admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: storeA.orgId,
      offerIdOrDocId: offerA.offerId,
    });

    const phone = "+919888777666";
    const pur = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: storeA.orgId,
      offerId: offerA.offerId,
      isGift: false,
      buyerName: "Ledger Guest",
      buyerPhone: phone,
    });
    const issued = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: storeA.orgId,
      purchaseId: pur.purchaseId,
      paymentReference: "PAY-LEDGER-1",
    });

    // Partial redemption of ₹400 (40000 paise)
    const reservation = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: storeA.orgId,
      voucherCode: issued.voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 40000,
      channel: "QROrdering",
    });
    await t.mutation(api.voucherSharedEngine.commitQrVoucherRedemption, {
      explicitOrgId: storeA.orgId,
      reservationId: reservation.reservationId,
      orderId: "ORD-LEDGER-400",
    });

    const ledgerA = await t.query(api.voucherLedger.getUnifiedCustomerVoucherLedger, {
      explicitOrgId: storeA.orgId,
      customerPhone: phone,
      channel: "all",
    });
    expect(ledgerA.length).toBe(2);

    // Sorted newest first: redemption (-40000 -> balanceAfter 60000), then issuance (+100000 -> balanceAfter 100000)
    expect(ledgerA[0].transactionType).toBe("partial_redemption");
    expect(ledgerA[0].offerName).toBe("Chef Tasting Pass");
    expect(ledgerA[0].amount).toBe(-40000);
    expect(ledgerA[0].balanceAfter).toBe(60000);
    expect(ledgerA[0].orderId).toBe("ORD-LEDGER-400");

    expect(ledgerA[1].transactionType).toBe("issuance");
    expect(ledgerA[1].offerName).toBe("Chef Tasting Pass");
    expect(ledgerA[1].amount).toBe(100000);
    expect(ledgerA[1].balanceAfter).toBe(100000);

    // Store B sees 0 entries for the same phone
    const ledgerB = await t.query(api.voucherLedger.getUnifiedCustomerVoucherLedger, {
      explicitOrgId: storeB.orgId,
      customerPhone: phone,
      channel: "all",
    });
    expect(ledgerB.length).toBe(0);
  });

  // -----------------------------------------------------------------------
  // TEST 23: Reconciles completed voucherRedemptions & excludes failed ones
  // -----------------------------------------------------------------------
  test("23. Reconciles completed voucherRedemptions into ledger without duplicates and excludes failed redemptions", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Redemption Sync Bistro");
    await activateModuleForOrg(t, admin, orgId);

    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "Royal Dining Gift Card",
      customerDisplayName: "Royal Dining Gift Card",
      category: "gift",
      purchasePrice: 200000,
      baseVoucherValue: 200000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "POS", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });
    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: offer.offerId,
    });

    const phone = "+919777666555";
    const pur = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId: offer.offerId,
      isGift: false,
      buyerName: "Redemption Guest",
      buyerPhone: phone,
    });
    const issued = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: pur.purchaseId,
      paymentReference: "PAY-RDM-SYNC-1",
    });

    // Simulate a legacy/orders.ts completed redemption row + a failed redemption row
    await t.run(async (ctx) => {
      const voucherDoc = await ctx.db.get(issued.voucherId);
      await ctx.db.insert("voucherRedemptions", {
        organizationId: orgId,
        redemptionId: "RDM-ORDERS-101",
        voucherCode: issued.voucherCode,
        voucherDocId: issued.voucherId,
        offerId: offer.offerId,
        offerDocId: voucherDoc!.offerDocId,
        offerVersion: 1,
        offerName: "Royal Dining Gift Card",
        orderId: "ORD-POS-101",
        branch: "main",
        channel: "POS",
        redeemedAmount: 75000,
        previousBalance: 200000,
        remainingBalance: 125000,
        currency: "INR",
        originalBuyerName: "Redemption Guest",
        originalBuyerPhone: phone,
        currentOwnerName: "Redemption Guest",
        currentOwnerPhone: phone,
        redeemedByName: "Redemption Guest",
        redeemedByPhone: phone,
        status: "completed",
        redeemedAt: Date.now() + 1000,
        createdAt: Date.now() + 1000,
      });

      await ctx.db.insert("voucherRedemptions", {
        organizationId: orgId,
        redemptionId: "RDM-FAILED-102",
        voucherCode: issued.voucherCode,
        voucherDocId: issued.voucherId,
        offerId: offer.offerId,
        offerDocId: voucherDoc!.offerDocId,
        offerVersion: 1,
        offerName: "Royal Dining Gift Card",
        orderId: "ORD-POS-FAILED",
        branch: "main",
        channel: "POS",
        redeemedAmount: 50000,
        previousBalance: 125000,
        remainingBalance: 75000,
        currency: "INR",
        originalBuyerName: "Redemption Guest",
        originalBuyerPhone: phone,
        currentOwnerName: "Redemption Guest",
        currentOwnerPhone: phone,
        redeemedByName: "Redemption Guest",
        redeemedByPhone: phone,
        status: "failed",
        redeemedAt: Date.now() + 2000,
        createdAt: Date.now() + 2000,
      });
    });

    const ledger = await t.query(api.voucherLedger.getUnifiedCustomerVoucherLedger, {
      explicitOrgId: orgId,
      customerPhone: phone,
      channel: "all",
    });

    // Should have 2 entries: completed redemption + issuance (failed is excluded)
    expect(ledger.length).toBe(2);
    expect(ledger[0].redemptionId).toBe("RDM-ORDERS-101");
    expect(ledger[0].offerName).toBe("Royal Dining Gift Card");
    expect(ledger[0].amount).toBe(-75000);
    expect(ledger[0].balanceAfter).toBe(125000);
    expect(ledger[0].orderId).toBe("ORD-POS-101");

    expect(ledger[1].transactionType).toBe("issuance");
    expect(ledger[1].offerName).toBe("Royal Dining Gift Card");
    expect(ledger[1].amount).toBe(200000);
    expect(ledger[1].balanceAfter).toBe(200000);
  });

  // -----------------------------------------------------------------------
  // TEST 24: 5+ Gift cards purchased across pos-user & phone variants sync to Cashier
  // -----------------------------------------------------------------------
  test("24. Customer with 5+ purchased gift cards across phone variants sees all active cards in Cashier immediately", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupOrg(t, "Omnichannel Sync Cafe");
    await activateModuleForOrg(t, admin, orgId);

    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "Omnichannel Gift Card",
      customerDisplayName: "Omnichannel Gift Card",
      category: "gift",
      purchasePrice: 50000,
      baseVoucherValue: 50000,
      bonusValue: 0,
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: false,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "POS", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "no_expiry",
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: false,
        bothEnabled: false,
      },
    });
    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: offer.offerId,
    });

    // Purchase 3 gift cards with "+919876543210" and 2 latest via pos-user stripped formats
    const phones = [
      "+919876543210",
      "+919876543210",
      "+919876543210",
      "919876543210",
      "9876543210",
    ];
    const issuedCodes: string[] = [];
    for (let i = 0; i < phones.length; i++) {
      const pur = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
        organizationId: orgId,
        offerId: offer.offerId,
        isGift: false,
        buyerName: "Multi Card Guest",
        buyerPhone: phones[i],
      });
      const res = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
        organizationId: orgId,
        purchaseId: pur.purchaseId,
        paymentReference: `PAY-MULTI-${i + 1}`,
      });
      issuedCodes.push(res.voucherCode);
    }

    // Add 1 blocked voucher that must NOT show as active
    const blockedPur = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId: offer.offerId,
      isGift: false,
      buyerName: "Multi Card Guest",
      buyerPhone: "9876543210",
    });
    const blockedRes = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: blockedPur.purchaseId,
      paymentReference: "PAY-MULTI-BLOCKED",
    });
    await admin.mutation(api.voucherAdminIssued.blockIssuedVoucher, {
      explicitOrgId: orgId,
      voucherCodeOrId: blockedRes.voucherCode,
      reason: "Test blocked exclusion",
    });

    // Both pos-user wallet and pos-default Cashier must see all 5 active vouchers
    const userVouchers = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: "+919876543210",
      filter: "active",
    });
    expect(userVouchers.length).toBe(5);

    const cashierSummary = await admin.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: "+919876543210",
      }
    );
    expect(cashierSummary.activeVouchersCount).toBe(5);
    expect(cashierSummary.totalAvailableBalance).toBe(250000);

    const cashierVouchers = await admin.query(
      api.voucherCashierCustomer.listCashierCustomerVouchers,
      {
        explicitOrgId: orgId,
        customerPhone: "+919876543210",
        filter: "active",
      }
    );
    expect(cashierVouchers.length).toBe(5);

    // Cashier can also initiate OTP redemption on the latest pos-user card (stored as "9876543210")
    const otpRes = await admin.mutation(
      api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp,
      {
        explicitOrgId: orgId,
        voucherCode: issuedCodes[4],
        customerPhone: "+919876543210",
        orderTotalMinorUnits: 30000,
      }
    );
    expect(otpRes.success).toBe(true);
    expect(otpRes.requestedRedeemAmount).toBe(30000);
  });
});
