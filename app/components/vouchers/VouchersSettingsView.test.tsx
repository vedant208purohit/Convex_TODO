import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VouchersSettingsView } from "./VouchersSettingsView";

describe("VouchersSettingsView", () => {
  it("renders Gift Card Settings header and organization banner", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Gift Card Settings");
    expect(html).toContain("Organization-Level Default Policy");
    expect(html).toContain("Global Hierarchy");
    expect(html).toContain("Applies automatically to all new voucher campaigns");
  });

  it("renders Section 01 Bill Limits & Transaction Caps", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 01 — Core Usage &amp; Limits");
    expect(html).toContain("Bill Limits &amp; Transaction Caps");
    expect(html).toContain("Minimum Bill Requirement (₹)");
    expect(html).toContain("Maximum Redemption Cap Per Order (₹)");
  });

  it("renders Section 02 Lifecycle & Expiration Policies", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 02 — Lifecycle &amp; Expiration Policies");
    expect(html).toContain("How Long Should Vouchers Remain Valid?");
    expect(html).toContain("Default Validity Period");
    expect(html).toContain("Allow Campaign Overrides");
    expect(html).toContain("Expiry Date Behavior");
    expect(html).toContain("Based on purchase date");
    expect(html).toContain("Fixed calendar date");
    expect(html).toContain("Automated Guest Expiry Reminders");
  });

  it("renders Section 03 Acquisition & Gift Protocols", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 03 — Acquisition &amp; Gift Protocols");
    expect(html).toContain("How Can Customers Purchase Vouchers?");
    expect(html).toContain("Self-Purchase Only");
    expect(html).toContain("Gifting Only");
    expect(html).toContain("Allow Both");
    expect(html).toContain("Gifting Mandatory Capture Fields");
    expect(html).toContain("Recipient Full Name");
    expect(html).toContain("Recipient Mobile");
    expect(html).toContain("Personal Note");
    expect(html).toContain("Instant Issuance Protocol");
  });

  it("renders Section 04 Surfaces & Touchpoints and order modes", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 04 — Surfaces &amp; Touchpoints");
    expect(html).toContain("Select Where Vouchers Can Be Redeemed");
    expect(html).toContain("Cashier POS Terminal");
    expect(html).toContain("Customer QR Table Ordering");
    expect(html).toContain("Eligible Order Types");
    expect(html).toContain("Dine-in");
    expect(html).toContain("Takeaway / Pick-up");
    expect(html).toContain("Delivery");
  });

  it("renders Section 05 Stacking & Catalog Scope and rules", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 05 — Stacking &amp; Catalog Scope");
    expect(html).toContain("Additional Usage Rules");
    expect(html).toContain("Allow vouchers with other restaurant offers");
    expect(html).toContain("Allow multiple vouchers in one order");
    expect(html).toContain("Allow partial voucher redemption");
    expect(html).toContain("Menu Category Applicability Scope");
  });

  it("renders Section 06 Multi-Outlet Governance and registered outlets", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 06 — Multi-Outlet Governance");
    expect(html).toContain("Where Can Vouchers Be Used?");
    expect(html).toContain("All restaurant branches (Global Multi-Outlet)");
    expect(html).toContain("Selected branches only");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("GTS Satellite Branch");
    expect(html).toContain("GTS Central Branch");
  });

  it("renders Section 07 Automated Communications with Feature Preview", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 07 — Automated Communications");
    expect(html).toContain("Coming Soon");
    expect(html).toContain("Automatic Customer Messages");
    expect(html).toContain("Automated Messaging Under Active Development");
    expect(html).toContain("WhatsApp Business");
    expect(html).toContain("SMS Gateway");
    expect(html).toContain("Transactional Email");
  });

  it("renders right-hand sticky Policy Summary and version details", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Real-Time Overview");
    expect(html).toContain("Default Policy Summary");
    expect(html).toContain("Organization Scope");
    expect(html).toContain("Min. Bill Requirement");
    expect(html).toContain("Usage Type");
    expect(html).toContain("Max Per-Order Usage");
    expect(html).toContain("Default Validity");
    expect(html).toContain("Staff &amp; Operations Guide");
    expect(html).toContain("Policy Version 3.4");
    expect(html).toContain("SHA-256");
  });
});
