import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { PhonePeRefundsView } from "./PhonePeRefundsView";
import { PhonePeCreateRefundView } from "./PhonePeCreateRefundView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/refunds",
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

const mockRefundsList = [
  {
    _id: "rf_01",
    provider: "phonepe",
    providerRefundId: "RFD-9024-01",
    providerPaymentId: "TXN-9847102",
    amountMinor: 50000,
    amount: 500.0,
    status: "processed",
    initiatedAt: 1729764900000,
    createdAt: 1729764900000,
    metadata: {
      orderId: "#ORD-8891",
      customerName: "Aarav Sharma",
      originalAmountMinor: 249900,
      refundType: "Partial",
      orderType: "Dine-in",
      paymentInstrument: "PhonePe UPI Intent",
      reversalDestination: "aaravsharma@okhdfcbank",
      auditNote: "Kitchen issue: 1x Rigatoni Tartufo returned, manager agreed refund",
    },
  },
  {
    _id: "rf_02",
    provider: "phonepe",
    providerRefundId: "RFD-9024-02",
    providerPaymentId: "TXN-9847050",
    amountMinor: 115000,
    amount: 1150.0,
    status: "processed",
    initiatedAt: 1729759200000,
    metadata: {
      orderId: "#ORD-8884",
      customerName: "Kabir Mehta",
      originalAmountMinor: 115000,
      refundType: "Full",
      orderType: "Takeaway",
    },
  },
  {
    _id: "rf_03",
    provider: "phonepe",
    providerRefundId: "RFD-9024-03",
    providerPaymentId: "TXN-9847022",
    amountMinor: 65000,
    amount: 650.0,
    status: "pending",
    initiatedAt: 1729697700000,
    metadata: {
      orderId: "#ORD-8879",
      customerName: "Priya Nair",
      originalAmountMinor: 342000,
      refundType: "Partial",
      orderType: "Delivery",
    },
  },
  {
    _id: "rf_04",
    provider: "phonepe",
    providerRefundId: "RFD-9024-04",
    providerPaymentId: "TXN-9846980",
    amountMinor: 480000,
    amount: 4800.0,
    status: "processed",
    initiatedAt: 1729692000000,
    metadata: {
      orderId: "#ORD-8870",
      customerName: "Vikram Verma",
      originalAmountMinor: 480000,
      refundType: "Full",
      orderType: "Dine-in",
    },
  },
  {
    _id: "rf_05",
    provider: "phonepe",
    providerRefundId: "RFD-9024-05",
    providerPaymentId: "TXN-9846890",
    amountMinor: 299000,
    amount: 2990.0,
    status: "failed",
    initiatedAt: 1729684800000,
    metadata: {
      orderId: "#ORD-8862",
      customerName: "Neha Kapoor",
      originalAmountMinor: 299000,
      refundType: "Full",
      orderType: "Dine-in",
    },
  },
];

const mockTxnsForRefunds = [
  {
    _id: "txn_01",
    id: "TXN-9847102",
    provider: "phonepe",
    providerPaymentId: "TXN-9847102",
    amountMinor: 249900,
    amount: 2499.0,
    orderId: "#ORD-8891",
    customerName: "Aarav Sharma",
    customerPhone: "+91 98201 44210",
    orderType: "Dine-in",
    orderTypeLabel: "Dine-in · Table 4",
    status: "captured",
    method: "PhonePe UPI",
    items: [
      { name: "Rigatoni Tartufo", quantity: 2, price: 1850.0 },
    ],
    metadata: {
      orderNumber: "8891",
      table: "Table 4",
      orderType: "Dine-in",
      orderTypeLabel: "Dine-in · Table 4",
      itemsSummary: "2x Rigatoni Tartufo",
      customerPhone: "+91 98201 44210",
      reversalDestination: "aaravsharma@okhdfcbank",
    },
  },
];

