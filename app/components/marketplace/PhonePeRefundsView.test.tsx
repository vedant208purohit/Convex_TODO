import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeRefundsView } from "./PhonePeRefundsView";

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

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeRefundsView — Screen 2 Verification", () => {
  it("renders PhonePe header with Refunds active tab badge (18)", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("UPI, cards, and dynamic QR refunds linked directly to dining room orders");
    expect(html).toContain("Refunds");
    expect(html).toContain("18");
  });

  it("renders 4 refund analytics KPI cards with store currency", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    // Card 1
    expect(html).toContain("Total Processed (30D)");
    expect(html).toContain("₹24,850.00");
    expect(html).toContain("14 orders");

    // Card 2
    expect(html).toContain("Pending Gateway Ack");
    expect(html).toContain("₹1,630.00");
    expect(html).toContain("2 pending");

    // Card 3
    expect(html).toContain("Refund Rate");
    expect(html).toContain("0.82%");
    expect(html).toContain("of Gross Sales");

    // Card 4
    expect(html).toContain("Avg Gateway TAT");
    expect(html).toContain("4.2 min");
    expect(html).toContain("Instant UPI push");
  });

  it("renders refund controls toolbar with search, filters, and Initiate Refund primary CTA", () => {
    const html = renderToStaticMarkup(
      <PhonePeRefundsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Search by Refund ID, Order ID, or guest name...");
    expect(html).toContain("Status: All (18)");
    expect(html).toContain("Order Type: All");
    expect(html).toContain("Oct 18 - Oct 25, 2024");
    expect(html).toContain("Initiate Refund");
  });

  it("renders refund history table with amounts, type, and statuses", () => {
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
      <PhonePeRefundsView embeddedInMarketplace={true} initialTransactionId="TXN-9847102" />
    );

    // Header
    expect(html).toContain("Create Order Refund");
    expect(html).toContain("Direct payment reversal via PhonePe PG v2");

    // Selected order
    expect(html).toContain("Selected Order");
    expect(html).toContain("ID: #ORD-8891");
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("Billed Items");
    expect(html).toContain("2x Rigatoni Tartufo");

    // Balance
    expect(html).toContain("Original Payment Amount");
    expect(html).toContain("Already Refunded");
    expect(html).toContain("Remaining Refundable");

    // Refund Mode & Input
    expect(html).toContain("Select Refund Mode");
    expect(html).toContain("Full Refund");
    expect(html).toContain("Partial Refund");
    expect(html).toContain("Refund Amount");
    expect(html).toContain("MAX");

    // Reason & Note
    expect(html).toContain("Reason for Refund");
    expect(html).toContain("Customer Return / Damaged Goods / Item Not Served");
    expect(html).toContain("Internal Audit Note (Floor Manager)");

    // Reversal Summary
    expect(html).toContain("Gateway Target Txn");
    expect(html).toContain("Direct Reversal Destination");
    expect(html).toContain("aaravsharma@okhdfcbank");
    expect(html).toContain("Effective Reversal Amount");
    expect(html).toContain("Direct reversal will be triggered via PhonePe API with server-side HMAC validation.");

    // Action buttons
    expect(html).toContain("Cancel");
    expect(html).toContain("Confirm &amp; Process Refund");
  });
});

