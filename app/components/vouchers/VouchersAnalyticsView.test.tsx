import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { VouchersAnalyticsView } from "./VouchersAnalyticsView";

let mockQueryHandler: (fnName: string, args: any) => any = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey: any, args: any) => {
    if (args === "skip") return undefined;
    let fnName = "";
    try {
      fnName = getFunctionName(queryKey);
    } catch {
      fnName = String(queryKey);
    }
    return mockQueryHandler(fnName, args);
  }),
  useMutation: vi.fn(() => vi.fn()),
}));

const mockOrg = {
  _id: "org_123",
  name: "Grand Bistro",
  country: "IN",
  defaultCurrencySymbol: "₹",
};

const mockOffersList = {
  offers: [
    {
      _id: "vo_1",
      offerId: "OFFER-001",
      internalName: "Royal Gift Voucher",
      customerDisplayName: "Royal Gift Voucher",
      purchasePrice: 450000,
      totalVoucherValue: 500000,
      status: "active",
    },
    {
      _id: "vo_2",
      offerId: "OFFER-002",
      internalName: "Family Dining Voucher",
      customerDisplayName: "Family Dining Voucher",
      purchasePrice: 270000,
      totalVoucherValue: 300000,
      status: "active",
    },
  ],
  total: 2,
  page: 1,
  pageSize: 100,
  totalPages: 1,
};

const mockOverallAnalytics = {
  timeWindow: { from: 1727740800000, to: 1730332800000 },
  totalOffers: 4,
  activeOffers: 3,
  totalVouchersPurchased: 100,
  totalPurchaseRevenue: 45000000, // ₹4,50,000.00
  totalVoucherValueIssued: 50000000, // ₹5,00,000.00
  totalBonusValueGiven: 5000000, // ₹50,000.00
  totalRedeemedValue: 20000000, // ₹2,00,000.00
  outstandingActiveBalance: 30000000, // ₹3,00,000.00
  fullyRedeemedVouchers: 25,
  partiallyRedeemedVouchers: 30,
  unusedVouchers: 35,
  expiredVouchers: 7,
  expiredVoucherValue: 1400000, // ₹14,000.00
  blockedVouchers: 3,
  uniqueBuyers: 82,
  averagePurchaseValue: 450000, // ₹4,500.00
  channelBreakdown: {
    pos: { count: 31, amount: 12400000 },
    qr: { count: 19, amount: 7600000 },
  },
  orderTypeBreakdown: {
    dineIn: { count: 34, amount: 13600000 },
    takeaway: { count: 11, amount: 4400000 },
    delivery: { count: 5, amount: 2000000 },
  },
  previousPeriod: {
    totalVouchersPurchased: 80,
    totalPurchaseRevenue: 40000000,
    totalRedeemedValue: 16000000,
  },
};

const mockTrends = [
  {
    date: "2024-10-01",
    purchaseRevenue: 15000000,
    voucherValueIssued: 17000000,
    redemptionValue: 6000000,
    vouchersSold: 30,
  },
  {
    date: "2024-10-15",
    purchaseRevenue: 30000000,
    voucherValueIssued: 33000000,
    redemptionValue: 14000000,
    vouchersSold: 70,
  },
];

const mockOfferComparison = [
  {
    offerId: "OFFER-001",
    offerName: "Royal Gift Voucher",
    customerDisplayName: "Royal Gift Voucher",
    category: "Gift",
    status: "active",
    totalSold: 60,
    purchaseRevenue: 27000000, // ₹2,70,000.00
    voucherValueIssued: 30000000,
    bonusValue: 3000000,
    redeemedValue: 12000000, // ₹1,20,000.00
    remainingBalance: 18000000, // ₹1,80,000.00
    redemptionRate: 40.0,
  },
  {
    offerId: "OFFER-002",
    offerName: "Family Dining Voucher",
    customerDisplayName: "Family Dining Voucher",
    category: "Dining",
    status: "active",
    totalSold: 40,
    purchaseRevenue: 18000000, // ₹1,80,000.00
    voucherValueIssued: 20000000,
    bonusValue: 2000000,
    redeemedValue: 8000000, // ₹80,000.00
    remainingBalance: 12000000, // ₹1,20,000.00
    redemptionRate: 40.0,
  },
];

const mockCustomersList = {
  items: [
    {
      customerName: "Aarav Mehta",
      mobileNumber: "+91 98204 51230",
      vouchersPurchased: 5,
      vouchersGifted: 4,
      vouchersReceived: 0,
      vouchersRedeemed: 2,
      totalPurchaseAmount: 2250000, // ₹22,500.00
      totalRedeemedValue: 900000,
      remainingBalance: 1350000,
      lastActivity: 1730073600000,
    },
    {
      customerName: "Priya Nair",
      mobileNumber: "+91 98450 77812",
      vouchersPurchased: 4,
      vouchersGifted: 2,
      vouchersReceived: 1,
      vouchersRedeemed: 3,
      totalPurchaseAmount: 1440000, // ₹14,400.00
      totalRedeemedValue: 1080000,
      remainingBalance: 360000,
      lastActivity: 1729814400000,
    },
  ],
  total: 2,
  page: 1,
  pageSize: 5,
  totalPages: 1,
};

