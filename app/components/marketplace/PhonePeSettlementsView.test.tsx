import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeSettlementsView } from "./PhonePeSettlementsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/settlements",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeSettlementsView — Screen 1 Verification", () => {
  it("renders PhonePe PG header with Connected badge, Production badge, Settings, and Sync Now buttons", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Settings");
    expect(html).toContain("Sync Now");
    expect(html).toContain("Automated daily T+1 bank payouts and instant settlement reconciliation");
  });

  it("renders 4 sub-navigation tabs with Settlements as active tab with badge 14", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Overview");
    expect(html).toContain("Payments");
    expect(html).toContain("1,482");
    expect(html).toContain("Refunds");
    expect(html).toContain("18");
    expect(html).toContain("Settlements");
    expect(html).toContain("14");
  });

  it("renders all 5 Settlement Overview KPI Cards", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    // Card 1: Total Collected
    expect(html).toContain("Total Collected");
    expect(html).toContain("₹4,82,650.00");
    expect(html).toContain("Gross sales via PhonePe");

    // Card 2: Refunds Deducted
    expect(html).toContain("Refunds Deducted");
    expect(html).toContain("-₹8,930.00");
    expect(html).toContain("18 customer reversals");

    // Card 3: Gateway Charges
    expect(html).toContain("Gateway Charges");
    expect(html).toContain("-₹2,410.00");
    expect(html).toContain("0% UPI promo / cards MDR");

    // Card 4: Net Settled (prominent card)
    expect(html).toContain("Net Settled");
    expect(html).toContain("₹4,71,310.00");
    expect(html).toContain("HDFC Bank **** 9102");

    // Card 5: Pending Settlements
    expect(html).toContain("Pending Settlements");
    expect(html).toContain("₹34,250.00");
    expect(html).toContain("Tomorrow&#x27;s 06:00 AM cycle");
  });

  it("renders the settlement history table with correct column headers and rows", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Settlement ID");
    expect(html).toContain("Date &amp; Cycle");
    expect(html).toContain("Txns");
    expect(html).toContain("Gross");
    expect(html).toContain("Refunds");
    expect(html).toContain("Charges");
    expect(html).toContain("Net Settled");
    expect(html).toContain("UTR Reference");

    // Check row items
    expect(html).toContain("STL_PP_20241024_01");
    expect(html).toContain("24 Oct, 06:00 IST");
    expect(html).toContain("184");
    expect(html).toContain("₹1,45,200");
    expect(html).toContain("-₹1,850");
    expect(html).toContain("-₹500");
    expect(html).toContain("₹1,42,850.00");
    expect(html).toContain("UTR2410240981290");

    expect(html).toContain("STL_PP_20241023_01");
    expect(html).toContain("STL_PP_20241022_01");
    expect(html).toContain("STL_PP_20241021_01");
  });

  it("renders the right-side Settlement Inspector with calculation breakdown and bank destination", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Inspector");
    expect(html).toContain("Settlement Details");
    expect(html).toContain("COMPLETED");

    // Net Amount Credited
    expect(html).toContain("Net Amount Credited");
    expect(html).toContain("₹1,42,850.00");
    expect(html).toContain("Period: 23 Oct 00:00 – 23 Oct 23:59 IST");

    // Formula Breakdown
    expect(html).toContain("Settlement Formula");
    expect(html).toContain("Total Successful Payments (184)");
    expect(html).toContain("₹1,45,200.00");
    expect(html).toContain("Customer Refunds (2)");
    expect(html).toContain("-₹1,850.00");
    expect(html).toContain("PhonePe MDR &amp; Fees");
    expect(html).toContain("-₹500.00");
    expect(html).toContain("Net Transferred to Bank");

    // Bank Destination
    expect(html).toContain("Bank Destination");
    expect(html).toContain("HDFC Bank (•••• 9102)");
    expect(html).toContain("Bistrot de l&#x27;Aïna");
    expect(html).toContain("HDFC0000240");
    expect(html).toContain("Automated Nodal NEFT");

    // Sales Channels
    expect(html).toContain("Sales Channels in Cycle");
    expect(html).toContain("Dine-in POS (142)");
    expect(html).toContain("₹1,18,400.00");
    expect(html).toContain("Takeaway (28)");
    expect(html).toContain("₹18,900.00");
    expect(html).toContain("Direct Delivery (14)");
    expect(html).toContain("₹7,900.00");

    // Actions
    expect(html).toContain("Download Settlement Advisory (PDF)");
    expect(html).toContain("View Raw Bank Ledger");
  });
});

