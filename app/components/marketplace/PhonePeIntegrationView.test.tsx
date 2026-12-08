import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeIntegrationView } from "./PhonePeIntegrationView";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/connect",
}));

// Mock Clerk & Convex inside PosShell
vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeIntegrationView — Screen 2 Parity Verification", () => {
  it("renders Screen 2 overview card, capabilities, and telemetry bento cards matching reference specifications", () => {
    const html = renderToStaticMarkup(
      <PhonePeIntegrationView
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    // 1. Breadcrumbs & Editorial Header
    expect(html).toContain("Marketplace");
    expect(html).toContain("Payments");
    expect(html).toContain("PhonePe PG");
    expect(html).toContain("FINANCIAL SERVICES &amp; POS");
    expect(html).toContain(
      "Connect your PhonePe Payment Gateway account to manage your payment activity from Marketplace."
    );

    // 2. Gateway Overview Card
    expect(html).toContain("PhonePe");
    expect(html).toContain("aria-label=\"PhonePe\"");
    expect(html).toContain("Payment Gateway by PhonePe Pvt Ltd");
    expect(html).toContain("Not Connected");
    expect(html).toContain("View Documentation");
    expect(html).toContain("Connect PhonePe");
    expect(html).toContain(
      "Accept payments across UPI, Credit/Debit cards, Net Banking, and PhonePe Wallet."
    );

    // 3. Supported Core Capabilities (4 items)
    expect(html).toContain("Supported Core Capabilities");
    expect(html).toContain("Direct UPI Intent");
    expect(html).toContain("Instant app launch");
    expect(html).toContain("Dynamic QR");
    expect(html).toContain("Desktop checkout");
    expect(html).toContain("Card Tokenization");
    expect(html).toContain("RBI compliant vault");
    expect(html).toContain("S2S Webhooks");
    expect(html).toContain("Real-time callbacks");

    // 4. Secondary Information Bento Section (3 items)
    expect(html).toContain("Direct Settlement");
    expect(html).toContain("Zero intermediary escrow");
    expect(html).toContain("Refund Pipeline");
    expect(html).toContain("Real-time S2S reversal support");
    expect(html).toContain("Payment Security");
    expect(html).toContain("HMAC-SHA256 checksums");

    // 5. Legal / Security Note
    expect(html).toContain(
      "Marketplace connects directly to your PhonePe merchant account via standard credentials. No wallet or payout custody held by Marketplace."
    );
  });
});

