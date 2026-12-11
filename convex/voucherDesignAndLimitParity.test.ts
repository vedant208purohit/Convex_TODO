/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Gift Card Design Parity & Redemption Limit Enforcement", () => {
  async function setupStore(t: any, storeName = "Balwant Bistro") {
    const orgId = await t.mutation(api.organizations.create, {
      name: storeName,
    });
    const admin = t.withIdentity({
      name: `${storeName} Admin`,
      email: "admin@balwant.test",
      subject: "clerk_admin_balwant",
    });

    await admin.mutation(api.organizations.update, {
      id: orgId,
      defaultCurrency: "INR",
      defaultCurrencySymbol: "₹",
      country: "India",
    });

    await admin.mutation(api.marketplace.initializeMarketplace, { explicitOrgId: orgId });
    await admin.mutation(api.marketplace.topupWallet, {
      amount: 15000,
      paymentMethod: "upi",
      explicitOrgId: orgId,
    });
    const initRes = await admin.mutation(api.voucherModule.initiateModulePurchase, {
      paymentMethod: "wallet",
      explicitOrgId: orgId,
    });
    await admin.mutation(api.voucherModule.verifyModulePurchase, {
      purchaseReference: initRes.purchaseReference,
      explicitOrgId: orgId,
    });
    await admin.mutation(api.voucherModule.activateVoucherModule, {
      purchaseReference: initRes.purchaseReference,
      explicitOrgId: orgId,
    });

    return { orgId, admin };
  }

  test("Preserves visualTheme, artworkPresetId & R2 voucherImageUrl across listing, purchase, success & My Gift Cards", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupStore(t);

    const classicLinenSvg = "data:image/svg+xml;utf8,%3Csvg%20fill%3D%22%23faf8f5%22%3E%3C%2Fsvg%3E";
    const r2CustomUrl = "https://cdn.example.com/r2/org/custom-card-art.png";

    // 1. Classic Linen + PREST Classic
    const classicOffer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Balwant Card",
      customerDisplayName: "Balwant Card",
      customerDescription: "Classic Linen dining pass",
      voucherImageUrl: classicLinenSvg,
      visualTheme: "classic",
      artworkPresetId: "prest-linen-classic",
      category: "gift",
      purchasePrice: 350000,
      baseVoucherValue: 350000,
      bonusValue: 20000,
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        maximumRedemptionAmountPerOrder: 100000,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "relative",
        validityDurationDays: 365,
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
      offerIdOrDocId: classicOffer.offerId,
      explicitOrgId: orgId,
    });

    // 2. Custom R2 artwork + celebration theme
    const customOffer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "R2 Celebration Card",
      customerDisplayName: "R2 Celebration Card",
      customerDescription: "Custom R2 art card",
      voucherImageUrl: r2CustomUrl,
      visualTheme: "celebration",
      category: "gift",
      purchasePrice: 200000,
      baseVoucherValue: 200000,
      bonusValue: 0,
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "relative",
        validityDurationDays: 365,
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
      offerIdOrDocId: customOffer.offerId,
      explicitOrgId: orgId,
    });

    // Check listing in POS-user
    const offersList = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
    });
    const listedClassic = offersList.find((o) => o.offerId === classicOffer.offerId);
    const listedCustom = offersList.find((o) => o.offerId === customOffer.offerId);
    expect(listedClassic?.visualTheme).toBe("classic");
    expect(listedClassic?.artworkPresetId).toBe("prest-linen-classic");
    expect(listedClassic?.voucherImageUrl).toBe(classicLinenSvg);
    expect(listedClassic?.maximumRedemptionAmountPerOrder).toBe(100000);

    expect(listedCustom?.visualTheme).toBe("celebration");
    expect(listedCustom?.voucherImageUrl).toBe(r2CustomUrl);

    // Check offer details before purchase
    const detailsClassic = await t.query(api.voucherCustomerOffers.getVoucherOfferDetails, {
      organizationId: orgId,
      offerId: classicOffer.offerId,
    });
    expect(detailsClassic?.visualTheme).toBe("classic");
    expect(detailsClassic?.artworkPresetId).toBe("prest-linen-classic");

    // Create purchase & confirm payment (pre-payment -> payment -> success)
    const purchase = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId: classicOffer.offerId,
      isGift: false,
      buyerName: "Vedu Patel",
      buyerPhone: "+91919016362022",
      paymentMethod: "mock",
    });

    const prePaymentPurchase = await t.query(api.voucherCustomerOffers.getVoucherPurchase, {
      organizationId: orgId,
      purchaseId: purchase.purchaseId,
    });
    expect(prePaymentPurchase?.offerDetails?.visualTheme).toBe("classic");
    expect(prePaymentPurchase?.offerDetails?.artworkPresetId).toBe("prest-linen-classic");
    expect(prePaymentPurchase?.offerDetails?.voucherImageUrl).toBe(classicLinenSvg);

    await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchase.purchaseId,
      paymentReference: "TXN-TEST-PARITY",
    });

    const postPaymentPurchase = await t.query(api.voucherCustomerOffers.getVoucherPurchase, {
      organizationId: orgId,
      purchaseId: purchase.purchaseId,
    });
    expect(postPaymentPurchase?.offerDetails?.visualTheme).toBe("classic");
    expect(postPaymentPurchase?.offerDetails?.artworkPresetId).toBe("prest-linen-classic");
    expect(postPaymentPurchase?.issuedVoucher?.voucherCode).toBeTruthy();

    // Check My Gift Cards wallet query
    const wallet = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: "+91919016362022",
    });
    expect(wallet.length).toBe(1);
    expect(wallet[0].visualTheme).toBe("classic");
    expect(wallet[0].artworkPresetId).toBe("prest-linen-classic");
    expect(wallet[0].voucherImageUrl).toBe(classicLinenSvg);
    expect(wallet[0].maximumRedemptionAmountPerOrder).toBe(100000);
  });

  test("Enforces lowest limit across card max (₹1,000), global max, order total, and remaining balance", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin } = await setupStore(t);

    // Set global org policy maxPerOrderUsagePaise = 100000 (₹1,000)
    await admin.mutation(api.voucherModule.updateOrganizationVoucherSettings, {
      explicitOrgId: orgId,
      policyConfig: {
        validityUnit: "Days after purchase",
        allowCampaignOverrides: true,
        usageType: "multiple",
        purchaseMode: "self",
        redemptionTouchpoints: ["Cashier POS", "Customer QR Ordering"],
        minBillRequirementPaise: 0,
        maxPerOrderUsagePaise: 100000,
        allowStacking: false,
        allowMultipleVouchers: true,
        allowPartialRedemption: true,
        applicableOrderTypes: ["dine_in", "take_away", "delivery"],
        branchScope: "all",
        selectedBranches: [],
        menuScope: "all",
      },
    });

    // Create Balwant Card with ₹1,000/order cap & ₹3,700 balance (₹3,500 + ₹200)
    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Balwant Card",
      customerDisplayName: "Balwant Card",
      visualTheme: "classic",
      artworkPresetId: "prest-linen-classic",
      category: "gift",
      purchasePrice: 350000,
      baseVoucherValue: 350000,
      bonusValue: 20000,
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        maximumRedemptionAmountPerOrder: 100000,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: false,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 1000,
        validityType: "relative",
        validityDurationDays: 365,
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
      offerIdOrDocId: offer.offerId,
      explicitOrgId: orgId,
    });

    const purchase = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId: offer.offerId,
      isGift: false,
      buyerName: "Vedu Patel",
      buyerPhone: "+91919016362022",
      paymentMethod: "mock",
    });
    await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchase.purchaseId,
      paymentReference: "TXN-BALWANT-LIMIT",
    });

    const wallet = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: "+91919016362022",
    });
    const code = wallet[0].voucherCode;

    // 1. ₹2,000 eligible order -> capped at ₹1,000 (100000 paise)
    const eval2000 = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: code,
      orderTotalMinorUnits: 200000,
      salesChannel: "DineIn",
    });
    expect(eval2000.isValid).toBe(true);
    expect(eval2000.applicableDiscount).toBe(100000);

    // 2. ₹500 eligible order -> capped at ₹500 (50000 paise)
    const eval500 = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: code,
      orderTotalMinorUnits: 50000,
      salesChannel: "DineIn",
    });
    expect(eval500.isValid).toBe(true);
    expect(eval500.applicableDiscount).toBe(50000);

    // 3. Updating Balwant Card limit to ₹10,000 (1000000) immediately allows up to ₹10,000 even when org policy is ₹1,000
    await t.mutation(internal.voucherOffers.internalBackfillOfferDesignAndLimit, {
      offerDocId: offer.offerDocId,
      visualTheme: "classic",
      artworkPresetId: "prest-linen-classic",
      maximumRedemptionAmountPerOrder: 1000000,
    });
    const evalUpdated10k = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: code,
      orderTotalMinorUnits: 500000,
      salesChannel: "DineIn",
    });
    expect(evalUpdated10k.isValid).toBe(true);
    expect(evalUpdated10k.applicableDiscount).toBe(370000); // Full ₹3,700 balance on ₹5,000 order!

    // Restore ₹1,000 limit and verify balance preserved
    await t.mutation(internal.voucherOffers.internalBackfillOfferDesignAndLimit, {
      offerDocId: offer.offerDocId,
      visualTheme: "classic",
      artworkPresetId: "prest-linen-classic",
      maximumRedemptionAmountPerOrder: 100000,
    });
    const walletAfterBackfill = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: "+91919016362022",
    });
    expect(walletAfterBackfill[0].remainingBalance).toBe(370000);
    expect(walletAfterBackfill[0].maximumRedemptionAmountPerOrder).toBe(100000);
  });
});
