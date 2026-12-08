/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("PREST Cashier POS: Complete Voucher Management Backend & Integration (Subtask 04)", () => {
  async function setupCashierPosEnv(t: any, storeName = "Grand Cashier Diner") {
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

    // Create cashier staff record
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
      internalName: "Cashier Special Privilege",
      customerDisplayName: "Cashier ₹500 Feast Card",
      customerDescription: "Pay ₹500 get ₹600 dining value",
      category: "promotional",
      purchasePrice: 50000, // ₹500
      baseVoucherValue: 50000,
      bonusValue: 10000, // ₹100 bonus
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: true,
        allowWithCoupons: true,
        entireStoreEligible: true,
        applicableBranches: [],
        applicableSalesChannels: ["DineIn", "TakeAway", "QROrdering"],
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

  test("1. Customer Identification: retrieve customer summary, empty balance & active cards", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier } = await setupCashierPosEnv(t, "Customer ID Diner");

    // Lookup customer with zero vouchers
    const summary = await cashier.query(api.voucherCashierCustomer.getCashierCustomerVoucherSummary, {
      explicitOrgId: orgId,
      customerPhone: "+919876500001",
    });

    expect(summary.totalAvailableBalance).toBe(0);
    expect(summary.activeVouchersCount).toBe(0);
    expect(summary.customer.phone).toBe("+919876500001");
    expect(summary.currency).toBe("INR");
  });

  test("2. Cashier Voucher Purchase: initiate, send OTP, verify OTP and confirm cash payment", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupCashierPosEnv(t, "Purchase Diner");
    const phone = "+919876500002";

    // 1. Create Purchase Intent
    const intent = await cashier.mutation(
      api.voucherCashierPurchase.createCashierVoucherPurchaseIntent,
      {
        explicitOrgId: orgId,
        offerId,
        customerPhone: phone,
        customerName: "Rohan Khanna",
        isGift: false,
        paymentMethod: "cash",
      }
    );

    expect(intent.purchaseId).toBeDefined();
    expect(intent.purchaseAmount).toBe(50000);
    expect(intent.totalVoucherValue).toBe(60000);

    // 2. Send OTP
    const otpRes = await cashier.mutation(api.voucherCashierPurchase.sendCashierPurchaseOtp, {
      explicitOrgId: orgId,
      purchaseId: intent.purchaseId,
    });
    expect(otpRes.success).toBe(true);
    expect(otpRes.testOtp).toBeDefined();

    // 3. Verify OTP
    const verifyRes = await cashier.mutation(
      api.voucherCashierPurchase.verifyCashierPurchaseOtp,
      {
        explicitOrgId: orgId,
        purchaseId: intent.purchaseId,
        otp: otpRes.testOtp!,
      }
    );
    expect(verifyRes.verified).toBe(true);

    // 4. Confirm Cash Payment and Issue
    const issueRes = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: intent.purchaseId,
        paymentReference: "CASH-REG-101",
        cashierName: "John Cashier",
      }
    );

    expect(issueRes.success).toBe(true);
    expect(issueRes.voucherCode).toMatch(/^VCHR-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(issueRes.remainingBalance).toBe(60000);
    expect(issueRes.receipt.amountPaid).toBe(50000);
    expect(issueRes.receipt.totalValueReceived).toBe(60000);

    // 5. Verify Customer Summary now reflects the newly purchased voucher
    const updatedSummary = await cashier.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: phone,
      }
    );
    expect(updatedSummary.activeVouchersCount).toBe(1);
    expect(updatedSummary.totalAvailableBalance).toBe(60000);
  });

  test("3. Claim Existing Voucher: validate code, send OTP, verify OTP and associate with customer", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupCashierPosEnv(t, "Claim Diner");

    // Buyer creates a gift voucher for someone else
    const giftPurchase = await cashier.mutation(
      api.voucherCashierPurchase.createCashierVoucherPurchaseIntent,
      {
        explicitOrgId: orgId,
        offerId,
        customerPhone: "+919876500010",
        customerName: "Gifter Suman",
        isGift: true,
        recipientName: "Deepak Verma",
        recipientPhone: "+919876500020",
        giftMessage: "Congratulations!",
        paymentMethod: "upi",
      }
    );

    const giftIssued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: giftPurchase.purchaseId,
        paymentReference: "UPI-COLL-999",
        skipOtpVerification: true,
      }
    );

    const giftCode = giftIssued.voucherCode;

    // Deepak comes to cashier to add/claim the voucher code
    const claimVal = await cashier.query(
      api.voucherCashierRedemption.validateCashierVoucherCodeForClaim,
      {
        explicitOrgId: orgId,
        voucherCode: giftCode,
        customerPhone: "+919876500020",
      }
    );

    expect(claimVal.isValid).toBe(true);
    expect(claimVal.senderName).toBe("Gifter Suman");
    expect(claimVal.remainingBalance).toBe(60000);

    // Send OTP to recipient mobile
    const otpRes = await cashier.mutation(api.voucherCashierRedemption.sendCashierClaimOtp, {
      explicitOrgId: orgId,
      voucherCode: giftCode,
      customerPhone: "+919876500020",
    });

    expect(otpRes.success).toBe(true);

    // Verify OTP and associate
    const claimRes = await cashier.mutation(
      api.voucherCashierRedemption.verifyCashierClaimOtpAndAssociate,
      {
        explicitOrgId: orgId,
        voucherCode: giftCode,
        customerPhone: "+919876500020",
        customerName: "Deepak Verma",
        otp: otpRes.testOtp!,
      }
    );

    expect(claimRes.success).toBe(true);
    expect(claimRes.voucherCode).toBe(giftCode);

    // Verify Deepak now has the voucher in his cashier summary
    const deepakSummary = await cashier.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: "+919876500020",
      }
    );
    expect(deepakSummary.activeVouchersCount).toBe(1);
    expect(deepakSummary.totalAvailableBalance).toBe(60000);
  });

  test("4. Voucher Redemption Engine: request OTP, lock reservation, and commit upon order confirmation", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupCashierPosEnv(t, "Redeem Engine Diner");
    const phone = "+919876500030";

    // 1. Issue voucher of ₹600 (60000 paise)
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Pooja Patel",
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

    // 2. Customer orders ₹400 worth of food (40000 paise). Cashier requests redemption OTP
    const rdmOtp = await cashier.mutation(
      api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp,
      {
        explicitOrgId: orgId,
        voucherCode,
        customerPhone: phone,
        orderTotalMinorUnits: 40000,
        requestedRedeemAmount: 40000,
      }
    );

    expect(rdmOtp.reservationId).toBeDefined();
    expect(rdmOtp.requestedRedeemAmount).toBe(40000);
    expect(rdmOtp.remainingCustomerPayable).toBe(0);

    // Summary during active reservation should hold the reserved amount from available balance
    const heldSummary = await cashier.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: phone,
      }
    );
    expect(heldSummary.totalRemainingBalance).toBe(60000);
    expect(heldSummary.totalAvailableBalance).toBe(20000); // 60000 - 40000 held

    // 3. Customer provides OTP; Cashier verifies it
    const verifyRdm = await cashier.mutation(
      api.voucherCashierRedemption.verifyCashierRedemptionOtp,
      {
        explicitOrgId: orgId,
        reservationId: rdmOtp.reservationId,
        otp: rdmOtp.testOtp!,
      }
    );
    expect(verifyRdm.verified).toBe(true);

    // 4. Commit Voucher Redemption when order confirmation succeeds
    const commitRes = await cashier.mutation(
      api.voucherCashierRedemption.commitVoucherRedemptionForOrder,
      {
        explicitOrgId: orgId,
        reservationId: rdmOtp.reservationId,
        orderId: "POS-ORD-8888",
        cashierName: "John Cashier",
      }
    );

    expect(commitRes.success).toBe(true);
    expect(commitRes.redeemedAmount).toBe(40000);
    expect(commitRes.remainingBalance).toBe(20000);
    expect(commitRes.voucherStatus).toBe("partially_redeemed");

    // 5. Customer Summary reflects final committed balance
    const finalSummary = await cashier.query(
      api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
      {
        explicitOrgId: orgId,
        customerPhone: phone,
      }
    );
    expect(finalSummary.totalRemainingBalance).toBe(20000);
    expect(finalSummary.totalAvailableBalance).toBe(20000);
  });

  test("5. Integrated Order Flow: createOrder commits voucher reservation atomically", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupCashierPosEnv(t, "Order Integration Diner");
    const phone = "+919876500040";

    // Create a menu item
    const itemId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Tandoori Platter",
      price: 35000, // ₹350
      isAvailable: true,
    });

    // Issue voucher of ₹600
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Kunal Roy",
      isGift: false,
      paymentMethod: "card",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "CARD-OK",
        skipOtpVerification: true,
      }
    );

    // Request & verify redemption reservation for ₹350 (35000 paise)
    const rdmOtp = await cashier.mutation(
      api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp,
      {
        explicitOrgId: orgId,
        voucherCode: issued.voucherCode,
        customerPhone: phone,
        orderTotalMinorUnits: 35000,
        requestedRedeemAmount: 35000,
      }
    );

    await cashier.mutation(api.voucherCashierRedemption.verifyCashierRedemptionOtp, {
      explicitOrgId: orgId,
      reservationId: rdmOtp.reservationId,
      otp: rdmOtp.testOtp!,
    });

    // Cashier submits order with voucher reservation attached
    const orderRes = await cashier.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "TakeAway",
      customerName: "Kunal Roy",
      customerPhone: phone,
      items: [{ itemId, quantity: 1 }],
      voucherReservationId: rdmOtp.reservationId,
      discountAmount: 35000,
      paymentMode: "Voucher",
      paymentStatus: "Paid",
    });

    expect(orderRes.orderId).toBeDefined();

    // Verify voucher balance was atomically deducted
    const details = await cashier.query(
      api.voucherCashierHistory.getCashierCustomerVoucherDetails,
      {
        explicitOrgId: orgId,
        voucherCode: issued.voucherCode,
      }
    );

    expect(details?.remainingBalance).toBe(25000); // 60000 - 35000 = 25000
    expect(details?.redemptions.length).toBe(1);
    expect(details?.redemptions[0].redeemedAmount).toBe(35000);
  });

  test("6. Customer History: chronological audit of purchases, redemptions and balances", async () => {
    const t = convexTest(schema, modules);
    const { orgId, cashier, offerId } = await setupCashierPosEnv(t, "History Diner");
    const phone = "+919876500050";

    // Purchase voucher
    const p = await cashier.mutation(api.voucherCashierPurchase.createCashierVoucherPurchaseIntent, {
      explicitOrgId: orgId,
      offerId,
      customerPhone: phone,
      customerName: "Simran Kaur",
      isGift: false,
      paymentMethod: "cash",
    });
    const issued = await cashier.mutation(
      api.voucherCashierPurchase.confirmCashierVoucherPaymentAndIssue,
      {
        explicitOrgId: orgId,
        purchaseId: p.purchaseId,
        paymentReference: "CASH-HIST",
        skipOtpVerification: true,
      }
    );

    // Redeem partial ₹200 (20000 paise)
    const rdmOtp = await cashier.mutation(
      api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp,
      {
        explicitOrgId: orgId,
        voucherCode: issued.voucherCode,
        customerPhone: phone,
        orderTotalMinorUnits: 20000,
        requestedRedeemAmount: 20000,
      }
    );

    await cashier.mutation(api.voucherCashierRedemption.verifyCashierRedemptionOtp, {
      explicitOrgId: orgId,
      reservationId: rdmOtp.reservationId,
      otp: rdmOtp.testOtp!,
    });

    await cashier.mutation(api.voucherCashierRedemption.commitVoucherRedemptionForOrder, {
      explicitOrgId: orgId,
      reservationId: rdmOtp.reservationId,
      orderId: "POS-ORD-9001",
    });

    // Query customer history
    const history = await cashier.query(
      api.voucherCashierHistory.getCashierCustomerVoucherHistory,
      {
        explicitOrgId: orgId,
        customerPhone: phone,
        filter: "all",
      }
    );

    expect(history.length).toBe(2); // 1 purchase + 1 redemption
    expect(history[0].transactionType).toBe("redemption");
    expect(history[0].amount).toBe(-20000);
    expect(history[1].transactionType).toBe("purchase");
    expect(history[1].amount).toBe(60000);
  });
});
