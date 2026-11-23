import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeSettingsView } from "./PhonePeSettingsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/settings",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeSettingsView — Screen 2 Verification", () => {
  it("renders PhonePe Settings header with connected badges, tabs and secondary category pills", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Connected");
    expect(html).toContain("Production");
    expect(html).toContain("Manage your PhonePe account, merchant credentials, payment methods, and settlement rules");

    // Secondary navigation pills
    expect(html).toContain("All Settings");
    expect(html).toContain("Payment Gateway");
    expect(html).toContain("Payment Configuration");
    expect(html).toContain("Settlement &amp; Bank");
    expect(html).toContain("Refund Rules");
    expect(html).toContain("Integration Health &amp; Activity");
  });

  it("renders Section 1: Payment Gateway Settings with credentials, version, hash note, and actions", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Payment Gateway Settings");
    expect(html).toContain("Active &amp; Operational");
    expect(html).toContain("Merchant ID (MID)");
    expect(html).toContain("M22019948210");
    expect(html).toContain("Client ID");
    expect(html).toContain("PGTESTPAYUAT_LIVE_9038");
    expect(html).toContain("Client Secret");
    expect(html).toContain("••••••••••••••••••••••••••••••••");
    expect(html).toContain("API Client Version &amp; Mode");
    expect(html).toContain("v1");
    expect(html).toContain("Production (Live Transactions)");
    expect(html).toContain("HMAC SHA256 verification hash enabled");
    expect(html).toContain("Edit Credentials");
    expect(html).toContain("Test Connection");
  });

  it("renders Section 2: Payment Configuration with Gateway Active toggle, banner, 4 payment methods, and automation", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Payment Configuration");
    expect(html).toContain("Gateway Active");
    expect(html).toContain("Enable PhonePe Payments at Checkout &amp; POS");

    // 4 Payment Methods
    expect(html).toContain("UPI Intent &amp; App Switch");
    expect(html).toContain("Dynamic Table QR Code");
    expect(html).toContain("Credit &amp; Debit Cards");
    expect(html).toContain("NetBanking");

    // Automation
    expect(html).toContain("Auto-capture dining bills upon payment completion and release table lock");
    expect(html).toContain("Send instant WhatsApp payment confirmation receipt with itemized GST breakdown to guest");
  });

  it("renders Section 3: Settlement & Bank Settings with verified bank, HDFC account, T+1 schedule, and compliance note", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Settlement &amp; Bank Settings");
    expect(html).toContain("Verified Bank");
    expect(html).toContain("•••• •••• •••• 9102");
    expect(html).toContain("HDFC Bank Ltd");
    expect(html).toContain("Bistrot de l&#x27;Aïna (SBS Retail Pvt Ltd)");
    expect(html).toContain("HDFC0000240");
    expect(html).toContain("27AABCS1429B1Z8");
    expect(html).toContain("T+1 Auto");
    expect(html).toContain("06:00 AM IST");
    expect(html).toContain("PhonePe Business Merchant Portal");
  });

  it("renders Section 4: Refund Rules & Guardrails with 30-day window, roles, reversal source, and auto-refund toggle", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Refund Rules &amp; Guardrails");
    expect(html).toContain("Policy v2.4");
    expect(html).toContain("Up to 30 days");
    expect(html).toContain("Managers &amp; Admins");
    expect(html).toContain("Original Source");
    expect(html).toContain("Auto-Refund on Failed / Voided Orders");
  });

  it("renders Section 5: Integration Health & Activity with handshake, webhook url, sparkline, and recent events", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Health &amp; Sync");
    expect(html).toContain("Connected &amp; Verified");
    expect(html).toContain("Hermes Healthcheck ran at 3:42 PM IST");
    expect(html).toContain("https://api.prestpos.internal/v1/phonepe/webhook");
    expect(html).toContain("Transactions");
    expect(html).toContain("Refunds");
    expect(html).toContain("Settlements");
    expect(html).toContain("142ms avg");

    // 4 Recent Events
    expect(html).toContain("Refund Completed");
    expect(html).toContain("₹500.00");
    expect(html).toContain("Payment Captured");
    expect(html).toContain("₹2,499.00");
    expect(html).toContain("Webhook Heartbeat Acknowledged");
    expect(html).toContain("Settlement Dispatched");
    expect(html).toContain("₹1,42,850.00");
  });

  it("renders Danger Zone card with disconnect action", () => {
    const html = renderToStaticMarkup(
      <PhonePeSettingsView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Danger Zone");
    expect(html).toContain("Disconnecting PhonePe will immediately disable live QR generation");
    expect(html).toContain("Disconnect Gateway");
  });
});