const mockBranchAnalytics = [
  {
    branch: "GTS Main Branch",
    redemptionCount: 32,
    totalRedeemedAmount: 12800000, // ₹1,28,000.00
    uniqueCustomersCount: 28,
    averageRedemptionAmount: 400000, // ₹4,000.00
  },
  {
    branch: "GTS Satellite Branch",
    redemptionCount: 18,
    totalRedeemedAmount: 7200000, // ₹72,000.00
    uniqueCustomersCount: 16,
    averageRedemptionAmount: 400000,
  },
];

const mockCustomerAnalytics = {
  uniqueBuyers: 82,
  uniqueRecipients: 34,
  uniqueRedeemers: 44,
  selfPurchasedVouchers: 62,
  giftedVouchers: 38,
  repeatPurchasers: 19,
};

const mockExpiryAnalytics = {
  vouchersExpiringIn7Days: 6,
  valueExpiringIn7Days: 1250000, // ₹12,500.00
  vouchersExpiringIn30Days: 18,
  valueExpiringIn30Days: 4200000, // ₹42,000.00
  expiredVouchersCount: 7,
  expiredValue: 1400000, // ₹14,000.00
  outstandingExpiredBalance: 1400000,
};

function setupDefaultMocks() {
  mockQueryHandler = (fnName: string) => {
    switch (fnName) {
      case "organizations:list":
        return [mockOrg];
      case "voucherOffers:listVoucherOffers":
        return mockOffersList;
      case "voucherAdminAnalytics:getOverallVoucherAnalytics":
        return mockOverallAnalytics;
      case "voucherAdminAnalytics:getVoucherAnalyticsTrends":
        return mockTrends;
      case "voucherAdminAnalytics:getVoucherOfferComparison":
        return mockOfferComparison;
      case "voucherAdminCustomers:listVoucherCustomers":
        return mockCustomersList;
      case "voucherAdminAnalytics:getVoucherBranchAnalytics":
        return mockBranchAnalytics;
      case "voucherAdminAnalytics:getVoucherCustomerAnalytics":
        return mockCustomerAnalytics;
      case "voucherAdminAnalytics:getVoucherExpiryAnalytics":
        return mockExpiryAnalytics;
      default:
        return undefined;
    }
  };
}

