import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { VouchersDashboardView } from "./VouchersDashboardView";

const mockOrganizations = [
  {
    _id: "org_123",
    name: "GTS Bistro",
    country: "IN",
    defaultCurrency: "INR",
    defaultCurrencySymbol: "₹",
  },
];

const mockOverallAnalytics = {
  activeOffers: 3,
  totalVouchersPurchased: 120,
  totalPurchaseRevenue: 54000000, // ₹5,40,000
  totalVoucherValueIssued: 60000000, // ₹6,00,000
  totalRedeemedValue: 20000000, // ₹2,00,000
  outstandingActiveBalance: 40000000, // ₹4,00,000
};

const mockTrends = [
  {
    date: "2026-11-28",
    purchaseRevenue: 18000000,
    voucherValueIssued: 20000000,
    redemptionValue: 5000000,
    vouchersSold: 40,
  },
  {
    date: "2026-11-29",
    purchaseRevenue: 36000000,
    voucherValueIssued: 40000000,
    redemptionValue: 15000000,
    vouchersSold: 80,
  },
];

const mockOffersList = {
  offers: [
    {
      _id: "offer_doc_1",
      offerId: "VO-1001",
      internalName: "Royal Gift Internal",
      customerDisplayName: "Royal Gift Voucher",
      purchasePrice: 450000, // ₹4,500
      totalVoucherValue: 500000, // ₹5,000
      status: "active",
      effectiveStatus: "active",
      validityConfig: {
        offerStartDate: Date.UTC(2026, 10, 1),
        offerEndDate: Date.UTC(2026, 11, 31),
      },
    },
  ],
  total: 1,
  page: 1,
  pageSize: 10,
  totalPages: 1,
};

const mockOfferComparison = [
  {
    offerId: "VO-1001",
    totalSold: 120,
    purchaseRevenue: 54000000,
    redeemedValue: 20000000,
    remainingBalance: 40000000,
  },
];

const mockActivityLogs = [
  {
    _id: "log_1",
    actorUserId: "user_1",
    actorName: "Rahul Sharma",
    action: "voucher_purchased",
    entityType: "purchase",
    entityId: "PUR-101",
    timestamp: Date.UTC(2026, 11, 1, 8, 30),
    metadata: {
      offerName: "Royal Gift Voucher",
      purchaseAmount: 450000,
    },
  },
];

const mockBranchAnalytics = [
  {
    branch: "GTS Main Branch",
    redemptionCount: 42,
    totalRedeemedAmount: 12500000,
    uniqueCustomersCount: 38,
    averageRedemptionAmount: 297619,
  },
];

vi.mock("convex/react", () => ({
  useQuery: (fn: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = getFunctionName(fn as Parameters<typeof getFunctionName>[0]);
    switch (name) {
      case "organizations:list":
        return mockOrganizations;
      case "voucherAdminAnalytics:getOverallVoucherAnalytics":
        return mockOverallAnalytics;
      case "voucherAdminAnalytics:getVoucherAnalyticsTrends":
        return mockTrends;
      case "voucherOffers:listVoucherOffers":
        return mockOffersList;
      case "voucherAdminAnalytics:getVoucherOfferComparison":
        return mockOfferComparison;
      case "voucherAdminExports:listVoucherActivityLogs":
        return mockActivityLogs;
      case "voucherAdminAnalytics:getVoucherBranchAnalytics":
        return mockBranchAnalytics;
      case "voucherAdminExports:exportVoucherOfferPerformance":
        return { headers: ["Offer ID"], rows: [["VO-1001"]], count: 1 };
      default:
        return undefined;
    }
  },
  useMutation: () => vi.fn(),
}));

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/vouchers-gift-cards",
}));

// Mock PosShell to simplify rendering
vi.mock("../PosShell", () => ({
  PosShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pos-shell">{children}</div>
  ),
}));

describe("VouchersDashboardView", () => {
  it("renders top breadcrumb navigation with Explore Products trail", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Marketplace");
    expect(html).toContain("Explore Products");
    expect(html).toContain("Vouchers &amp; Gift Cards");
    expect(html).toContain("chevron_right");
  });

  it("renders navigation tabs including Overall Analytics and Settings", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Dashboard");
    expect(html).toContain("Overall Analytics");
    expect(html).toContain("Settings");
  });

  it("renders dashboard header, Convex KPI metrics and create offer CTA", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Vouchers &amp; Gift Cards Module");
    expect(html).toContain("Create Voucher Offer");
    expect(html).toContain("Active Vouchers");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("Remaining Balance");
    expect(html).toContain("120");
    expect(html).toContain("5,40,000");
    expect(html).toContain("4,00,000");
  });

  it("renders offers table, trend chart, recent activity, and branch usage from Convex", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Your Voucher Offers");
    expect(html).toContain("Royal Gift Voucher");
    expect(html).toContain("4,500");
    expect(html).toContain("5,000");
    expect(html).toContain("Recent Voucher Activity");
    expect(html).toContain("Rahul Sharma");
    expect(html).toContain("Voucher Usage by Branch");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("Voucher Sales Trend");
  });
});
