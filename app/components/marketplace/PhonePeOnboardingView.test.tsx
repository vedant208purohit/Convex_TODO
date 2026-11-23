import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhonePeOnboardingView } from "./PhonePeOnboardingView";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/phonepe/onboarding",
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

describe("PhonePe PG Onboarding & Connection Suite", () => {
  it("renders Screen 2 (Account Setup) when initialStep is 2", () => {
    const html = renderToStaticMarkup(
      <PhonePeOnboardingView
        initialStep={2}
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    // 1. Header & Stepper
    expect(html).toContain("Connect PhonePe");
    expect(html).toContain("v3.4.1");
    expect(html).toContain("Do you already have an active PhonePe Payment Gateway account?");
    expect(html).toContain("Gateway Services Operational");
    expect(html).toContain("Step 1 of 3");
    expect(html).toContain("Account Setup");
    expect(html).toContain("API Credentials");
    expect(html).toContain("Webhook &amp; Test");

    // 2. Dual Onboarding Cards
    expect(html).toContain("I already have PhonePe PG");
    expect(html).toContain("Recommended");
    expect(html).toContain("Requirements Checklist");
    expect(html).toContain("Active PhonePe Business merchant account");
    expect(html).toContain("Access to Merchant ID &amp; API Salt Key index");
    expect(html).toContain("Instant test &amp; production environment verification");
    expect(html).toContain("Continue");
    expect(html).toContain("Est. 2 mins to connect");

    expect(html).toContain("I don&#x27;t have PhonePe PG");
    expect(html).toContain("New Merchant");
    expect(html).toContain("Onboarding Process");
    expect(html).toContain("Direct registration on the official PhonePe portal");
    expect(html).toContain("Fast-track GSTIN &amp; business KYC documentation");
    expect(html).toContain("Automated API credentials and production setup");
    expect(html).toContain("Get PhonePe PG");
    expect(html).toContain("Free registration • External portal");

    // 3. Bottom 3 Features
    expect(html).toContain("All UPI Apps &amp; Cards");
    expect(html).toContain("0% MDR on UPI transactions");
    expect(html).toContain("Direct Merchant Payout");
    expect(html).toContain("T+1 automated bank settlements");
    expect(html).toContain("Realtime Webhook Sync");
    expect(html).toContain("Automated order state reconciliations");
  });

  it("renders Screen 3 / Phase 1 (Merchant Verification) when initialPhase is 1 or initialStep is 3", () => {
    const html = renderToStaticMarkup(
      <PhonePeOnboardingView
        initialPhase={1}
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    expect(html).toContain("Get Started with PhonePe PG");
    expect(html).toContain("Phase 1: Merchant Verification");
    expect(html).toContain("Important Security &amp; Compliance Notice");
    expect(html).toContain("Prerequisite Onboarding Walkthrough");
    expect(html).toContain("I Already Have My Account");
    expect(html).toContain("Open PhonePe");
    expect(html).toContain("Start KYC Verification");
  });

  it("renders Screen 4 / Phase 2 (API Credentials) when initialPhase is 2 or initialStep is 4", () => {
    const html = renderToStaticMarkup(
      <PhonePeOnboardingView
        initialPhase={2}
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    expect(html).toContain("Configure PhonePe API Credentials");
    expect(html).toContain("Standard Checkout Credentials");
    expect(html).toContain("Client ID");
    expect(html).toContain("Client Version");
    expect(html).toContain("Client Secret");
    expect(html).toContain("Production (Hermes)");
    expect(html).toContain("Sandbox (UAT)");
    expect(html).toContain("End-to-end credential isolation");
    expect(html).toContain("Test &amp; Connect");
  });

  it("renders Screen 5 / Phase 3 (Webhook Configuration & Testing) when initialPhase is 3 or initialStep is 5", () => {
    const html = renderToStaticMarkup(
      <PhonePeOnboardingView
        initialPhase={3}
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    // 1. Header & Stepper
    expect(html).toContain("Webhook Configuration &amp; Payment Testing");
    expect(html).toContain("Phase 3: Webhook &amp; Test");
    expect(html).toContain("Step 3 of 3");

    // 2. Webhook Configuration Card
    expect(html).toContain("Webhook Endpoint Configuration");
    expect(html).toContain("Webhook Endpoint URL");
    expect(html).toContain("Copy");
    expect(html).toContain("Webhook Username");
    expect(html).toContain("Webhook Password");
    expect(html).toContain("Save Webhook Settings");

    // 3. Integration Health Checks & 4 Test Cards
    expect(html).toContain("Integration Health Checks");
    expect(html).toContain("Run Integration Tests");
    expect(html).toContain("Webhook Endpoint Reachability");
    expect(html).toContain("Authentication &amp; Signature Verification");
    expect(html).toContain("Payment Status Callback Processing");
    expect(html).toContain("Duplicate Event &amp; Idempotency");
    expect(html).toContain("Not Tested");

    // 4. Sandbox Payment Test Card
    expect(html).toContain("Test Payment Verification");
    expect(html).toContain("Run Test Transaction");
    expect(html).toContain("Zero customer funds are touched during sandbox testing");

    // 5. Activation Banner & Buttons
    expect(html).toContain("Activate PhonePe PG Gateway");
    expect(html).toContain("Activate PhonePe");
    expect(html).toContain("Back to Credentials");
  });

  it("renders Screen 6 (PhonePe Connection Successful) when initialStep is 6", () => {
    const html = renderToStaticMarkup(
      <PhonePeOnboardingView
        initialStep={6}
        embeddedInMarketplace={true}
        onBackToMarketplace={vi.fn()}
      />
    );

    // 1. Context Header
    expect(html).toContain("PhonePe PG");
    expect(html).toContain("Active");
    expect(html).toContain("Latency: 28ms");
    expect(html).toContain("API 2024-10");

    // 2. Main Success Card
    expect(html).toContain("PhonePe Connected Successfully");
    expect(html).toContain(
      "Your PhonePe Payment Gateway account is now connected and ready to process transactions."
    );
    expect(html).toContain("Configuration Metadata");
    expect(html).toContain("TLS 1.3 Certified");
    expect(html).toContain("Environment");
    expect(html).toContain("Connection Status");
    expect(html).toContain("Merchant Client ID");
    expect(html).toContain("Connected On");
    expect(html).toContain("Client Version");
    expect(html).toContain("Webhook Callback");
    expect(html).toContain(
      "Client secret is encrypted and securely stored. It will not be revealed."
    );
    expect(html).toContain("Go to PhonePe Dashboard");
    expect(html).toContain("View Payments");

    // 3. Telemetry Verification Grid
    expect(html).toContain("Handshake Test");
    expect(html).toContain("Passed");
    expect(html).toContain("HTTP 200 OK");
    expect(html).toContain("Settlement Routing");
    expect(html).toContain("T+1 Day");
    expect(html).toContain("Direct Nodal");
    expect(html).toContain("Checkout Status");
    expect(html).toContain("Live on Store");
    expect(html).toContain("UPI &amp; CC/DC");

    // 4. Footer Guide
    expect(html).toContain("Need to adjust payment instrumentation or routing rules?");
    expect(html).toContain("Read Integration Guide");
  });
});
