import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("convex/react", () => ({
  useConvex: () => ({ query: vi.fn() }),
  useAction: () => vi.fn(),
  useMutation: () => vi.fn(),
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    customers: {
      sendPosLoyaltyClaimOtp: "customers.sendPosLoyaltyClaimOtp",
      verifyPosLoyaltyClaimOtp: "customers.verifyPosLoyaltyClaimOtp",
    },
    loyalty: {
      verifyBurnVoucherCode: "loyalty.verifyBurnVoucherCode",
    },
  },
}));

import {
  CashierRoyalRewardsPanel,
  INITIAL_CASHIER_LOYALTY_SELECTION,
} from "./CashierRoyalRewardsPanel";

const MOCK_DETAILS = {
  isLoyaltyActive: true,
  programName: "Royal Rewards",
  currencyName: "Royal Points",
  member: {
    phone: "9876543210",
    customerName: "Rahul Patel",
    currentBalance: 1000,
    tier: "Gold",
  },
  redemption: {
    isEligible: true,
    reasonIfNotEligible: "",
    pointValuation: 0.1,
    maxDiscountPercent: 15,
    maxRedeemablePoints: 500,
    maxRedeemableDiscountRupees: 50,
    maxRedeemableDiscountPaise: 5000,
  },
  earning: {
    estimatedPointsEarned: 100,
    nextTier: {
      tierLabel: "Tier 2",
      amountNeededRupees: 675,
      pointsReward: 200,
    },
  },
  burnRewards: [
    {
      rewardId: "rew-150",
      title: "₹150 Folio Discount Voucher",
      description: "Applicable across dining bill subtotal",
      rewardCategory: "discount_reward",
      pointsCost: 600,
      pointsNeeded: 0,
      isClaimable: true,
      estimatedDiscountRupees: 150,
      estimatedDiscountPaise: 15000,
      requiresOtp: true,
    },
    {
      rewardId: "rew-coffee",
      title: "Free Artisan Cold Brew",
      description: "Choice of handcrafted beverages",
      rewardCategory: "item_redemption",
      pointsCost: 400,
      pointsNeeded: 0,
      isClaimable: true,
      estimatedDiscountRupees: 160,
      estimatedDiscountPaise: 16000,
      requiresOtp: false,
    },
    {
      rewardId: "rew-scarf",
      title: "Handcrafted Heritage Wool Scarf",
      description: "Premium curated member gift",
      rewardCategory: "item_redemption",
      pointsCost: 1200,
      pointsNeeded: 200,
      isClaimable: false,
      lockReason: "Need 200 more pts",
      estimatedDiscountRupees: 1200,
      estimatedDiscountPaise: 120000,
      requiresOtp: true,
    },
  ],
  claimedVouchers: [
    {
      voucherId: "v-1",
      voucherCode: "RW8421",
      rewardId: "rew-coffee",
      rewardTitle: "Free Artisan Cold Brew",
      rewardCategory: "item_redemption",
      pointsBurned: 400,
      estimatedDiscountRupees: 160,
      estimatedDiscountPaise: 16000,
    },
  ],
};

describe("CashierRoyalRewardsPanel", () => {
  it("renders Tab 1 Instant Bill Offset with upsell prompt, auto benefit, & next tier nudge", () => {
    const html = renderToStaticMarkup(
      <CashierRoyalRewardsPanel
        loyaltyCheckoutDetails={MOCK_DETAILS}
        currencySymbol="₹"
        cartSubtotalPaise={132500}
        customerName="Rahul Patel"
        customerPhone="9876543210"
        selection={INITIAL_CASHIER_LOYALTY_SELECTION}
        onChangeSelection={vi.fn()}
      />,
    );

    expect(html).toContain("Royal Rewards");
    expect(html).toContain("★ Gold");
    expect(html).toContain("1,000");
    expect(html).toContain("100.00 equivalent");
    expect(html).toContain("Cashier Upsell Prompt");
    expect(html).toContain("Tab 1: Instant Bill Offset");
    expect(html).toContain("Tab 2: Redeem Rewards &amp; Vouchers");
    expect(html).toContain("Auto-Calculated Order Benefit");
    expect(html).toContain("Yes, Apply 500 Pts (-₹50.00)");
    expect(html).toContain("Earning: 100 Royal Points");
    expect(html).toContain("Add ₹675.00 more to unlock Tier 2 (200 Royal Points)!");
  });

  it("renders Tab 2 Redeem Rewards & Vouchers with selected card, locked pts gap, pre-claimed pass, & OTP verification", () => {
    const html = renderToStaticMarkup(
      <CashierRoyalRewardsPanel
        loyaltyCheckoutDetails={MOCK_DETAILS}
        currencySymbol="₹"
        cartSubtotalPaise={132500}
        customerName="Rahul Patel"
        customerPhone="9876543210"
        selection={{
          mode: "burn_reward",
          pointsToDeduct: 600,
          discountPaise: 15000,
          burnRewardId: "rew-150",
          burnRewardTitle: "₹150 Folio Discount Voucher",
          burnCategory: "discount_reward",
          requiresOtp: true,
          otpVerified: true,
          otpVerificationId: "otp-verified-1",
        }}
        onChangeSelection={vi.fn()}
      />,
    );

    expect(html).toContain("Available Rewards for 1,000 Points");
    expect(html).toContain("PREST-RW8421");
    expect(html).toContain("₹150 Folio Discount Voucher");
    expect(html).toContain("Selected");
    expect(html).toContain("Remaining: 400 pts");
    expect(html).toContain("Free Artisan Cold Brew");
    expect(html).toContain("Claimable");
    expect(html).toContain("Need 200 more pts");
    expect(html).toContain("OTP Security Verification: ₹150 Folio Discount Voucher Claim");
    expect(html).toContain("Verified");
  });
});
