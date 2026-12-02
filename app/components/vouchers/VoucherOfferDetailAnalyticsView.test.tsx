import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { VoucherOfferDetailAnalyticsView } from "./VoucherOfferDetailAnalyticsView";

let mockQueryHandler: (fnName: string, args: any) => any = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey, args) => {
    if (args === "skip") return undefined;
    let fnName = "";
    try {
      fnName = getFunctionName(queryKey);
    } catch {
      fnName = String(queryKey);
    }
    return mockQueryHandler(fnName, args);
  }),
  useMutation: vi.fn(() => vi.fn(async () => ({ success: true }))),
}));

describe("VoucherOfferDetailAnalyticsView", () => {
  beforeEach(() => {
    mockQueryHandler = (fnName) => {
      switch (fnName) {
        case "organizations:list":
          return [{ _id: "org_1", name: "GTS Restaurant", currency: "INR" }];
        case "voucherOffers:getVoucherOffer":
          return {
            effectiveStatus: "active",
            offer: {
              offerId: "VO-1001",
              internalName: "Royal Gift Voucher",
              customerDisplayName: "Royal Gift Voucher",
              status: "active",
              purchasePrice: 450000,
              totalVoucherValue: 500000,
              validityConfig: {
                offerStartDate: Date.UTC(2026, 11, 1),
                offerEndDate: Date.UTC(2026, 11, 31),
              },
            },
          };
        case "voucherAdminOfferAnalytics:getVoucherOfferAnalytics":
          return {
            offerId: "VO-1001",
            offerName: "Royal Gift Voucher",
            status: "active",
            currency: "INR",
            totalVouchersSold: 120,
            totalPurchaseRevenue: 54000000,
            totalVoucherValueIssued: 60000000,
            totalBonusValueGiven: 6000000,
            totalRedeemedValue: 20000000,
            remainingBalance: 40000000,
            unusedVouchers: 52,
            partiallyRedeemedVouchers: 34,
            fullyRedeemedVouchers: 28,
            expiredVouchers: 4,
            blockedVouchers: 2,
          };
        case "voucherAdminOfferAnalytics:getVoucherOfferSalesTrend":
          return [
            { date: "2026-12-15", unitsSold: 20, revenue: 9000000 },
            { date: "2026-12-20", unitsSold: 46, revenue: 20700000 },
          ];
        case "voucherAdminOfferAnalytics:getVoucherOfferRedemptionTrend":
          return [
            { date: "2026-12-18", redemptionCount: 10, amountRedeemed: 2200000 },
            { date: "2026-12-19", redemptionCount: 15, amountRedeemed: 3500000 },
          ];
        case "voucherAdminOfferAnalytics:getVoucherOfferCustomerInsights":
          return {
            total: 3,
            items: [
              {
                buyerName: "Aarav Mehta",
                buyerPhone: "+91 98201 44512",
                voucherCode: "GTS-GIFT-8K92-45PX",
                originalValue: 500000,
                remainingBalance: 280000,
                isGift: true,
                recipientName: "Ananya Sharma",
                status: "partially_redeemed",
                issuedAt: Date.UTC(2026, 11, 18),
              },
              {
                buyerName: "Priya Nair",
                buyerPhone: "+91 98112 77890",
                voucherCode: "GTS-GIFT-3M14-77LQ",
                originalValue: 500000,
                remainingBalance: 500000,
                isGift: true,
                recipientName: "Vikram Joshi",
                status: "unused",
                issuedAt: Date.UTC(2026, 11, 16),
              },
              {
                buyerName: "Rohan Kapoor",
                buyerPhone: "+91 99004 32109",
                voucherCode: "GTS-GIFT-9P21-10ZR",
                originalValue: 500000,
                remainingBalance: 0,
                isGift: false,
                status: "fully_redeemed",
                issuedAt: Date.UTC(2026, 11, 14),
              },
            ],
          };
        case "voucherAdminOfferAnalytics:getVoucherOfferGiftingAnalytics":
          return {
            totalGiftedVouchers: 48,
            purchasedForSelf: 72,
            giftedVouchersClaimed: 40,
            giftedVouchersNotClaimed: 8,
            giftedVouchersRedeemed: 29,
          };
        case "voucherAdminOfferAnalytics:getVoucherOfferBranchPerformance":
          return [
            {
              branch: "GTS Main Branch",
              redemptionCount: 44,
              totalRedeemedAmount: 10500000,
              uniqueCustomersCount: 39,
              averageRedemptionAmount: 238600,
            },
            {
              branch: "GTS Indiranagar",
              redemptionCount: 28,
              totalRedeemedAmount: 6100000,
              uniqueCustomersCount: 25,
              averageRedemptionAmount: 217800,
            },
          ];
        case "voucherAdminIssued:listIssuedVouchers":
          return {
            total: 120,
            items: [
              {
                voucherCode: "GTS-GIFT-8K92-45PX",
                buyerName: "Aarav Mehta",
                isGift: true,
                recipientName: "Ananya Sharma",
                originalValue: 500000,
                redeemedValue: 220000,
                remainingBalance: 280000,
                issuedAt: Date.UTC(2026, 11, 18),
                expiresAt: Date.UTC(2027, 5, 18),
                effectiveStatus: "partially_redeemed",
              },
              {
                voucherCode: "GTS-GIFT-3M14-77LQ",
                buyerName: "Priya Nair",
                isGift: true,
                recipientName: "Vikram Joshi",
                originalValue: 500000,
                redeemedValue: 0,
                remainingBalance: 500000,
                issuedAt: Date.UTC(2026, 11, 16),
                expiresAt: Date.UTC(2027, 5, 16),
                effectiveStatus: "unused",
              },
            ],
          };
        case "voucherAdminTransactions:listVoucherRedemptions":
          return {
            total: 2,
            items: [
              {
                redemptionId: "RED-1",
                voucherCode: "GTS-GIFT-8K92-45PX",
                redeemedByName: "Ananya Sharma",
                orderId: "#ORD-9042",
                branch: "GTS Main Branch",
                channel: "POS",
                orderType: "Dine-in",
                redeemedAmount: 220000,
                remainingBalance: 280000,
                redeemedAt: Date.UTC(2026, 11, 20, 15, 12),
                status: "completed",
              },
              {
                redemptionId: "RED-2",
                voucherCode: "GTS-GIFT-9P21-10ZR",
                redeemedByName: "Rohan Kapoor",
                orderId: "#ORD-8911",
                branch: "GTS Indiranagar",
                channel: "QROrdering",
                orderType: "Takeaway",
                redeemedAmount: 250000,
                remainingBalance: 0,
                redeemedAt: Date.UTC(2026, 11, 19, 7, 45),
                status: "completed",
              },
            ],
          };
        case "voucherAdminExports:listVoucherActivityLogs":
          return [
            {
              action: "offer_resumed",
              timestamp: Date.UTC(2026, 11, 12, 9, 0),
              actorName: "Vikramaditya (Admin)",
            },
            {
              action: "offer_paused",
              timestamp: Date.UTC(2026, 11, 10, 18, 30),
              actorName: "Vikramaditya (Admin)",
            },
            {
              action: "offer_published",
              timestamp: Date.UTC(2026, 11, 1, 8, 0),
              actorName: "Vikramaditya (Admin)",
            },
          ];
        default:
          return undefined;
      }
    };
  });

  it("renders offer header, attributes, and action buttons", () => {
    const html = renderToStaticMarkup(
      <VoucherOfferDetailAnalyticsView
        offerId="VO-1001"
        offerName="Royal Gift Voucher"
        startDate="1 Dec 2026"
        endDate="31 Dec 2026"
        customerPays="₹4,500"
        voucherValue="₹5,000"
        status="Active"
      />
    );

    expect(html).toContain("Royal Gift Voucher – Analytics");
    expect(html).toContain("Offer Analytics • Dec 2026");
    expect(html).toContain("Start: ");
    expect(html).toContain("End: ");
    expect(html).toContain("Customer Pays: ");
    expect(html).toContain("₹4,500");
    expect(html).toContain("Voucher Value: ");
    expect(html).toContain("₹5,000");

    expect(html).toContain("Back to Dashboard");
    expect(html).toContain("Export Report");
    expect(html).toContain("Pause Offer");
    expect(html).toContain("Edit Offer");
  });

  it("renders Section 1: Offer Performance Summary with all 8 metrics", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("01 • Offer Performance Summary");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("120");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("₹5,40,000");
    expect(html).toContain("Total Voucher Value Issued");
    expect(html).toContain("₹6,00,000");
    expect(html).toContain("Total Value Redeemed");
    expect(html).toContain("₹2,00,000");
    expect(html).toContain("Remaining Voucher Balance");
    expect(html).toContain("₹4,00,000");
    expect(html).toContain("Available Vouchers");
    expect(html).toContain("52");
    expect(html).toContain("Fully Used Vouchers");
    expect(html).toContain("28");
    expect(html).toContain("Expired Vouchers");
    expect(html).toContain("4");
  });

  it("renders Section 2 & 3: Sales Performance and Redemption Performance charts", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("02 • Sales Performance");
    expect(html).toContain("Royal Gift Voucher Sales");
    expect(html).toContain("7 Days");
    expect(html).toContain("30 Days");
    expect(html).toContain("Voucher Value Issued (₹)");
    expect(html).toContain("Money Collected (₹)");

    expect(html).toContain("03 • Redemption Performance");
    expect(html).toContain("Voucher Usage Over Time");
    expect(html).toContain("daily");
    expect(html).toContain("weekly");
    expect(html).toContain("monthly");
    expect(html).toContain("12-18");
    expect(html).toContain("12-19");
  });

  it("renders Section 4 & 9: Status Breakdown and Redemption Channel", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("04 • Voucher Status Breakdown");
    expect(html).toContain("Distribution of 120 Issued Vouchers");
    expect(html).toContain("52");
    expect(html).toContain("(43.3%)");
    expect(html).toContain("34");
    expect(html).toContain("(28.3%)");
    expect(html).toContain("28");
    expect(html).toContain("(23.3%)");
    expect(html).toContain("4");
    expect(html).toContain("(3.3%)");

    expect(html).toContain("09 • Redemption Channel");
    expect(html).toContain("POS vs QR Ordering");
    expect(html).toContain("Cashier POS Redemptions");
    expect(html).toContain("50%");
    expect(html).toContain("QR Ordering Redemptions");
  });

  it("renders Section 5 & 6: Customer Purchase Insights & Gifting Performance", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("05 • Customer Purchase Insights");
    expect(html).toContain("Unique Buyers");
    expect(html).toContain("Aarav Mehta");
    expect(html).toContain("Priya Nair");
    expect(html).toContain("Rohan Kapoor");

    expect(html).toContain("06 • Gifting Performance");
    expect(html).toContain("Total Gifted Vouchers");
    expect(html).toContain("48");
    expect(html).toContain("Purchased for Self");
    expect(html).toContain("72");
    expect(html).toContain("Ananya Sharma");
    expect(html).toContain("Vikram Joshi");
    expect(html).toContain("GTS-GIFT-8K92-45PX");
  });

  it("renders Section 7 & 8: Branch-Wise & Order Type Performance", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("07 • Branch-Wise Performance");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("GTS Indiranagar");

    expect(html).toContain("08 • Order Type Performance");
    expect(html).toContain("Dine-in");
    expect(html).toContain("₹2,200");
    expect(html).toContain("Takeaway");
    expect(html).toContain("₹2,500");
    expect(html).toContain("Delivery");
  });

  it("renders Section 10 & 11: Issued Voucher List and Redemption History", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("10 • Issued Voucher List");
    expect(html).toContain("GTS-GIFT-8K92-45PX");
    expect(html).toContain("GTS-GIFT-3M14-77LQ");
    expect(html).toContain("Showing 2 of 120 vouchers");

    expect(html).toContain("11 • Redemption History");
    expect(html).toContain("#ORD-9042");
    expect(html).toContain("#ORD-8911");
  });

  it("renders Section 12 & 13: Activity History and Performance Insights", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView offerId="VO-1001" />);

    expect(html).toContain("12 • Offer Activity History");
    expect(html).toContain("Offer Resumed");
    expect(html).toContain("Offer Paused");
    expect(html).toContain("Offer Published");

    expect(html).toContain("13 • Performance Insights");
    expect(html).toContain("Best-Selling Period");
    expect(html).toContain("Highest-Performing Branch");
    expect(html).toContain("Most Common Redemption Method");
    expect(html).toContain("Average Redemption Amount");
    expect(html).toContain("Unused Voucher Balance");
    expect(html).toContain("Vouchers Approaching Expiry");
  });
});
