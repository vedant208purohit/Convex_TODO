"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  resolveOrganizationCurrency,
  getTimezoneForCountry,
  getCountryMaster,
  COUNTRIES_MASTER,
} from "@/lib/constants/countries";
import {
  useLoyaltyWizard,
  clearLoyaltyWizardDraftStorage,
  type SpendingTier,
} from "./LoyaltyWizardContext";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";
import { TimePickerInput, calculateDuration } from "./TimePickerInput";
import { DatePickerInput, formatIsoToCountryDate } from "./DatePickerInput";

export type EarningActionType = "amount" | "first-order" | "special-days";
export type SpendingMode = "multiple" | "single";
export type ScheduleFrequency = "weekly" | "dates" | "range";
export type TimeScope = "all" | "custom";
export type BonusModel = "double" | "fixed" | "total";
export type { SpendingTier };

const DEFAULT_AMOUNT_TIERS: SpendingTier[] = [
  { id: "tier-1", minAmount: 1000, points: 100 },
  { id: "tier-2", minAmount: 2000, points: 200 },
  { id: "tier-3", minAmount: 3000, points: 300 },
];

const DEFAULT_SPECIAL_DAYS_TIERS: SpendingTier[] = [
  { id: "tier-1", minAmount: 1000, points: 100, multiplierLabel: "2x" },
  { id: "tier-2", minAmount: 2000, points: 200, multiplierLabel: "2.5x" },
  { id: "tier-3", minAmount: 3000, points: 300, multiplierLabel: "3x" },
];

