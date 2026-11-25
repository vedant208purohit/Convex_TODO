import { describe, it, expect, vi, beforeEach } from "vitest";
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

let mockQueryHandler: (queryKey: any, args: any) => any = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey, args) => mockQueryHandler(queryKey, args)),
  useMutation: vi.fn(() => vi.fn()),
}));

const mockSettlementsList = [
  {
    _id: "stl_01",
    organizationId: "org_1",
    connectionId: "conn_1",
    provider: "phonepe",
    providerSettlementId: "STL_PP_20241024_01",
    amountMinor: 14520000,
    feesMinor: 185000,
    taxMinor: 50000,
    netAmountMinor: 14285000,
    currency: "INR",
    status: "settled",
    settlementDate: 1729728000000,
    createdAt: 1729728000000,
    utrOrReference: "UTR2410240981290",
    period: "23 Oct 00:00 – 23 Oct 23:59 IST",
    metadata: {
      txnsCount: 184,
      refundsCount: 2,
      bankAccount: "HDFC Bank (•••• 9102)",
      accountHolder: "Bistrot de l'Aïna",
      ifscCode: "HDFC0000240",
      transferType: "Automated Nodal NEFT",
      channels: [
        { channel: "Dine-in POS (142)", amount: 118400, bulletColor: "bg-blue-600" },
        { channel: "Takeaway (28)", amount: 18900, bulletColor: "bg-emerald-600" },
        { channel: "Direct Delivery (14)", amount: 7900, bulletColor: "bg-purple-600" },
      ],
    },
  },
];

describe("PhonePeSettlementsView — Screen 1 Verification", () => {
  beforeEach(() => {
    mockQueryHandler = () => undefined;
  });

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

  it("renders authentic empty state when zero records are present in Convex", () => {
    mockQueryHandler = () => ({ settlements: [], total: 0 });

    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("No PhonePe settlements recorded yet");
    expect(html).toContain("Automated daily T+1 bank payouts and nodal escrow reconciliations from PhonePe will appear here");
    expect(html).toContain("No settlement selected");
    expect(html).toContain("Showing <strong class=\"text-[#1c1b1b] font-semibold\">0</strong> of <strong class=\"text-[#1c1b1b] font-semibold\">0</strong> automated settlements");
  });

  it("renders all 5 Settlement Overview KPI Cards with real computed amounts", () => {
    mockQueryHandler = () => ({
      settlements: mockSettlementsList,
      total: 1,
    });

    const html = renderToStaticMarkup(
      <PhonePeSettlementsView embeddedInMarketplace={true} />
    );

    // Card 1: Total Collected
    expect(html).toContain("Total Collected");
    expect(html).toContain("₹1,45,200.00");

    // Card 2: Refunds Deducted
    expect(html).toContain("Refunds Deducted");
    expect(html).toContain("customer reversals");

    // Card 3: Gateway Charges
    expect(html).toContain("Gateway Charges");
    expect(html).toContain("0% UPI promo / cards MDR");

    // Card 4: Net Settled (prominent card)
    expect(html).toContain("Net Settled");
    expect(html).toContain("₹1,42,850.00");

    // Card 5: Pending Settlements
    expect(html).toContain("Pending Settlements");
  });

  it("renders the settlement history table with correct column headers and real records", () => {
    mockQueryHandler = () => ({
      settlements: mockSettlementsList,
      total: 1,
    });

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

    // Check row item from Convex database
    expect(html).toContain("STL_PP_20241024_01");
    expect(html).toContain("184");
    expect(html).toContain("₹1,45,200.00");
    expect(html).toContain("₹1,42,850.00");
  });

  it("renders the right-side Settlement Inspector with calculation breakdown and bank destination", () => {
    mockQueryHandler = () => ({
      settlements: mockSettlementsList,
      total: 1,
    });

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
    expect(html).toContain("PhonePe MDR &amp; Fees");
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
    expect(html).toContain("Takeaway (28)");
    expect(html).toContain("Direct Delivery (14)");

    // Actions
    expect(html).toContain("Download Settlement Advisory (PDF)");
    expect(html).toContain("View Raw Bank Ledger");
  });
});

