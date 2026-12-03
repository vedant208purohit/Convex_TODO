"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  useLoyaltyWizard,
  clearLoyaltyWizardDraftStorage,
} from "./LoyaltyWizardContext";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

interface SampleBill {
  id: string;
  tableName: string;
  totalWithTax: number;
  foodAndDrinkTotal: number;
}

const SAMPLE_BILLS: SampleBill[] = [
  {
    id: "bill-1",
    tableName: "Table #12 (Fine Dining Main Hall)",
    totalWithTax: 2850,
    foodAndDrinkTotal: 2500,
  },
  {
    id: "bill-2",
    tableName: "Table #4 (Terrace Lounge)",
    totalWithTax: 1700,
    foodAndDrinkTotal: 1500,
  },
  {
    id: "bill-3",
    tableName: "Table #8 (VIP Banquet Room)",
    totalWithTax: 4400,
    foodAndDrinkTotal: 3850,
  },
  {
    id: "bill-4",
    tableName: "Table #2 (Express Dine)",
    totalWithTax: 850,
    foodAndDrinkTotal: 750,
  },
];

export function LoyaltyRuleStep4View() {
  const router = useRouter();
  const {
    state: wizardState,
    updateState: updateWizardState,
    saveDraftToBackend,
    getStepUrl,
  } = useLoyaltyWizard();

  const [isSaving, setIsSaving] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);

  // Convex Queries and Mutations
  const organizations = useQuery(api.organizations.list);
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const currencyCode = currencyInfo.code || currencyInfo.currencyCode || "INR";
  const master = useLoyaltyMasterSettings(activeOrg?._id);

  // Tiers from Step 2
  const tiers = useMemo(() => {
    if (wizardState.actionType === "special-days") {
      return wizardState.specialDaysTiers &&
        wizardState.specialDaysTiers.length > 0
        ? wizardState.specialDaysTiers
        : [
            { id: "tier-1", minAmount: 1000, points: 100 },
            { id: "tier-2", minAmount: 2000, points: 200 },
            { id: "tier-3", minAmount: 3000, points: 300 },
          ];
    }
    if (wizardState.amountTiers && wizardState.amountTiers.length > 0) {
      return wizardState.amountTiers;
    }
    return [
      { id: "tier-1", minAmount: 1000, points: 100 },
      { id: "tier-2", minAmount: 2000, points: 200 },
      { id: "tier-3", minAmount: 3000, points: 300 },
    ];
  }, [
    wizardState.amountTiers,
    wizardState.specialDaysTiers,
    wizardState.actionType,
  ]);

  // Minimum Order Spend is synchronized with Step 2 (First Order, Single Rate, or Tier 1)
  const startingMinSpend = useMemo(() => {
    if (wizardState.actionType === "first-order") {
      const foMin = Number(wizardState.firstOrderMinSpend);
      if (!isNaN(foMin) && foMin >= 0) return foMin;
    }
    if (
      wizardState.actionType === "amount" &&
      wizardState.spendingMode === "single"
    ) {
      const singleMin = Number(wizardState.singleRateSpend);
      if (!isNaN(singleMin) && singleMin > 0) return singleMin;
    }
    const firstTierMin = Number(tiers[0]?.minAmount);
    if (!isNaN(firstTierMin) && firstTierMin > 0) return firstTierMin;
    const wizMin = Number(wizardState.minOrderSpend);
    if (!isNaN(wizMin) && wizMin > 0) return wizMin;
    return 1000;
  }, [
    tiers,
    wizardState.actionType,
    wizardState.spendingMode,
    wizardState.firstOrderMinSpend,
    wizardState.singleRateSpend,
    wizardState.minOrderSpend,
  ]);

  // Keep wizardState.minOrderSpend synchronized with Level 1
  useEffect(() => {
    if (wizardState.minOrderSpend !== startingMinSpend) {
      updateWizardState({ minOrderSpend: startingMinSpend });
    }
  }, [startingMinSpend, wizardState.minOrderSpend, updateWizardState]);

  const minOrderSpend = startingMinSpend;

  const requireSuccessfulPayment = wizardState.requireSuccessfulPayment;
  const setRequireSuccessfulPayment = (val: boolean) =>
    updateWizardState({ requireSuccessfulPayment: val });

  const allowDiscountedOrders = wizardState.allowDiscountedOrders;
  const setAllowDiscountedOrders = (val: boolean) =>
    updateWizardState({ allowDiscountedOrders: val });

  const excludeCancelledOrders = wizardState.excludeCancelledOrders;
  const setExcludeCancelledOrders = (val: boolean) =>
    updateWizardState({ excludeCancelledOrders: val });

  const refundDeduction = wizardState.refundDeduction;
  const setRefundDeduction = (val: boolean) =>
    updateWizardState({ refundDeduction: val });

  // Current Simulator Sample Bill Calculation
  const currentSample = SAMPLE_BILLS[sampleIndex];

  const simulationResult = useMemo(() => {
    const billAmount = currentSample.foodAndDrinkTotal;
    const isQualifying = billAmount >= minOrderSpend;

    if (!isQualifying) {
      return {
        qualifies: false,
        levelName: "Below Minimum",
        points: 0,
        monetaryValue: 0,
        minOrderText: `Below ${currencySymbol}${minOrderSpend.toLocaleString()} minimum requirement`,
        tierText: "No tier unlocked (Bill too low)",
        badgeColor: "text-stone-700 bg-stone-100",
      };
    }

    // Find highest matching tier
    const sortedTiers = [...tiers].sort(
      (a, b) => (Number(b.minAmount) || 0) - (Number(a.minAmount) || 0),
    );
    const matched = sortedTiers.find(
      (t) => billAmount >= (Number(t.minAmount) || 0),
    );

    if (matched) {
      const tierIndex = tiers.findIndex((t) => t.id === matched.id);
      const levelNumber = tierIndex >= 0 ? tierIndex + 1 : 1;
      const matchedPts = Number(matched.points) || 0;
      const matchedMin = Number(matched.minAmount) || 0;
      return {
        qualifies: true,
        levelName: `Level ${levelNumber} (${currencySymbol}${matchedMin.toLocaleString()}+)`,
        points: matchedPts,
        monetaryValue:
          Math.round(master.pointsToCurrency(matchedPts) * 100) / 100,
        minOrderText: `Meets ${currencySymbol}${minOrderSpend.toLocaleString()} minimum requirement`,
        tierText: `Qualified for ${currencySymbol}${matchedMin.toLocaleString()}+ tier`,
        badgeColor: "text-emerald-800 bg-emerald-50",
      };
    }

    // Default entry level
    return {
      qualifies: true,
      levelName: "Level 1",
      points: 100,
      monetaryValue: Math.round(master.pointsToCurrency(100) * 100) / 100,
      minOrderText: `Meets ${currencySymbol}${minOrderSpend.toLocaleString()} minimum requirement`,
      tierText: "Qualified for points",
      badgeColor: "text-emerald-800 bg-emerald-50",
    };
  }, [currentSample, minOrderSpend, tiers, currencySymbol]);

  const handleNextSample = () => {
    setSampleIndex((prev) => (prev + 1) % SAMPLE_BILLS.length);
  };

  // Spending Levels Summary Label for Sidebar
  const spendingLevelsSummary = useMemo(() => {
    if (tiers.length === 0) return "No levels configured";
    return tiers
      .map((t) => {
        const minNum = Number(t.minAmount) || 0;
        const k = minNum >= 1000 ? `${minNum / 1000}k` : `${minNum}`;
        return `${currencySymbol}${k}`;
      })
      .join(" / ");
  }, [tiers, currencySymbol]);

  // Customer Segment Display
  const segmentInfo = useMemo(() => {
    switch (wizardState.customerSegment) {
      case "first_time":
        return {
          title: "New Customers",
          badge: "FIRST-TIME DINERS",
          description:
            "Guests ordering for the first time earn welcome bonus points once they reach the minimum bill amount.",
        };
      case "returning":
        return {
          title: "Repeat Diners",
          badge: "LOYAL REGULARS",
          description:
            "Returning guests with 2+ visits earn rewards when their bill meets the qualifying threshold.",
        };
      case "loyalty_members":
        return {
          title: "VIP High Spenders",
          badge: "TOP TIER GUESTS",
          description:
            "Top-tier guests with high cumulative spend receive accelerated rewards.",
        };
      case "selected_custom":
        return {
          title: "Inactive Regulars",
          badge: "WIN-BACK GUESTS",
          description:
            "Re-engage guests who have not visited in the last 30 days.",
        };
      case "all":
      default:
        return {
          title: "Everyone",
          badge: "ALL GUESTS",
          description:
            "All customers (walk-ins, dine-in guests, and regular diners) can earn points once they spend the minimum bill amount. The cashier or guest enters their mobile number at checkout to receive their points.",
        };
    }
  }, [wizardState.customerSegment]);

  // Draft Save Handler
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(4);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        statusText: "Draft Rule Saved (Step 4)",
        configuration: {
          draftRule: {
            ...wizardState,
            currentStep: 4,
          },
        },
      });
      clearLoyaltyWizardDraftStorage();
      router.push("/marketplace/loyalty");
    } catch (err) {
      console.warn("Draft save notice:", err);
      router.push("/marketplace/loyalty");
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = async () => {
    const savedRuleId = await saveDraftToBackend(4);
    router.push(getStepUrl(5, savedRuleId));
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Breadcrumb & Header Section */}
      <div className="flex flex-col gap-1 mb-6 pt-2">
        <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide mb-1 font-sans">
          <Link
            href="/marketplace"
            className="hover:text-[#0c0a09] transition-colors"
          >
            Marketplace
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">
            chevron_right
          </span>
          <Link
            href="/marketplace/loyalty"
            className="hover:text-[#0c0a09] transition-colors"
          >
            Loyalty &amp; Rewards
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">
            chevron_right
          </span>
          <span className="text-[#0c0a09] font-bold">
            Create New Points Offer
          </span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4] text-[10px] font-semibold">
            Step 4 of 6
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1">
          <div>
            <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
              Create New Points Rule
            </h1>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
              Set the simple rules customers must meet to receive points.
            </p>
          </div>
          <div className="hidden md:flex items-center gap-2 bg-[#faf2ee] px-3.5 py-1.5 rounded-lg border border-[#e7e5e4]">
            <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5e5e5e]">
              Step 4 of 6 Active
            </span>
          </div>
        </div>
      </div>

      {/* 6-Step Horizontal Progress Stepper */}
      <div className="w-full bg-white rounded-xl p-3 sm:p-4 shadow-xs border border-[#e7e5e4] mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
          {/* Step 1 (Completed) */}
          <Link
            href={getStepUrl(1)}
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 01
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                Which Customers
              </span>
            </div>
          </Link>

          {/* Step 2 (Completed) */}
          <Link
            href={getStepUrl(2)}
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 02
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                How Customers Earn
              </span>
            </div>
          </Link>

          {/* Step 3 (Completed) */}
          <Link
            href={getStepUrl(3)}
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 03
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                Which Orders Count
              </span>
            </div>
          </Link>

          {/* Step 4 (Active) */}
          <div className="flex items-center gap-2 bg-[#0c0a09] text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-[#0c0a09] flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs">
              4
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Current Step
              </span>
              <span className="block text-xs truncate font-semibold">
                What Customer Does
              </span>
            </div>
          </div>

          {/* Step 5 (Pending) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60">
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              5
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 05
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Dates &amp; Limits
              </span>
            </div>
          </div>

          {/* Step 6 (Pending) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60">
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 06
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Check &amp; Start
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Dual-Column Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CONFIGURATION FORM (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* SECTION 1: Minimum Order Amount & Qualification Tiers */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 01
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Spend Gate &amp; Levels
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  1. Minimum Order Amount
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Customers must spend at least this bill amount to receive
                  points.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#7a716b] text-[9.5px] uppercase font-bold tracking-wider border border-[#e7e5e4]">
                Stepped Spending Levels
              </span>
            </div>

            {/* Spend Gate Display (Synced from Step 2 Level 1) */}
            <div className="bg-[#fdf8f7] p-4 sm:p-5 rounded-xl border border-[#e7e5e4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="max-w-md">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Minimum Order to Start Earning
                  </span>
                  <span className="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60 whitespace-nowrap">
                    Auto-Synced
                  </span>
                </div>
                <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                  Automatically set from your Level 1 spend threshold configured
                  in Step 2. Bills below this amount do not qualify for points.
                </p>
              </div>

              <div className="shrink-0 flex items-center gap-2.5 bg-white px-4 py-2.5 rounded-lg border border-[#e7e5e4] shadow-2xs whitespace-nowrap">
                <span className="text-sm font-bold text-[#0c0a09] whitespace-nowrap">
                  {currencySymbol} {startingMinSpend.toLocaleString()}
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] whitespace-nowrap">
                  {currencyCode} NET
                </span>
                <span className="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] text-[#5e5e5e] border border-[#e7e5e4] whitespace-nowrap">
                  FROM STEP 2
                </span>
              </div>
            </div>

            {/* Spending Levels (Tier Grid) */}
            <div className="flex flex-col gap-2 pt-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                SPENDING LEVELS (CUSTOMERS RECEIVE POINTS FOR THE HIGHEST LEVEL
                REACHED)
              </span>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {tiers.map((tier, idx) => {
                  const levelNum = idx + 1;
                  const isPopular = levelNum === 2;
                  const estValue = master.formatCurrencyAmount(
                    master.pointsToCurrency(Number(tier.points) || 0),
                  );

                  return (
                    <div
                      key={tier.id || `tier-${idx}`}
                      className={`rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors border ${
                        isPopular
                          ? "bg-[#faf2ee]/70 border-[#0c0a09] shadow-xs"
                          : "bg-[#fdf8f7] border-[#e7e5e4] hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] uppercase font-bold tracking-wider ${
                            isPopular ? "text-[#0c0a09]" : "text-[#7a716b]"
                          }`}
                        >
                          Level {levelNum}
                        </span>
                        {isPopular ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#0c0a09] text-white text-[9px] uppercase font-bold tracking-wider">
                            POPULAR
                          </span>
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        )}
                      </div>

                      <div>
                        <p className="text-base sm:text-lg font-bold text-[#0c0a09]">
                          Spend {currencySymbol}
                          {tier.minAmount.toLocaleString()}+
                        </p>
                        <p className="text-xs text-[#5e5e5e] mt-0.5">
                          {levelNum === 1
                            ? "Starting bill amount"
                            : levelNum === 2
                              ? "Mid-tier spending goal"
                              : "High value bill goal"}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#e7e5e4] flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0c0a09]">
                          {tier.points} Points
                        </span>
                        <span className="text-[10px] uppercase font-semibold text-[#7a716b]">
                          {currencySymbol}
                          {estValue} value
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SECTION 2: Interactive Points Calculation Simulator */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 02
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Simulator
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  2. Example Bill Calculation
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  See how points are calculated for a sample restaurant bill.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNextSample}
                className="text-[#0c0a09] hover:bg-stone-200/50 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs"
              >
                <span className="material-symbols-outlined text-[16px] text-[#0c0a09]">
                  tune
                </span>
                <span>Try Another Bill</span>
              </button>
            </div>

            {/* Simulator Result Panel */}
            <div className="bg-[#faf2ee]/60 rounded-xl p-4 sm:p-5 border border-[#e7e5e4] flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e7e5e4]/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] shadow-2xs border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[20px]">
                      point_of_sale
                    </span>
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Sample Bill: {currentSample.tableName}
                    </p>
                    <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                      Total Bill with Tax: {currencySymbol}
                      {currentSample.totalWithTax.toLocaleString()}.00 • Food
                      and Drink Bill: {currencySymbol}
                      {currentSample.foodAndDrinkTotal.toLocaleString()}.00
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider border border-[#e7e5e4] ${simulationResult.badgeColor}`}
                >
                  CALCULATED
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white p-3.5 rounded-lg border border-[#e7e5e4] shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Food &amp; Drink Bill
                  </span>
                  <p className="text-base sm:text-lg font-bold text-[#0c0a09] mt-1">
                    {currencySymbol}
                    {currentSample.foodAndDrinkTotal.toLocaleString()}.00
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    {simulationResult.minOrderText}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-[#e7e5e4] shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Spending Level Reached
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-[#0c0a09] mt-1">
                    {simulationResult.levelName}
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    {simulationResult.tierText}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-[#e7e5e4] shadow-2xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Points Given
                  </span>
                  <p className="text-base sm:text-lg font-bold text-[#0c0a09] mt-1">
                    {simulationResult.points} Points
                  </p>
                  <p className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                    Worth {currencySymbol}
                    {simulationResult.monetaryValue} on next visit
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[#5e5e5e] text-xs bg-white px-3 py-2 rounded-lg border border-[#e7e5e4]">
                <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                  info
                </span>
                <span>
                  Note: Customers receive points for the highest spending level
                  reached on their bill.
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 3: Additional Conditions & POS Guardrails */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 03
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    POS Guardrails
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  3. Restaurant Bill Rules
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Automatic safety rules enforced during billing at the cashier.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                policy
              </span>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              {/* Checkbox 1 */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={requireSuccessfulPayment}
                  onChange={(e) =>
                    setRequireSuccessfulPayment(e.target.checked)
                  }
                  className="mt-1 w-4 h-4 rounded text-[#0c0a09] focus:ring-0 accent-[#0c0a09] cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Orders That Count: Successful paid orders only
                  </span>
                  <span className="text-xs text-[#5e5e5e] mt-0.5">
                    Unpaid or open tabs will not give points until fully
                    settled.
                  </span>
                </div>
              </label>

              {/* Checkbox 2 */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowDiscountedOrders}
                  onChange={(e) => setAllowDiscountedOrders(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-[#0c0a09] focus:ring-0 accent-[#0c0a09] cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Allow Points on Discounted Orders
                  </span>
                  <span className="text-xs text-[#5e5e5e] mt-0.5">
                    Points are given on the final bill after discounts are
                    applied.
                  </span>
                </div>
              </label>

              {/* Checkbox 3 */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={excludeCancelledOrders}
                  onChange={(e) => setExcludeCancelledOrders(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-[#0c0a09] focus:ring-0 accent-[#0c0a09] cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Do Not Give Points on Cancelled Orders
                  </span>
                  <span className="text-xs text-[#5e5e5e] mt-0.5">
                    If an order or food item is cancelled, points are
                    automatically removed.
                  </span>
                </div>
              </label>

              {/* Checkbox 4 */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={refundDeduction}
                  onChange={(e) => setRefundDeduction(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-[#0c0a09] focus:ring-0 accent-[#0c0a09] cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Take Back Points If an Order Is Refunded
                  </span>
                  <span className="text-xs text-[#5e5e5e] mt-0.5">
                    Points are deducted if a bill is refunded later.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* SECTION 4: Customer Eligibility Verification */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 04
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Eligibility
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  4. Which Customers Qualify?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Who can earn points when dining at your restaurant.
                </p>
              </div>
              <Link
                href={getStepUrl(1)}
                className="text-[#7a716b] hover:text-[#0c0a09] text-xs font-semibold flex items-center gap-1 transition-colors px-2.5 py-1 rounded bg-[#faf2ee] border border-[#e7e5e4]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  edit
                </span>
                <span>Change Group</span>
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-[#faf2ee]/60 rounded-xl border border-[#e7e5e4]">
              <div className="w-12 h-12 rounded-xl bg-[#0c0a09] flex items-center justify-center text-white shrink-0 shadow-2xs">
                <span className="material-symbols-outlined text-[24px]">
                  groups
                </span>
              </div>
              <div className="flex flex-col flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Customers Included: {segmentInfo.title}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white text-[#0c0a09] text-[9.5px] uppercase font-bold tracking-wider border border-[#e7e5e4]">
                    {segmentInfo.badge}
                  </span>
                </div>
                <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                  {segmentInfo.description}
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Action Navigation Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Link
              href={getStepUrl(3)}
              onClick={() => {
                saveDraftToBackend(4);
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                arrow_back
              </span>
              <span>Go Back</span>
            </Link>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save for Later"}
              </button>
              <button
                type="button"
                onClick={handleContinue}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold shadow-xs transition-opacity cursor-pointer active:scale-[0.98]"
              >
                <span>Continue to Dates &amp; Limits</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT STICKY LIVE SUMMARY (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4 sticky top-20">
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#0c0a09]">
                  verified
                </span>
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#0c0a09]">
                  Live Summary
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]">
                Draft
              </span>
            </div>

            {/* Rule Identity */}
            <div className="p-3.5 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4] flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Offer Name
              </span>
              <p className="font-serif text-base font-semibold text-[#0c0a09] leading-tight">
                {wizardState.ruleName || "High Value Order Bonus"}
              </p>
              <span className="text-xs text-[#5e5e5e]">
                Setup Progress: Step 4 of 6 (66%)
              </span>
            </div>

            {/* Progress Bar - MATCHING STEP 3 BLACK BAR */}
            <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0c0a09] rounded-full"
                style={{ width: "66%" }}
              />
            </div>

            {/* Conditions Summary List */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                What Customer Needs to Do
              </span>
              <div className="p-3 rounded-xl bg-[#faf2ee]/60 border border-[#e7e5e4] flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#5e5e5e]">Minimum Bill</span>
                  <span className="font-bold text-[#0c0a09]">
                    {currencySymbol}
                    {minOrderSpend.toLocaleString()}.00
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e]">Spending Levels</span>
                  <span className="font-semibold text-[#0c0a09]">
                    {spendingLevelsSummary}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e]">Orders That Count</span>
                  <span className="font-semibold text-emerald-800 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">
                      check_circle
                    </span>
                    <span>
                      {requireSuccessfulPayment
                        ? "Paid Orders Only"
                        : "All Orders"}
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e]">Refunds</span>
                  <span className="font-semibold text-[#0c0a09]">
                    {refundDeduction
                      ? "Points Taken Back on Refund"
                      : "Points Retained"}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Calculation Preview Mini Box */}
            <div className="bg-[#fdf8f7] rounded-xl p-3.5 border border-[#e7e5e4] flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Example Order
                </span>
                <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                  receipt
                </span>
              </div>
              <div className="flex items-baseline justify-between mt-1 text-xs">
                <span className="text-[#5e5e5e]">Bill Total:</span>
                <span className="font-bold text-[#0c0a09]">
                  {currencySymbol}
                  {currentSample.foodAndDrinkTotal.toLocaleString()}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-[#5e5e5e]">Points Given:</span>
                <span className="font-bold text-[#0c0a09]">
                  {simulationResult.points} Points
                </span>
              </div>
            </div>

            {/* Pro Tip Callout */}
            <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[#0c0a09] text-[20px] shrink-0 mt-0.5">
                lightbulb
              </span>
              <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                Points are automatically deducted if a guest cancels or refunds
                their meal, saving your staff from manual accounting.
              </p>
            </div>

            {/* Action Links */}
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                className="text-[#7a716b] hover:text-[#0c0a09] font-medium flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">
                  visibility
                </span>
                <span>View Details</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/marketplace")}
                className="text-rose-600 hover:text-rose-700 font-medium transition-colors cursor-pointer"
              >
                Discard Rule
              </button>
            </div>
          </div>

          {/* Quick Operational Metrics Card */}
          <div className="bg-white rounded-xl p-4 shadow-xs border border-[#e7e5e4] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#faf2ee] flex items-center justify-center text-[#0c0a09] border border-[#e7e5e4]">
                <span className="material-symbols-outlined text-[20px]">
                  storefront
                </span>
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  {orgName}
                </p>
                <p className="text-[11px] text-[#7a716b]">
                  Store Branch Applied
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[9.5px] uppercase font-bold tracking-wider border border-[#e7e5e4]">
              ALL TABLES
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