const ALL_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function LoyaltyRuleStep2View() {
  const router = useRouter();

  // Unified Wizard State
  const {
    state: wizardState,
    updateState: updateWizardState,
    saveDraftToBackend,
    getStepUrl,
  } = useLoyaltyWizard();

  const actionType = wizardState.actionType;
  const setActionType = (val: EarningActionType) =>
    updateWizardState({ actionType: val });

  const spendingMode = wizardState.spendingMode;
  const setSpendingMode = (val: SpendingMode) =>
    updateWizardState({ spendingMode: val });

  const amountTiers = wizardState.amountTiers;
  const setAmountTiers = (
    val: SpendingTier[] | ((prev: SpendingTier[]) => SpendingTier[]),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.amountTiers) : val;
    updateWizardState({ amountTiers: nextVal });
  };

  const singleRateSpend = wizardState.singleRateSpend;
  const setSingleRateSpend = (val: number | "" | ((prev: number | "") => number | "")) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.singleRateSpend) : val;
    updateWizardState({ singleRateSpend: nextVal });
  };

  const singleRatePoints = wizardState.singleRatePoints;
  const setSingleRatePoints = (val: number | "" | ((prev: number | "") => number | "")) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.singleRatePoints) : val;
    updateWizardState({ singleRatePoints: nextVal });
  };

  const firstOrderBonusPoints = wizardState.firstOrderBonusPoints;
  const setFirstOrderBonusPoints = (
    val: number | "" | ((prev: number | "") => number | ""),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.firstOrderBonusPoints) : val;
    updateWizardState({ firstOrderBonusPoints: nextVal });
  };

  const firstOrderMinSpend = wizardState.firstOrderMinSpend;
  const setFirstOrderMinSpend = (val: number | "" | ((prev: number | "") => number | "")) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.firstOrderMinSpend) : val;
    updateWizardState({ firstOrderMinSpend: nextVal });
  };

  const scheduleFreq = wizardState.scheduleFreq;
  const setScheduleFreq = (val: ScheduleFrequency) =>
    updateWizardState({ scheduleFreq: val });

  const selectedDays = wizardState.selectedDays;
  const setSelectedDays = (val: string[] | ((prev: string[]) => string[])) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.selectedDays) : val;
    updateWizardState({ selectedDays: nextVal });
  };

  const specificDates = wizardState.specificDates || [];
  const setSpecificDates = (val: string[]) =>
    updateWizardState({ specificDates: val });

  const dateRangeStart = wizardState.dateRangeStart || "";
  const dateRangeEnd = wizardState.dateRangeEnd || "";
  const setDateRange = ({
    startDate,
    endDate,
  }: {
    startDate: string;
    endDate: string;
  }) => updateWizardState({ dateRangeStart: startDate, dateRangeEnd: endDate });

  const timeScope = wizardState.timeScope;
  const setTimeScope = (val: TimeScope) =>
    updateWizardState({ timeScope: val });

  const startTime = wizardState.startTime;
  const setStartTime = (val: string) => updateWizardState({ startTime: val });

  const endTime = wizardState.endTime;
  const setEndTime = (val: string) => updateWizardState({ endTime: val });

  const bonusModel = wizardState.bonusModel;
  const setBonusModel = (val: BonusModel) =>
    updateWizardState({ bonusModel: val });

  const bonusFixedPoints = wizardState.bonusFixedPoints;
  const setBonusFixedPoints = (val: number | "" | ((prev: number | "") => number | "")) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.bonusFixedPoints) : val;
    updateWizardState({ bonusFixedPoints: nextVal });
  };

  const specialDaysTiers = wizardState.specialDaysTiers;
  const setSpecialDaysTiers = (
    val: SpendingTier[] | ((prev: SpendingTier[]) => SpendingTier[]),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.specialDaysTiers) : val;
    updateWizardState({ specialDaysTiers: nextVal });
  };

  const [isSaving, setIsSaving] = useState(false);

  // Store & Organization resolution
  const organizations = useQuery(api.organizations.list);
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency & regional timezone configuration from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const master = useLoyaltyMasterSettings(activeOrg?._id);
  const countryCode = currencyInfo.countryCode || "IN";
  const countryMaster = useMemo(
    () =>
      getCountryMaster(countryCode) ||
      COUNTRIES_MASTER[countryCode] ||
      COUNTRIES_MASTER["IN"],
    [countryCode],
  );
  const orgTimezone = useMemo(
    () => activeOrg?.organizationTimeZone || getTimezoneForCountry(countryCode),
    [activeOrg, countryCode],
  );
  const timezoneOption = useMemo(
    () => countryMaster?.timezones?.find((tz) => tz.value === orgTimezone),
    [countryMaster, orgTimezone],
  );
  const timezoneLabel =
    timezoneOption?.label || `${orgTimezone} (${countryMaster.name})`;

  // Dynamic active duration calculation between Start and End time
  const activeDuration = useMemo(
    () => calculateDuration(startTime, endTime),
    [startTime, endTime],
  );

  // Weekday toggles
  const handleToggleDay = (day: string) => {
    if (selectedDays.includes(day)) {
      if (selectedDays.length <= 1) return; // Keep at least one
      setSelectedDays(selectedDays.filter((d) => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  const handleSelectAllDays = () => setSelectedDays([...ALL_WEEKDAYS]);
  const handleClearAllDays = () => setSelectedDays(["Wed"]);

  // Tier table mutations (Amount variant)
  const handleAddAmountTier = () => {
    const nextIdx = amountTiers.length + 1;
    const last = amountTiers[amountTiers.length - 1];
    const lastMin = typeof last?.minAmount === "number" ? last.minAmount : (Number(last?.minAmount) || 0);
    const lastPts = typeof last?.points === "number" ? last.points : (Number(last?.points) || 0);
    const nextMin = last ? lastMin + 1000 : nextIdx * 1000;
    const nextPts = last ? lastPts + 100 : nextIdx * 100;
    setAmountTiers([
      ...amountTiers,
      { id: `tier-${Date.now()}`, minAmount: nextMin, points: nextPts },
    ]);
  };

  const handleRemoveAmountTier = (id: string) => {
    if (amountTiers.length <= 1) return;
    setAmountTiers(amountTiers.filter((t) => t.id !== id));
  };

  const handleUpdateAmountTier = (
    id: string,
    field: "minAmount" | "points",
    value: number | "",
  ) => {
    setAmountTiers(
      amountTiers.map((t) =>
        t.id === id ? { ...t, [field]: value } : t,
      ),
    );
  };

  // Tier table mutations (Special Days variant)
  const handleAddSpecialDaysTier = () => {
    const nextIdx = specialDaysTiers.length + 1;
    const last = specialDaysTiers[specialDaysTiers.length - 1];
    const lastMin = typeof last?.minAmount === "number" ? last.minAmount : (Number(last?.minAmount) || 0);
    const lastPts = typeof last?.points === "number" ? last.points : (Number(last?.points) || 0);
    const nextMin = last ? lastMin + 1000 : nextIdx * 1000;
    const nextPts = last ? lastPts + 100 : nextIdx * 100;
    const multiplier = `${(1.5 + nextIdx * 0.5).toFixed(1)}x`;
    setSpecialDaysTiers([
      ...specialDaysTiers,
      {
        id: `tier-${Date.now()}`,
        minAmount: nextMin,
        points: nextPts,
        multiplierLabel: multiplier,
      },
    ]);
  };

  const handleRemoveSpecialDaysTier = (id: string) => {
    if (specialDaysTiers.length <= 1) return;
    setSpecialDaysTiers(specialDaysTiers.filter((t) => t.id !== id));
  };

  const handleUpdateSpecialDaysTier = (
    id: string,
    field: "minAmount" | "points",
    value: number | "",
  ) => {
    setSpecialDaysTiers(
      specialDaysTiers.map((t) =>
        t.id === id ? { ...t, [field]: value } : t,
      ),
    );
  };

  // Save Draft
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(2);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        statusText: "Draft Rule Saved (Step 2)",
        configuration: {
          draftRule: {
            step: 2,
            actionType,
            spendingMode,
            amountTiers,
            singleRate: { spend: singleRateSpend, points: singleRatePoints },
            firstOrderBonus: {
              points: firstOrderBonusPoints,
              minSpend: firstOrderMinSpend,
            },
            specialDays: {
              scheduleFreq,
              selectedDays,
              specificDates,
              dateRangeStart,
              dateRangeEnd,
              timeScope,
              startTime,
              endTime,
              timezone: orgTimezone,
              bonusModel,
              bonusFixedPoints,
              tiers: specialDaysTiers,
            },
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
    const savedRuleId = await saveDraftToBackend(2);
    router.push(getStepUrl(3, savedRuleId));
  };

  // Selected days human text for live summary
  const selectedDaysSummaryText = useMemo(() => {
    if (scheduleFreq === "weekly") {
      if (selectedDays.length === 7) return "Every Day of the Week";
      if (selectedDays.length === 0) return "No Days Selected";
      const fullNames: Record<string, string> = {
        Mon: "Mondays",
        Tue: "Tuesdays",
        Wed: "Wednesdays",
        Thu: "Thursdays",
        Fri: "Fridays",
        Sat: "Saturdays",
        Sun: "Sundays",
      };
      const formatted = selectedDays.map((d) => fullNames[d] || d);
      if (formatted.length === 1) return formatted[0];
      if (formatted.length === 2) return `${formatted[0]} & ${formatted[1]}`;
      return `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
    }
    if (scheduleFreq === "dates") {
      if (specificDates.length === 0) return "No Dates Selected";
      if (specificDates.length === 1) {
        return `1 Date: ${formatIsoToCountryDate(specificDates[0], countryCode)}`;
      }
      return `${specificDates.length} Specific Dates`;
    }
    if (dateRangeStart && dateRangeEnd) {
      return `${formatIsoToCountryDate(dateRangeStart, countryCode)} to ${formatIsoToCountryDate(dateRangeEnd, countryCode)}`;
    }
    return "Seasonal Date Range";
  }, [
    scheduleFreq,
    selectedDays,
    specificDates,
    dateRangeStart,
    dateRangeEnd,
    countryCode,
  ]);

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Top Breadcrumb & Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pt-2">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide mb-1 font-sans">
            <Link
              href="/marketplace"
              className="hover:text-[#0c0a09] transition-colors"
            >
              Marketplace
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">chevron_right</span>
            <Link
              href="/marketplace/loyalty"
              className="hover:text-[#0c0a09] transition-colors"
            >
              Loyalty &amp; Rewards
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">chevron_right</span>
            <span className="text-[#0c0a09] font-bold">
              Create New Points Offer
            </span>
            <span className="ml-1 px-2 py-0.5 rounded-full bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4] text-[10px] font-semibold">
              Step 2 of 6
            </span>
          </div>
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            Create New Points Rule
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
            Choose how customers earn points on their orders.
          </p>
        </div>

        <div className="hidden md:flex items-center gap-2 bg-[#faf2ee] px-3.5 py-1.5 rounded-lg border border-[#e7e5e4]">
          <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5e5e5e]">
            Step 2 of 6 Active
          </span>
        </div>
      </div>

      {/* Horizontal 6-Step Wizard Indicator */}
      <div className="w-full bg-white rounded-xl shadow-xs border border-[#e7e5e4] p-3 sm:p-4 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-3 items-center">
          {/* Step 1 (Completed) */}
          <Link
            href={getStepUrl(1)}
            onClick={() => {
              saveDraftToBackend(2);
            }}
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
                Customer Base
              </span>
            </div>
          </Link>

          {/* Step 2 (Active) */}
          <div className="flex items-center gap-2 bg-[#0c0a09] text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-[#0c0a09] flex items-center justify-center text-xs font-bold shrink-0">
              2
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Step 02
              </span>
              <span className="block text-xs truncate font-semibold">
                How Customers Earn
              </span>
            </div>
          </div>

          {/* Step 3 (Pending) */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(3))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60 hover:bg-[#faf2ee] transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              3
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 03
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Which Orders Count
              </span>
            </div>
          </button>

          {/* Step 4 (Pending) */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(4))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60 hover:bg-[#faf2ee] transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              4
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 04
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Conditions
              </span>
            </div>
          </button>

          {/* Step 5 (Pending) */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(5))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60 hover:bg-[#faf2ee] transition-colors cursor-pointer text-left"
          >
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
          </button>

          {/* Step 6 (Pending) */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(6))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60 hover:bg-[#faf2ee] transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 06
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Review &amp; Publish
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Form Side (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Action Selector Block */}
          <div className="bg-white p-5 sm:p-6 rounded-xl shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                Select Earning Action
              </h2>
              <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                Select one primary earning action. One rule has one primary
                earning action.
              </p>
            </div>

            {/* Action Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-1 items-stretch">
              {/* Option 1: Based on Order Amount */}
              <div
                onClick={() => setActionType("amount")}
                className={`relative p-4 sm:p-4.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between overflow-hidden ${
                  actionType === "amount"
                    ? "bg-white border-2 border-[#0c0a09] shadow-md"
                    : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4] shadow-xs"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        actionType === "amount"
                          ? "bg-[#0c0a09] text-white"
                          : "bg-white text-[#0c0a09] border border-[#e7e5e4]"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        payments
                      </span>
                    </div>
                    {actionType === "amount" && (
                      <div className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[14px] font-bold">
                          check
                        </span>
                      </div>
                    )}
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09] mb-1">
                    Based on Order Amount
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#5e5e5e] leading-relaxed line-clamp-2">
                    Give points according to how much customers spend with
                    tiered thresholds.
                  </p>
                </div>
                <div className="mt-4 pt-0.5">
                  <div
                    className={`py-1.5 px-2 rounded-lg text-center transition-colors ${
                      actionType === "amount"
                        ? "bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]"
                        : "bg-[#f5f5f4] text-[#7a716b]"
                    }`}
                  >
                    <span className="text-[9px] sm:text-[9.5px] uppercase tracking-wide font-bold block text-center">
                      Recommended for Fine Dining
                    </span>
                  </div>
                </div>
              </div>

              {/* Option 2: First Order Bonus */}
              <div
                onClick={() => setActionType("first-order")}
                className={`relative p-4 sm:p-4.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between overflow-hidden ${
                  actionType === "first-order"
                    ? "bg-white border-2 border-[#0c0a09] shadow-md"
                    : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4] shadow-xs"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        actionType === "first-order"
                          ? "bg-[#0c0a09] text-white"
                          : "bg-white text-[#0c0a09] border border-[#e7e5e4]"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        celebration
                      </span>
                    </div>
                    {actionType === "first-order" && (
                      <div className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[14px] font-bold">
                          check
                        </span>
                      </div>
                    )}
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09] mb-1">
                    First Order Bonus
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#5e5e5e] leading-relaxed line-clamp-2">
                    Give additional points when a customer places their first
                    qualifying fine dining order.
                  </p>
                </div>
                <div className="mt-4 pt-0.5">
                  <div
                    className={`py-1.5 px-2 rounded-lg text-center transition-colors ${
                      actionType === "first-order"
                        ? "bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]"
                        : "bg-[#f5f5f4] text-[#7a716b]"
                    }`}
                  >
                    <span className="text-[9px] sm:text-[9.5px] uppercase tracking-wide font-bold block text-center">
                      Acquisition Booster
                    </span>
                  </div>
                </div>
              </div>

              {/* Option 3: Extra on Selected Days */}
              <div
                onClick={() => setActionType("special-days")}
                className={`relative p-4 sm:p-4.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between overflow-hidden ${
                  actionType === "special-days"
                    ? "bg-white border-2 border-[#0c0a09] shadow-md"
                    : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4] shadow-xs"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        actionType === "special-days"
                          ? "bg-[#0c0a09] text-white"
                          : "bg-white text-[#0c0a09] border border-[#e7e5e4]"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        calendar_month
                      </span>
                    </div>
                    {actionType === "special-days" && (
                      <div className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[14px] font-bold">
                          check
                        </span>
                      </div>
                    )}
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09] mb-1">
                    Extra Points on Selected Days
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#5e5e5e] leading-relaxed line-clamp-2">
                    Give extra points when customers order on slow service days
                    (e.g. Double points on Wednesdays).
                  </p>
                </div>
                <div className="mt-4 pt-0.5">
                  <div
                    className={`py-1.5 px-2 rounded-lg text-center transition-colors ${
                      actionType === "special-days"
                        ? "bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]"
                        : "bg-[#f5f5f4] text-[#7a716b]"
                    }`}
                  >
                    <span className="text-[9px] sm:text-[9.5px] uppercase tracking-wide font-bold block text-center">
                      Midweek Driver
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* ACTION VARIANT 1: Based on Order Amount                                  */}
          {/* ========================================================================= */}
          {actionType === "amount" && (
            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                    Configurable Spending Levels
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                    {spendingMode === "single"
                      ? "Customers earn points proportionally for each qualifying spend unit."
                      : "The highest matching spending level applies, not the sum of all levels."}
                  </p>
                </div>

                {/* Mode Toggle */}
                <div className="inline-flex p-1 bg-[#faf2ee] rounded-lg self-start border border-[#e7e5e4] shrink-0">
                  <button
                    type="button"
                    onClick={() => setSpendingMode("multiple")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      spendingMode === "multiple"
                        ? "bg-[#0c0a09] text-white shadow-xs"
                        : "text-[#5e5e5e] hover:text-[#0c0a09]"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        spendingMode === "multiple"
                          ? "bg-emerald-400"
                          : "bg-stone-400"
                      }`}
                    />
                    Multiple Levels
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpendingMode("single")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      spendingMode === "single"
                        ? "bg-[#0c0a09] text-white shadow-xs"
                        : "text-[#5e5e5e] hover:text-[#0c0a09]"
                    }`}
                  >
                    Fixed Single Rate
                  </button>
                </div>
              </div>

              {/* Multiple Levels Table */}
              {spendingMode === "multiple" ? (
                <>
                  <div className="w-full overflow-x-auto border border-[#e7e5e4] rounded-xl">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#fdf8f7] border-b border-[#e7e5e4] text-[#7a716b] text-[11px] font-semibold uppercase tracking-wider">
                          <th className="py-2.5 px-4">Tier #</th>
                          <th className="py-2.5 px-4">
                            Minimum Order Amount ({currencySymbol})
                          </th>
                          <th className="py-2.5 px-4">Points Awarded</th>
                          <th className="py-2.5 px-4">
                            Equivalent Value ({master.formatRatioLabel(currencySymbol, { unit: "pts", decimals: 0 })})
                          </th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e7e5e4]">
                        {amountTiers.map((tier, idx) => {
                          const discountVal = master.pointsToCurrency(Number(tier.points) || 0).toFixed(2);
                          return (
                            <tr
                              key={tier.id}
                              className="transition-colors hover:bg-[#fdf8f7]"
                            >
                              <td className="py-3 px-4 font-semibold text-[#0c0a09] whitespace-nowrap">
                                <span>Tier {idx + 1}</span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="relative flex items-center min-w-[125px] w-32">
                                  <span className="absolute left-2.5 text-xs text-[#5e5e5e] font-semibold">
                                    {currencySymbol}
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={tier.minAmount}
                                    onChange={(e) =>
                                      handleUpdateAmountTier(
                                        tier.id,
                                        "minAmount",
                                        e.target.value === "" ? "" : Number(e.target.value),
                                      )
                                    }
                                    onBlur={() => {
                                      if (tier.minAmount === "" || isNaN(Number(tier.minAmount))) {
                                        handleUpdateAmountTier(tier.id, "minAmount", 0);
                                      }
                                    }}
                                    className="w-full pl-6 pr-2.5 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="relative flex items-center min-w-[125px] w-32">
                                  <input
                                    type="number"
                                    min={0}
                                    value={tier.points}
                                    onChange={(e) =>
                                      handleUpdateAmountTier(
                                        tier.id,
                                        "points",
                                        e.target.value === "" ? "" : Number(e.target.value),
                                      )
                                    }
                                    onBlur={() => {
                                      if (tier.points === "" || isNaN(Number(tier.points))) {
                                        handleUpdateAmountTier(tier.id, "points", 0);
                                      }
                                    }}
                                    className="w-full pl-2.5 pr-10 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                  <span className="absolute right-2.5 text-[10px] font-bold text-[#7a716b] uppercase">
                                    PTS
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-[#5e5e5e] text-xs">
                                <span className="px-1.5 py-0.5 rounded bg-white text-[#0c0a09] font-bold border border-[#e7e5e4]">
                                  {currencySymbol}
                                  {discountVal}
                                </span>{" "}
                                discount value
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  disabled={amountTiers.length <= 1}
                                  onClick={() =>
                                    handleRemoveAmountTier(tier.id)
                                  }
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#7a716b] hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-30 cursor-pointer"
                                  title="Delete Tier"
                                >
                                  <span className="material-symbols-outlined text-[18px]">
                                    delete
                                  </span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={handleAddAmountTier}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-semibold hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        add
                      </span>
                      <span>Add Another Spending Level</span>
                    </button>
                  </div>
                </>
              ) : (
                /* Fixed Single Rate Mode */
                <div className="p-4 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4] flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <span className="text-xs sm:text-sm text-[#0c0a09] font-medium whitespace-nowrap shrink-0">
                    For every
                  </span>
                  <div className="relative flex items-center min-w-[110px] w-28 shrink-0">
                    <span className="absolute left-2.5 text-xs text-[#5e5e5e] font-semibold">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={singleRateSpend}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSingleRateSpend(v === "" ? "" : Number(v));
                      }}
                      onBlur={() => {
                        if (singleRateSpend === "" || isNaN(Number(singleRateSpend)) || Number(singleRateSpend) < 1) {
                          setSingleRateSpend(1);
                        }
                      }}
                      className="w-full pl-6 pr-2.5 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  <span className="text-xs sm:text-sm text-[#0c0a09] font-medium whitespace-nowrap shrink-0">
                    spent, award
                  </span>
                  <div className="relative flex items-center min-w-[110px] w-28 shrink-0">
                    <input
                      type="number"
                      min={1}
                      value={singleRatePoints}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSingleRatePoints(v === "" ? "" : Number(v));
                      }}
                      onBlur={() => {
                        if (singleRatePoints === "" || isNaN(Number(singleRatePoints)) || Number(singleRatePoints) < 1) {
                          setSingleRatePoints(1);
                        }
                      }}
                      className="w-full pl-2.5 pr-9 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="absolute right-2.5 text-[10px] font-bold text-[#7a716b] uppercase">
                      PTS
                    </span>
                  </div>
                  <span className="text-xs text-[#5e5e5e] whitespace-nowrap shrink-0 sm:ml-auto">
                    (e.g., {currencySymbol}1,000 order ={" "}
                    {singleRateSpend && Number(singleRateSpend) > 0 && 1000 >= Number(singleRateSpend)
                      ? Math.floor(1000 / Number(singleRateSpend)) * (Number(singleRatePoints) || 0)
                      : 0}{" "}
                    pts)
                  </span>
                </div>
              )}

              {/* Simulation Banner */}
              <div className="bg-[#faf2ee] p-4 rounded-xl flex items-start gap-3 border border-[#e7e5e4]/70 mt-1">
                <div className="w-7 h-7 rounded-full bg-stone-200 text-stone-900 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-[18px]">
                    lightbulb
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#0c0a09] mb-0.5">
                    Real-time Rule Simulation
                  </p>
                  <p className="text-xs text-[#5e5e5e] leading-relaxed">
                    {(() => {
                      const sampleBill = 2450;
                      const matchedTier =
                        spendingMode === "multiple"
                          ? [...amountTiers]
                              .filter((t) => sampleBill >= (Number(t.minAmount) || 0))
                              .sort(
                                (a, b) =>
                                  (Number(b.minAmount) || 0) -
                                  (Number(a.minAmount) || 0),
                              )[0]
                          : null;
                      const matchedIdx = matchedTier
                        ? amountTiers.findIndex((t) => t.id === matchedTier.id) + 1
                        : 0;
                      const spendUnit = Number(singleRateSpend) || 100;
                      const unitPts = Number(singleRatePoints) || 0;
                      const pts =
                        spendingMode === "multiple"
                          ? matchedTier
                            ? Number(matchedTier.points) || 0
                            : 0
                          : sampleBill >= spendUnit
                            ? Math.floor(sampleBill / spendUnit) * unitPts
                            : 0;
                      const val = master.pointsToCurrency(pts).toFixed(2);
                      return (
                        <>
                          A patron with a bill of{" "}
                          <strong className="text-[#0c0a09]">
                            {currencySymbol}2,450
                          </strong>{" "}
                          will receive{" "}
                          <strong className="text-[#0c0a09]">
                            {pts} {master.currencyName} ({currencySymbol}
                            {val} value)
                          </strong>{" "}
                          {spendingMode === "multiple"
                            ? matchedTier
                              ? `(Tier ${matchedIdx} applied). Point value (${master.formatRatioLabel(currencySymbol, { unit: "pts", decimals: 0 })}) is locked from Loyalty Settings.`
                              : "(Below Tier 1 minimum spend — 0 points earned)."
                            : `automatically calculated using Floor(${currencySymbol}2,450 / ${currencySymbol}${spendUnit}) × ${unitPts} pts.`}
                        </>
                      );
                    })()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* ACTION VARIANT 2: First Order Bonus                                      */}
          {/* ========================================================================= */}
          {actionType === "first-order" && (
            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-xs border border-[#e7e5e4] flex flex-col gap-5">
              <div>
                <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  First Order Welcome Bonus
                </h3>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Reward first-time diners to encourage customer profile
                  creation and higher first check totals.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#faf2ee]/50 border border-[#e7e5e4] flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#7a716b]">
                    Welcome Points Awarded
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={10}
                      value={firstOrderBonusPoints}
                      onChange={(e) => {
                        const v = e.target.value;
                        setFirstOrderBonusPoints(v === "" ? "" : Number(v));
                      }}
                      onBlur={() => {
                        if (firstOrderBonusPoints === "" || isNaN(Number(firstOrderBonusPoints)) || Number(firstOrderBonusPoints) < 1) {
                          setFirstOrderBonusPoints(150);
                        }
                      }}
                      className="w-full pl-3 pr-12 py-2 bg-white text-[#0c0a09] font-semibold text-sm tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="absolute right-3 text-xs font-bold text-[#7a716b] uppercase">
                      PTS
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">
                    Equivalent discount value: {currencySymbol}
                    {master.pointsToCurrency(Number(firstOrderBonusPoints) || 0).toFixed(2)} on next visit.
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-[#faf2ee]/50 border border-[#e7e5e4] flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#7a716b]">
                    Minimum Qualifying Spend
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-sm text-[#5e5e5e] font-semibold">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={firstOrderMinSpend}
                      onChange={(e) => {
                        const v = e.target.value;
                        setFirstOrderMinSpend(v === "" ? "" : Number(v));
                      }}
                      onBlur={() => {
                        if (firstOrderMinSpend === "" || isNaN(Number(firstOrderMinSpend)) || Number(firstOrderMinSpend) < 0) {
                          setFirstOrderMinSpend(500);
                        }
                      }}
                      className="w-full pl-7 pr-3 py-2 bg-white text-[#0c0a09] font-semibold text-sm tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">
                    Bonus unlocks only when initial order meets or exceeds this
                    amount.
                  </span>
                </div>
              </div>

              {/* Acquisition Simulation Banner */}
              <div className="bg-[#ecfdf5] p-4 rounded-xl flex items-start gap-3 border border-emerald-200/70">
                <span className="material-symbols-outlined text-emerald-700 text-[20px] mt-0.5">
                  verified
                </span>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-950 mb-0.5">
                    First Order Acquisition Simulation
                  </p>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    A new guest signs up via Captain Table QR and spends{" "}
                    <strong className="text-emerald-950">
                      {currencySymbol}850
                    </strong>
                    . They immediately receive{" "}
                    <strong className="text-emerald-950">
                      {firstOrderBonusPoints} Welcome Points
                    </strong>{" "}
                    ({currencySymbol}
                    {master.pointsToCurrency(Number(firstOrderBonusPoints) || 0).toFixed(2)} value), driving an
                    instant return visit.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* ACTION VARIANT 3: Extra on Selected Days (User Specific Step 2 Variant)    */}
          {/* ========================================================================= */}
          {actionType === "special-days" && (
            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-xs border border-[#e7e5e4] flex flex-col gap-6">
              {/* Section Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#e7e5e4]">
                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                    Configure Extra Points Rules
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                    Define schedules, active operating windows, bonus
                    multipliers, and eligibility spend thresholds.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-stone-200 text-stone-900 text-[10px] font-bold uppercase tracking-wider self-start sm:self-auto">
                  Selected Days Active
                </span>
              </div>

              {/* Sub-Section 1: When Should Customers Get Extra Points? */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                    1
                  </span>
                  <h4 className="text-sm font-semibold text-[#0c0a09]">
                    When Should Customers Get Extra Points?
                  </h4>
                </div>

                {/* 3 Frequency Option Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Option A: Every Week on Selected Days */}
                  <div
                    onClick={() => setScheduleFreq("weekly")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      scheduleFreq === "weekly"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${scheduleFreq === "weekly" ? "bg-[#0c0a09]" : "bg-stone-300"}`}
                        />
                        Every Week on Selected Days
                      </span>
                      {scheduleFreq === "weekly" && (
                        <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                          check_circle
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#5e5e5e] leading-snug">
                      Give extra points on chosen weekdays every week.
                    </p>
                  </div>

                  {/* Option B: Only on Specific Dates */}
                  <div
                    onClick={() => setScheduleFreq("dates")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      scheduleFreq === "dates"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${scheduleFreq === "dates" ? "bg-[#0c0a09]" : "bg-stone-300"}`}
                        />
                        Only on Specific Dates
                      </span>
                      {scheduleFreq === "dates" && (
                        <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                          check_circle
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#5e5e5e] leading-snug">
                      Give extra points only on chosen calendar dates.
                    </p>
                  </div>

                  {/* Option C: Every Day During a Date Range */}
                  <div
                    onClick={() => setScheduleFreq("range")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      scheduleFreq === "range"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${scheduleFreq === "range" ? "bg-[#0c0a09]" : "bg-stone-300"}`}
                        />
                        Every Day During Date Range
                      </span>
                      {scheduleFreq === "range" && (
                        <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                          check_circle
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#5e5e5e] leading-snug">
                      Give extra points every day between a start and end date.
                    </p>
                  </div>
                </div>

                {/* Sub-Panel: Weekday Picker (Option A) */}
                {scheduleFreq === "weekly" && (
                  <div className="bg-[#faf2ee]/50 p-4 rounded-xl border border-[#e7e5e4] flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b]">
                        Select Active Weekdays
                      </span>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={handleSelectAllDays}
                          className="text-[#0c0a09] hover:underline font-semibold cursor-pointer"
                        >
                          Select All
                        </button>
                        <span className="text-stone-300">•</span>
                        <button
                          type="button"
                          onClick={handleClearAllDays}
                          className="text-[#7a716b] hover:text-rose-600 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {/* Weekday pills */}
                    <div className="grid grid-cols-7 gap-2 text-center">
                      {ALL_WEEKDAYS.map((day) => {
                        const isSelected = selectedDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => handleToggleDay(day)}
                            className={`py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              isSelected
                                ? "bg-[#0c0a09] text-white shadow-xs ring-2 ring-[#0c0a09]"
                                : "bg-white text-[#5e5e5e] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sub-Panel: Specific Dates Calendar Picker (Option B) */}
                {scheduleFreq === "dates" && (
                  <DatePickerInput
                    mode="dates"
                    specificDates={specificDates}
                    onSpecificDatesChange={setSpecificDates}
                    countryCode={countryCode}
                    timezone={orgTimezone}
                  />
                )}

                {/* Sub-Panel: Date Range Picker (Option C) */}
                {scheduleFreq === "range" && (
                  <DatePickerInput
                    mode="range"
                    dateRangeStart={dateRangeStart}
                    dateRangeEnd={dateRangeEnd}
                    onDateRangeChange={setDateRange}
                    countryCode={countryCode}
                    timezone={orgTimezone}
                  />
                )}
              </div>

              {/* Sub-Section 2: When During the Day? */}
              <div className="flex flex-col gap-3 pt-3 border-t border-[#e7e5e4] relative z-20">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                    2
                  </span>
                  <h4 className="text-sm font-semibold text-[#0c0a09]">
                    When During the Day?
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Scope 1: All Restaurant Operating Hours */}
                  <label
                    onClick={() => setTimeScope("all")}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      timeScope === "all"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border-[#e7e5e4]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="time_scope"
                      checked={timeScope === "all"}
                      onChange={() => setTimeScope("all")}
                      className="mt-1 text-[#0c0a09] focus:ring-[#0c0a09]"
                    />
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                        All Restaurant Operating Hours
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#5e5e5e] mt-0.5">
                        Active from branch open to close (11:00 AM – 11:30 PM)
                      </p>
                    </div>
                  </label>

                  {/* Scope 2: Selected Time Range */}
                  <label
                    onClick={() => setTimeScope("custom")}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      timeScope === "custom"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border-[#e7e5e4]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="time_scope"
                      checked={timeScope === "custom"}
                      onChange={() => setTimeScope("custom")}
                      className="mt-1 text-[#0c0a09] focus:ring-[#0c0a09]"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                          Selected Time Range
                        </p>
                        {timeScope === "custom" && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0c0a09] text-white text-[9px] font-bold uppercase tracking-wider">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] sm:text-xs text-[#5e5e5e] mt-0.5">
                        Only during targeted fine dine rush or lull hours
                      </p>
                    </div>
                  </label>
                </div>

                {/* Time Range Inputs (when custom) with Clock Picker & Centralized Regional Timezone */}
                {timeScope === "custom" && (
                  <div className="bg-[#faf2ee]/50 p-3.5 sm:p-4 rounded-xl border border-[#e7e5e4] flex flex-col gap-3 relative z-30">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                      {/* One single continuous horizontal line for START TIME to END TIME */}
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b] shrink-0">
                          START TIME:
                        </span>
                        <TimePickerInput
                          label="Start"
                          value={startTime}
                          onChange={(val) => setStartTime(val)}
                          timezoneLabel={timezoneLabel}
                          align="left"
                        />

                        <span className="text-xs font-bold text-[#7a716b] shrink-0 px-0.5">
                          to
                        </span>

                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b] shrink-0">
                          END TIME:
                        </span>
                        <TimePickerInput
                          label="End"
                          value={endTime}
                          onChange={(val) => setEndTime(val)}
                          timezoneLabel={timezoneLabel}
                          align="right"
                        />
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200/60 text-xs font-medium shrink-0">
                        <span className="material-symbols-outlined text-[16px] text-emerald-600">
                          verified
                        </span>
                        <span>{activeDuration.text}</span>
                      </div>
                    </div>

                    {/* Centralized Regional Timezone Info from countries.ts */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-[#e7e5e4]/70 text-[11px] text-[#7a716b]">
                      <span className="material-symbols-outlined text-[15px] text-stone-500">
                        public
                      </span>
                      <span>
                        Store Timezone:{" "}
                        <strong className="text-[#0c0a09] font-semibold">
                          {timezoneLabel}
                        </strong>{" "}
                        ({countryMaster.name})
                      </span>
                      <span className="text-[10px] text-stone-400 hidden sm:inline">
                        • Evaluated automatically via PREST regional rules
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Sub-Section 3: How Many Extra Points Should Customers Get? */}
              <div className="flex flex-col gap-3 pt-3 border-t border-[#e7e5e4]">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                    3
                  </span>
                  <h4 className="text-sm font-semibold text-[#0c0a09]">
                    How Many Extra Points Should Customers Get?
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Choice 1: Double Points */}
                  <div
                    onClick={() => setBonusModel("double")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      bonusModel === "double"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[18px]">
                            looks_two
                          </span>
                          Double Points
                        </span>
                        {bonusModel === "double" && (
                          <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] leading-relaxed mt-1">
                        Customers get twice their regular points on eligible
                        orders.
                      </p>
                    </div>
                    <div className="mt-3 pt-1 border-t border-[#e7e5e4] text-right">
                      <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[9px] font-bold uppercase tracking-wider">
                        2x Multiplier
                      </span>
                    </div>
                  </div>

                  {/* Choice 2: Extra Fixed Points */}
                  <div
                    onClick={() => setBonusModel("fixed")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      bonusModel === "fixed"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[18px]">
                            add_circle
                          </span>
                          Extra Fixed Points
                        </span>
                        {bonusModel === "fixed" && (
                          <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] leading-relaxed mt-1">
                        Add a flat bonus on top of their normal points.
                      </p>
                    </div>
                    {bonusModel === "fixed" ? (
                      <div
                        className="mt-2.5 pt-2 border-t border-[#e7e5e4] flex items-center justify-between"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[10px] font-bold text-[#7a716b] uppercase">
                          Bonus Pts:
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            value={bonusFixedPoints}
                            onChange={(e) => {
                              const v = e.target.value;
                              setBonusFixedPoints(v === "" ? "" : Number(v));
                            }}
                            onBlur={() => {
                              if (bonusFixedPoints === "" || isNaN(Number(bonusFixedPoints)) || Number(bonusFixedPoints) < 1) {
                                setBonusFixedPoints(100);
                              }
                            }}
                            className="w-20 px-2 py-0.5 text-right font-bold text-xs tabular-nums bg-stone-50 border border-[#e7e5e4] rounded focus:outline-none focus:border-[#0c0a09] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <span className="text-[10px] font-bold text-[#0c0a09]">
                            PTS
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 pt-1 border-t border-[#e7e5e4] text-right">
                        <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[9px] font-bold uppercase tracking-wider">
                          +{bonusFixedPoints} Bonus PTS
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Choice 3: Set Total Points */}
                  <div
                    onClick={() => setBonusModel("total")}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all flex flex-col justify-between ${
                      bonusModel === "total"
                        ? "bg-white border-2 border-[#0c0a09] shadow-sm"
                        : "bg-[#faf2ee]/50 hover:bg-[#faf2ee] border border-[#e7e5e4]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-[#0c0a09] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[18px]">
                            tune
                          </span>
                          Set Total Points
                        </span>
                        {bonusModel === "total" && (
                          <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] leading-relaxed mt-1">
                        Award a fixed lump sum of points regardless of standard
                        formula.
                      </p>
                    </div>
                    <div className="mt-3 pt-1 border-t border-[#e7e5e4] text-right">
                      <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[9px] font-bold uppercase tracking-wider">
                        Custom Points
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sub-Section 4: Spending Levels & Points Table */}
              <div className="flex flex-col gap-3 pt-3 border-t border-[#e7e5e4]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                      4
                    </span>
                    <h4 className="text-sm font-semibold text-[#0c0a09]">
                      Spending Levels &amp; Points
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#faf2ee] px-2.5 py-1 rounded-lg text-xs border border-[#e7e5e4]">
                    <span className="text-[10px] uppercase font-bold text-[#7a716b]">
                      Structure:
                    </span>
                    <span className="font-semibold text-[#0c0a09]">
                      Tiered Spend ({specialDaysTiers.length} Active)
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#5e5e5e]">
                  Highest matching spending level applies per order.
                </p>

                {/* Table */}
                <div className="w-full overflow-x-auto border border-[#e7e5e4] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-[#fdf8f7] border-b border-[#e7e5e4] text-[#7a716b] text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-2.5 px-4">Tier Level</th>
                        <th className="py-2.5 px-4">
                          Min. Order Spend ({currencySymbol})
                        </th>
                        <th className="py-2.5 px-4">
                          Points Awarded / Multiplier
                        </th>
                        <th className="py-2.5 px-4">Est. Monetary Value</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e7e5e4]">
                      {specialDaysTiers.map((tier, idx) => {
                        const basePts = Number(tier.points) || 0;
                        const effectivePts =
                          bonusModel === "double"
                            ? basePts * 2
                            : bonusModel === "fixed"
                              ? basePts + (Number(bonusFixedPoints) || 0)
                              : basePts;
                        const discountVal = master.pointsToCurrency(effectivePts).toFixed(2);
                        return (
                          <tr
                            key={tier.id}
                            className="transition-colors hover:bg-[#fdf8f7]"
                          >
                            <td className="py-3 px-4 font-semibold text-[#0c0a09] whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
                                <span>Tier {idx + 1}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="relative flex items-center min-w-[130px] w-32">
                                <span className="absolute left-2.5 text-xs text-[#5e5e5e] font-semibold">
                                  {currencySymbol}
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={tier.minAmount}
                                  onChange={(e) =>
                                    handleUpdateSpecialDaysTier(
                                      tier.id,
                                      "minAmount",
                                      e.target.value === "" ? "" : Number(e.target.value),
                                    )
                                  }
                                  onBlur={() => {
                                    if (tier.minAmount === "" || isNaN(Number(tier.minAmount))) {
                                      handleUpdateSpecialDaysTier(tier.id, "minAmount", 0);
                                    }
                                  }}
                                  className="w-full pl-6 pr-2.5 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="relative flex items-center min-w-[130px] w-32">
                                <input
                                  type="number"
                                  min={0}
                                  value={tier.points}
                                  onChange={(e) =>
                                    handleUpdateSpecialDaysTier(
                                      tier.id,
                                      "points",
                                      e.target.value === "" ? "" : Number(e.target.value),
                                    )
                                  }
                                  onBlur={() => {
                                    if (tier.points === "" || isNaN(Number(tier.points))) {
                                      handleUpdateSpecialDaysTier(tier.id, "points", 0);
                                    }
                                  }}
                                  className="w-full pl-2.5 pr-11 py-1.5 bg-white text-[#0c0a09] font-semibold text-xs tabular-nums rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09] shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="absolute right-2.5 text-[10px] font-bold text-[#7a716b] uppercase">
                                  PTS
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#5e5e5e] text-xs">
                              <span className="px-1.5 py-0.5 rounded bg-white text-[#0c0a09] font-bold border border-[#e7e5e4]">
                                {currencySymbol}
                                {discountVal}
                              </span>{" "}
                              value ({effectivePts} pts total:{" "}
                              {bonusModel === "double"
                                ? "2x bonus"
                                : bonusModel === "fixed"
                                  ? `+${bonusFixedPoints || 0} bonus`
                                  : "fixed pts"}
                              )
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                disabled={specialDaysTiers.length <= 1}
                                onClick={() =>
                                  handleRemoveSpecialDaysTier(tier.id)
                                }
                                className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#7a716b] hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-30 cursor-pointer"
                                title="Delete Tier"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  delete
                                </span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleAddSpecialDaysTier}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-semibold hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      add
                    </span>
                    <span>Add Another Spending Level</span>
                  </button>
                </div>
              </div>

              {/* Sub-Section 5: Real-time Simulation Callout */}
              <div className="bg-[#faf2ee] p-4 rounded-xl flex items-start gap-3 border border-[#e7e5e4]/70">
                <div className="w-7 h-7 rounded-full bg-stone-200 text-stone-900 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-[18px]">
                    lightbulb
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#0c0a09] mb-0.5">
                    Special Days Live Simulation
                  </p>
                  <p className="text-xs text-[#5e5e5e] leading-relaxed">
                    {(() => {
                      const sampleBill = 2450;
                      const matched = [...specialDaysTiers]
                        .filter((t) => sampleBill >= (Number(t.minAmount) || 0))
                        .sort(
                          (a, b) =>
                            (Number(b.minAmount) || 0) -
                            (Number(a.minAmount) || 0),
                        )[0];
                      const matchedIdx = matched
                        ? specialDaysTiers.findIndex((t) => t.id === matched.id) + 1
                        : 0;
                      const basePts = matched ? Number(matched.points) || 0 : 0;
                      const totalPts = matched
                        ? bonusModel === "double"
                          ? basePts * 2
                          : bonusModel === "fixed"
                            ? basePts + (Number(bonusFixedPoints) || 0)
                            : basePts
                        : 0;
                      const val = master.pointsToCurrency(totalPts).toFixed(2);
                      const bonusDesc =
                        bonusModel === "double"
                          ? "2x Double Points"
                          : bonusModel === "fixed"
                            ? `+${bonusFixedPoints || 0} Extra Fixed Points`
                            : "Fixed Total Points";
                      return (
                        <>
                          A patron dining during the qualifying schedule with a check of{" "}
                          <strong className="text-[#0c0a09]">
                            {currencySymbol}2,450
                          </strong>{" "}
                          {matched ? (
                            <>
                              unlocks{" "}
                              <strong className="text-[#0c0a09]">
                                Tier {matchedIdx} ({currencySymbol}
                                {(Number(matched.minAmount) || 0).toLocaleString()}+ spend → {totalPts}{" "}
                                {master.currencyName})
                              </strong>{" "}
                              ({bonusDesc}), earning{" "}
                              <strong className="text-[#0c0a09]">
                                {currencySymbol}
                                {val}
                              </strong>{" "}
                              in redemption value ({master.formatRatioLabel(currencySymbol, { unit: "pts", decimals: 0 })}).
                            </>
                          ) : (
                            <>falls below Tier 1 minimum spend (0 points earned).</>
                          )}
                        </>
                      );
                    })()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Step Navigation Actions */}
          <div className="flex items-center justify-between pt-2">
            <Link
              href={getStepUrl(1)}
              onClick={() => {
                saveDraftToBackend(2);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">
                arrow_back
              </span>
              <span>Back to Customer Base</span>
            </Link>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save as Draft"}
              </button>
              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold shadow-xs transition-opacity cursor-pointer active:scale-[0.98]"
              >
                <span>Continue to Which Orders Count</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Sticky Summary Column (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4 sticky top-20">
          {/* Live Summary Container */}
          <div className="bg-white p-5 sm:p-6 rounded-xl shadow-xs border border-[#e7e5e4] flex flex-col gap-4 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#0c0a09]">
                  receipt_long
                </span>
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#0c0a09]">
                  Live Summary
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]">
                DRAFT
              </span>
            </div>

            {/* Rule Meta Badges */}
            <div className="bg-[#fdf8f7] p-3.5 rounded-xl border border-[#e7e5e4] flex flex-col gap-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                  Offer Name
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  {wizardState.ruleName &&
                  wizardState.ruleName !== "High Value Order Bonus"
                    ? wizardState.ruleName
                    : actionType === "special-days"
                      ? "Wednesday Special Points"
                      : actionType === "first-order"
                        ? "First Order Bonus"
                        : "High Value Order Bonus"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                  Customers Included
                </span>
                <span className="font-medium text-[#0c0a09]">
                  {wizardState.customerSegment === "first_time"
                    ? "First-Time Customers"
                    : wizardState.customerSegment === "returning"
                      ? "Returning Customers"
                      : wizardState.customerSegment === "loyalty_members"
                        ? "Loyalty Members"
                        : wizardState.customerSegment === "selected_custom"
                          ? "Selected Customers"
                          : "Everyone"}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                  How Customers Earn
                </span>
                <span className="font-medium text-[#0c0a09]">
                  {actionType === "special-days"
                    ? "Extra Points on Selected Days"
                    : actionType === "first-order"
                      ? "First Order Welcome Bonus"
                      : "Based on Order Amount"}
                </span>
              </div>
            </div>

            {/* Schedule & Breakdown when Special Days */}
            {actionType === "special-days" && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                    When It Runs
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider">
                    {scheduleFreq === "weekly"
                      ? "Recurring Weekly"
                      : scheduleFreq === "dates"
                        ? "Specific Dates"
                        : "Date Range"}
                  </span>
                </div>

                <div className="bg-[#faf2ee]/60 p-3 rounded-lg border border-[#e7e5e4] flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5e5e5e] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />
                      Active Window
                    </span>
                    <span className="font-bold text-[#0c0a09] text-right">
                      {selectedDaysSummaryText}
                      {timeScope === "custom" && `, ${startTime} – ${endTime}`}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 pt-1.5 border-t border-[#e7e5e4]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#5e5e5e] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                        Spending Levels
                      </span>
                      <span className="text-[10px] uppercase font-bold text-[#0c0a09]">
                        {specialDaysTiers.length} Levels
                      </span>
                    </div>

                    <div className="bg-white p-2 rounded border border-[#e7e5e4] flex flex-col gap-1 mt-1">
                      {specialDaysTiers.map((t, idx) => (
                        <div
                          key={t.id}
                          className={`flex justify-between items-center text-xs px-1.5 py-0.5 rounded ${
                            idx === 1
                              ? "bg-[#faf2ee] font-bold text-[#0c0a09]"
                              : "text-[#5e5e5e]"
                          }`}
                        >
                          <span>
                            • Spend {currencySymbol}
                            {t.minAmount.toLocaleString("en-IN")}+:
                          </span>
                          <span className="font-semibold text-[#0c0a09]">
                            {t.points} Points ({t.multiplierLabel || "2x"})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Breakdown when Amount */}
            {actionType === "amount" && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                    Action Model
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider">
                    {spendingMode === "multiple"
                      ? "Tiered Spend"
                      : "Single Rate"}
                  </span>
                </div>

                {spendingMode === "multiple" ? (
                  <div className="bg-[#fdf8f7] p-2.5 rounded-lg border border-[#e7e5e4] flex flex-col gap-1.5">
                    {amountTiers.map((t, idx) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between text-xs px-2 py-1 rounded ${
                          idx === 1
                            ? "bg-white shadow-2xs font-semibold text-[#0c0a09]"
                            : "text-[#5e5e5e]"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              idx === 1 ? "bg-[#0c0a09]" : "bg-stone-300"
                            }`}
                          />
                          Tier {idx + 1} ({currencySymbol}
                          {t.minAmount.toLocaleString("en-IN")}+)
                        </span>
                        <span className="font-bold text-[#0c0a09]">
                          {t.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#fdf8f7] p-3 rounded-lg border border-[#e7e5e4] text-xs font-semibold text-[#0c0a09]">
                    {currencySymbol}
                    {singleRateSpend} spent = {singleRatePoints} points
                  </div>
                )}
              </div>
            )}

            {/* Breakdown when First Order */}
            {actionType === "first-order" && (
              <div className="bg-[#fdf8f7] p-3 rounded-lg border border-[#e7e5e4] flex flex-col gap-1 text-xs">
                <span className="text-[10px] font-bold text-[#7a716b] uppercase tracking-wider">
                  Bonus Allocation
                </span>
                <p className="font-semibold text-[#0c0a09]">
                  {firstOrderBonusPoints} Bonus Points
                </p>
                <p className="text-[#5e5e5e]">
                  On min. first spend of {currencySymbol}
                  {firstOrderMinSpend}
                </p>
              </div>
            )}

            {/* Logic Note */}
            <div className="bg-[#faf2ee]/80 p-2.5 rounded-lg flex items-start gap-1.5 border border-[#e7e5e4]/60">
              <span className="material-symbols-outlined text-[16px] text-[#5e5e5e] mt-0.5">
                rule
              </span>
              <p className="text-xs text-[#5e5e5e] leading-snug">
                Award logic:{" "}
                <strong className="text-[#0c0a09]">
                  Highest matching threshold
                </strong>{" "}
                awarded per single guest invoice.
              </p>
            </div>

            {/* Setup Progress */}
            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-[#5e5e5e] font-medium">
                  Setup Progress
                </span>
                <span className="font-bold text-[#0c0a09]">
                  Step 2 of 6 (33%)
                </span>
              </div>
              <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0c0a09] rounded-full"
                  style={{ width: "33.33%" }}
                />
              </div>
            </div>

            {/* Hospitality Insight Tip Card */}
            <div className="bg-[#0c0a09] text-white p-4 rounded-xl shadow-xs flex flex-col gap-1.5 mt-1">
              <div className="flex items-center gap-1.5 text-stone-300">
                <span className="material-symbols-outlined text-[18px]">
                  insights
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider">
                  Hospitality Tip
                </span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Midweek and dinner-hour point promotions attract guests during
                slower hours without discounting weekend dinner rates.
              </p>
            </div>
          </div>

          {/* Quick Context Box: Conversion Ratio */}
          <div className="bg-white p-3.5 rounded-xl shadow-xs border border-[#e7e5e4] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#faf2ee] flex items-center justify-center text-[#0c0a09]">
                <span className="material-symbols-outlined text-[18px]">
                  currency_exchange
                </span>
              </div>
              <div>
                <p className="text-[9px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Value of Points
                </p>
                <p className="text-xs font-semibold text-[#0c0a09]">
                  {master.formatRatioLabel(currencySymbol, { unit: "Points", decimals: 2 })}
                </p>
              </div>
            </div>
            <span className="material-symbols-outlined text-[#7a716b] text-[18px]">
              lock
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