describe("PhonePeRefundsView — Screen 2 Verification", () => {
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
          },
        ];
      }
      if (fnName === "paymentGateways:listRefunds") {
        return {
          refunds: mockRefundsList,
          total: 18,
        };
      }
      if (fnName === "paymentGateways:listTransactions") {
        return {
          transactions: mockTxnsForRefunds,
          total: 1482,
        };
      }
      if (fnName === "paymentGateways:listSettlements") {
        return {
          settlements: [],
          total: 14,
        };
      }
      return undefined;
    };
  });

  it("renders PhonePe header with Refunds active tab badge (5)", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Direct UPI, cards, &amp; smart QR terminal collection for restaurant billing");
    expect(html).toContain("Refunds");
    expect(html).toContain("5");
  });

  it("renders authentic empty state when zero refunds exist in Convex", () => {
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
          },
        ];
      }
      if (fnName === "paymentGateways:listRefunds") {
        return {
          refunds: [],
          total: 0,
        };
      }
      return { total: 0, transactions: [], settlements: [] };
    };

    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("No PhonePe refunds found");
    expect(html).toContain("When customer refunds are initiated or processed via PhonePe, they will appear here in real time");
  });

  it("renders 4 refund analytics KPI cards with store currency from real data", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    // Card 1
    expect(html).toContain("Total Processed");
    expect(html).toContain("₹6,450.00");
    expect(html).toContain("3 processed");

    // Card 2
    expect(html).toContain("Pending Gateway Ack");
    expect(html).toContain("₹650.00");
    expect(html).toContain("1 pending");

    // Card 3
    expect(html).toContain("Refund Rate");
    expect(html).toContain("0.34%");
    expect(html).toContain("of Transactions");

    // Card 4
    expect(html).toContain("Gateway TAT");
    expect(html).toContain("Direct UPI reversal");
  });

  it("renders refund controls toolbar with search, filters, and Initiate Refund primary CTA", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Search by Refund ID, Order ID, or guest name...");
    expect(html).toContain("Status: All (5)");
    expect(html).toContain("Order Type: All");
    expect(html).toContain("Initiate Refund");
  });

  it("renders refund history table with amounts, type, and statuses from real database", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Refund ID");
    expect(html).toContain("Original Amt");
    expect(html).toContain("Refund Amt");
    expect(html).toContain("RFD-9024-01");
    expect(html).toContain("#ORD-8891");
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("₹2,499.00");
    expect(html).toContain("₹500.00");
    expect(html).toContain("Partial");
    expect(html).toContain("Processed");

    expect(html).toContain("RFD-9024-02");
    expect(html).toContain("Kabir Mehta");
    expect(html).toContain("Full");

    expect(html).toContain("RFD-9024-03");
    expect(html).toContain("Priya Nair");
    expect(html).toContain("Pending");

    expect(html).toContain("RFD-9024-05");
    expect(html).toContain("Neha Kapoor");
    expect(html).toContain("Failed");
    expect(html).toContain("Retry Refund");
  });

  it("renders Create Order Refund drawer with target order, financial balance, modes, and confirmation summary", () => {
    const html = renderToStaticMarkup(
      <PhonePeCreateRefundView embeddedInMarketplace={true} initialTransactionId="TXN-9847102" />
    );

    // Header
    expect(html).toContain("Create Order Refund");
    expect(html).toContain("Direct server-side payment reversal via PhonePe PG v2");

    // Selected order
    expect(html).toContain("Selected Order");
    expect(html).toContain("#ORD-8891");
    expect(html).toContain("Aarav Sharma");

    // Balance
    expect(html).toContain("Original Payment");
    expect(html).toContain("Already Refunded");
    expect(html).toContain("Remaining Refundable");

    // Refund Mode
    expect(html).toContain("Select Refund Mode");
    expect(html).toContain("Full Refund");
    expect(html).toContain("Partial Refund");
    expect(html).toContain("Custom Reversal Amount");

    // Reason & Note
    expect(html).toContain("Reason for Refund");
    expect(html).toContain("Customer Return / Damaged Goods / Item Not Served");
    expect(html).toContain("Internal Audit Note (Floor Manager)");

    // Reversal Summary
    expect(html).toContain("Gateway Target Txn");
    expect(html).toContain("Destination");
    expect(html).toContain("Effective Reversal Amount");

    // Action buttons
    expect(html).toContain("Cancel");
    expect(html).toContain("Confirm &amp; Process Refund");
  });
});
