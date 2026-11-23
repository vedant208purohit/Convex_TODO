import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePePaymentsView } from "./PhonePePaymentsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/payments",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePePaymentsView — Screen 1 Verification", () => {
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

  it("renders 4 navigation tabs with actual counts and Payments as active tab", () => {
    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Overview");
    expect(html).toContain("Payments");
    expect(html).toContain("1,482");
    expect(html).toContain("Refunds");
    expect(html).toContain("18");
    expect(html).toContain("Settlements");
    expect(html).toContain("14");
    expect(html).toContain("border-b-2 border-[#060607]");
  });

  it("renders filter bar with search, status dropdown, order type dropdown, date range, and export CSV", () => {
    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Search by Transaction ID, Order ID, or Customer Name...");
    expect(html).toContain("Status: All");
    expect(html).toContain("Completed");
    expect(html).toContain("Pending");
    expect(html).toContain("Failed");
    expect(html).toContain("Cancelled");
    expect(html).toContain("Order Type: All Types");
    expect(html).toContain("Dine-in");
    expect(html).toContain("Takeaway");
    expect(html).toContain("Online Delivery");
    expect(html).toContain("Counter");
    expect(html).toContain("Today · Oct 24, 2024");
    expect(html).toContain("Export CSV");
  });

  it("renders transactions table matching PhonePe columns and payment methods", () => {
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

    // Transactions
    expect(html).toContain("TXN-9847102");
    expect(html).toContain("#ORD-8891");
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("PhonePe UPI Intent");
    expect(html).toContain("₹2,499.00");

    expect(html).toContain("TXN-9847098");
    expect(html).toContain("#ORD-8890");
    expect(html).toContain("Meera Patel");
    expect(html).toContain("PhonePe Cards");

    expect(html).toContain("TXN-9847085");
    expect(html).toContain("Rohan Sen");
    expect(html).toContain("PhonePe Dynamic QR");

    expect(html).toContain("TXN-9847061");
    expect(html).toContain("Vikram Verma");
    expect(html).toContain("NetBanking");

    expect(html).toContain("TXN-9847019");
    expect(html).toContain("Siddharth Nair");
    expect(html).toContain("PhonePe Wallet");
  });

  it("renders Transaction Details drawer with captured amount, order linkage, telemetry, and actions", () => {
    const html = renderToStaticMarkup(
      <PhonePePaymentsView embeddedInMarketplace={true} />
    );

    // Drawer header
    expect(html).toContain("Transaction Details");
    expect(html).toContain("TXN-9847102 · Terminal POS 2");
    expect(html).toContain("COMPLETED");

    // Captured Amount
    expect(html).toContain("Captured Amount");
    expect(html).toContain("INR (₹)");
    expect(html).toContain("100% Settled");

    // Restaurant Order Linkage
    expect(html).toContain("Restaurant Order Linkage");
    expect(html).toContain("Restaurant Order ID");
    expect(html).toContain("Table &amp; Area");
    expect(html).toContain("Aarav Sharma (+91 98201 44210)");
    expect(html).toContain("Julien B. (POS Terminal 2)");
    expect(html).toContain("Order Items Summary:");
    expect(html).toContain("2x Rigatoni Tartufo, 1x Burrata Pugliese, 2x Pinot Grigio");

    // PhonePe Gateway Parameters
    expect(html).toContain("PhonePe Gateway Parameters");
    expect(html).toContain("PhonePe Transaction ID");
    expect(html).toContain("T2410241542001");
    expect(html).toContain("Provider Reference ID");
    expect(html).toContain("429810928412");
    expect(html).toContain("UPI_INTENT (PhonePe App)");
    expect(html).toContain("PAYMENT_SUCCESS");
    expect(html).toContain("T+1 Direct Nodal (HDFC •••• 4129)");

    // Actions
    expect(html).toContain("Print Bill Receipt");
    expect(html).toContain("Initiate Refund");
    expect(html).toContain("View Gateway Payload");
  });
});

