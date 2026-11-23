import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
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

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey) => {
    return undefined;
  }),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeOverviewView — Screen 1 Verification", () => {
  it("renders PhonePe header banner with Connected badge, Production badge, Settings, and Sync Now actions", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Settings");
    expect(html).toContain("Sync Now");
    expect(html).toContain("Bistrot de l&#x27;Aïna");
  });

  it("renders 4 sub-navigation tabs with counts", () => {
    const html = renderToStaticMarkup(
      <PhonePeOverviewView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Overview");
    expect(html).toContain("Payments");
    expect(html).toContain("1,482");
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
    expect(html).toContain("+12.4% vs last week");

    expect(html).toContain("Successful");
    expect(html).toContain("1,418");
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
    expect(html).toContain("https://api.prestpos.internal/v1/phonepe/webhook");
    expect(html).toContain("HMAC-SHA256 signature verification active");
    expect(html).toContain("Last ping: 8s ago");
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
    expect(html).toContain("Dine-in · Table 4");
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

