/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Customer Voucher Purchase, Gifting, Claiming, Wallet & Redemption (Subtask 03)", () => {
  async function setupCustomerEnv(t: any, storeName = "Customer Cafe") {
    const orgId = await t.mutation(api.organizations.create, {
      name: storeName,
    });

    const admin = t.withIdentity({
      name: `${storeName} Admin`,
      email: `admin@${storeName.toLowerCase().replace(/\s+/g, "")}.com`,
      subject: `clerk_admin_${storeName.toLowerCase().replace(/\s+/g, "_")}`,
    });

    await admin.mutation(api.organizations.update, {
      id: orgId,
      defaultCurrency: "INR",
      defaultCurrencySymbol: "₹",
      country: "India",
    });

    // Initialize & activate voucher module
    await admin.mutation(api.marketplace.initializeMarketplace, {
      explicitOrgId: orgId,
    });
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

    // Create and publish a voucher offer
    const offerRes = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "Festive Dining Voucher",
      customerDisplayName: "Festive Feast Card",
      customerDescription: "Get ₹1200 dining value for only ₹1000!",
      category: "promotional",
      purchasePrice: 100000, // ₹1000 in paise
      baseVoucherValue: 100000,
      bonusValue: 20000, // ₹200 bonus
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: true,
        allowWithCoupons: true,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 10000,
        validityType: "relative",
        validityDurationDays: 30,
        totalIssueLimit: 100,
        maxPurchasesPerCustomer: 5,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
    });

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      explicitOrgId: orgId,
      offerIdOrDocId: offerRes.offerId,
    });

    return { orgId, admin, offerId: offerRes.offerId };
  }

  test("1. Customer can discover published voucher offers with active validity", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "Discovery Store");

    const offers = await t.query(api.voucherCustomerOffers.listPublishedVoucherOffers, {
      organizationId: orgId,
      salesChannel: "QROrdering",
    });

    expect(offers.length).toBe(1);
    expect(offers[0].offerId).toBe(offerId);
    expect(offers[0].title).toBe("Festive Feast Card");
    expect(offers[0].purchasePrice).toBe(100000);
    expect(offers[0].totalVoucherValue).toBe(120000);
    expect(offers[0].allowGifting).toBe(true);
  });

  test("2. Buy for Myself: create purchase, confirm payment and atomically issue voucher", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "Self Purchase Store");

    // Initialize purchase
    const purchaseRes = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId,
      isGift: false,
      buyerName: "Aarav Sharma",
      buyerPhone: "+919876543210",
      buyerEmail: "aarav@example.com",
    });

    expect(purchaseRes.purchaseId).toBeDefined();
    expect(purchaseRes.purchaseAmount).toBe(100000);
    expect(purchaseRes.totalVoucherValue).toBe(120000);

    // Verify payment and issue voucher
    const issueRes = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchaseRes.purchaseId,
      paymentReference: "pay_test_self_12345",
      deliveryChannel: "sms",
    });

    expect(issueRes.success).toBe(true);
    expect(issueRes.voucherCode).toMatch(/^VCHR-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(issueRes.remainingBalance).toBe(120000);
    expect(issueRes.isGift).toBe(false);

    // Idempotency check: Confirming same payment returns existing voucher
    const secondConfirm = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchaseRes.purchaseId,
      paymentReference: "pay_test_self_12345",
    });
    expect(secondConfirm.isAlreadyProcessed).toBe(true);
    expect(secondConfirm.voucherCode).toBe(issueRes.voucherCode);
  });

  test("3. Gift Voucher: create gift purchase, verify claim details & masked recipient", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "Gift Store");

    // Create gift purchase
    const purchaseRes = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId,
      isGift: true,
      buyerName: "Rahul Verma",
      buyerPhone: "+919876543210",
      recipientName: "Priya Sharma",
      recipientPhone: "+919123456789",
      giftMessage: "Happy Birthday Priya! Enjoy dinner on us.",
    });

    // Confirm and issue
    const issueRes = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchaseRes.purchaseId,
      paymentReference: "pay_test_gift_98765",
      deliveryChannel: "whatsapp",
    });

    expect(issueRes.isGift).toBe(true);
    expect(issueRes.claimToken).toBeDefined();

    // Query claim details (public link info, secrets masked)
    const claimDetails = await t.query(api.voucherCustomerGifting.getVoucherClaimDetails, {
      claimToken: issueRes.claimToken!,
    });

    expect(claimDetails.found).toBe(true);
    expect(claimDetails.isGift).toBe(true);
    expect(claimDetails.senderName).toBe("Rahul Verma");
    expect(claimDetails.recipientName).toBe("Priya Sharma");
    expect(claimDetails.maskedRecipientPhone).toBe("+9******89");
    expect(claimDetails.giftMessage).toBe("Happy Birthday Priya! Enjoy dinner on us.");
    expect(claimDetails.claimStatus).toBe("unclaimed");
    expect(claimDetails.voucherCode).toBeUndefined(); // Code hidden until claimed
  });

  test("4. OTP Claim Flow: send OTP, verify OTP, transfer ownership and reject wrong phone/brute force", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "OTP Store");

    const purchaseRes = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId,
      isGift: true,
      buyerName: "Vikram Mehta",
      buyerPhone: "+919876543210",
      recipientName: "Ananya Roy",
      recipientPhone: "+919123456789",
    });

    const issueRes = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchaseRes.purchaseId,
      paymentReference: "pay_otp_test_1",
    });

    const claimToken = issueRes.claimToken!;

    // Wrong phone number must be rejected
    await expect(
      t.mutation(api.voucherCustomerGifting.sendVoucherClaimOtp, {
        claimToken,
        phone: "+919999999999",
      })
    ).rejects.toThrow("The entered mobile number does not match the designated recipient.");

    // Correct phone number sends OTP
    const otpRes = await t.mutation(api.voucherCustomerGifting.sendVoucherClaimOtp, {
      claimToken,
      phone: "+919123456789",
    });
    expect(otpRes.success).toBe(true);
    expect(otpRes.testOtp).toBeDefined();

    // Invalid OTP attempt
    await expect(
      t.mutation(api.voucherCustomerGifting.verifyVoucherClaimOtp, {
        claimToken,
        phone: "+919123456789",
        otp: "000000",
      })
    ).rejects.toThrow("Invalid OTP");

    // Correct OTP verifies and claims voucher
    const claimRes = await t.mutation(api.voucherCustomerGifting.verifyVoucherClaimOtp, {
      claimToken,
      phone: "+919123456789",
      otp: otpRes.testOtp!,
      claimedByName: "Ananya Roy",
    });

    expect(claimRes.success).toBe(true);
    expect(claimRes.voucherCode).toBe(issueRes.voucherCode);
    expect(claimRes.remainingBalance).toBe(120000);

    // After claim, public claim link now shows claimed status and voucher code
    const updatedClaimDetails = await t.query(api.voucherCustomerGifting.getVoucherClaimDetails, {
      claimToken,
    });
    expect(updatedClaimDetails.claimStatus).toBe("claimed");
    expect(updatedClaimDetails.voucherCode).toBe(issueRes.voucherCode);
  });

  test("5. Customer Wallet: aggregates available balance and lists owned vouchers", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "Wallet Store");

    const phone = "+919876543210";

    // Purchase 2 vouchers for self
    for (let i = 0; i < 2; i++) {
      const p = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
        organizationId: orgId,
        offerId,
        isGift: false,
        buyerName: "Arjun Kapoor",
        buyerPhone: phone,
      });
      await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
        organizationId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: `pay_wallet_${i}`,
      });
    }

    // Query wallet
    const wallet = await t.query(api.voucherCustomerWallet.getMyVoucherWallet, {
      organizationId: orgId,
      customerPhone: phone,
    });

    expect(wallet.activeCount).toBe(2);
    expect(wallet.totalAvailableBalance).toBe(240000); // 2 * 120000 paise = ₹2400

    const vouchers = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: phone,
      filter: "active",
    });
    expect(vouchers.length).toBe(2);
    expect(vouchers[0].remainingBalance).toBe(120000);
  });

  test("6. POS/Online Order Redemption: validate, deduct balance atomically, and record transactions", async () => {
    const t = convexTest(schema, modules);
    const { orgId, offerId } = await setupCustomerEnv(t, "Redemption Store");

    const phone = "+919876543210";

    const p = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId,
      isGift: false,
      buyerName: "Neha Sen",
      buyerPhone: phone,
    });
    const issued = await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: p.purchaseId,
      paymentReference: "pay_rdm_1",
    });

    const code = issued.voucherCode;

    // 1. Validate voucher for ₹500 order (50000 paise)
    const val1 = await t.query(api.voucherRedemption.validateVoucherForRedemption, {
      organizationId: orgId,
      voucherCode: code,
      orderTotalMinorUnits: 50000,
      channel: "QROrdering",
    });
    expect(val1.isValid).toBe(true);
    expect(val1.applicableDiscount).toBe(50000);

    // 2. Partial Redemption: Redeem ₹500 (50000 paise)
    const rdm1 = await t.mutation(api.voucherRedemption.redeemVoucherForOrder, {
      organizationId: orgId,
      voucherCode: code,
      redeemAmountMinorUnits: 50000,
      orderId: "ORD-101",
      channel: "QROrdering",
      redeemerPhone: phone,
    });
    expect(rdm1.success).toBe(true);
    expect(rdm1.remainingBalance).toBe(70000); // 120000 - 50000 = 70000
    expect(rdm1.voucherStatus).toBe("partially_redeemed");

    // Idempotency check: Redeeming same order returns duplicate result without double-deduction
    const rdm1Dup = await t.mutation(api.voucherRedemption.redeemVoucherForOrder, {
      organizationId: orgId,
      voucherCode: code,
      redeemAmountMinorUnits: 50000,
      orderId: "ORD-101",
      channel: "QROrdering",
    });
    expect(rdm1Dup.isDuplicate).toBe(true);
    expect(rdm1Dup.remainingBalance).toBe(70000);

    // 3. Final Redemption: Redeem remaining ₹700 (70000 paise)
    const rdm2 = await t.mutation(api.voucherRedemption.redeemVoucherForOrder, {
      organizationId: orgId,
      voucherCode: code,
      redeemAmountMinorUnits: 70000,
      orderId: "ORD-102",
      channel: "QROrdering",
      redeemerPhone: phone,
    });
    expect(rdm2.success).toBe(true);
    expect(rdm2.remainingBalance).toBe(0);
    expect(rdm2.voucherStatus).toBe("fully_redeemed");

    // 4. Overdraft attempt rejected
    await expect(
      t.mutation(api.voucherRedemption.redeemVoucherForOrder, {
        organizationId: orgId,
        voucherCode: code,
        redeemAmountMinorUnits: 1000,
        orderId: "ORD-103",
      })
    ).rejects.toThrow("Voucher has already been fully redeemed.");

    // 5. Verify transaction history
    const history = await t.query(api.voucherCustomerWallet.getMyVoucherTransactions, {
      organizationId: orgId,
      customerPhone: phone,
    });
    expect(history.length).toBe(3); // 1 purchase + 2 redemptions
    expect(history.find((h) => h.type === "purchase")).toBeDefined();
    expect(history.filter((h) => h.type === "redemption").length).toBe(2);
  });
});
