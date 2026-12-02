import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { VouchersSettingsView } from "./VouchersSettingsView";

const mockOrganizations = [
  { _id: "org_1", name: "Ruby Flagship Kitchen" },
  { _id: "org_2", name: "Ruby Bandra Bistro" },
];

const mockSettings = {
  _id: "settings_1",
  organizationId: "org_1",
  status: "active",
  defaultCurrency: "INR",
  defaultCurrencySymbol: "₹",
  enabledFunctionality: {
    gifting: true,
    promotionalBonus: true,
    partialRedemption: true,
    multiVoucherPerOrder: true,
  },
  defaultVoucherPreferences: {
    validityType: "relative",
    defaultValidityDays: 90,
    allowGifting: true,
  },
  policyConfig: {
    validityUnit: "Days after purchase",
    allowCampaignOverrides: true,
    usageType: "multiple",
    purchaseMode: "both",
    redemptionTouchpoints: ["Cashier POS", "Customer QR Ordering"],
    minBillRequirementPaise: 50000,
    maxPerOrderUsagePaise: 200000,
    allowStacking: true,
    allowMultipleVouchers: true,
    allowPartialRedemption: true,
    applicableOrderTypes: ["dine_in", "takeaway", "delivery"],
    branchScope: "all",
    selectedBranches: [],
    menuScope: "all",
  },
  updatedAt: 1733040000000,
};

let mockQueryHandler: (fnName: string, args: unknown) => unknown = () => undefined;

vi.mock("convex/react", () => ({
  useQuery: vi.fn((queryKey, args) => {
    if (args === "skip") return undefined;
    let fnName = "";
    try {
      fnName = getFunctionName(queryKey);
    } catch {
      fnName = String(queryKey);
    }
    return mockQueryHandler(fnName, args);
  }),
  useMutation: vi.fn(() => vi.fn()),
}));

describe("VouchersSettingsView", () => {
  beforeEach(() => {
    mockQueryHandler = (fnName: string) => {
      if (fnName === "organizations:list") {
        return mockOrganizations;
      }
      if (fnName === "voucherModule:getOrganizationVoucherSettings") {
        return mockSettings;
      }
      return undefined;
    };
  });

  it("renders Gift Card Settings header and organization banner", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Gift Card Settings");
    expect(html).toContain("Organization-Level Default Policy");
    expect(html).toContain("Global Hierarchy");
    expect(html).toContain("Applies automatically to all new voucher campaigns across Ruby Flagship Kitchen dining venues");
    expect(html).toContain("Last synchronized:");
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

  it("renders Section 05 Stacking & Catalog Scope as Coming Soon with disabled controls", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 05 — Stacking &amp; Catalog Scope");
    expect(html).toContain("Additional Usage Rules");
    expect(html).toContain("Allow vouchers with other restaurant offers");
    expect(html).toContain("Allow multiple vouchers in one order");
    expect(html).toContain("Allow partial voucher redemption");
    expect(html).toContain("Menu Category Applicability Scope");
    expect(html).toContain("data-testid=\"settings-section-05\"");
    expect(html).toContain("Stacking &amp; Catalog Scope controls are locked for preview");
    expect(html).toContain("disabled=\"\"");
  });

  it("renders Section 06 Multi-Outlet Governance as Coming Soon with disabled controls", () => {
    const html = renderToStaticMarkup(<VouchersSettingsView />);

    expect(html).toContain("Section 06 — Multi-Outlet Governance");
    expect(html).toContain("Where Can Vouchers Be Used?");
    expect(html).toContain("All restaurant branches (Global Multi-Outlet)");
    expect(html).toContain("Selected branches only");
    expect(html).toContain("Participating Registered Outlets (2 Active)");
    expect(html).toContain("Ruby Flagship Kitchen");
    expect(html).toContain("Ruby Bandra Bistro");
    expect(html).toContain("data-testid=\"settings-section-06\"");
    expect(html).toContain("Multi-Outlet Governance controls are locked for preview");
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
