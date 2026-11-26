import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CreateGiftCardWizard } from "./CreateGiftCardWizard";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/vouchers-gift-cards/create",
}));

// Mock PosShell to simplify rendering
vi.mock("../PosShell", () => ({
  PosShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pos-shell">{children}</div>
  ),
}));

describe("CreateGiftCardWizard", () => {
  it("renders wizard header, breadcrumbs and stepper", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard />);

    expect(html).toContain("Create Gift Card");
    expect(html).toContain("PREPAID STORED-VALUE INSTRUMENT");
    expect(html).toContain("Card Details");
    expect(html).toContain("Card Value");
    expect(html).toContain("Dates &amp; Limits");
    expect(html).toContain("Review &amp; Publish");
  });

  it("renders gift card details and initial values on Step 1", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("Gift Card Information");
    expect(html).toContain("Royal Dining Gift Card");
    expect(html).toContain("Give your loved ones a special dining experience at our restaurant.");
    expect(html).toContain("Classic");
    expect(html).toContain("Premium");
    expect(html).toContain("Celebration");
  });

  it("renders audience and gifting options on Step 1", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("Who Can Purchase?");
    expect(html).toContain("Everyone (Publicly Available)");
    expect(html).toContain("Selected Customers Only");
    expect(html).toContain("Gifting Options &amp; Delivery");
    expect(html).toContain("Buy for Myself");
    expect(html).toContain("Gift to Someone Else");
    expect(html).toContain("Allow Both");
  });

  it("renders Step 1 live preview card", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("Live Gift Card Preview");
    expect(html).toContain("RISTORI DE L&#x27;ALMA");
    expect(html).toContain("RA-••••-8942-VAL");
    expect(html).toContain("Dynamic Visual Sync");
    expect(html).toContain("Continue to Gift Card Value");
  });

  it("renders Step 2 Card Value Engine and calculations", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={2} />);

    expect(html).toContain("Card Value Engine");
    expect(html).toContain("Customer Pays");
    expect(html).toContain("How Much Money Will the Customer Receive?");
    expect(html).toContain("Gift Card Value:");
    expect(html).toContain("PAY ₹4,500");
    expect(html).toContain("GET ₹5,000 GIFT CARD");
    expect(html).toContain("Continue to Dates &amp; Limits");
  });

  it("renders Step 3 Dates & Limits UI with compliance info", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={3} />);

    expect(html).toContain("Dates &amp; Gift Card Limits");
    expect(html).toContain("When Can Customers Purchase This Gift Card?");
    expect(html).toContain("How Long Will Purchased Gift Cards Remain Valid?");
    expect(html).toContain("Total Gift Card Quantity");
    expect(html).toContain("Customer Purchase Limit");
    expect(html).toContain("Automated Guest Alerts &amp; Notifications");
    expect(html).toContain("Dates &amp; Limits Summary");
    expect(html).toContain("Regulatory Compliance");
    expect(html).toContain("Reserve Bank directives");
    expect(html).toContain("Continue to Review &amp; Publish");
  });

  it("renders Step 4 Review & Publish with validation checklist and simulation pass", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={4} />);

    expect(html).toContain("Review &amp; Publish Gift Card");
    expect(html).toContain("Draft ID: GC-88219-V5");
    expect(html).toContain("Step 4 of 4 • Final Review");
    expect(html).toContain("All 8 validation checks passed");
    expect(html).toContain("SECTION 01");
    expect(html).toContain("Gift Card Details");
    expect(html).toContain("SECTION 02");
    expect(html).toContain("Gift Card Value &amp; Economics");
    expect(html).toContain("SECTION 03");
    expect(html).toContain("Dates &amp; Validity");
    expect(html).toContain("SECTION 04");
    expect(html).toContain("Quantity &amp; Limits");
    expect(html).toContain("SECTION 05");
    expect(html).toContain("Customer Notifications");
    expect(html).toContain("SECTION 07");
    expect(html).toContain("Final Validation Checklist");
    expect(html).toContain("8 / 8 READY");
    expect(html).toContain("SECTION 06");
    expect(html).toContain("Live Pass Simulation");
    expect(html).toContain("GTS RESTAURANT • PREST");
    expect(html).toContain("GC-88219");
    expect(html).toContain("Schedule Offer");
    expect(html).toContain("Publish Now");
  });
});
