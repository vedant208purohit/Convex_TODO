import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeCredentialGuideView } from "./PhonePeCredentialGuideView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/credential-guide",
}));

vi.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">UserButton</div>,
  useClerk: () => ({ signOut: vi.fn() }),
}));

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("PhonePeCredentialGuideView — Screen 2 Verification", () => {
  it("renders top action bar, editorial title, and required parameters checklist", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Back to PhonePe PG");
    expect(html).toContain("Developer &amp; Integration Guide");
    expect(html).toContain("Open PhonePe Console");
    expect(html).toContain("Where to Find Your PhonePe API Credentials");
    expect(html).toContain("Required Keys");
    expect(html).toContain("3 Parameters");
    expect(html).toContain("Client ID");
    expect(html).toContain("Client Version");
    expect(html).toContain("Client Secret");
  });

  it("renders restaurant security and credential protection notice", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Restaurant Data &amp; Credential Protection");
    expect(html).toContain("Zero-Trust Protocol");
    expect(html).toContain("Prest connects directly via official API keys");
  });

  it("renders all 5 instructional steps with callouts and portal simulation illustrations", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    // Step 1
    expect(html).toContain("Open PhonePe Business Dashboard");
    expect(html).toContain("https://business.phonepe.com/login");

    // Step 2
    expect(html).toContain("Navigate to Developer Settings");
    expect(html).toContain("Developer Settings");

    // Step 3
    expect(html).toContain("Select &quot;API Keys&quot; Tab");
    expect(html).toContain("API Keys");

    // Step 4
    expect(html).toContain("Copy Required Credentials");
    expect(html).toContain("alphanumeric token");
    expect(html).toContain("Integer (default: 1)");
    expect(html).toContain("cryptographic");

    // Step 5
    expect(html).toContain("Return to Prest &amp; Connect");
    expect(html).toContain("Ready to activate dining room &amp; online payments?");
    expect(html).toContain("Proceed to Connect Credentials");
  });

  it("renders PhonePe Portal Credentials Table illustration with callouts A, B, C", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    expect(html).toContain("PhonePe Portal Credentials Table");
    expect(html).toContain("Sandbox &amp; Production Matrix");
    expect(html).toContain("Merchant / Client ID");
    expect(html).toContain("Client Version");
    expect(html).toContain("Client Secret");
  });

  it("renders FAQ section with 3 common restaurant operator questions", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Frequently Asked Questions for Restaurant Operators");
    expect(html).toContain("Where do I find production vs test credentials?");
    expect(html).toContain("Can my cashier or floor manager access these keys?");
    expect(html).toContain("Will this interrupt existing POS dining room orders?");
  });

  it("renders bottom footer navigation bar", () => {
    const html = renderToStaticMarkup(
      <PhonePeCredentialGuideView embeddedInMarketplace={true} />
    );

    expect(html).toContain("Back to Payment Gateways");
    expect(html).toContain("PhonePe Docs");
    expect(html).toContain("Proceed to Credentials Input");
  });
});
