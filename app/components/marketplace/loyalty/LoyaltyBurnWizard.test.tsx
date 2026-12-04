import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockSearchParamsGet = vi.fn((key: string): string | null => {
  if (key === "step") return "1";
  return null;
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => ({ get: mockSearchParamsGet }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement("a", { href, ...rest }, children),
}));

const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
  useMutation: (...args: unknown[]) => mockUseMutation(...args),
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    organizations: {
      list: "organizations.list",
      generateUploadUrl: "organizations.generateUploadUrl",
    },
    menu: { getOrganizationMenu: "menu.getOrganizationMenu" },
    marketplace: { getInstallations: "marketplace.getInstallations" },
    loyalty: {
      getBurnRewardById: "loyalty.getBurnRewardById",
      saveDraftBurnReward: "loyalty.saveDraftBurnReward",
      activateBurnReward: "loyalty.activateBurnReward",
      resolveBurnAssetUploadUrl: "loyalty.resolveBurnAssetUploadUrl",
      listStoreCustomers: "loyalty.listStoreCustomers",
      getBurnRewardPerformance: "loyalty.getBurnRewardPerformance",
      toggleBurnRewardStatus: "loyalty.toggleBurnRewardStatus",
      duplicateBurnReward: "loyalty.duplicateBurnReward",
    },
  },
}));

import { LoyaltyBurnWizardContainer } from "./LoyaltyBurnWizardContainer";
import { LoyaltyBurnRewardPerformanceView } from "./LoyaltyBurnRewardPerformanceView";
import {
  INITIAL_BURN_WIZARD_STATE,
  buildSaveDraftBurnPayload,
  parseScheduleTimestamp,
} from "./LoyaltyBurnWizardContext";

