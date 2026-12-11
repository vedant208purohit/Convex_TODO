/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Gift Voucher Payment Lifecycle Integrity & Reconciliation", () => {
  async function setupEnv(t: any) {
    const orgId = await t.mutation(api.organizations.create, {
      name: "Integrity Bistro",
    });
    const admin = t.withIdentity({
      name: "Admin",
      email: "admin@integrity.test",
      subject: "clerk_admin_integrity",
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

    await t.run(async (ctx: any) =>
      ctx.db.insert("payment_gateway_connections", {
        organizationId: orgId,
        provider: "razorpay",
        status: "connected",
        environment: "test",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );

    const catId = await t.run(async (ctx: any) =>
      ctx.db.insert("categories", {
        organizationId: orgId,
        name: "Mains",
        isActive: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );
    const itemId = await t.run(async (ctx: any) =>
      ctx.db.insert("items", {
        organizationId: orgId,
        categoryId: catId,
        name: "Truffle Pasta",
        price: 153750, // ₹1,537.50
        isAvailable: true,
        isVeg: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );

    const offer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "VIP Pass",
      customerDisplayName: "VIP Pass",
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

    const phone = "+919016362022";
    const purchase = await t.mutation(api.voucherCustomerOffers.createCustomerVoucherPurchase, {
      organizationId: orgId,
      offerId: offer.offerId,
      isGift: false,
      buyerName: "Vedu Patel",
      buyerPhone: phone,
      paymentMethod: "mock",
    });
    await t.mutation(api.voucherCustomerIssuance.confirmVoucherPurchaseAndIssue, {
      organizationId: orgId,
      purchaseId: purchase.purchaseId,
      paymentReference: "TXN-ISSUE-1",
    });

    const wallet = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: phone,
    });
    const voucherCode = wallet[0].voucherCode;

    return { orgId, admin, itemId, phone, voucherCode, voucherDocId: wallet[0]._id };
  }

  test("Pending order & dismissed modal NEVER deduct voucher; retry + confirmOrderPayment commits once idempotently", async () => {
    const t = convexTest(schema, modules);
    const { orgId, itemId, phone, voucherCode, voucherDocId } = await setupEnv(t);

    // 1. Apply voucher (creates reservation, NO balance deduction)
    const reservation = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 153750,
      channel: "DineIn",
    });
    expect(reservation.reservedAmount).toBe(100000);

    let voucherDoc = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherDoc?.remainingBalance).toBe(370000); // Still full balance!

    // 2. Customer clicks Pay -> creates order in Pending state (before Razorpay modal opens)
    const pendingOrder = await t.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "TakeAway",
      orderSource: "PREST-QR",
      customerName: "Vedu Patel",
      customerPhone: phone,
      paymentMode: "Razorpay",
      paymentStatus: "Pending",
      voucherReservationId: reservation.reservationId,
      applyVoucherDiscountFromReservation: true,
      items: [{ itemId, quantity: 1 }],
    });
    // Net payable after ₹1,000 gift card on ₹1,537.50 order MUST be ₹537.50 (53750 paise)
    expect(pendingOrder.totalAmountPaise).toBe(53750);
    expect(pendingOrder.originalTotalAmountPaise).toBe(153750);
    expect(pendingOrder.voucherDiscountPaise).toBe(100000);

    // Balance MUST still be 370000, NO voucherRedemptions, reservation stays "active"
    voucherDoc = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherDoc?.remainingBalance).toBe(370000);
    expect(voucherDoc?.redeemedValue).toBe(0);

    const redemptionsBeforePay = await t.run(async (ctx) =>
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org_and_order_id", (q) =>
          q.eq("organizationId", orgId).eq("orderId", pendingOrder.orderNumber)
        )
        .collect()
    );
    expect(redemptionsBeforePay.length).toBe(0);

    // Direct commit attempt on Pending order MUST be rejected
    await expect(
      t.mutation(api.voucherSharedEngine.commitQrVoucherRedemption, {
        explicitOrgId: orgId,
        reservationId: reservation.reservationId,
        orderId: pendingOrder.orderNumber,
      })
    ).rejects.toThrow("Cannot commit voucher redemption before order payment is verified as Paid.");

    // 3. Customer retries & payment succeeds -> confirmOrderPayment commits reservation atomically
    await t.mutation(api.orders.confirmOrderPayment, {
      orderId: pendingOrder.orderId,
      paymentMode: "Razorpay",
      transactionReference: "pay_rzp_success_1",
    });

    voucherDoc = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherDoc?.remainingBalance).toBe(270000); // 370000 - 100000
    expect(voucherDoc?.redeemedValue).toBe(100000);

    // 4. Duplicate webhook / frontend commitQrVoucherRedemption call MUST be idempotent (deducts only once!)
    const dupCommit = await t.mutation(api.voucherSharedEngine.commitQrVoucherRedemption, {
      explicitOrgId: orgId,
      reservationId: reservation.reservationId,
      orderId: pendingOrder.orderNumber,
    });
    expect(dupCommit.isAlreadyCommitted).toBe(true);

    await t.mutation(api.orders.confirmOrderPayment, {
      orderId: pendingOrder.orderId,
      paymentMode: "Razorpay",
      transactionReference: "pay_rzp_success_1",
    });

    voucherDoc = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherDoc?.remainingBalance).toBe(270000);
    const redemptionsAfterPay = await t.run(async (ctx) =>
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org_and_order_id", (q) =>
          q.eq("organizationId", orgId).eq("orderId", pendingOrder.orderNumber)
        )
        .collect()
    );
    expect(redemptionsAfterPay.length).toBe(1);
  });

  test("Concurrent reservation prevents double spending; releasing restores full spendability", async () => {
    const t = convexTest(schema, modules);
    const { orgId, phone, voucherCode } = await setupEnv(t);

    // Reserve 100000 on tab 1
    const res1 = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 150000,
      channel: "DineIn",
    });

    // While res1 is active, tab 2 sees remaining available = 270000 (370000 - 100000), not 370000
    const evalTab2 = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode,
      orderTotalMinorUnits: 50000,
      salesChannel: "DineIn",
    });
    expect(evalTab2.isValid).toBe(true);
    expect(evalTab2.availableBalance).toBe(270000);

    // Release res1 (e.g. customer cancelled / removed voucher) -> full 370000 available again
    await t.mutation(api.voucherSharedEngine.releaseQrVoucherReservation, {
      explicitOrgId: orgId,
      reservationId: res1.reservationId,
    });
    const evalAfterRelease = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode,
      orderTotalMinorUnits: 50000,
      salesChannel: "DineIn",
    });
    expect(evalAfterRelease.availableBalance).toBe(370000);
  });

  test("Reconciles existing unpaid-order voucher redemptions safely and idempotently", async () => {
    const t = convexTest(schema, modules);
    const { orgId, itemId, phone, voucherCode, voucherDocId } = await setupEnv(t);

    // Simulate legacy bug: an unpaid Pending order with a committed voucherRedemptions row
    const pendingOrder = await t.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "TakeAway",
      orderSource: "PREST-QR",
      customerName: "Vedu Patel",
      customerPhone: phone,
      paymentMode: "Razorpay",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    await t.run(async (ctx) => {
      const v = await ctx.db.get(voucherDocId);
      await ctx.db.patch(voucherDocId, {
        remainingBalance: 270000,
        redeemedValue: 100000,
        status: "partially_redeemed",
      });
      await ctx.db.insert("voucherRedemptions", {
        organizationId: orgId,
        redemptionId: "RDM-LEGACY-UNPAID-1",
        voucherCode,
        voucherDocId,
        offerId: v!.offerId,
        offerDocId: v!.offerDocId,
        offerVersion: 1,
        offerName: v!.offerName,
        orderId: pendingOrder.orderNumber,
        branch: "main",
        channel: "DineIn",
        redeemedAmount: 100000,
        previousBalance: 370000,
        remainingBalance: 270000,
        currency: "INR",
        originalBuyerName: "Vedu Patel",
        originalBuyerPhone: phone,
        currentOwnerName: "Vedu Patel",
        currentOwnerPhone: phone,
        redeemedByName: "Vedu Patel",
        redeemedByPhone: phone,
        status: "completed",
        redeemedAt: Date.now(),
        createdAt: Date.now(),
      });
    });

    // Run reconciliation once -> restores 100000
    const rec1 = await t.mutation(internal.voucherSharedEngine.internalReconcileUnpaidOrderVoucherRedemptions, {
      organizationId: orgId,
    });
    expect(rec1.reconciledCount).toBe(1);
    expect(rec1.reconciled[0].restoredAmount).toBe(100000);

    const voucherAfter = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherAfter?.remainingBalance).toBe(370000);
    expect(voucherAfter?.redeemedValue).toBe(0);
    expect(voucherAfter?.status).toBe("active");

    // Run reconciliation a second time -> idempotent no-op (never double-credits)
    const rec2 = await t.mutation(internal.voucherSharedEngine.internalReconcileUnpaidOrderVoucherRedemptions, {
      organizationId: orgId,
    });
    expect(rec2.reconciledCount).toBe(0);

    const voucherFinal = await t.run(async (ctx) => ctx.db.get(voucherDocId));
    expect(voucherFinal?.remainingBalance).toBe(370000);
  });

  test("Enforces future offerStartDate (scheduled) across QR ordering, Cashier POS & wallet status; resolves real names in activity logs", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin, phone } = await setupEnv(t);

    const futureStart = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const schedOffer = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Future Launch Card",
      customerDisplayName: "Future Launch Card",
      category: "gift",
      purchasePrice: 100000,
      baseVoucherValue: 100000,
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
        applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering", "POS"],
      },
      validityConfig: {
        offerStartDate: futureStart,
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
      offerIdOrDocId: schedOffer.offerId,
      explicitOrgId: orgId,
    });

    // Issue a voucher directly for this scheduled offer to test activation date guard
    const issuedCode = "VCHR-SCHED-TEST-01";
    await t.run(async (ctx: any) => {
      await ctx.db.insert("issuedVouchers", {
        organizationId: orgId,
        voucherCode: issuedCode,
        offerId: schedOffer.offerId,
        offerDocId: schedOffer.offerDocId,
        offerVersion: 1,
        offerName: "Future Launch Card",
        buyerName: "Vedu Patel",
        buyerPhone: phone,
        currentOwnerName: "Vedu Patel",
        currentOwnerPhone: phone,
        originalValue: 100000,
        baseValue: 100000,
        bonusValue: 0,
        redeemedValue: 0,
        remainingBalance: 100000,
        currency: "INR",
        applicableBranches: ["all"],
        applicableSalesChannels: ["DineIn", "QROrdering", "POS"],
        isGift: false,
        claimStatus: "claimed",
        status: "active",
        isBlocked: false,
        redemptionCount: 0,
        issuedAt: Date.now(),
        expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    // 1. Wallet shows scheduled status
    const wallet = await t.query(api.voucherCustomerWallet.getMyVouchers, {
      organizationId: orgId,
      customerPhone: phone,
    });
    const schedVoucher = wallet.find((v) => v.voucherCode === issuedCode);
    expect(schedVoucher?.isScheduled).toBe(true);
    expect(schedVoucher?.status).toBe("scheduled");

    // 2. QR validation & reservation block redemption before offerStartDate
    const qrEval = await t.query(api.voucherSharedEngine.validateVoucherForQrOrder, {
      explicitOrgId: orgId,
      voucherCode: issuedCode,
      orderTotalMinorUnits: 50000,
      salesChannel: "DineIn",
    });
    expect(qrEval.isValid).toBe(false);
    expect(qrEval.error).toContain("not yet active");

    await expect(
      t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
        explicitOrgId: orgId,
        voucherCode: issuedCode,
        customerPhone: phone,
        orderTotalMinorUnits: 50000,
        channel: "DineIn",
      })
    ).rejects.toThrow("not yet active");

    // 3. Cashier POS OTP request blocks redemption before offerStartDate
    await expect(
      admin.mutation(api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp, {
        explicitOrgId: orgId,
        voucherCode: issuedCode,
        customerPhone: phone,
        orderTotalMinorUnits: 50000,
      })
    ).rejects.toThrow("not yet active");

    // 4. Activity logs resolve real actor and offer names (never raw user_... IDs)
    const activity = await admin.query(api.voucherAdminExports.listVoucherActivityLogs, {
      explicitOrgId: orgId,
      limit: 10,
    });
    expect(activity.length).toBeGreaterThan(0);
    for (const log of activity) {
      expect(log.resolvedActorName).toBeTruthy();
      expect(log.resolvedActorName.startsWith("user_")).toBe(false);
      expect(log.resolvedOfferName).toBeTruthy();
    }
  });

  test("Table T2 QR redemption attributes branch to Table T2 instead of 'main' in redemptions and branch analytics", async () => {
    const t = convexTest(schema, modules);
    const { orgId, admin, itemId, phone, voucherCode } = await setupEnv(t);

    const layoutId = await t.run(async (ctx: any) =>
      ctx.db.insert("organizationLayouts", {
        organizationId: orgId,
        name: "Main Dining",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );
    const t2Id = await t.run(async (ctx: any) =>
      ctx.db.insert("organizationTables", {
        organizationId: orgId,
        layoutId,
        tableNumber: "T2",
        seatingCapacity: 4,
        isBlock: false,
        isRequested: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );

    const res = await t.mutation(api.voucherSharedEngine.createQrVoucherReservation, {
      explicitOrgId: orgId,
      voucherCode,
      customerPhone: phone,
      orderTotalMinorUnits: 153750,
      channel: "DineIn",
    });

    const dineInOrder = await t.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t2Id,
      customerName: "Vedu Patel",
      customerPhone: phone,
      paymentMode: "Razorpay",
      paymentStatus: "Pending",
      voucherReservationId: res.reservationId,
      applyVoucherDiscountFromReservation: true,
      items: [{ itemId, quantity: 1 }],
    });
    expect(dineInOrder.totalAmountPaise).toBe(53750);

    await t.mutation(api.orders.confirmOrderPayment, {
      orderId: dineInOrder.orderId,
      paymentMode: "Razorpay",
      transactionReference: "pay_t2_branch_1",
    });

    const redemptions = await t.run(async (ctx: any) =>
      ctx.db
        .query("voucherRedemptions")
        .withIndex("by_org_and_order_id", (q: any) =>
          q.eq("organizationId", orgId).eq("orderId", dineInOrder.orderNumber)
        )
        .collect()
    );
    expect(redemptions.length).toBe(1);
    expect(redemptions[0].branch).toBe("Main Dining • Table T2");
    expect(redemptions[0].branch).not.toBe("main");

    const branchAnalytics = await admin.query(
      api.voucherAdminAnalytics.getVoucherBranchAnalytics,
      { explicitOrgId: orgId }
    );
    expect(branchAnalytics.some((b: any) => b.branch === "Main Dining • Table T2")).toBe(true);
    expect(branchAnalytics.some((b: any) => b.branch === "main")).toBe(false);
  });

  test("excludes standalone Table T1 and store-name rows from Voucher Usage by Branch while keeping service-mode/table breakdowns", async () => {
    const t = convexTest(schema, modules);
    const { admin, orgId, voucherCode } = await setupEnv(t);

    const voucherDoc = await t.run(async (ctx: any) =>
      ctx.db
        .query("issuedVouchers")
        .filter((q: any) => q.eq(q.field("voucherCode"), voucherCode))
        .first()
    );
    const orgDoc = await t.run(async (ctx: any) => ctx.db.get(orgId));
    const storeName = orgDoc?.name || "Vedant-Test";

    await t.run(async (ctx: any) => {
      const now = Date.now();
      const rows = [
        { branch: "Table T1", orderId: "ORD-UNATTR-1", redeemedAmount: 10000 },
        { branch: storeName, orderId: "ORD-UNATTR-2", redeemedAmount: 15000 },
        { branch: "Indoor-DineIn • Table T1", orderId: "ORD-IND-T1", redeemedAmount: 20000 },
        { branch: `${storeName} • Delivery`, orderId: "ORD-DEL-1", redeemedAmount: 25000 },
        { branch: "Indoor-DineIn • Table T2", orderId: "ORD-IND-T2", redeemedAmount: 30000 },
      ];
      for (let i = 0; i < rows.length; i++) {
        await ctx.db.insert("voucherRedemptions", {
          redemptionId: `RED-FILTER-${i}`,
          organizationId: orgId,
          voucherId: voucherDoc._id,
          voucherCode,
          orderId: rows[i].orderId,
          redeemedAmount: rows[i].redeemedAmount,
          branch: rows[i].branch,
          channel: "QR",
          status: "completed",
          redeemedAt: now - (rows.length - i) * 1000,
        });
      }
    });

    const branchAnalytics = await admin.query(
      api.voucherAdminAnalytics.getVoucherBranchAnalytics,
      { explicitOrgId: orgId }
    );
    const branchNames = branchAnalytics.map((b: any) => b.branch);

    expect(branchNames).not.toContain("Table T1");
    expect(branchNames).not.toContain(storeName);
    expect(branchNames).toContain("Indoor-DineIn • Table T1");
    expect(branchNames).toContain(`${storeName} • Delivery`);
    expect(branchNames).toContain("Indoor-DineIn • Table T2");
  });
});
