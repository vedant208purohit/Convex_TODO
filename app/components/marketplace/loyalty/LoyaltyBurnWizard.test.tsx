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
    organizations: { list: "organizations.list" },
    menu: { getOrganizationMenu: "menu.getOrganizationMenu" },
    marketplace: { getInstallations: "marketplace.getInstallations" },
    loyalty: {
      getBurnRewardById: "loyalty.getBurnRewardById",
      saveDraftBurnReward: "loyalty.saveDraftBurnReward",
      activateBurnReward: "loyalty.activateBurnReward",
      listStoreCustomers: "loyalty.listStoreCustomers",
    },
  },
}));

import { LoyaltyBurnWizardContainer } from "./LoyaltyBurnWizardContainer";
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
    expect(html).toContain("Live Diner Wallet Pass");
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
    expect(html).toContain("Bill Deduction Scope");
    expect(html).toContain("Alcohol State Excise Exclusion");
    expect(html).toContain("VIP PRIVILEGE");
  });

  it("renders Step 2 Points Valuation & Master Economy calibration", () => {
    mockSearchParamsGet.mockImplementation((key: string) =>
      key === "step" ? "2" : null,
    );
    const html = renderToStaticMarkup(<LoyaltyBurnWizardContainer />);
    expect(html).toContain("Step 2 of 6");
    expect(html).toContain("Reward Identity &amp; Presentation");
    expect(html).toContain("Reward Thumbnail Media");
    expect(html).toContain("Change Photo");
    expect(html).toContain("Points Valuation &amp; Economic Calibration");
    expect(html).toContain("Points Required to Redeem");
    expect(html).toContain("Points Cash Value");
    expect(html).toContain("Estimated Kitchen Cost");
    expect(html).toContain("Value of Points");
    expect(html).toContain("10 Points =");
  });

  it("renders Steps 3, 4, 5, and 6 matching Earning Rule Setup chrome", () => {
    for (const [step, expectedTexts] of [
      [
        "3",
        [
          "Tier Access &amp; Guest Eligibility",
          "New Customers Only",
          "Returning Guests",
        ],
      ],
      [
        "4",
        [
          "Limits, Stock Caps &amp; Checkout Rules",
          "Where Guests Can Claim",
          "Voucher Claim Validity Window",
          "Staff Verification Modes",
        ],
      ],
      [
        "5",
        [
          "Validity &amp; Redemption Schedule",
          "Available Days &amp; Service Recurrence",
        ],
      ],
      ["6", ["Review &amp; Publish Burning Reward", "Edit", "Publish Reward"]],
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
      },
      { stepNumber: 2 },
    );

    expect(itemPayload.rewardCategory).toBe("item_redemption");
    expect(itemPayload.itemSelectionMode).toBe("multi_choice_bundle");
    expect(itemPayload.bundlePickCount).toBe(2);
    expect(itemPayload.limits.estimatedItemCost).toBe(60);
    expect(itemPayload.limits.claimValidityDays).toBe(15);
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
      parseScheduleTimestamp("2026-12-15", INITIAL_BURN_WIZARD_STATE.startTime, false),
    );
    expect(discountPayload.scheduledEndAt).toBe(
      parseScheduleTimestamp("2026-12-31", INITIAL_BURN_WIZARD_STATE.endTime, true),
    );
  });
});