describe("Loyalty Burn Reward Wizard (Steps 1-6 & Payload Mapping)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsGet.mockImplementation((key: string) =>
      key === "step" ? "1" : null,
    );
    mockUseMutation.mockReturnValue(vi.fn(async () => "rew-draft-1"));
    mockUseQuery.mockImplementation((queryName: string) => {
      if (queryName === "organizations.list") {
        return [{ _id: "org-1", name: "Spice Garden", country: "IN" }];
      }
      if (queryName === "marketplace.getInstallations") {
        return [
          {
            appSlug: "loyalty",
            status: "active",
            config: {
              pointsAmount: 100,
              currencyValue: 25,
              minPointsThreshold: 100,
              rupeeCeiling: 500,
            },
          },
        ];
      }
      if (queryName === "menu.getOrganizationMenu") {
        return [
          {
            category: {
              name: "Signature Coffee",
              items: [
                {
                  item: {
                    _id: "pos-item-coffee",
                    name: "Single Origin Cold Brew",
                    display_price: "220",
                  },
                  item_image_url: "https://cdn.example.com/cold-brew.jpg",
                },
              ],
            },
          },
          {
            category: {
              name: "Wine & Cocktails",
              items: [
                {
                  item: {
                    _id: "pos-item-wine",
                    name: "House Reserve Merlot",
                    display_price: "650",
                  },
                  item_image_url: "https://cdn.example.com/merlot.jpg",
                },
              ],
            },
          },
        ];
      }
      if (queryName === "loyalty.listStoreCustomers") {
        return [
          {
            phoneKey: "9876543210",
            phone: "+91 9876543210",
            name: "Aarav Mehta",
            pointsBalance: 840,
          },
        ];
      }
      return null;
    });
  });

  it("renders Step 1 with Item Redemption (never Free Food or Drink) & live POS menu items", () => {
    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("Create Redemption Reward");
    expect(html).toContain("Step 1 of 6");
    expect(html).toContain("Item Redemption");
    expect(html).toContain("Discount Reward");
    expect(html).not.toContain("Free Food or Drink");
    expect(html).toContain("Specific Menu Item");
    expect(html).toContain("From Category");
    expect(html).toContain("Multi-Choice Bundle");
    expect(html).toContain("Single Origin Cold Brew");
    expect(html).toContain("https://cdn.example.com/cold-brew.jpg");
    expect(html).toContain("Upload Custom Banner");
    expect(html).toContain("Points in Step 3");
    expect(html).not.toContain("Custom Banner Image URL");
    expect(html).toContain("Live Diner Wallet Pass");
  });

  it("renders multi-item photo slideshow and combined dish names on Live Diner Wallet Pass", () => {
    mockSearchParamsGet.mockImplementation((key: string) => {
      if (key === "step") return "1";
      if (key === "rewardId") return "rew-multi-12345";
      return null;
    });
    const baseImpl = mockUseQuery.getMockImplementation();
    mockUseQuery.mockImplementation((queryName: string, args?: unknown) => {
      if (queryName === "loyalty.getBurnRewardById") {
        return {
          _id: "rew-multi-12345",
          title: "Artisan Signature Reward",
          rewardCategory: "item_redemption",
          itemSelectionMode: "specific_item",
          selectedItemIds: ["pos-item-coffee", "pos-item-wine"],
          visualAssetSource: "pos_item_photo",
          pointsCost: 50,
          currentStep: 1,
        };
      }
      return baseImpl ? baseImpl(queryName, args) : null;
    });

    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("2 Eligible Menu Dishes");
    expect(html).toContain("Single Origin Cold Brew (₹220)");
    expect(html).toContain("House Reserve Merlot (₹650)");
    expect(html).toContain("https://cdn.example.com/cold-brew.jpg");
    expect(html).not.toContain("Previous dish photo");
    expect(html).toContain("₹870 Menu Free");
    expect(html).toContain("COVERED VALUE");
    expect(html).toContain("Points in Step 3");
    expect(html).not.toContain("~₹5 value");
  });

  it("renders Discount Reward configuration when hydrated draft is a discount_reward", () => {
    mockSearchParamsGet.mockImplementation((key: string) => {
      if (key === "step") return "1";
      if (key === "rewardId") return "rew-discount-12345";
      return null;
    });
    const baseImpl = mockUseQuery.getMockImplementation();
    mockUseQuery.mockImplementation((queryName: string, args?: unknown) => {
      if (queryName === "loyalty.getBurnRewardById") {
        return {
          _id: "rew-discount-12345",
          title: "20% Off Executive Folio",
          badgeLabel: "VIP PRIVILEGE",
          rewardCategory: "discount_reward",
          discountMode: "percentage",
          discountValue: 20,
          hasMaxCap: true,
          maxDiscountCap: 300,
          minSpendAmount: 1000,
          discountScope: "specific_categories",
          eligibleCategories: ["Signature Coffee"],
          pointsCost: 500,
          currentStep: 1,
        };
      }
      return baseImpl ? baseImpl(queryName, args) : null;
    });

    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("Discount Calculation");
    expect(html).toContain("Percentage (%)");
    expect(html).toContain("Recommended: 15% - 25% for regular tier patrons.");
    expect(html).toContain(
      "Stops excessive discount bleed on large party banquet bills.",
    );
    expect(html).toContain(
      "Condition applies pre-discount and excludes alcohol excise tax and GST charges.",
    );
    expect(html).toContain("Bill Deduction Scope");
    expect(html).toContain("20% Off Dining Bill (Up to ₹300)");
    expect(html).toContain("on bills above ₹1,000");
    expect(html).not.toContain("Campaign Title, Voucher Badge");
    expect(html).toContain("Alcohol State Excise Exclusion");
    expect(html).toContain("VIP PRIVILEGE");
  });

  it("renders Step 2 Reward Identity & Thumbnail Media cleanly (matching Step 2 design)", () => {
    mockSearchParamsGet.mockImplementation((key: string) =>
      key === "step" ? "2" : null,
    );
    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("Step 2 of 6");
    expect(html).toContain("Reward Details &amp; Presentation");
    expect(html).toContain("Reward Identity &amp; Presentation");
    expect(html).toContain("Reward Thumbnail Media");
    expect(html).toContain("Change Photo");
    expect(html).toContain("Configured Next (Step 3)");
    expect(html).toContain("Points in Step 3");
  });

  it("renders Step 3 Points Required, Presets, Food Cost Margin & sums linked items cleanly", () => {
    mockSearchParamsGet.mockImplementation((key: string) => {
      if (key === "step") return "3";
      if (key === "rewardId") return "rew-sum-12345";
      return null;
    });
    const baseImpl = mockUseQuery.getMockImplementation();
    mockUseQuery.mockImplementation((queryName: string, args?: unknown) => {
      if (queryName === "loyalty.getBurnRewardById") {
        return {
          _id: "rew-sum-12345",
          title: "Coffee & Wine Duo",
          rewardCategory: "item_redemption",
          itemSelectionMode: "specific_item",
          selectedItemIds: ["pos-item-coffee", "pos-item-wine"],
          pointsCost: 1000,
          limits: { estimatedItemCost: 174 },
          currentStep: 3,
        };
      }
      return baseImpl ? baseImpl(queryName, args) : null;
    });

    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("Step 3 of 6");
    expect(html).toContain("How Many Points Are Needed?");
    expect(html).toContain("Required Points Threshold");
    expect(html).toContain("ROYAL LOYALTY UNITS");
    expect(html).toContain("Quick Selection Presets");
    expect(html).toContain("Points Cash Value");
    expect(html).toContain("Kitchen Cost &amp; Food Margin");
    expect(html).toContain("₹870");
    expect(html).toContain("Cost: 20%");
    expect(html).toContain("Margin: 80%");
    expect(html).toContain("Value of Points");
  });

  it("renders Steps 4, 5, and 6 matching stich.html 1:1 with Earning chrome", () => {
    for (const [step, expectedTexts] of [
      [
        "4",
        [
          "When Can Customers Get This Reward?",
          "Customer Eligibility",
          "New Customers Only",
          "Returning Guests",
          "Total Reward Quantity",
          "Customer Claim Limit",
          "Once Only",
          "Custom Limit",
          "Campaign Period",
          "Available Days &amp; Dining Windows",
          "Selected Time Window",
          "Availability Matrix",
        ],
      ],
      [
        "5",
        [
          "How Can Customers Use This Reward?",
          "Claim Through Customer QR Menu",
          "Claim Through Cashier POS",
          "2. Where Can Customers Redeem?",
          "3. Reward Claim Validity",
          "Validity Simulation",
          "4. Redemption Verification",
          "Verify Customer Account via Mobile Number",
          "5. Operational Redemption Rules",
          "Live Customer Mobile Preview",
          "Mobile Number OTP Verified",
          "Staff Instruction",
        ],
      ],
      ["6", ["Review &amp; Publish Reward", "Edit Details", "Publish Reward"]],
      [
        "6",
        [
          "Review &amp; Publish Reward",
          "1. Reward Details",
          "Edit Details",
          "2. Points Required &amp; Valuation",
          "3. Availability &amp; Limits",
          "4. Redemption &amp; Verification",
          "System Verification &amp; Launch Readiness",
          "Cashier POS Terminal Receipt View",
          "NET PAYABLE",
          "Projected Campaign Analytics",
          "Publish Reward",
        ],
      ],
    ] as const) {
      mockSearchParamsGet.mockImplementation((key: string) =>
        key === "step" ? step : null,
      );
      const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
      expect(html).toContain(`Step ${step} of 6`);
      for (const expectedText of expectedTexts) {
        expect(html).toContain(expectedText);
      }
      expect(html).toContain("Step 01");
      expect(html).toContain("Step 06");
    }
  });

  it("builds exact saveDraftBurnReward payload cleanly without cross-category leaks", () => {
    const itemPayload = buildSaveDraftBurnPayload(
      {
        ...INITIAL_BURN_WIZARD_STATE,
        title: "Complimentary Iced Latte",
        rewardCategory: "item_redemption",
        itemSelectionMode: "multi_choice_bundle",
        selectedItemIds: ["pos-1", "pos-2"],
        bundlePickCount: 2,
        pointsCost: 300,
        estimatedItemCost: 60,
        claimValidityDays: 15,
        availableDaysScope: "weekdays",
        availableDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
        shiftMode: "time_window",
        shiftStartTime: "04:00 PM",
        shiftEndTime: "07:00 PM",
      },
      { stepNumber: 2 },
    );

    expect(itemPayload.rewardCategory).toBe("item_redemption");
    expect(itemPayload.itemSelectionMode).toBe("multi_choice_bundle");
    expect(itemPayload.bundlePickCount).toBe(2);
    expect(itemPayload.limits.estimatedItemCost).toBe(60);
    expect(itemPayload.limits.claimValidityDays).toBe(15);
    expect(itemPayload.limits.shiftMode).toBe("time_window");
    expect(itemPayload.limits.shiftStartTime).toBe("04:00 PM");
    expect(itemPayload.limits.shiftEndTime).toBe("07:00 PM");
    expect(itemPayload.limits.availableDays).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
    ]);
    expect("discountMode" in itemPayload).toBe(false);
    expect("discountValue" in itemPayload).toBe(false);

    const discountPayload = buildSaveDraftBurnPayload(
      {
        ...INITIAL_BURN_WIZARD_STATE,
        title: "Executive Folio Discount",
        rewardCategory: "discount_reward",
        discountMode: "percentage",
        discountValue: 20,
        hasMaxCap: true,
        maxDiscountCap: 500,
        minSpendAmount: 1500,
        discountScope: "specific_categories",
        eligibleCategories: ["Mains"],
        pointsCost: 750,
        unlimitedClaims: false,
        maxTotalClaims: 100,
        scheduleMode: "scheduled",
        startDate: "2026-12-15",
        hasEndDate: true,
        endDate: "2026-12-31",
      },
      { rewardId: "rew-existing-99999", stepNumber: 5 },
    );

    expect(discountPayload.rewardId).toBe("rew-existing-99999");
    expect(discountPayload.rewardCategory).toBe("discount_reward");
    expect(discountPayload.discountMode).toBe("percentage");
    expect(discountPayload.maxDiscountCap).toBe(500);
    expect(discountPayload.eligibleCategories).toEqual(["Mains"]);
    expect("itemSelectionMode" in discountPayload).toBe(false);
    expect(discountPayload.scheduledStartAt).toBe(
      parseScheduleTimestamp(
        "2026-12-15",
        INITIAL_BURN_WIZARD_STATE.startTime,
        false,
      ),
    );
    expect(discountPayload.scheduledEndAt).toBe(
      parseScheduleTimestamp(
        "2026-12-31",
        INITIAL_BURN_WIZARD_STATE.endTime,
        true,
      ),
    );
  });

  it("renders per-reward Burning Analytics page cleanly with metrics, channel mix, & redemption ledger", () => {
    const baseImpl = mockUseQuery.getMockImplementation();
    mockUseQuery.mockImplementation((queryName: string, args?: unknown) => {
      if (queryName === "loyalty.getBurnRewardPerformance") {
        return {
          reward: {
            _id: "rew-perf-99999",
            title: "Artisan Cold Brew",
            badgeLabel: "VIP PASS",
            rewardCategory: "item_redemption",
            itemSelectionMode: "specific_item",
            pointsCost: 300,
            status: "active",
            unlimitedClaims: false,
            maxTotalClaims: 500,
            resetCadence: "never",
            audienceSegment: "all",
            limits: {
              perCustomerLimit: 2,
              claimValidityDays: 7,
              shiftMode: "time_window",
              shiftStartTime: "04:00 PM",
              shiftEndTime: "07:00 PM",
              excludeAlcohol: true,
            },
          },
          pointRatio: 0.1,
          metrics: {
            totalClaims: 42,
            allTimeClaims: 42,
            uniqueCustomers: 28,
            totalPointsBurned: 12600,
            totalReliefCurrencyValue: 9240,
            totalLinkedOrderSales: 37800,
            avgOrderTotal: 900,
            avgDailyClaims: 1.4,
          },
          channelBreakdown: [
            {
              key: "qr",
              label: "Table QR Self-Order",
              claims: 30,
              pointsBurned: 9000,
              percentage: 71.4,
            },
            {
              key: "cashier",
              label: "Cashier POS",
              claims: 12,
              pointsBurned: 3600,
              percentage: 28.6,
            },
          ],
          dailySeries: [
            { date: "2026-12-01", claims: 42, pointsBurned: 12600 },
          ],
          redemptions: [
            {
              id: "led-1",
              rewardTitle: "Artisan Cold Brew",
              categoryLabel: "Item Redemption",
              pointsBurned: 300,
              currencyValue: 220,
              customerLabel: "Aarav Mehta (Gold)",
              customerPhone: "9811112222",
              sourceLabel: "Table #4 • #ORD-102",
              channelKey: "qr",
              orderNumber: "ORD-102",
              orderTotal: 950,
              createdAt: Date.now() - 120_000,
            },
          ],
        };
      }
      return baseImpl ? baseImpl(queryName, args) : null;
    });

    const html = renderToStaticMarkup(
      <LoyaltyBurnRewardPerformanceView rewardId="rew-perf-99999" />,
    );
    expect(html).toContain("Artisan Cold Brew");
    expect(html).toContain("Total Claims");
    expect(html).toContain("Unique Customers");
    expect(html).toContain("Points Burned");
    expect(html).toContain("Bill Relief Given");
    expect(html).toContain("Avg Linked Order Bill");
    expect(html).toContain("Daily Redemption Velocity");
    expect(html).toContain("Customer Redemption Activity");
    expect(html).toContain("Supply Cap Utilization");
    expect(html).toContain("Channel Redemption Mix");
    expect(html).toContain("Aarav Mehta (Gold)");
  });
});
