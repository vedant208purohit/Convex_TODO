/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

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
});
