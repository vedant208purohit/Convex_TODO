import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getFunctionName } from "convex/server";
import { CreateGiftCardWizard } from "./CreateGiftCardWizard";

let mockSearchParams = new URLSearchParams();
let mockQueryHandler: (fnName: string, args: any) => any = () => undefined;

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => mockSearchParams,
  usePathname: () => "/vouchers-gift-cards/create",
}));

// Mock convex/react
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
  useMutation: vi.fn(() => vi.fn(async () => ({ success: true, offerId: "VO-1001" }))),
  useAction: vi.fn(() => vi.fn(async () => ({}))),
}));

// Mock PosShell to simplify rendering
vi.mock("../PosShell", () => ({
  PosShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pos-shell">{children}</div>
  ),
}));

describe("CreateGiftCardWizard", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    mockQueryHandler = (fnName) => {
      if (fnName === "organizations:list") {
        return [{ _id: "org_1", name: "Ristori de l'Alma", currency: "INR" }];
      }
      if (fnName === "voucherModule:getOrganizationVoucherSettings") {
        return {
          status: "active",
          defaultValidityType: "relative",
          defaultValidityDays: 365,
          defaultPartialRedemption: true,
        };
      }
      return undefined;
    };
  });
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

  it("renders audience and gifting options on Step 1 with Selected Customers Only marked Coming Soon", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("Who Can Purchase?");
    expect(html).toContain("Everyone (Publicly Available)");
    expect(html).toContain("Selected Customers Only");
    expect(html).toContain("Coming Soon");
    expect(html).toContain("Gifting Options &amp; Delivery");
    expect(html).toContain("Buy for Myself");
    expect(html).toContain("Gift to Someone Else");
    expect(html).toContain("Allow Both");
  });

  it("renders Step 1 artwork upload input and Curated PREST Presets grid", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("type=\"file\"");
    expect(html).toContain("Upload custom image");
    expect(html).toContain("Curated PREST Presets");
    expect(html).toContain("data-testid=\"prest-preset-grid\"");
    expect(html).toContain("Michelin Gold");
    expect(html).toContain("Classic Linen");
    expect(html).toContain("Sommelier Reserve");
  });

  it("renders Step 1 live preview card without clipping and with Full Preview button", () => {
    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={1} />);

    expect(html).toContain("Live Gift Card Preview");
    expect(html).toContain("Full Preview");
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
    expect(html).not.toContain("Per-offer validity overrides are locked");
    expect(html).not.toContain("Per-customer purchase limit configuration is locked");
    expect(html).toContain("Automated guest alerts and notification triggers are disabled");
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
    expect(html).toContain("RISTORI DE L&#x27;ALMA • PREST");
    expect(html).toContain("GC-88219");
    expect(html).toContain("Schedule Offer");
    expect(html).toContain("Publish Now");
  });

  it("queries existing offer when edit search param is provided", () => {
    mockSearchParams = new URLSearchParams("edit=VO-999");
    const queriedFns: string[] = [];
    mockQueryHandler = (fnName) => {
      queriedFns.push(fnName);
      if (fnName === "organizations:list") {
        return [{ _id: "org_1", name: "GTS Restaurant", currency: "INR" }];
      }
      if (fnName === "voucherOffers:getVoucherOffer") {
        return {
          offer: {
            offerId: "VO-999",
            internalName: "Festive Dining Pass",
            customerDisplayName: "Festive Dining Pass",
            category: "gift",
            status: "draft",
            purchasePrice: 200000,
            totalVoucherValue: 250000,
          },
        };
      }
      return undefined;
    };

    const html = renderToStaticMarkup(<CreateGiftCardWizard initialStep={4} />);
    expect(queriedFns).toContain("voucherOffers:getVoucherOffer");
    expect(html).toContain("Offer ID: VO-999");
    expect(html).toContain("GTS RESTAURANT • PREST");
  });
});
