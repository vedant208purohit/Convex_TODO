/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("QR Ordering, Shared Voucher Engine, Ledger & Cross-Channel Synchronization (Subtask 05)", () => {
  async function setupSharedStoreEnv(t: any, storeName = "Cross-Channel Bistro") {
    const orgId = await t.mutation(api.organizations.create, {
      name: storeName,
    });

    const admin = t.withIdentity({
      name: `${storeName} Admin`,
      email: `admin@${storeName.toLowerCase().replace(/\s+/g, "")}.com`,
      subject: `clerk_admin_${storeName.toLowerCase().replace(/\s+/g, "_")}`,
    });

    const cashier = t.withIdentity({
      name: `${storeName} Cashier`,
      email: `cashier@${storeName.toLowerCase().replace(/\s+/g, "")}.com`,
      subject: `clerk_cashier_${storeName.toLowerCase().replace(/\s+/g, "_")}`,
    });

    await admin.mutation(api.organizations.update, {
      id: orgId,
      defaultCurrency: "INR",
      defaultCurrencySymbol: "₹",
      country: "India",
    });

    // Create cashier user
    await admin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: `clerk_cashier_${storeName.toLowerCase().replace(/\s+/g, "_")}`,
      email: `cashier@${storeName.toLowerCase().replace(/\s+/g, "")}.com`,
      userType: ["cashier"],
      status: "active",
      userPermission: {
        cashier: { create: true, read: true, update: true, delete: false },
      },
    });

    // Initialize and activate module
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

    // Create and publish an offer
    const offerRes = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      explicitOrgId: orgId,
      internalName: "Omnichannel Grand Privilege",
      customerDisplayName: "Omnichannel Dining Voucher",
      customerDescription: "Spend anywhere across Cashier POS and QR Ordering",
      category: "promotional",
      purchasePrice: 100000, // ₹1000
      baseVoucherValue: 100000,
      bonusValue: 20000, // ₹200 bonus -> Total ₹1200 (120000 paise)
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

    return { orgId, admin, cashier, offerId: offerRes.offerId };
  }

  test("1. QR Ordering: validate voucher code and calculate full & partial coverage", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupSharedStoreEnv(t, "QR Validate Diner");
    const phone = "+919876599001";

    // Issue voucher for ₹1200 (120000 paise)
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Aditi Rao",
      isGift: false,
      paymentMethod: "cash",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "CASH-OK",
        skipOtpVerification: true,
      }
    );

    const voucherCode = issued.voucherCode;

    // Partial coverage: Order of ₹1500 (150000 paise)
    const valPartial = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode,
      orderTotalMinorUnits: 150000,
      salesChannel: "QROrdering",
    });

    expect(valPartial.isValid).toBe(true);
    expect(valPartial.applicableDiscount).toBe(120000);
    expect(valPartial.remainingCustomerPayable).toBe(30000); // ₹300 remaining

    // Full coverage: Order of ₹800 (80000 paise)
    const valFull = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode,
      orderTotalMinorUnits: 80000,
      salesChannel: "QROrdering",
    });

    expect(valFull.isValid).toBe(true);
    expect(valFull.applicableDiscount).toBe(80000);
    expect(valFull.remainingCustomerPayable).toBe(0); // ₹0 remaining (zero-payable)
  });

  test("2. Concurrent Reservation Safety: prevents simultaneous over-reservation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupSharedStoreEnv(t, "Concurrency Diner");
    const phone = "+919876599002";

    // Issue voucher for ₹1200 (120000 paise)
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Tarun Gill",
      isGift: false,
      paymentMethod: "upi",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "UPI-OK",
        skipOtpVerification: true,
      }
    );

    const voucherCode = issued.voucherCode;

    // Order 1 reserves ₹700 (70000 paise)
    const res1 = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 70000,
    });
    expect(res1.reservedAmount).toBe(70000);

    // Order 2 simultaneously attempts to reserve ₹700. Only remaining ₹500 (50000 paise) should be available
    const res2 = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 70000,
    });
    expect(res2.reservedAmount).toBe(50000); // Capped at remaining 120000 - 70000 = 50000

    // Order 3 attempts to reserve. Should fail because available balance is now 0
    await expect(
      t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
        explicitOrgId: orgId,
        voucherCode,
        customerPhone: phone,
        orderTotalMinorUnits: 50000,
      })
    ).rejects.toThrow("Insufficient unreserved voucher balance");

    // Releasing Order 1 unblocks ₹700 immediately
    await t.mutation(api.voucherSharedEngine.releaseQrVoucherReservation, {
      explicitOrgId: orgId,
      reservationId: res1.reservationId,
    });

    const res3 = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 40000,
    });
    expect(res3.reservedAmount).toBe(40000);
  });

  test("3. Cross-Channel Synchronization: QR Ordering deduction reflects in Cashier POS & Customer Profile", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupSharedStoreEnv(t, "Sync Diner");
    const phone = "+919876599003";

    // 1. Issue voucher of ₹1200
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Sneha Nair",
      isGift: false,
      paymentMethod: "cash",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "CASH-OK",
        skipOtpVerification: true,
      }
    );

    const voucherCode = issued.voucherCode;

    // 2. Customer orders via QR Ordering: Redeems ₹500 (50000 paise)
    const qrRes = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 50000,
    });
    await t.mutation(api.voucherSharedEngine.commitQrVoucherRedemption, {
      explicitOrgId: orgId,
      reservationId: qrRes.reservationId,
      orderId: "QR-ORD-1001",
    });

    // 3. Verify Cashier POS immediately reads synchronized balance (₹700 / 70000 paise)
    const cashierSummary = await cashier.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: phone,
      }
    );
    expect(cashierSummary.totalRemainingBalance).toBe(70000);
    expect(cashierSummary.totalAvailableBalance).toBe(70000);

    // 4. Cashier POS redeems ₹300 (30000 paise)
    const posRdmOtp = await cashier.mutation(
      api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp,
      {
        explicitOrgId: orgId,
        voucherCode,
        customerPhone: phone,
        orderTotalMinorUnits: 30000,
        requestedRedeemAmount: 30000,
      }
    );
    await cashier.mutation(api.voucherCashierRedemption.verifyCashierRedemptionOtp, {
      explicitOrgId: orgId,
      reservationId: posRdmOtp.reservationId,
      otp: posRdmOtp.testOtp!,
    });
    await cashier.mutation(api.voucherCashierRedemption.commitVoucherRedemptionForOrder, {
      explicitOrgId: orgId,
      reservationId: posRdmOtp.reservationId,
      orderId: "POS-ORD-2002",
    });

    // 5. Customer Profile query immediately sees remaining ₹400 (40000 paise)
    const customerWallet = await t.query(api.voucherCustomerWallet.getMyVoucherWallet, {
      organizationId: orgId,
      customerPhone: phone,
    });
    expect(customerWallet.totalAvailableBalance).toBe(40000);

    // 6. Synchronized Balance endpoint matches
    const syncStatus = await t.query(api.voucherLedger.getSynchronizedVoucherBalance, {
      explicitOrgId: orgId,
      voucherCode,
    });
    expect(syncStatus?.remainingBalance).toBe(40000);
  });

  test("4. Order Cancellation / Reversal: restores balance and preserves immutable ledger", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupSharedStoreEnv(t, "Reversal Diner");
    const phone = "+919876599004";

    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Varun Bajaj",
      isGift: false,
      paymentMethod: "cash",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "CASH-OK",
        skipOtpVerification: true,
      }
    );

    // Redeem ₹600 (60000 paise) on order QR-ORD-555
    const qrRes = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode: issued.voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 60000,
    });
    await t.mutation(api.voucherSharedEngine.commitQrVoucherRedemption, {
      explicitOrgId: orgId,
      reservationId: qrRes.reservationId,
      orderId: "QR-ORD-555",
    });

    // Verify balance dropped to ₹600 (60000 paise)
    let sync = await t.query(api.voucherLedger.getSynchronizedVoucherBalance, {
      explicitOrgId: orgId,
      voucherCode: issued.voucherCode,
    });
    expect(sync?.remainingBalance).toBe(60000);

    // Food Order was cancelled: Trigger reversal
    const revRes = await t.mutation(api.voucherSharedEngine.reverseVoucherRedemption, {
      explicitOrgId: orgId,
      orderId: "QR-ORD-555",
      reason: "Customer cancelled QR order before kitchen accepted",
    });

    expect(revRes.reversed).toBe(true);
    expect(revRes.restoredAmount).toBe(60000);
    expect(revRes.newRemainingBalance).toBe(120000); // Restored to full ₹1200

    // Duplicate reversal attempt is idempotent
    const revDup = await t.mutation(api.voucherSharedEngine.reverseVoucherRedemption, {
      explicitOrgId: orgId,
      orderId: "QR-ORD-555",
      reason: "Retry reversal",
    });
    expect(revDup.alreadyReversed).toBe(true);

    // Verify ledger contains both redemption and reversal
    const ledger = await t.query(api.voucherLedger.getUnifiedCustomerVoucherLedger, {
      explicitOrgId: orgId,
      customerPhone: phone,
    });

    const reversalEntry = ledger.find((e: any) => e.transactionType === "reversal");
    const redemptionEntry = ledger.find((e: any) => e.transactionType === "partial_redemption");

    expect(reversalEntry).toBeDefined();
    expect(reversalEntry?.amount).toBe(60000);
    expect(redemptionEntry).toBeDefined();
    expect(redemptionEntry?.amount).toBe(-60000);
  });
});
