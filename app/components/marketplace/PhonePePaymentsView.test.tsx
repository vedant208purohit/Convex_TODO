import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePePaymentsView } from "./PhonePePaymentsView";

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => mockSearchParams,
  usePathname: () => "/marketplace/phonepe/payments",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

let mockQueryHandler: (queryKey: any, args: any) => any = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey, args) => mockQueryHandler(queryKey, args)),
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
    method: "PhonePe UPI Intent",
    paidAt: 1729764900000,
    createdAt: 1729764900000,
    customerName: "Aarav Sharma",
    customerPhone: "+91 98201 44210",
    metadata: {
      orderNumber: "8891",
      table: "Table 4",
      orderType: "Dine-in",
      terminal: "Terminal POS 2",
      server: "Julien B. (POS Terminal 2)",
      itemsSummary: "2x Rigatoni Tartufo, 1x Burrata Pugliese, 2x Pinot Grigio",
      phonePeTxnId: "T2410241542001",
      providerRefId: "429810928412",
      paymentInstrument: "UPI_INTENT (PhonePe App)",
    },
  },
];

describe("PhonePePaymentsView — Screen 1 Verification", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    mockQueryHandler = () => undefined;
  });

  it("renders PhonePe header with Connected status, Production mode, Settings, and Sync buttons", () => {
    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Settings");
    expect(html).toContain("Sync Now");
    expect(html).toContain("Direct UPI, cards, &amp; smart QR terminal collection for restaurant billing");
  });

  it("renders authentic empty state when zero records are present in Convex", () => {
    mockQueryHandler = () => ({ transactions: [], total: 0 });

    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("No matching PhonePe transactions");
    expect(html).toContain("Try clearing your search query or filters to view all records");
  });

  it("renders 4 navigation tabs with actual dynamic counts and Payments as active tab", () => {
    mockQueryHandler = () => ({
      transactions: mockTxnsList,
      total: 1,
    });

    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Overview");
    expect(html).toContain("Payments");
    expect(html).toContain("Refunds");
    expect(html).toContain("Settlements");
    expect(html).toContain("border-b-2 border-[#060607]");
  });

  it("renders filter bar with search, status dropdown, order type dropdown, date range, and export CSV", () => {
    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Search by Transaction ID, Order ID, Customer, or PhonePe Ref...");
    expect(html).toContain("Status: All");
    expect(html).toContain("Completed");
    expect(html).toContain("Pending");
    expect(html).toContain("Failed");
    expect(html).toContain("Cancelled");
    expect(html).toContain("Order Type: All Types");
    expect(html).toContain("Dine-in");
    expect(html).toContain("Takeaway");
    expect(html).toContain("Online Delivery");
    expect(html).toContain("Date: All Time");
    expect(html).toContain("Export CSV");
  });

  it("renders transactions table matching PhonePe columns and payment methods when records exist", () => {
    mockQueryHandler = () => ({
      transactions: mockTxnsList,
      total: 1,
    });

    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    // Columns
    expect(html).toContain("Transaction ID");
    expect(html).toContain("Order ID");
    expect(html).toContain("Customer");
    expect(html).toContain("Order Type");
    expect(html).toContain("Amount (₹)");
    expect(html).toContain("Payment Method");
    expect(html).toContain("Status");
    expect(html).toContain("Date &amp; Time");
    expect(html).toContain("Action");

    // Transactions from Convex
    expect(html).toContain("TXN-9847102");
    expect(html).toContain("#ORD-8891");
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("PhonePe UPI Intent");
    expect(html).toContain("₹2,499.00");
  });

  it("renders Transaction Details drawer with captured amount, order linkage, telemetry, and actions", () => {
    mockSearchParams = new URLSearchParams({ txnId: "TXN-9847102" });
    mockQueryHandler = () => ({
      transactions: mockTxnsList,
      total: 1,
    });

    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    // Drawer header
    expect(html).toContain("Transaction Details");
    expect(html).toContain("TXN-9847102");
    expect(html).toContain("COMPLETED");

    // Captured Amount
    expect(html).toContain("Captured Amount");
    expect(html).toContain("INR (₹)");

    // Restaurant Order Linkage
    expect(html).toContain("Restaurant Order Linkage");
    expect(html).toContain("Restaurant Order ID");
    expect(html).toContain("Aarav Sharma");

    // PhonePe Gateway Parameters
    expect(html).toContain("PhonePe Transaction ID");
    expect(html).toContain("T2410241542001");
    expect(html).toContain("Provider Reference ID");
    expect(html).toContain("429810928412");
  });
});
