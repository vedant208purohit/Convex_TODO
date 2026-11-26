import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LoyaltyDetailDrawer } from "./LoyaltyDetailDrawer";
import { LoyaltyActivationView } from "./LoyaltyActivationView";
import { LoyaltyRuleStep1View } from "./LoyaltyRuleStep1View";
import { LoyaltyRuleStep2View } from "./LoyaltyRuleStep2View";
import { LoyaltyRuleStep3View } from "./LoyaltyRuleStep3View";
import { LoyaltyRuleStep4View } from "./LoyaltyRuleStep4View";
import { LoyaltyRuleStep5View } from "./LoyaltyRuleStep5View";
import { LoyaltyRuleStep6View } from "./LoyaltyRuleStep6View";
import { LoyaltySettingsView } from "./LoyaltySettingsView";
import { LoyaltyDashboardView } from "./LoyaltyDashboardView";
import { MarketplaceCard } from "../MarketplaceCard";
import { MarketplaceApp } from "../types";
import { useQuery } from "convex/react";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/marketplace/loyalty",
}));

// Mock convex/react
vi.mock("convex/react", () => ({
  useQuery: vi.fn((query: any) => {
    // Return organization list or installations array
    return [{ _id: "org-1", name: "GTS Fine Dine", appSlug: "other" }];
  }),
  useMutation: vi.fn(() => vi.fn().mockResolvedValue({ success: true })),
}));

