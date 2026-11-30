/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Vouchers & Gift Cards Administration, Monitoring & Analytics Engine (Subtask 02)", () => {
  // Setup helper
  async function setupVoucherTestEnv(t: any, storeName = "Admin Test Bistro") {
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

    // Cashier membership
    await admin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: `clerk_cashier_${storeName.toLowerCase().replace(/\s+/g, "_")}`,
      email: `cashier@${storeName.toLowerCase().replace(/\s+/g, "")}.com`,
      userType: ["cashier"],
      status: "active",
      userPermission: {
        cashier: { create: false, read: true, update: false, delete: false },
      },
    });

    // Initialize & activate module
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

    // Create an active offer
    const offerRes = await admin.mutation(api.voucherOffers.createVoucherOffer, {
      internalName: "Royal Dining Privilege",
      customerDisplayName: "₹1000 Gourmet Voucher",
      category: "promotional",
      purchasePrice: 80000, // ₹800.00
      baseVoucherValue: 80000, // ₹800.00
      bonusValue: 20000, // ₹200.00 bonus
      currency: "INR",
      redemptionConfig: {
        partialRedemption: true,
        multipleRedemptions: true,
        multipleVouchersPerOrder: true,
        allowWithOtherPromotions: true,
        allowWithCoupons: false,
        entireStoreEligible: true,
        applicableBranches: ["main-bistro", "rooftop"],
        applicableSalesChannels: ["DineIn", "TakeAway"],
      },
      validityConfig: {
        offerStartDate: Date.now() - 60 * 86400000,
        validityType: "relative",
        validityDurationDays: 90,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: true,
        giftingEnabled: true,
        bothEnabled: true,
      },
      explicitOrgId: orgId,
    });

    await admin.mutation(api.voucherOffers.publishVoucherOffer, {
      offerIdOrDocId: offerRes.offerId,
      explicitOrgId: orgId,
    });

    // Seed realistic transaction records (purchases, issued vouchers, redemptions)
    await admin.mutation(api.voucherAdminSeed.seedTestVoucherActivity, {
      offerId: offerRes.offerId,
      explicitOrgId: orgId,
    });

    return { orgId, admin, cashier, offerId: offerRes.offerId };
  }

  // -------------------------------------------------------------------------
  // SUITE 1: Issued Voucher Tests
  // -------------------------------------------------------------------------
  describe("1. Issued Voucher Management (Agent 1)", () => {
    test("Listing, search, filters, pagination, details, and transaction history", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Issued Vouchers Store");

      // 1. List all issued vouchers
      const allRes = await admin.query(api.voucherAdminIssued.listIssuedVouchers, {
        explicitOrgId: orgId,
      });
      expect(allRes.items.length).toBe(3);
      expect(allRes.total).toBe(3);

      // 2. Filter by status: partially_redeemed
      const partialRes = await admin.query(api.voucherAdminIssued.listIssuedVouchers, {
        status: "partially_redeemed",
        explicitOrgId: orgId,
      });
      expect(partialRes.items.length).toBe(1);
      expect(partialRes.items[0].buyerName).toBe("Rahul Sharma");

      // 3. Search query: "Priya" (Buyer of gift card)
      const searchRes = await admin.query(api.voucherAdminIssued.listIssuedVouchers, {
        searchQuery: "Priya",
        explicitOrgId: orgId,
      });
      expect(searchRes.items.length).toBe(1);
      expect(searchRes.items[0].buyerName).toBe("Priya Patel");

      // 4. Pagination
      const page1 = await admin.query(api.voucherAdminIssued.listIssuedVouchers, {
        page: 1,
        pageSize: 2,
        explicitOrgId: orgId,
      });
      expect(page1.items.length).toBe(2);
      expect(page1.totalPages).toBe(2);

      // 5. Individual voucher details with purchase, gift, and redemptions
      const details = await admin.query(api.voucherAdminIssued.getIssuedVoucherDetails, {
        voucherCodeOrId: partialRes.items[0].voucherCode,
        explicitOrgId: orgId,
      });

      expect(details.voucher.voucherCode).toBe(partialRes.items[0].voucherCode);
      expect(details.voucher.originalValue).toBe(100000);
      expect(details.voucher.redeemedValue).toBe(40000);
      expect(details.voucher.remainingBalance).toBe(60000);
      expect(details.purchase?.paymentStatus).toBe("successful");
      expect(details.redemptions.length).toBe(1);
      expect(details.redemptions[0].redeemedAmount).toBe(40000);

      // 6. Transaction history query
      const history = await admin.query(
        api.voucherAdminIssued.getVoucherTransactionHistory,
        {
          voucherCode: partialRes.items[0].voucherCode,
          explicitOrgId: orgId,
        }
      );
      expect(history.length).toBe(1);
      expect(history[0].branch).toBe("main-bistro");
    });

    test("Block, unblock, idempotency, balance preservation, and audit logging", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Block Unblock Store");

      const vouchers = await admin.query(api.voucherAdminIssued.listIssuedVouchers, {
        explicitOrgId: orgId,
      });
      const targetCode = vouchers.items[0].voucherCode;
      const originalBalance = vouchers.items[0].remainingBalance;

      // 1. Block voucher
      const blockRes = await admin.mutation(api.voucherAdminIssued.blockIssuedVoucher, {
        voucherCodeOrId: targetCode,
        reason: "Customer reported compromised mobile phone",
        explicitOrgId: orgId,
      });
      expect(blockRes.status).toBe("blocked");

      // Verify voucher is blocked and financial balance is preserved!
      const afterBlock = await admin.query(api.voucherAdminIssued.getIssuedVoucherDetails, {
        voucherCodeOrId: targetCode,
        explicitOrgId: orgId,
      });
      expect(afterBlock.voucher.isBlocked).toBe(true);
      expect(afterBlock.voucher.status).toBe("blocked");
      expect(afterBlock.voucher.blockedReason).toBe(
        "Customer reported compromised mobile phone"
      );
      expect(afterBlock.voucher.remainingBalance).toBe(originalBalance);

      // 2. Block idempotency replay
      const replayBlock = await admin.mutation(
        api.voucherAdminIssued.blockIssuedVoucher,
        {
          voucherCodeOrId: targetCode,
          reason: "Customer reported compromised mobile phone",
          explicitOrgId: orgId,
        }
      );
      expect(replayBlock.idempotentReplay).toBe(true);

      // 3. Unblock voucher
      const unblockRes = await admin.mutation(
        api.voucherAdminIssued.unblockIssuedVoucher,
        {
          voucherCodeOrId: targetCode,
          reason: "Customer verified identity",
          explicitOrgId: orgId,
        }
      );
      expect(unblockRes.success).toBe(true);
      expect(unblockRes.status).not.toBe("blocked");

      // Verify voucher is unblocked and balance is preserved
      const afterUnblock = await admin.query(
        api.voucherAdminIssued.getIssuedVoucherDetails,
        {
          voucherCodeOrId: targetCode,
          explicitOrgId: orgId,
        }
      );
      expect(afterUnblock.voucher.isBlocked).toBe(false);
      expect(afterUnblock.voucher.remainingBalance).toBe(originalBalance);

      // 4. Audit log verification
      const logs = await admin.query(api.voucherAdminExports.listVoucherActivityLogs, {
        entityId: targetCode,
        explicitOrgId: orgId,
      });
      const actions = logs.map((l: any) => l.action);
      expect(actions).toContain("voucher_blocked");
      expect(actions).toContain("voucher_unblocked");
    });
  });

  // -------------------------------------------------------------------------
  // SUITE 2: Purchase & Redemption Management Tests
  // -------------------------------------------------------------------------
  describe("2. Purchase & Redemption Management (Agent 2)", () => {
    test("Purchase listing, status filters, details, and failed payment exclusion", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Purchases Store");

      // 1. List all purchases
      const allPurchases = await admin.query(
        api.voucherAdminTransactions.listVoucherPurchases,
        {
          explicitOrgId: orgId,
        }
      );
      // 4 total seeded purchases (3 successful, 1 failed)
      expect(allPurchases.total).toBe(4);

      // 2. Filter successful
      const successful = await admin.query(
        api.voucherAdminTransactions.listVoucherPurchases,
        {
          status: "successful",
          explicitOrgId: orgId,
        }
      );
      expect(successful.total).toBe(3);

      // 3. Filter failed
      const failed = await admin.query(
        api.voucherAdminTransactions.listVoucherPurchases,
        {
          status: "failed",
          explicitOrgId: orgId,
        }
      );
      expect(failed.total).toBe(1);
      expect(failed.items[0].buyerName).toBe("Failed Diner");

      // 4. Purchase details
      const detail = await admin.query(
        api.voucherAdminTransactions.getVoucherPurchaseDetails,
        {
          purchaseIdOrDocId: successful.items[0].purchaseId,
          explicitOrgId: orgId,
        }
      );
      expect(detail.purchase.paymentStatus).toBe("successful");
      expect(detail.purchase.purchaseAmount).toBe(80000);
    });

    test("Redemption listing, branch & channel filters, and balance reconciliation", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Redemptions Store");

      // 1. List redemptions
      const redemptions = await admin.query(
        api.voucherAdminTransactions.listVoucherRedemptions,
        {
          explicitOrgId: orgId,
        }
      );
      expect(redemptions.total).toBe(2);

      // 2. Financial reconciliation consistency
      for (const r of redemptions.items) {
        expect(r.previousBalance - r.redeemedAmount).toBe(r.remainingBalance);
      }

      // 3. Branch filter
      const bistroBranch = await admin.query(
        api.voucherAdminTransactions.listVoucherRedemptions,
        {
          branch: "main-bistro",
          explicitOrgId: orgId,
        }
      );
      expect(bistroBranch.total).toBe(2);

      // 4. Redemption detail
      const detail = await admin.query(
        api.voucherAdminTransactions.getVoucherRedemptionDetails,
        {
          redemptionIdOrDocId: redemptions.items[0].redemptionId,
          explicitOrgId: orgId,
        }
      );
      expect(detail.redemption.status).toBe("completed");
      expect(detail.voucher?.voucherCode).toBe(redemptions.items[0].voucherCode);
    });
  });

  // -------------------------------------------------------------------------
  // SUITE 3: Customer Voucher Management Tests
  // -------------------------------------------------------------------------
  describe("3. Customer Voucher Management (Agent 3)", () => {
    test("Customer aggregation and 5-section segmented details preserving distinct identities", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Customer Store");

      // 1. Aggregated customer listing
      const customers = await admin.query(api.voucherAdminCustomers.listVoucherCustomers, {
        explicitOrgId: orgId,
      });

      // Customers involved: Rahul (buyer & redeemer), Priya (buyer & gifter), Sneha (recipient, claimer, redeemer), Amit (buyer)
      expect(customers.total).toBeGreaterThanOrEqual(4);

      // 2. Priya's details: Buyer who gifted
      const priyaDetails = await admin.query(
        api.voucherAdminCustomers.getVoucherCustomerDetails,
        {
          mobileNumber: "+919811223344",
          explicitOrgId: orgId,
        }
      );
      expect(priyaDetails.customerSummary.vouchersPurchasedCount).toBe(1);
      expect(priyaDetails.customerSummary.vouchersGiftedCount).toBe(1);
      expect(priyaDetails.customerSummary.vouchersReceivedCount).toBe(0);
      expect(priyaDetails.giftedVouchers.length).toBe(1);

      // 3. Sneha's details: Recipient who claimed and redeemed
      const snehaDetails = await admin.query(
        api.voucherAdminCustomers.getVoucherCustomerDetails,
        {
          mobileNumber: "+919822334455",
          explicitOrgId: orgId,
        }
      );
      expect(snehaDetails.customerSummary.vouchersPurchasedCount).toBe(0);
      expect(snehaDetails.customerSummary.vouchersReceivedCount).toBe(1);
      expect(snehaDetails.customerSummary.vouchersClaimedCount).toBe(1);
      expect(snehaDetails.customerSummary.vouchersRedeemedCount).toBe(1);
      expect(snehaDetails.claimedVouchers.length).toBe(1);
      expect(snehaDetails.redeemedTransactions.length).toBe(1);

      // 4. Rahul's details: Self-purchased and partially redeemed
      const rahulDetails = await admin.query(
        api.voucherAdminCustomers.getVoucherCustomerDetails,
        {
          mobileNumber: "+919876543210",
          explicitOrgId: orgId,
        }
      );
      expect(rahulDetails.customerSummary.vouchersPurchasedCount).toBe(1);
      expect(rahulDetails.customerSummary.vouchersGiftedCount).toBe(0);
      expect(rahulDetails.customerSummary.remainingBalance).toBe(60000); // ₹600.00 left
    });
  });

  // -------------------------------------------------------------------------
  // SUITE 4: Organization-Wide Analytics Tests
  // -------------------------------------------------------------------------
  describe("4. Organization-Wide Analytics (Agent 4)", () => {
    test("Overall KPIs, financial reconciliation, and trends", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin } = await setupVoucherTestEnv(t, "Analytics Store");

      const kpis = await admin.query(api.voucherAdminAnalytics.getOverallVoucherAnalytics, {
        explicitOrgId: orgId,
      });

      // 3 successful purchases @ ₹800.00 (80000 minor units) = ₹2,400.00 (240000 minor units)
      expect(kpis.totalPurchaseRevenue).toBe(240000);
      // 3 issued vouchers @ ₹1,000.00 face value (100000 minor units) = 300000
      expect(kpis.totalVoucherValueIssued).toBe(300000);
      // 3 vouchers @ ₹200.00 bonus = 60000
      expect(kpis.totalBonusValueGiven).toBe(60000);
      // Redemptions: 40000 (Rahul) + 100000 (Sneha) = 140000
      expect(kpis.totalRedeemedValue).toBe(140000);
      // Active outstanding balance: Rahul's 60000 (Amit's 100000 is expired, Sneha's is 0)
      expect(kpis.outstandingActiveBalance).toBe(60000);
      expect(kpis.expiredVoucherValue).toBe(100000);

      // Trends
      const trends = await admin.query(
        api.voucherAdminAnalytics.getVoucherAnalyticsTrends,
        {
          granularity: "daily",
          days: 60,
          explicitOrgId: orgId,
        }
      );
      expect(trends.length).toBeGreaterThanOrEqual(1);

      // Offer comparison
      const comparison = await admin.query(
        api.voucherAdminAnalytics.getVoucherOfferComparison,
        {
          explicitOrgId: orgId,
        }
      );
      expect(comparison.length).toBe(1);
      expect(comparison[0].totalSold).toBe(3);
      expect(comparison[0].purchaseRevenue).toBe(240000);

      // Branch analytics
      const branches = await admin.query(
        api.voucherAdminAnalytics.getVoucherBranchAnalytics,
        {
          explicitOrgId: orgId,
        }
      );
      expect(branches.length).toBe(1);
      expect(branches[0].branch).toBe("main-bistro");
      expect(branches[0].redemptionCount).toBe(2);
      expect(branches[0].totalRedeemedAmount).toBe(140000);
    });
  });

  // -------------------------------------------------------------------------
  // SUITE 5: Offer-Specific Analytics Tests
  // -------------------------------------------------------------------------
  describe("5. Offer-Specific Analytics (Agent 5)", () => {
    test("Offer KPIs, sales trend, customer insights, and gifting insights", async () => {
      const t = convexTest(schema, modules);
      const { orgId, admin, offerId } = await setupVoucherTestEnv(t, "Offer Analytics Store");

      const offerKpis = await admin.query(
        api.voucherAdminOfferAnalytics.getVoucherOfferAnalytics,
        {
          offerIdOrDocId: offerId,
          explicitOrgId: orgId,
        }
      );
      expect(offerKpis.offerId).toBe(offerId);
      expect(offerKpis.totalVouchersSold).toBe(3);
      expect(offerKpis.totalPurchaseRevenue).toBe(240000);
      expect(offerKpis.totalRedeemedValue).toBe(140000);

      // Customer insights
      const insights = await admin.query(
        api.voucherAdminOfferAnalytics.getVoucherOfferCustomerInsights,
        {
          offerIdOrDocId: offerId,
          explicitOrgId: orgId,
        }
      );
      expect(insights.items.length).toBe(3);

      // Gifting analytics
      const gifting = await admin.query(
        api.voucherAdminOfferAnalytics.getVoucherOfferGiftingAnalytics,
        {
          offerIdOrDocId: offerId,
          explicitOrgId: orgId,
        }
      );
      expect(gifting.totalGiftedVouchers).toBe(1);
      expect(gifting.purchasedForSelf).toBe(2);
      expect(gifting.giftedVouchersClaimed).toBe(1);
      expect(gifting.giftedVouchersRedeemed).toBe(1);

      // Branch performance
      const branchPerf = await admin.query(
        api.voucherAdminOfferAnalytics.getVoucherOfferBranchPerformance,
        {
          offerIdOrDocId: offerId,
          explicitOrgId: orgId,
        }
      );
      expect(branchPerf.length).toBe(1);
      expect(branchPerf[0].totalRedeemedAmount).toBe(140000);
    });
  });

  // -------------------------------------------------------------------------
  // SUITE 6: Activity Logs & CSV Exports Tests
  // -------------------------------------------------------------------------
  describe("6. Activity Logs & CSV Exports (Agent 6)", () => {
    test("CSV export formatting, headers, columns, and organization isolation", async () => {
      const t = convexTest(schema, modules);
      const orgA = await setupVoucherTestEnv(t, "Export Org A");
      const orgB = await setupVoucherTestEnv(t, "Export Org B");

      // 1. Export purchases
      const purExport = await orgA.admin.query(
        api.voucherAdminExports.exportVoucherPurchases,
        {
          explicitOrgId: orgA.orgId,
        }
      );
      expect(purExport.headers).toContain("Purchase ID");
      expect(purExport.headers).toContain("Amount Paid");
      expect(purExport.headers).toContain("Total Voucher Value");
      expect(purExport.rows.length).toBe(4);

      // 2. Export redemptions
      const rdmExport = await orgA.admin.query(
        api.voucherAdminExports.exportVoucherRedemptions,
        {
          explicitOrgId: orgA.orgId,
        }
      );
      expect(rdmExport.headers).toContain("Redemption ID");
      expect(rdmExport.headers).toContain("Redeemed Amount");
      expect(rdmExport.rows.length).toBe(2);

      // 3. Export customer activity
      const custExport = await orgA.admin.query(
        api.voucherAdminExports.exportVoucherCustomerActivity,
        {
          explicitOrgId: orgA.orgId,
        }
      );
      expect(custExport.headers).toContain("Customer Name");
      expect(custExport.headers).toContain("Mobile Number");
      expect(custExport.rows.length).toBeGreaterThanOrEqual(4);

      // 4. Export offer performance
      const offerExport = await orgA.admin.query(
        api.voucherAdminExports.exportVoucherOfferPerformance,
        {
          explicitOrgId: orgA.orgId,
        }
      );
      expect(offerExport.rows.length).toBe(1);
      expect(offerExport.rows[0][1]).toBe("Royal Dining Privilege");

      // 5. Cross-organization isolation check
      await expect(
        orgB.admin.query(api.voucherAdminExports.exportVoucherPurchases, {
          explicitOrgId: orgA.orgId,
        })
      ).rejects.toThrow();
    });
  });
});
