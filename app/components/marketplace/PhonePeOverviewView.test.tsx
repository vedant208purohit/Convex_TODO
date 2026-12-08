import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { PhonePeOverviewView } from "./PhonePeOverviewView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/overview",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

let mockQueryHandler: (fnName: string, args: any) => any = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey, args) => {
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

const mockTxnsList = [
  {
    _id: "txn_01",
    provider: "phonepe",
    providerPaymentId: "TXN-9847102",
    amountMinor: 249900,
    amount: 2499.0,
    currency: "INR",
    status: "captured",
    paymentMethod: "upi",
    paidAt: 1729764900000,
    createdAt: 1729764900000,
    customerName: "Aarav Sharma",
    customerPhone: "+91 98201 44210",
    orderType: "DineIn",
    metadata: {
      orderNumber: "8891",
      table: "4",
      orderType: "Dine-in",
      channelBadge: "Dine-in · Table 4",
      channelDetail: "Dine-in · Table 4 · Julien B.",
      items: [
        { name: "Truffle Butter Gnocchi", quantity: 2, price: 1850.0 },
        { name: "San Pellegrino (750ml)", quantity: 2, price: 321.0 },
      ],
      phonePeTxnId: "T2410241542001",
      providerRef: "429810928412",
      instrument: "PhonePe UPI Intent",
      gatewayFee: "₹0.00 (UPI zero-cost)",
      settledTo: "HDFC Current A/c •••• 4129 (T+1)",
      timestamp: "2024-10-24 15:42:19 IST",
    },
  },
  {
    _id: "txn_02",
    provider: "phonepe",
    providerPaymentId: "TXN-9847098",
    amountMinor: 89000,
    amount: 890.0,
    status: "captured",
    paymentMethod: "card",
    customerName: "Meera Patel",
    orderType: "TakeAway",
    metadata: {
      orderNumber: "8890",
      orderType: "Takeaway",
    },
  },
  {
    _id: "txn_03",
    provider: "phonepe",
    providerPaymentId: "TXN-9847085",
    amountMinor: 512000,
    amount: 5120.0,
    status: "created",
    paymentMethod: "upi",
    customerName: "Rohan Sen",
    orderType: "Delivery",
    metadata: {
      orderNumber: "8889",
      orderType: "Delivery",
    },
  },
  {
    _id: "txn_04",
    provider: "phonepe",
    providerPaymentId: "TXN-9847061",
    amountMinor: 1499000,
    amount: 14990.0,
    status: "failed",
    paymentMethod: "netbanking",
    customerName: "Vikram Verma",
    orderType: "DineIn",
    metadata: {
      orderNumber: "8888",
      orderType: "Dine-in",
    },
  },
  {
    _id: "txn_05",
    provider: "phonepe",
    providerPaymentId: "TXN-9847044",
    amountMinor: 215000,
    amount: 2150.0,
    status: "captured",
    paymentMethod: "upi",
    customerName: "Ananya Iyer",
    orderType: "DineIn",
    metadata: {
      orderNumber: "8887",
      orderType: "Dine-in",
    },
  },
];

describe("PhonePeOverviewView — Screen 1 Verification", () => {
  beforeEach(() => {
    mockQueryHandler = (fnName: string) => {
      if (fnName === "organizations:list") {
        return [{ _id: "org_01", name: "Bistrot de l'Aïna" }];
      }
      if (fnName === "paymentGateways:listConnections") {
        return [
          {
            _id: "conn_01",
            provider: "phonepe",
            status: "connected",
            accountMode: "live",
            providerAccountId: "M22019948210",
            metadata: { clientVersion: "1" },
          },
        ];
      }
      if (fnName === "paymentGateways:listTransactions") {
        return {
          transactions: mockTxnsList,
          total: 1482,
          kpis: {
            successful: { count: 1418, formattedAmount: "₹4,82,650" },
            failed: { count: 42 },
            pending: { count: 22 },
            total: { count: 1482 },
            successRate: 95.7,
          },
        };
      }
      if (fnName === "paymentGateways:listRefunds") {
        return {
          refunds: [{ _id: "rf_01", amountMinor: 50000, status: "processed" }],
          total: 18,
        };
      }
      if (fnName === "paymentGateways:listSettlements") {
        return {
          settlements: [{ _id: "st_01", amountMinor: 100000, status: "settled" }],
          total: 14,
        };
      }
      if (fnName === "paymentGateways:getIntegrationHealthData") {
        return {
          isOperational: true,
          webhook: {
            status: "healthy",
            lastProcessedAt: Date.now() - 8000,
          },
        };
      }
      return undefined;
    };
  });

  it("renders PhonePe header banner with Connected badge, Production badge, Settings, and Sync Now actions", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Settings");
    expect(html).toContain("Sync Now");
  });

  it("renders authentic empty state when zero transaction records exist in Convex", () => {
    mockQueryHandler = (fnName: string) => {
      if (fnName === "organizations:list") {
        return [{ _id: "org_01", name: "Bistrot de l'Aïna" }];
      }
      if (fnName === "paymentGateways:listConnections") {
        return [
          {
            _id: "conn_01",
            provider: "phonepe",
            status: "connected",
            accountMode: "live",
            providerAccountId: "M22019948210",
          },
        ];
      }
      if (fnName === "paymentGateways:listTransactions") {
        return {
          transactions: [],
          total: 0,
          kpis: {
            successful: { count: 0, formattedAmount: "₹0.00" },
            failed: { count: 0 },
            pending: { count: 0 },
            total: { count: 0 },
            successRate: 100,
          },
        };
      }
      return { total: 0, refunds: [], settlements: [] };
    };

    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("No PhonePe payments recorded yet");
    expect(html).toContain("Live stream payments from dining room POS &amp; online ordering will appear here automatically");
    expect(html).toContain("No Payment Selected");
  });

  it("renders 4 sub-navigation tabs with counts from real Convex queries", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Overview");
    expect(html).toContain("Payments");
    expect(html).toContain("1482");
    expect(html).toContain("Refunds");
    expect(html).toContain("18");
    expect(html).toContain("Settlements");
    expect(html).toContain("14");
  });

  it("renders 5 KPI cards with store metrics and comparisons", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Payments Received");
    expect(html).toContain("₹4,82,650");

    expect(html).toContain("Successful");
    expect(html).toContain("1418");
    expect(html).toContain("95.7%");

    expect(html).toContain("Failed");
    expect(html).toContain("42");
    expect(html).toContain("Auto-retry enabled");

    expect(html).toContain("Pending Intent");
    expect(html).toContain("22");
    expect(html).toContain("Awaiting app confirmation");

    expect(html).toContain("Transactions");
    expect(html).toContain("POS, Online &amp; Kiosk");
  });

  it("renders real-time Webhook health banner", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Webhook Health: Operational");
    expect(html).toContain("/api/phonepe/webhook");
    expect(html).toContain("HMAC-SHA256 signature verification active");
    expect(html).toContain("Last ping:");
  });

  it("renders Recent Restaurant Payments table with orders, amounts, and actions", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Recent Restaurant Payments");
    expect(html).toContain("Filter");
    expect(html).toContain("Export CSV");
    expect(html).toContain("TXN-9847102");
    expect(html).toContain("#ORD-8891");
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("PhonePe UPI");

    expect(html).toContain("TXN-9847098");
    expect(html).toContain("#ORD-8890");
    expect(html).toContain("Meera Patel");
    expect(html).toContain("PhonePe Cards");

    expect(html).toContain("TXN-9847085");
    expect(html).toContain("Rohan Sen");

    expect(html).toContain("TXN-9847061");
    expect(html).toContain("Vikram Verma");

    expect(html).toContain("TXN-9847044");
    expect(html).toContain("Ananya Iyer");
  });

  it("renders Payment Details side panel with captured amount, linked order, and telemetry", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Payment Details");
    expect(html).toContain("Captured Amount");
    expect(html).toContain("Instant Bank Settlement Authorized");
    expect(html).toContain("Linked Restaurant Order");
    expect(html).toContain("Open KOT");
    expect(html).toContain("Truffle Butter Gnocchi");
    expect(html).toContain("Gateway Telemetry");
    expect(html).toContain("PhonePe Txn ID");
    expect(html).toContain("T2410241542001");
    expect(html).toContain("Provider Reference");
    expect(html).toContain("429810928412");
    expect(html).toContain("Print Receipt");
    expect(html).toContain("Resend Webhook");
  });

  it("renders 3 bottom information cards for security, auto-refund, and developer docs", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Security &amp; Credentials");
    expect(html).toContain("Merchant ID (MID)");
    expect(html).toContain("AES-256-GCM / SHA256");

    expect(html).toContain("Auto-Refund Engine");
    expect(html).toContain("Failed Txn Reversal");
    expect(html).toContain("T+7 Banking Days");

    expect(html).toContain("Developer Docs &amp; Support");
    expect(html).toContain("API Docs");
    expect(html).toContain("Merchant Desk");
  });
});