describe("VouchersAnalyticsView", () => {
  beforeEach(() => {
    setupDefaultMocks();
  });

  it("renders Overall Voucher Analytics page header and subtitle", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Overall Voucher Analytics");
    expect(html).toContain("Understand voucher sales, customer usage and restaurant performance");
    expect(html).toContain("Last 30 Days");
    expect(html).toContain("Export Report");
  });

  it("renders all global date presets and dynamic filter dropdowns", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Today");
    expect(html).toContain("Yesterday");
    expect(html).toContain("Last 7 Days");
    expect(html).toContain("Last 30 Days");
    expect(html).toContain("This Month");
    expect(html).toContain("Last Month");
    expect(html).toContain("Custom Date Range");

    expect(html).toContain("Restaurant Branch");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("GTS Satellite Branch");

    expect(html).toContain("Voucher Offer");
    expect(html).toContain("Royal Gift Voucher");
    expect(html).toContain("Family Dining Voucher");

    expect(html).toContain("Order Type");
    expect(html).toContain("Redemption Channel");
  });

  it("renders all 8 KPI cards with Convex minor-unit values divided by 100 and real growth badges", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Total Active Offers");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("Total Voucher Value Issued");
    expect(html).toContain("Total Voucher Value Redeemed");
    expect(html).toContain("Remaining Voucher Balance");
    expect(html).toContain("Total Unique Buyers");
    expect(html).toContain("Average Voucher Purchase Value");

    expect(html).toContain("100");
    expect(html).toContain("₹4,50,000.00");
    expect(html).toContain("₹5,00,000.00");
    expect(html).toContain("₹2,00,000.00");
    expect(html).toContain("₹3,00,000.00");
    expect(html).toContain("82");
    expect(html).toContain("₹4,500.00");

    // Growth badges computed from previousPeriod
    expect(html).toContain("+25.0%"); // 100 vs 80, 200k vs 160k
    expect(html).toContain("+12.5%"); // 450k vs 400k
  });

  it("shows N/A or 0% growth badge when previousPeriod is 0", () => {
    mockQueryHandler = (fnName: string) => {
      if (fnName === "voucherAdminAnalytics:getOverallVoucherAnalytics") {
        return {
          ...mockOverallAnalytics,
          totalVouchersPurchased: 10,
          totalPurchaseRevenue: 0,
          previousPeriod: {
            totalVouchersPurchased: 0,
            totalPurchaseRevenue: 0,
            totalRedeemedValue: 0,
          },
        };
      }
      return (() => {
        setupDefaultMocks();
        return mockQueryHandler(fnName, {});
      })();
    };
    // Re-wire cleanly
    const baseHandler = (fnName: string) => {
      switch (fnName) {
        case "organizations:list":
          return [mockOrg];
        case "voucherAdminAnalytics:getOverallVoucherAnalytics":
          return {
            ...mockOverallAnalytics,
            totalVouchersPurchased: 10,
            totalPurchaseRevenue: 0,
            previousPeriod: {
              totalVouchersPurchased: 0,
              totalPurchaseRevenue: 0,
              totalRedeemedValue: 0,
            },
          };
        default:
          return undefined;
      }
    };
    mockQueryHandler = baseHandler;

    const html = renderToStaticMarkup(<VouchersAnalyticsView />);
    expect(html).toContain("N/A");
    expect(html).toContain("0%");
  });

  it("renders Voucher Sales & Redemption Trend chart with dynamic SVG paths and empty state", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Sales &amp; Redemption Trend");
    expect(html).toContain("daily");
    expect(html).toContain("weekly");
    expect(html).toContain("monthly");
    expect(html).toContain("trendChartSvg");
    expect(html).toContain("lineCollected");
    expect(html).toContain("2024-10-01");
    expect(html).toContain("2024-10-15");

    // Empty state
    const prevHandler = mockQueryHandler;
    mockQueryHandler = (fnName: string, args: any) =>
      fnName === "voucherAdminAnalytics:getVoucherAnalyticsTrends" ? [] : prevHandler(fnName, args);

    const emptyHtml = renderToStaticMarkup(<VouchersAnalyticsView />);
    expect(emptyHtml).toContain("No trend data available for the selected filters");
  });

  it("renders Voucher Performance by Offer table from Convex comparison query", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Performance by Offer");
    expect(html).toContain("2 Active Offers");
    expect(html).toContain("Royal Gift Voucher");
    expect(html).toContain("Family Dining Voucher");
    expect(html).toContain("40.0%");
    expect(html).toContain("₹2,70,000.00");
    expect(html).toContain("₹1,80,000.00");
  });

  it("renders Voucher Status Breakdown donut chart and Order Type / Channel bars", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Status Breakdown");
    expect(html).toContain("Distribution of all 100 issued vouchers");
    expect(html).toContain("35 (35.0%)");
    expect(html).toContain("30 (30.0%)");
    expect(html).toContain("25 (25.0%)");
    expect(html).toContain("7 (7.0%)");
    expect(html).toContain("3 (3.0%)");

    expect(html).toContain("Order Type &amp; Redemption Channel");
    expect(html).toContain("Dine-in");
    expect(html).toContain("68%");
    expect(html).toContain("Takeaway");
    expect(html).toContain("22%");
    expect(html).toContain("Delivery");
    expect(html).toContain("10%");
    expect(html).toContain("Cashier POS");
    expect(html).toContain("62%");
    expect(html).toContain("Customer QR Ordering");
    expect(html).toContain("38%");
  });

  it("renders Customer Purchase & Gifting Insights with Convex patron table", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Customer Purchase &amp; Gifting Insights");
    expect(html).toContain("Total Voucher Buyers");
    expect(html).toContain("Purchased as Gifts");
    expect(html).toContain("Kept by Buyers");
    expect(html).toContain("Total Recipients");
    expect(html).toContain("Repeat Voucher Buyers");
    expect(html).toContain("38");
    expect(html).toContain("62");
    expect(html).toContain("34");
    expect(html).toContain("19");

    expect(html).toContain("Aarav Mehta");
    expect(html).toContain("+91 98204 51230");
    expect(html).toContain("₹22,500.00");
    expect(html).toContain("Priya Nair");
  });

  it("renders Branch-Wise Voucher Performance, Expiry & Unused Value, and live Performance Insights", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Branch-Wise Voucher Performance");
    expect(html).toContain("2 Branches");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("₹1,28,000.00");
    expect(html).toContain("GTS Satellite Branch");

    expect(html).toContain("Expiry &amp; Unused Value");
    expect(html).toContain("6 vouchers");
    expect(html).toContain("₹12,500.00 at risk");
    expect(html).toContain("18 vouchers");
    expect(html).toContain("₹42,000.00 value");

    expect(html).toContain("Performance Insights");
    expect(html).toContain("Royal Gift Voucher is your best-selling offer (60 sold)");
    expect(html).toContain("Dine-in is the most common voucher redemption type (68%)");
    expect(html).toContain("GTS Main Branch has the highest voucher usage (₹1,28,000.00)");
    expect(html).toContain("6 vouchers will expire within the next 7 days (₹12,500.00 at risk)");
  });
});