describe("Loyalty & Rewards Screens Suite", () => {
  describe("Screen 1: LoyaltyDetailDrawer", () => {
    it("does not render when closed", () => {
      const html = renderToStaticMarkup(
        <LoyaltyDetailDrawer isOpen={false} onClose={vi.fn()} />,
      );
      expect(html).toBe("");
    });

    it("renders the full slide-over drawer when open", () => {
      const html = renderToStaticMarkup(
        <LoyaltyDetailDrawer isOpen={true} onClose={vi.fn()} />,
      );
      expect(html).toContain("Loyalty &amp; Rewards");
      expect(html).toContain("PREST OFFICIAL ADD-ON");
      expect(html).toContain(
        "Restaurant Customer Retention &amp; Points Engine",
      );
      expect(html).toContain("Enterprise Engagement Suite");
      expect(html).toContain("Reward Diners, Drive Repeat Reservations");
      expect(html).toContain("100 Pts = ₹10");
      expect(html).toContain("+24.8% Repeat Rate");
    });

    it("renders the 8 built-in feature cards", () => {
      const html = renderToStaticMarkup(
        <LoyaltyDetailDrawer isOpen={true} onClose={vi.fn()} />,
      );
      expect(html).toContain("What You Get");
      expect(html).toContain("8 Built-in Features");
      expect(html).toContain("Points on Orders");
      expect(html).toContain("First Order Bonus");
      expect(html).toContain("Birthday Bonus");
      expect(html).toContain("Special Day Points");
      expect(html).toContain("Use Points on Bills");
      expect(html).toContain("Points Expiry");
      expect(html).toContain("Customer Alerts");
      expect(html).toContain("Customer Points Page");
    });

    it("renders the 6 where-it-works channels and before-you-start callout", () => {
      const html = renderToStaticMarkup(
        <LoyaltyDetailDrawer isOpen={true} onClose={vi.fn()} />,
      );
      expect(html).toContain("Where It Works");
      expect(html).toContain("Cashier POS");
      expect(html).toContain("Dine-in");
      expect(html).toContain("Takeaway");
      expect(html).toContain("Delivery");
      expect(html).toContain("QR Table Ordering");
      expect(html).toContain("Customer QR Ordering");
      expect(html).toContain("Before You Start");
    });

    it("renders the sticky footer actions and trust badges", () => {
      const html = renderToStaticMarkup(
        <LoyaltyDetailDrawer isOpen={true} onClose={vi.fn()} />,
      );
      expect(html).toContain("Cancel");
      expect(html).toContain("Purchase &amp; Install Add-on");
      expect(html).toContain(
        "No external accounts required. Managed directly in PREST POS.",
      );
    });
  });

  describe("Screen 3: LoyaltyActivationView (Step 1 of 2)", () => {
    it("renders the stage header and micro-stat badges", () => {
      const html = renderToStaticMarkup(<LoyaltyActivationView />);
      expect(html).toContain("Step 1 of 2");
      expect(html).toContain("Setup in Progress");
      expect(html).toContain("MARKETPLACE ADD-ON ACTIVATION");
      expect(html).toContain("Activate Loyalty &amp; Rewards");
      expect(html).toContain("Tier 1 Ledger Sync");
      expect(html).toContain("Real-time POS Integration");
      expect(html).toContain("Average Setup: 2 Mins");
    });

    it("renders Card 1: Recommended Guided Flow (Set Up My Rewards Program)", () => {
      const html = renderToStaticMarkup(<LoyaltyActivationView />);
      expect(html).toContain("Recommended for Restaurants");
      expect(html).toContain("Full Guided Flow");
      expect(html).toContain("Set Up My Rewards Program");
      expect(html).toContain("WHAT HAPPENS NEXT:");
      expect(html).toContain("Name your currency &amp; program");
      expect(html).toContain("Define point earning rule");
      expect(html).toContain(
        "Configure automated guest birthday &amp; milestone treats",
      );
      expect(html).toContain(
        "Set expiration safeguards and VIP tier thresholds",
      );
      expect(html).toContain("Establish redemption limits");
      expect(html).toContain("Start Program Setup");
    });

    it("renders Card 2: Modular Onboarding (Activate & Set Up Later)", () => {
      const html = renderToStaticMarkup(<LoyaltyActivationView />);
      expect(html).toContain("Configure at Your Own Pace");
      expect(html).toContain("Modular Onboarding");
      expect(html).toContain("Activate &amp; Set Up Later");
      expect(html).toContain("INCLUDED WITH THIS OPTION:");
      expect(html).toContain(
        "Add-on will immediately activate in your GTS store licensing",
      );
      expect(html).toContain(
        "Access loyalty simulation tools &amp; guest directory anytime",
      );
      expect(html).toContain(
        "No points will be calculated or printed until rules are published",
      );
      expect(html).toContain(
        "Zero downtime or disruption to current table captains and checkout POS",
      );
    });

    it("renders the Digital Guest Wallet preview and back anchor", () => {
      const html = renderToStaticMarkup(<LoyaltyActivationView />);
      expect(html).toContain("Digital Guest Wallet &amp; Physical QR Passes");
      expect(html).toContain("Instant Apple Wallet Pass");
      expect(html).toContain("Bill Stamping Ready");
      expect(html).toContain("Back to Marketplace Applications");
      expect(html).toContain("SECURE CUSTOMER POINTS LEDGER");
    });
  });

  describe("MarketplaceCard: Loyalty & Rewards Dedicated Card Design (Image 2)", () => {
    const mockLoyaltyApp: MarketplaceApp = {
      id: "app-loyalty-1",
      slug: "prest-loyalty-rewards",
      title: "PREST Loyalty & Rewards",
      subtitle: "Customer Retention & Points Engine",
      description: "Reward your customers with points whenever they order.",
      category: "Loyalty & Rewards",
      pricingType: "recurring",
      price: 1499,
      priceText: "₹1,499/mo",
      iconName: "loyalty",
      badge: "Recommended for Restaurants",
      rating: 4.9,
      reviewCount: 42,
      isInstalled: false,
    };

    it("renders the bespoke Loyalty & Rewards card with 8 feature pills matching Image 2", () => {
      const html = renderToStaticMarkup(
        <MarketplaceCard
          app={mockLoyaltyApp}
          onActionClick={vi.fn()}
          onCardClick={vi.fn()}
          isPurchased={false}
        />,
      );

      expect(html).toContain("RECOMMENDED FOR RESTAURANTS");
      expect(html).toContain("Loyalty &amp; Rewards");
      expect(html).toContain("Not Installed");
      expect(html).toContain(
        "Reward your customers with points whenever they order",
      );
      expect(html).toContain("Customer Points");
      expect(html).toContain("Birthday Bonus");
      expect(html).toContain("Points on Orders");
      expect(html).toContain("Use Points on Bills");
      expect(html).toContain("Customer SMS/Alerts");
      expect(html).toContain("Points History Ledger");
      expect(html).toContain("QR Ordering Sync");
      expect(html).toContain("Cashier POS Native");
      expect(html).toContain("Purchase &amp; Install");
      expect(html).toContain("View Details");
    });

    it("renders Installed state when purchased", () => {
      const html = renderToStaticMarkup(
        <MarketplaceCard
          app={{ ...mockLoyaltyApp, isInstalled: true }}
          onActionClick={vi.fn()}
          onCardClick={vi.fn()}
          isPurchased={true}
        />,
      );

      expect(html).toContain("Installed");
      expect(html).toContain("Start Setup");
      expect(html).toContain("View Details");
    });
  });

  describe("Screen 4: LoyaltyRuleStep1View (Rule Creation Step 1: Name & Customers)", () => {
    it("renders the 6-step progress stepper with Step 1 active", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep1View />);
      expect(html).toContain("Step 1 of 6");
      expect(html).toContain("1. Give Your Rule a Name");
      expect(html).toContain("Name &amp; Guests");
      expect(html).toContain("How They Earn");
      expect(html).toContain("Orders Count");
      expect(html).toContain("Thresholds");
      expect(html).toContain("Dates &amp; Caps");
      expect(html).toContain("Check &amp; Launch");
    });

    it("renders input fields and quick suggestion chips", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep1View />);
      expect(html).toContain("Rule Name");
      expect(html).toContain("High Value Order Bonus");
      expect(html).toContain("Suggestions:");
      expect(html).toContain("Regular Order Points");
      expect(html).toContain("First Order Bonus");
      expect(html).toContain("Weekend Extra Points");
      expect(html).toContain("Returning Customer Bonus");
      expect(html).toContain("Short Description (Optional)");
    });

    it("renders the 6 customer qualification cards and eligibility notice", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep1View />);
      expect(html).toContain("2. Which Customers Should Get These Points?");
      expect(html).toContain("Everyone");
      expect(html).toContain("First-Time Customers");
      expect(html).toContain("Returning Customers");
      expect(html).toContain("Loyalty Members");
      expect(html).toContain("Selected Customers");
      expect(html).toContain("Subscription Members");
      expect(html).toContain("Coming Soon");
      expect(html).toContain("Eligibility Notice:");
    });

    it("renders the right-hand live summary manifest and insight card", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep1View />);
      expect(html).toContain("Live Summary");
      expect(html).toContain("DRAFT");
      expect(html).toContain("16% Completed");
      expect(html).toContain("5 quick steps remaining");
      expect(html).toContain("Hospitality Insight");
      expect(html).toContain("Value of Points");
      expect(html).toContain("10 Points = ₹1.00");
    });

    it("renders navigation buttons: Cancel, Save for Later, and Continue", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep1View />);
      expect(html).toContain("Cancel");
      expect(html).toContain("Save for Later");
      expect(html).toContain("Continue to How Customers Earn");
    });
  });

  describe("Screen 5: LoyaltyRuleStep2View (Rule Creation Step 2: How Can Customers Earn Points?)", () => {
    it("renders the 6-step progress stepper with Step 2 active and Step 1 completed", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep2View />);
      expect(html).toContain("Step 2 of 6");
      expect(html).toContain("Step 01");
      expect(html).toContain("Customer Base");
      expect(html).toContain("Step 02");
      expect(html).toContain("How Customers Earn");
      expect(html).toContain("Which Orders Count");
      expect(html).toContain("Conditions");
      expect(html).toContain("Dates &amp; Limits");
      expect(html).toContain("Review &amp; Publish");
    });

    it("renders the 3 Earning Action cards", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep2View />);
      expect(html).toContain("Select Earning Action");
      expect(html).toContain("Based on Order Amount");
      expect(html).toContain("First Order Bonus");
      expect(html).toContain("Extra Points on Selected Days");
      expect(html).toContain("Recommended for Fine Dining");
      expect(html).toContain("Acquisition Booster");
      expect(html).toContain("Midweek Driver");
    });

    it("renders the Configure Extra Points Rules sections with schedule, time scope, and multipliers", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep2View />);
      expect(html).toContain("Configure Extra Points Rules");
      expect(html).toContain("When Should Customers Get Extra Points?");
      expect(html).toContain("Every Week on Selected Days");
      expect(html).toContain("Only on Specific Dates");
      expect(html).toContain("Select Active Weekdays");
      expect(html).toContain("When During the Day?");
      expect(html).toContain("All Restaurant Operating Hours");
      expect(html).toContain("Selected Time Range");
      expect(html).toContain("How Many Extra Points Should Customers Get?");
      expect(html).toContain("Double Points");
      expect(html).toContain("Extra Fixed Points");
      expect(html).toContain("Set Total Points");
      expect(html).toContain("Spending Levels &amp; Points");
      expect(html).toContain("Tier Level");
      expect(html).toContain("Min. Order Spend (₹)");
      expect(html).toContain("Wednesday Special Simulation");
    });

    it("renders the Live Summary sticky side panel with Step 2 progress (33%) and currency lock", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep2View />);
      expect(html).toContain("Live Summary");
      expect(html).toContain("DRAFT");
      expect(html).toContain("Offer Name");
      expect(html).toContain("Wednesday Special Points");
      expect(html).toContain("How Customers Earn");
      expect(html).toContain("Extra Points on Selected Days");
      expect(html).toContain("When It Runs");
      expect(html).toContain("Recurring Weekly");
      expect(html).toContain("Step 2 of 6 (33%)");
      expect(html).toContain("Hospitality Tip");
      expect(html).toContain("10 Points = ₹1.00");
    });

    it("renders navigation buttons: Back, Save as Draft, and Continue to Which Orders Count", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep2View />);
      expect(html).toContain("Back to Customer Base");
      expect(html).toContain("Save as Draft");
      expect(html).toContain("Continue to Which Orders Count");
    });
  });

  describe("Screen 6: LoyaltyRuleStep3View (Rule Creation Step 3: Which Orders Count?)", () => {
    it("renders the 6-step progress stepper with Step 3 active and Steps 1 & 2 completed", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Step 3 of 6");
      expect(html).toContain("Step 01");
      expect(html).toContain("Customer Base");
      expect(html).toContain("Step 02");
      expect(html).toContain("How Customers Earn");
      expect(html).toContain("Step 03");
      expect(html).toContain("Which Orders Count?");
      expect(html).toContain("Conditions");
      expect(html).toContain("Dates &amp; Limits");
      expect(html).toContain("Review &amp; Publish");
    });

    it("renders Section 01: Which Order Types with Dine-in, Takeaway, and Delivery", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Section 01");
      expect(html).toContain("1. Which Order Types?");
      expect(html).toContain("Dine-in");
      expect(html).toContain("Takeaway");
      expect(html).toContain("Delivery");
      expect(html).toContain("Points Enabled");
      expect(html).toContain("Currently Excluded");
    });

    it("renders Section 02: Ordering Channels (Table QR, Cashier, Online)", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Section 02");
      expect(html).toContain("2. How Do Customers Place Orders?");
      expect(html).toContain("Scan Table QR");
      expect(html).toContain("Order at Cashier");
      expect(html).toContain("Order Online");
    });

    it("renders Section 03: Which Restaurant Branches with dynamic store locations", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Section 03");
      expect(html).toContain("3. Which Restaurant Branches?");
      expect(html).toContain("All Branches");
      expect(html).toContain("Selected Branches");
      expect(html).toContain("1 Active Location");
      expect(html).toContain("Active at GTS Fine Dine.");
      expect(html).not.toContain("Spice Garden Flagship, City Center Mall, and Express Hub");
    });

    it("renders Section 04: Which Menu Items Count with dynamic catalog categories and items table", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Section 04");
      expect(html).toContain("4. Which Menu Items Count?");
      expect(html).toContain("All Menu Items");
      expect(html).toContain("Selected Categories");
      expect(html).toContain("Selected Food Items");
      expect(html).toContain("All Items Except Selected");
      // Dynamic count tests: ensures hardcoded 73 is replaced by dynamic catalog count
      expect(html).toContain("Full Catalog (8 Items)");
      expect(html).not.toContain("73 Items");
      // Dynamic category counts from catalog
      expect(html).toContain("Burgers (2)");
      expect(html).toContain("Drinks (1)");
      expect(html).toContain("Specific Items Selected");
      expect(html).toContain("Classic Burger");
      expect(html).toContain("Cheese Burger");
      expect(html).toContain("Cold Coffee");
      expect(html).toContain("PREST Menu Management Suite");
    });

    it("renders Section 05: Which Bill Amount Counts with food & drink total and exclusions", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Section 05");
      expect(html).toContain("5. Which Bill Amount Counts?");
      expect(html).toContain("Food and Drink Total (Recommended)");
      expect(html).toContain("Final Bill Amount");
      expect(html).toContain("Exclude Taxes (GST/VAT)");
      expect(html).toContain("Exclude Service Charges");
      expect(html).toContain("Exclude Packaging Fees");
    });

    it("renders the Live Summary sticky side panel with Step 3 progress (50%) and margins badge", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Live Summary");
      expect(html).toContain("Draft");
      expect(html).toContain("Offer Name");
      expect(html).toContain("High Value Order Bonus");
      expect(html).toContain("Orders Included");
      expect(html).toContain("Step 3 of 6 (50%)");
      expect(html).toContain("Safe Margins Protected");
      expect(html).toContain("Rewarding Dine-in Guests");
    });

    it("renders navigation buttons: Go Back, Save for Later, and Continue to Conditions", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      expect(html).toContain("Go Back");
      expect(html).toContain("Save for Later");
      expect(html).toContain("Continue to Conditions");
    });

    it("ensures active category counts and menu scope live summary correctly reflect valid catalog categories", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep3View />);
      // Ensures no phantom or stale categories cause invalid '3 of 2' ratios
      expect(html).not.toMatch(/Active Categories:\s*[3-9]\s*of\s*2/);
      expect(html).toContain("Menu Scope");
    });
  });

  describe("Screen 5: LoyaltyRuleStep4View (Conditions & Thresholds)", () => {
    it("renders the 6-step progress stepper with Step 4 active and previous steps completed", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Step 4 of 6");
      expect(html).toContain("Step 01");
      expect(html).toContain("Which Customers");
      expect(html).toContain("Step 02");
      expect(html).toContain("How Customers Earn");
      expect(html).toContain("Step 03");
      expect(html).toContain("Which Orders Count");
      expect(html).toContain("Current Step");
      expect(html).toContain("What Customer Does");
    });

    it("renders Section 01: Minimum Order Amount and Spending Levels", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Minimum Order Amount");
      expect(html).toContain("Customers must spend at least this bill amount to receive points.");
      expect(html).toContain("Stepped Spending Levels");
      expect(html).toContain("Level 1");
      expect(html).toContain("Level 2");
      expect(html).toContain("POPULAR");
      expect(html).toContain("Level 3");
    });

    it("renders Section 02: Interactive Points Calculation Simulator with sample bills", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Example Bill Calculation");
      expect(html).toContain("Try Another Bill");
      expect(html).toContain("Table #12 (Fine Dining Main Hall)");
      expect(html).toContain("Bill Total");
      expect(html).toContain("Points Given");
    });

    it("renders Section 03: Restaurant Bill Rules checkboxes", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Restaurant Bill Rules");
      expect(html).toContain("Orders That Count: Successful paid orders only");
      expect(html).toContain("Allow Points on Discounted Orders");
      expect(html).toContain("Do Not Give Points on Cancelled Orders");
      expect(html).toContain("Take Back Points If an Order Is Refunded");
    });

    it("renders Section 04: Customer Eligibility card reflecting Step 1 segment", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Which Customers Qualify?");
      expect(html).toContain("Change Group");
      expect(html).toContain("All customers (walk-ins, dine-in guests, and regular diners) can earn points");
    });

    it("renders the Live Summary sidebar with Step 4 progress (66%) and pro-tip", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Live Summary");
      expect(html).toContain("Setup Progress: Step 4 of 6 (66%)");
      expect(html).toContain("Example Order");
      expect(html).toContain("Store Branch Applied");
      expect(html).toContain("Points are automatically deducted if a guest cancels or refunds their meal");
    });

    it("renders navigation buttons: Go Back, Save for Later, and Continue to Dates & Limits", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("Go Back");
      expect(html).toContain("Save for Later");
      expect(html).toContain("Continue to Dates &amp; Limits");
    });

    it("dynamically resolves and renders currency from centralized countries.ts", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      // Default mock org falls back to India ("₹" and "INR") via countries.ts
      expect(html).toContain("₹1,000");
      expect(html).toContain("INR NET");
    });

    it("dynamically resolves international currencies like USD ($) from countries.ts", () => {
      (useQuery as any).mockImplementationOnce(() => [
        { _id: "org-us", name: "US Steakhouse", country: "US" },
      ]);
      const html = renderToStaticMarkup(<LoyaltyRuleStep4View />);
      expect(html).toContain("$1,000");
      expect(html).toContain("USD NET");
    });
  });

  describe("Screen 6: LoyaltyRuleStep5View (Dates & Usage Limits)", () => {
    it("renders the 6-step progress stepper with Step 5 active and steps 1-4 completed", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("Step 5 of 6");
      expect(html).toContain("Step 01");
      expect(html).toContain("Step 02");
      expect(html).toContain("Step 03");
      expect(html).toContain("Step 04");
      expect(html).toContain("Dates &amp; Limits");
    });

    it("renders Section 01: Schedule & Duration with start and end dates and countries.ts timezone", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("1. When Will This Offer Run?");
      expect(html).toContain("Start Now");
      expect(html).toContain("Choose Start &amp; End Dates");
      expect(html).toContain("No End Date");
      expect(html).toContain("Timezone: Asia/Kolkata");
    });

    it("renders Section 02: Total Points and Order Limits with guardrail toggles", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("2. Total Points and Order Limits");
      expect(html).toContain("Total Number of Orders");
      expect(html).toContain("Maximum Points Given");
      expect(html).toContain("No limit");
      expect(html).toContain("This offer will automatically pause if the total points or orders limit is reached.");
    });

    it("renders Section 03: Per-Customer Limits with anti-gaming controls", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("3. How Many Times Can One Customer Get Points?");
      expect(html).toContain("Only once per customer");
      expect(html).toContain("Multiple times per customer");
      expect(html).toContain("Custom limit per customer");
      expect(html).toContain("How many times per day?");
      expect(html).toContain("Anti-Gaming");
    });

    it("renders Section 04: Rule Status on Completion with scheduled status", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("Status when saved:");
      expect(html).toContain("SCHEDULED");
      expect(html).toContain("Start offer automatically on");
    });

    it("renders the Live Summary sidebar with Step 5 progress (83%) and countries.ts currency", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("Live Summary");
      expect(html).toContain("Step 5 of 6 (83%)");
      expect(html).toContain("When It Runs");
      expect(html).toContain("Total Limit");
      expect(html).toContain("Per-Customer Limit");
      expect(html).toContain("Eligible Branches");
      expect(html).toContain("₹1,000 minimum bill");
    });

    it("renders navigation buttons: Go Back, Save for Later, and Continue to Check & Start", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("Go Back");
      expect(html).toContain("Save for Later");
      expect(html).toContain("Continue to Check &amp; Start");
    });

    it("dynamically resolves international currencies for Step 5 summary via countries.ts", () => {
      (useQuery as any).mockImplementationOnce(() => [
        { _id: "org-us", name: "US Steakhouse", country: "US" },
      ]);
      const html = renderToStaticMarkup(<LoyaltyRuleStep5View />);
      expect(html).toContain("$1,000 minimum bill");
      expect(html).toContain("Timezone: America/New_York");
    });
  });

  describe("Screen 7: LoyaltyRuleStep6View (Check & Start / Review & Launch)", () => {
    it("renders the 6-step progress stepper with Step 6 active and steps 1-5 completed", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("Step 6 (Active)");
      expect(html).toContain("Check &amp; Start");
      expect(html).toContain("Step 01");
      expect(html).toContain("Step 02");
      expect(html).toContain("Step 03");
      expect(html).toContain("Step 04");
      expect(html).toContain("Step 05");
    });

    it("renders Card 1: Offer Details with edit shortcut to Step 1", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("1. Offer Details");
      expect(html).toContain("OFFER NAME");
      expect(html).toContain("CUSTOMERS INCLUDED");
      expect(html).toContain("CUSTOMER DESCRIPTION");
      expect(html).toContain("Edit Step 1");
    });

    it("renders Card 2: How Customers Earn & Orders That Count with spending tiers and POPULAR badge", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("2. How Customers Earn &amp; Orders That Count");
      expect(html).toContain("SPENDING LEVELS &amp; POINTS");
      expect(html).toContain("POPULAR");
      expect(html).toContain("ORDER TYPES");
      expect(html).toContain("HOW CUSTOMERS ORDER");
      expect(html).toContain("RESTAURANT BRANCHES");
      expect(html).toContain("BILL AMOUNT USED");
      expect(html).toContain("Edit Steps 2 &amp; 3");
    });

    it("renders Card 3: Rules, Dates and Limits with formatted schedule and caps", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("3. Rules, Dates and Limits");
      expect(html).toContain("ORDERS THAT COUNT");
      expect(html).toContain("START AND END DATES");
      expect(html).toContain("TOTAL LIMIT");
      expect(html).toContain("LIMIT PER CUSTOMER");
      expect(html).toContain("Edit Steps 4 &amp; 5");
    });

    it("renders Card 4: Example Bill Calculations (Quick Preview) with scenarios", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("4. Example Bill Calculations");
      expect(html).toContain("Quick Preview");
      expect(html).toContain("Scenario A");
      expect(html).toContain("Scenario B");
      expect(html).toContain("Scenario C");
      expect(html).toContain("Points Given:");
    });

    it("renders Deployment Summary sidebar with readiness banner and terminal status", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("OFFER STATUS");
      expect(html).toContain("All 6 steps are checked and ready.");
      expect(html).toContain("RULE-PR-2026-11");
      expect(html).toContain("TERMINAL READINESS");
      expect(html).toContain("100% READY");
      expect(html).toContain("Restaurant Rewards");
    });

    it("renders navigation buttons: Go Back, Save for Later, and Schedule for Later", () => {
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("Go Back");
      expect(html).toContain("Save for Later");
      expect(html).toContain("Schedule for Later");
    });

    it("dynamically resolves international currencies for Step 6 summary via countries.ts", () => {
      (useQuery as any).mockImplementationOnce(() => [
        { _id: "org-us", name: "US Steakhouse", country: "US" },
      ]);
      const html = renderToStaticMarkup(<LoyaltyRuleStep6View />);
      expect(html).toContain("Bill: $1,500");
      expect(html).toContain("Spend $1,000+");
    });
  });

  describe("Screen 7: LoyaltySettingsView (Points Redemption Rules)", () => {
    it("renders the Points Redemption Rules header with live indicator and store terminals note", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Set Points Redemption Rules");
      expect(html).toContain("POS &amp; QR Synchronized");
      expect(html).toContain("Audit Log");
      expect(html).toContain("Reset Defaults");
      expect(html).toContain("Save Redemption Rules");
    });

    it("renders Redemption Rule Name & Description section", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Redemption Rule Name &amp; Description");
      expect(html).toContain("Primary Rule");
      expect(html).toContain("Standard POS &amp; QR Bill Redemption");
    });

    it("renders Section 1: How Much Are Your Points Worth with quick presets", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("How Much Are Your Points Worth?");
      expect(html).toContain("Auto-Calculated");
      expect(html).toContain("Points Amount");
      expect(html).toContain("Value in Bill Currency");
      expect(html).toContain("Quick Presets:");
      expect(html).toContain("10 Pts = ₹1.00");
    });

    it("renders Section 2: Minimum Points Customers Can Use with Operational Cashier Care", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Minimum Points Customers Can Use");
      expect(html).toContain("Minimum Points Threshold");
      expect(html).toContain("Operational Cashier Care");
      expect(html).toContain("Avoids billing delays on micro-discounts");
    });

    it("renders Section 3: Tiered Bill Range Limits Table", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("How Much Of The Order Can Customers Pay Using Points?");
      expect(html).toContain("Margin Safe");
      expect(html).toContain("Same Limit for Every Order");
      expect(html).toContain("Tiered Limits by Bill Range");
      expect(html).toContain("Bill Tier Rule Table");
      expect(html).toContain("Tier 1");
      expect(html).toContain("Tier 2");
      expect(html).toContain("Tier 3");
      expect(html).toContain("Add Bill Tier Range");
    });

    it("renders Section 4: Maximum Discount Rupee Ceiling", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Maximum Discount From Points (Currency Ceiling)");
      expect(html).toContain("Set a maximum discount cap per restaurant order");
    });

    it("renders Section 5: Minimum Food & Beverage Bill Required", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Minimum Food &amp; Beverage Bill Required");
      expect(html).toContain("No minimum bill required");
      expect(html).toContain("Minimum Order Required");
    });

    it("renders Section 6: Qualifying Restaurant Order Types", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Which Restaurant Order Types Qualify?");
      expect(html).toContain("Cashier POS");
      expect(html).toContain("Table QR Dine-In");
      expect(html).toContain("Takeaway Pick-up");
      expect(html).toContain("Direct Delivery");
    });

    it("renders Section 7: Billing Conditions, Stacking Rules & Statutory Alcohol Exclusion", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Restaurant Billing Conditions &amp; Stacking Rules");
      expect(html).toContain("Allow points with promotional discount coupons");
      expect(html).toContain("Allow points with PREST gift vouchers / prepaid cards");
      expect(html).toContain("Allow partial points redemption");
      expect(html).toContain("Allow floor manager override with cashier PIN");
      expect(html).toContain("Exclude Alcohol &amp; Statutory Liquor from Points Discount");
    });

    it("renders Section 8: Live POS Bill Simulation & Receipt Preview", () => {
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("Live Order Calculation Simulation");
      expect(html).toContain("Interactive Simulator");
      expect(html).toContain("Simulation Order Food Total");
      expect(html).toContain("Customer Point Balance");
      expect(html).toContain("Applicable Tier Limit");
      expect(html).toContain("Actual Points Redemption Applied");
      expect(html).toContain("Final Bill Payable by Guest");
      expect(html).toContain("Redemption Summary");
      expect(html).toContain("POS Cashier Receipt Preview");
      expect(html).toContain("PREST FINE DINE");
      expect(html).toContain("14 Handhelds Ready");
    });

    it("dynamically formats currency based on store organization", () => {
      (useQuery as any).mockImplementationOnce(() => [
        { _id: "org-uk", name: "London Bistro", country: "GB" },
      ]);
      const html = renderToStaticMarkup(<LoyaltySettingsView />);
      expect(html).toContain("£");
    });
  });

  describe("Screen 8: LoyaltyDashboardView (Loyalty & Rewards Dashboard matching HTML Mockup)", () => {
    it("renders page header, breadcrumbs, and top action cluster", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Engagement");
      expect(html).toContain("Loyalty Engine");
      expect(html).toContain("Loyalty &amp; Rewards");
      expect(html).toContain(
        "Manage your points offers and see how customers are earning and using points.",
      );
      expect(html).toContain("Loyalty Settings");
      expect(html).toContain("Create New Points Offer");
    });

    it("renders Performance Window date filter row with segmented buttons", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Performance Window:");
      expect(html).toContain("Today");
      expect(html).toContain("Last 7 Days");
      expect(html).toContain("Last 30 Days");
      expect(html).toContain("This Month");
      expect(html).toContain("Custom");
    });

    it("renders the 4 Bento summary metric cards: Active Offers, Points Given, Customers Rewarded, and Points Used", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Active Offers");
      expect(html).toContain("Live POS");
      expect(html).toContain("Total Points Given");
      expect(html).toContain("85,600");
      expect(html).toContain("+14%");
      expect(html).toContain("Customers Rewarded");
      expect(html).toContain("2,450");
      expect(html).toContain("68% returning");
      expect(html).toContain("Points Used (Burn)");
      expect(html).toContain("32,400");
      expect(html).toContain("value");
    });

    it("renders Points Offers section card with search, filter dropdowns, and segmented tabs", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Your Points Offers");
      expect(html).toContain(
        "Monitor running campaigns, scheduled activations, and drafts.",
      );
      expect(html).toContain("Search by offer name or ID...");
      expect(html).toContain("How Customers Earn (All)");
      expect(html).toContain("Branch: All Branches");
      expect(html).toContain("Date: Any");
      expect(html).toContain("Active");
      expect(html).toContain("Scheduled");
      expect(html).toContain("Draft");
      expect(html).toContain("Expired");
      expect(html).toContain("All");
    });

    it("renders Points Offers data table with offer names, badges, dates, and actions", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Regular Order Points");
      expect(html).toContain("OFFER-0091");
      expect(html).toContain("Standard Rule");
      expect(html).toContain("First Order Bonus");
      expect(html).toContain("OFFER-0092");
      expect(html).toContain("Wednesday Special");
      expect(html).toContain("OFFER-0094");
      expect(html).toContain("Festival Tier Bonus");
      expect(html).toContain("OFFER-0098");
      expect(html).toContain("View Details");
      expect(html).toContain("No End Date");
    });

    it("renders table context banner and safety reminder", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain(
        "When an active offer is paused, points stop awarding instantly. Customers keep all previously earned points.",
      );
      expect(html).toContain("View All Active");
    });

    it("renders POS Real-time Sync readiness insights banner", () => {
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Branch Readiness: POS Real-time Sync Active");
      expect(html).toContain("Operational");
      expect(html).toContain(
        "All 4 physical cashiers, handheld captain devices, and digital table QR codes are actively synced",
      );
      expect(html).toContain("Redemption Rate: 10 Pts = ₹1.00");
      expect(html).toContain("Test Rule Simulator");
    });

    it("dynamically resolves store currency via countries.ts for dashboard and simulator", () => {
      (useQuery as any).mockImplementationOnce(() => [
        { _id: "org-us", name: "US Flagship", country: "US" },
      ]);
      const html = renderToStaticMarkup(<LoyaltyDashboardView />);
      expect(html).toContain("Redemption Rate: 10 Pts = $1.00");
    });
  });
});
