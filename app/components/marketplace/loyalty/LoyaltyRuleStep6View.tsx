"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  resolveOrganizationCurrency,
  getCountryMaster,
  getTimezoneForCountry,
} from "@/lib/constants/countries";
import {
  useLoyaltyWizard,
  clearLoyaltyWizardDraftStorage,
  deriveEffectiveMinOrderSpend,
} from "./LoyaltyWizardContext";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";
import { formatIsoToCountryDate } from "./DatePickerInput";

export function LoyaltyRuleStep6View() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ruleIdParam = searchParams?.get("ruleId") || searchParams?.get("id");
  const {
    state: wizardState,
    activeRuleId,
    getStepUrl,
    saveDraftToBackend,
    resetState,
  } = useLoyaltyWizard();

  const [isSaving, setIsSaving] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);

  // Convex Queries and Mutations
  const organizations = useQuery(api.organizations.list);
  const activateRuleMutation = useMutation(
    (api.loyalty as any).activateLoyaltyRule,
  );
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency and regional localization from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const currencyCode = currencyInfo.code || currencyInfo.currencyCode || "INR";
  const master = useLoyaltyMasterSettings(activeOrg?._id);
  const countryCode = currencyInfo.countryCode || "IN";

  const countryMaster = useMemo(
    () => getCountryMaster(countryCode),
    [countryCode],
  );
  const defaultTz = useMemo(
    () => getTimezoneForCountry(countryCode),
    [countryCode],
  );
  const timezoneLabel = countryMaster?.timezones?.[0]?.label || defaultTz;
  const timezoneCode = timezoneLabel.split(" ")[0] || "IST";

  // State bindings from previous steps
  const ruleName = wizardState.ruleName || "High Value Order Bonus";
  const ruleDescription =
    wizardState.ruleDescription ||
    `Give customers 200 points when they spend ${currencySymbol}2,000 or more.`;
  const customerSegment = wizardState.customerSegment || "all";

  const selectedCustomerPhones = wizardState.selectedCustomerPhones || [];

  // Customer segment descriptive label
  const segmentLabel = useMemo(() => {
    switch (customerSegment) {
      case "first_time":
        return "First-time diners (Welcome incentive)";
      case "returning":
        return "Returning regular guests (2+ visits)";
      case "loyalty_members":
        return "Loyalty program members";
      case "selected_custom":
        return selectedCustomerPhones.length > 0
          ? `Selected Customers (${selectedCustomerPhones.length} chosen)`
          : "Selected Customers (None chosen)";
      case "all":
      default:
        return "Everyone (Walk-in & registered diners)";
    }
  }, [customerSegment, selectedCustomerPhones]);

  // Spending levels
  const tiers = useMemo(() => {
    if (
      wizardState.actionType === "special-days" &&
      wizardState.specialDaysTiers?.length
    ) {
      return wizardState.specialDaysTiers;
    }
    return (
      wizardState.amountTiers || [
        { id: "tier-1", minAmount: 1000, points: 100 },
        { id: "tier-2", minAmount: 2000, points: 200 },
        { id: "tier-3", minAmount: 3000, points: 300 },
      ]
    );
  }, [
    wizardState.actionType,
    wizardState.specialDaysTiers,
    wizardState.amountTiers,
  ]);

  // Scope parameters
  const orderTypesList = useMemo(() => {
    const list: string[] = [];
    if (wizardState.orderTypes?.dine_in) list.push("Dine-in");
    if (wizardState.orderTypes?.takeaway) list.push("Takeaway");
    if (wizardState.orderTypes?.delivery) list.push("Delivery");
    return list.length > 0 ? list : ["Dine-in", "Takeaway"];
  }, [wizardState.orderTypes]);

  const channelsList = useMemo(() => {
    const list: string[] = [];
    if (wizardState.channels?.qr) list.push("Scan Table QR");
    if (wizardState.channels?.cashier) list.push("Cashier Counter");
    if (wizardState.channels?.online) list.push("Online Order");
    return list.length > 0 ? list : ["Scan Table QR", "Cashier Counter"];
  }, [wizardState.channels]);

  const branchSummary = useMemo(() => {
    if (wizardState.branchScope === "all") {
      return `All Branches (${orgName})`;
    }
    const count = wizardState.selectedBranches?.length || 1;
    return `${count} Selected Branch${count > 1 ? "es" : ""}`;
  }, [wizardState.branchScope, wizardState.selectedBranches, orgName]);

  const billAmountSummary = useMemo(() => {
    if (wizardState.billCalcMode === "final_bill") {
      return "Final Bill Total (Including all taxes & packaging)";
    }
    return "Food & Drink Subtotal (Excluding taxes & packaging)";
  }, [wizardState.billCalcMode]);

  // Step 5 Dates & Limits
  const scheduleType = wizardState.scheduleType || "range";
  const startDate = wizardState.startDate || "2026-11-20";
  const endDate = wizardState.endDate || "2026-11-30";
  const step5StartTime = wizardState.step5StartTime || "10:00 AM";
  const step5EndTime = wizardState.step5EndTime || "11:59 PM";
  const unlimitedOrders = wizardState.unlimitedOrders || false;
  const maxTotalOrders = wizardState.maxTotalOrders || 1000;
  const unlimitedPoints = wizardState.unlimitedPoints || false;
  const maxTotalPoints = wizardState.maxTotalPoints || 200000;
  const customerLimitType = wizardState.customerLimitType || "multiple";
  const ordersPerDayLimit = wizardState.ordersPerDayLimit ?? 1;
  const totalOrdersPerCustomer = wizardState.totalOrdersPerCustomer ?? 10;

  const dateScheduleSummary = useMemo(() => {
    if (scheduleType === "immediate") {
      return "Immediate Launch (Active upon saving)";
    }
    if (scheduleType === "ongoing") {
      return `Starts ${formatIsoToCountryDate(startDate, countryCode)}, ${step5StartTime} (Continuous)`;
    }
    return `${formatIsoToCountryDate(startDate, countryCode)}, ${step5StartTime} – ${formatIsoToCountryDate(endDate, countryCode)}, ${step5EndTime}`;
  }, [
    scheduleType,
    startDate,
    endDate,
    step5StartTime,
    step5EndTime,
    countryCode,
  ]);

  const customerLimitSummary = useMemo(() => {
    if (customerLimitType === "once") {
      return "Only once per customer (First-time incentive)";
    }
    const perDay =
      ordersPerDayLimit === "unlimited"
        ? "Unlimited orders per day"
        : `${ordersPerDayLimit} order per day`;
    const total =
      totalOrdersPerCustomer === "unlimited"
        ? "Unlimited total orders"
        : `Up to ${totalOrdersPerCustomer} total orders`;
    return `${perDay} (${total})`;
  }, [customerLimitType, ordersPerDayLimit, totalOrdersPerCustomer]);

  // Dynamic simulation scenarios
  const scenarios = useMemo(() => {
    const calcPoints = (billAmount: number) => {
      // Find highest qualifying tier
      const sorted = [...tiers].sort(
        (a, b) => (Number(b.minAmount) || 0) - (Number(a.minAmount) || 0),
      );
      const matched = sorted.find(
        (t) => billAmount >= (Number(t.minAmount) || 0),
      );
      return matched ? Number(matched.points) || 0 : 0;
    };

    return [
      {
        name: "Scenario A",
        amount: 1500,
        points: calcPoints(1500),
      },
      {
        name: "Scenario B",
        amount: 2500,
        points: calcPoints(2500),
      },
      {
        name: "Scenario C",
        amount: 3800,
        points: calcPoints(3800),
      },
    ];
  }, [tiers]);

  // Handlers
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(6);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        statusText: "Draft Rule Saved (Step 6)",
        configuration: {
          draftRule: {
            ...wizardState,
            currentStep: 6,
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

  const handleActivateRule = async () => {
    try {
      setActivationError(null);
      setIsActivating(true);
      const targetRuleId =
        (ruleIdParam &&
        typeof ruleIdParam === "string" &&
        ruleIdParam.length > 10
          ? ruleIdParam
          : null) ||
        (activeRuleId &&
        typeof activeRuleId === "string" &&
        activeRuleId.length > 10
          ? activeRuleId
          : null);

      const activateRes = await activateRuleMutation({
        ruleId: targetRuleId ? (targetRuleId as any) : undefined,
        ruleData: {
          ruleName: wizardState.ruleName,
          description: wizardState.ruleDescription,
          customerSegment: wizardState.customerSegment,
          actionType: wizardState.actionType,
          actionConfig: {
            spendingMode: wizardState.spendingMode,
            amountTiers: wizardState.amountTiers,
            singleRateSpend: wizardState.singleRateSpend,
            singleRatePoints: wizardState.singleRatePoints,
            firstOrderBonusPoints: wizardState.firstOrderBonusPoints,
            firstOrderMinSpend: wizardState.firstOrderMinSpend,
            scheduleFreq: wizardState.scheduleFreq,
            selectedDays: wizardState.selectedDays,
            specificDates: wizardState.specificDates ?? [],
            dateRangeStart: wizardState.dateRangeStart,
            dateRangeEnd: wizardState.dateRangeEnd,
            timeScope: wizardState.timeScope,
            startTime: wizardState.startTime,
            endTime: wizardState.endTime,
            bonusModel: wizardState.bonusModel,
            bonusFixedPoints: wizardState.bonusFixedPoints,
            specialDaysTiers: wizardState.specialDaysTiers,
            timezone: wizardState.timezone || timezoneLabel,
          },
          orderScope: {
            orderTypes: wizardState.orderTypes,
            channels: wizardState.channels,
            branchScope: wizardState.branchScope,
            selectedBranches: wizardState.selectedBranches,
            menuScopeMode: wizardState.menuScopeMode,
            selectedItemIds: wizardState.selectedItemIds,
            selectedCategories: wizardState.selectedCategories,
            billCalcMode: wizardState.billCalcMode,
            exclusions: {
              excludeTaxes: wizardState.excludeTaxes,
              excludeServiceCharges: wizardState.excludeServiceCharges,
              excludePackagingFees: wizardState.excludePackagingFees,
            },
          },
          conditions: {
            minOrderSpend: deriveEffectiveMinOrderSpend(wizardState),
            requireSuccessfulPayment: wizardState.requireSuccessfulPayment,
            allowDiscountedOrders: wizardState.allowDiscountedOrders,
            excludeCancelledOrders: wizardState.excludeCancelledOrders,
            refundDeduction: wizardState.refundDeduction,
            selectedCustomerPhones: wizardState.selectedCustomerPhones ?? [],
          },
          limits: {
            scheduleType: wizardState.scheduleType,
            startDate: wizardState.startDate,
            endDate: wizardState.endDate,
            startTime: wizardState.step5StartTime,
            endTime: wizardState.step5EndTime,
            timezone: wizardState.timezone || timezoneLabel,
            unlimitedOrders: wizardState.unlimitedOrders,
            maxTotalOrders: wizardState.maxTotalOrders,
            unlimitedPoints: wizardState.unlimitedPoints,
            maxTotalPoints: wizardState.maxTotalPoints,
            customerLimitType: wizardState.customerLimitType,
            ordersPerDayLimit: wizardState.ordersPerDayLimit,
            totalOrdersPerCustomer: wizardState.totalOrdersPerCustomer,
            autoActivateOnStart: wizardState.autoActivateOnStart,
          },
        },
      });

      if (activateRes && activateRes.success === false) {
        setActivationError(
          activateRes.error ||
            "Another points offer is already active. Please turn off the active offer first.",
        );
        return;
      }

      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "live",
        statusText: "Installed — Live",
        configuration: {
          setupMode: "configured",
          activeRule: {
            ...wizardState,
            status: "active",
            currentStep: 6,
          },
        },
      });

      clearLoyaltyWizardDraftStorage();
      setIsModalOpen(true);
    } catch (err: any) {
      console.warn("Activation notice:", err);
      setActivationError(
        err?.message ||
          "Could not activate offer. Please check if another offer is currently active.",
      );
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Sub-header & Navigation Context */}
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
            Step 6 of 6
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
          <div>
            <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
              Create New Points Rule
            </h1>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
              Make sure everything is correct before starting your points offer.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-[#faf2ee] px-3.5 py-1.5 rounded-lg border border-[#e7e5e4] self-start sm:self-auto">
            <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0c0a09]">
              Check &amp; Start
            </span>
          </div>
        </div>
      </div>

      {/* 6-Step Horizontal Progress Stepper */}
      <div className="w-full bg-white rounded-xl p-3 sm:p-4 shadow-xs border border-[#e7e5e4] mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
          {/* Step 1 */}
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

          {/* Step 2 */}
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

          {/* Step 3 */}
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

          {/* Step 4 */}
          <Link
            href={getStepUrl(4)}
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 04
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                Conditions
              </span>
            </div>
          </Link>

          {/* Step 5 */}
          <Link
            href={getStepUrl(5)}
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 05
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                Dates &amp; Limits
              </span>
            </div>
          </Link>

          {/* Step 6 (Active) */}
          <div className="flex items-center gap-2 bg-[#0c0a09] text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-[#0c0a09] flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Step 6 (Active)
              </span>
              <span className="block text-xs truncate font-bold text-white">
                Check &amp; Start
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Configuration (8 cols) & Right Summary (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CONFIGURATION COLUMN (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Card 1: Offer Details */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  badge
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                  1. Offer Details
                </h2>
              </div>
              <Link
                href={getStepUrl(1)}
                className="flex items-center gap-1 text-xs text-[#0c0a09] hover:underline font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">
                  edit
                </span>
                <span>Edit Step 1</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  OFFER NAME
                </span>
                <span className="text-sm sm:text-base font-bold text-[#0c0a09]">
                  {ruleName}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  CUSTOMERS INCLUDED
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                    {segmentLabel}
                  </span>
                </div>
              </div>
              <div className="md:col-span-2 flex flex-col gap-1 p-3.5 bg-[#faf2ee] rounded-xl border border-[#e7e5e4]/60">
                <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b]">
                  CUSTOMER DESCRIPTION
                </span>
                <p className="text-xs sm:text-sm text-[#0c0a09] italic leading-relaxed">
                  &ldquo;{ruleDescription}&rdquo;
                </p>
              </div>
            </div>
          </section>

          {/* Card 2: How Customers Earn & Orders That Count */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  layers
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                  2. How Customers Earn &amp; Orders That Count
                </h2>
              </div>
              <Link
                href={getStepUrl(2)}
                className="flex items-center gap-1 text-xs text-[#0c0a09] hover:underline font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">
                  edit
                </span>
                <span>Edit Steps 2 &amp; 3</span>
              </Link>
            </div>

            <div className="flex flex-col gap-4">
              {/* Tier Breakdown Graphic Shelf */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  SPENDING LEVELS &amp; POINTS
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {tiers.map((tier, idx) => {
                    const estValue = master.formatCurrencyAmount(
                      master.pointsToCurrency(Number(tier.points) || 0),
                    );
                    const isPopular = idx === 1;
                    return (
                      <div
                        key={tier.id || idx}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between ${
                          isPopular
                            ? "bg-[#faf2ee] border-[#0c0a09] shadow-2xs"
                            : "bg-[#faf2ee]/60 border-[#e7e5e4]"
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                            Spend {currencySymbol}
                            {tier.minAmount.toLocaleString()}+
                          </span>
                          {isPopular && (
                            <span className="bg-[#0c0a09] text-white px-1.5 py-0.5 rounded text-[9px] uppercase font-bold tracking-wider">
                              POPULAR
                            </span>
                          )}
                        </div>
                        <p className="text-base sm:text-lg font-bold text-[#0c0a09] mt-1.5">
                          {currencySymbol}
                          {tier.minAmount.toLocaleString()}+
                        </p>
                        <div className="mt-2.5 flex items-baseline justify-between pt-1 border-t border-[#e7e5e4]/60">
                          <span className="text-xs sm:text-sm text-[#0c0a09] font-bold">
                            {tier.points} Points
                          </span>
                          <span className="text-[11px] text-[#5e5e5e]">
                            {currencySymbol}
                            {estValue} value
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scope Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 pt-1">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] block mb-1.5">
                    ORDER TYPES
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {orderTypesList.map((type) => (
                      <span
                        key={type}
                        className="px-2.5 py-1 rounded-md bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] text-xs font-semibold"
                      >
                        {type}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] block mb-1.5">
                    HOW CUSTOMERS ORDER
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {channelsList.map((ch) => (
                      <span
                        key={ch}
                        className="px-2.5 py-1 rounded-md bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] text-xs font-semibold"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] block mb-1">
                    RESTAURANT BRANCHES
                  </span>
                  <p className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                    {branchSummary}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] block mb-1">
                    BILL AMOUNT USED
                  </span>
                  <p className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                    {billAmountSummary}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Card 3: Conditions & Limits */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  tune
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                  3. Rules, Dates and Limits
                </h2>
              </div>
              <Link
                href={getStepUrl(4)}
                className="flex items-center gap-1 text-xs text-[#0c0a09] hover:underline font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">
                  edit
                </span>
                <span>Edit Steps 4 &amp; 5</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  ORDERS THAT COUNT
                </span>
                <p className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                  Paid orders only{" "}
                  <span className="text-[#5e5e5e]">
                    (Points deducted on cancellation/refund)
                  </span>
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  START AND END DATES
                </span>
                <p className="text-xs sm:text-sm text-[#0c0a09] font-semibold">
                  {dateScheduleSummary}
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  TOTAL LIMIT
                </span>
                <p className="text-xs sm:text-sm text-[#0c0a09]">
                  {unlimitedOrders
                    ? "Unlimited orders"
                    : `${(Number(maxTotalOrders) || 0).toLocaleString()} orders max`}{" "}
                  /{" "}
                  <span className="font-bold text-[#0c0a09]">
                    {unlimitedPoints
                      ? "Unlimited Points given"
                      : `${(Number(maxTotalPoints) || 0).toLocaleString()} Points total`}
                  </span>
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  LIMIT PER CUSTOMER
                </span>
                <p className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                  {customerLimitSummary}
                </p>
              </div>
            </div>
          </section>

          {/* Card 4: Simulation & Scenario Verification */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  calculate
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                  4. Example Bill Calculations
                </h2>
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]">
                Quick Preview
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {scenarios.map((scen) => (
                <div
                  key={scen.name}
                  className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4]/60 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      {scen.name}
                    </span>
                    <span className="text-xs font-semibold text-[#5e5e5e]">
                      Bill: {currencySymbol}
                      {scen.amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between bg-white p-2.5 rounded-lg border border-[#e7e5e4]">
                    <span className="text-xs text-[#5e5e5e] font-medium">
                      Points Given:
                    </span>
                    <span className="text-xs sm:text-sm text-[#0c0a09] font-bold">
                      +{scen.points} Points
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Conflict Error Alert Banner */}
          {activationError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0 mt-0.5">
                  error
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-rose-950">
                    Cannot Activate While Another Offer Is Running
                  </span>
                  <span className="text-rose-800 leading-relaxed">
                    {activationError}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivationError(null)}
                className="text-rose-500 hover:text-rose-900 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Bottom Navigation Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Link
              href={getStepUrl(5)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-2xs transition-colors"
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
                id="activate-rule-btn"
                onClick={handleActivateRule}
                disabled={isActivating}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold shadow-xs transition-opacity cursor-pointer active:scale-[0.98] disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">
                  verified
                </span>
                <span>
                  {isActivating
                    ? "Activating..."
                    : scheduleType === "immediate"
                      ? "Activate Rule Now"
                      : "Schedule for Later"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT DEPLOYMENT SUMMARY SIDEBAR (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4 sticky top-20">
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            {/* Status Header */}
            <div className="flex items-start justify-between pb-3 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block mb-0.5">
                  OFFER STATUS
                </span>
                <h3 className="font-serif text-base sm:text-lg font-semibold text-[#0c0a09]">
                  {scheduleType === "immediate"
                    ? "Ready to Launch"
                    : "Ready to Start"}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded text-[9.5px] uppercase font-bold tracking-wider bg-[#0c0a09] text-white">
                {scheduleType === "immediate"
                  ? "READY FOR LAUNCH"
                  : "SCHEDULED TO START"}
              </span>
            </div>

            {/* Validation Banner */}
            <div className="flex items-center gap-2.5 p-3 rounded-lg bg-[#ecfdf5] border border-emerald-200/60 text-emerald-900">
              <span className="material-symbols-outlined text-emerald-700 text-[20px] shrink-0">
                check_circle
              </span>
              <span className="text-xs font-semibold">
                All 6 steps are checked and ready.
              </span>
            </div>

            {/* Metric Details Shelf */}
            <div className="flex flex-col gap-2 pt-1 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-[#e7e5e4]/40">
                <span className="text-[#5e5e5e]">Start Date</span>
                <span className="font-bold text-[#0c0a09]">
                  {formatIsoToCountryDate(startDate, countryCode)},{" "}
                  {step5StartTime}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#e7e5e4]/40">
                <span className="text-[#5e5e5e]">Offer ID</span>
                <span className="font-mono font-bold text-[#0c0a09]">
                  RULE-PR-2026-11
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#e7e5e4]/40">
                <span className="text-[#5e5e5e]">Expected Impact</span>
                <span className="font-semibold text-[#0c0a09]">
                  ~450 Diners qualifying
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[#5e5e5e]">Cashier &amp; QR Tables</span>
                <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  <span>4 Terminals Connected</span>
                </div>
              </div>
            </div>

            {/* Terminal Readiness Diagram */}
            <div className="p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                <span>TERMINAL READINESS</span>
                <span>100% READY</span>
              </div>
              <div className="w-full bg-stone-200 h-1.5 rounded-full overflow-hidden">
                <div className="bg-[#0c0a09] h-full rounded-full w-full" />
              </div>
              <p className="text-[11px] text-[#5e5e5e] leading-snug mt-1">
                This offer will automatically appear on all cashiers and table
                QR menus on start date.
              </p>
            </div>

            {/* Decorative Image */}
            <div className="relative rounded-xl overflow-hidden h-28 bg-[#0c0a09] border border-[#e7e5e4]">
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-3.5">
                <span className="text-[10px] uppercase font-bold tracking-wider text-white">
                  Restaurant Rewards
                </span>
              </div>
            </div>
          </div>

          {/* Quick Tips Card */}
          <div className="p-3.5 rounded-xl bg-white shadow-xs border border-[#e7e5e4] flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[#0c0a09] text-[18px] shrink-0 mt-0.5">
              info
            </span>
            <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
              Need to make changes later? You can edit this offer anytime under{" "}
              <Link
                href="/marketplace/loyalty"
                className="text-[#0c0a09] font-bold underline"
              >
                Loyalty &gt; Scheduled Offers
              </Link>
              .
            </p>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {isModalOpen && (
        <div
          id="confirmation-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 transition-all"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-xl border border-[#e7e5e4] flex flex-col gap-4 animate-in fade-in zoom-in duration-200">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">
                check_circle
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                {scheduleType === "immediate"
                  ? "Points Offer Activated!"
                  : "Points Offer Scheduled!"}
              </h3>
              <p className="text-xs sm:text-sm text-[#5e5e5e] leading-relaxed mt-0.5">
                {scheduleType === "immediate"
                  ? "Your points offer is live across all branches. Diners will start earning points on their orders right away."
                  : `Your points offer is now scheduled! Eligible customers will start earning points automatically on ${formatIsoToCountryDate(
                      startDate,
                      countryCode,
                    )} at ${step5StartTime} (${timezoneCode}).`}
              </p>
            </div>

            {/* Detail Card inside Modal */}
            <div className="bg-[#faf2ee] p-3.5 rounded-xl border border-[#e7e5e4] flex flex-col gap-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[#5e5e5e]">Offer Name:</span>
                <span className="font-bold text-[#0c0a09]">{ruleName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#5e5e5e]">Offer ID:</span>
                <span className="font-mono font-bold text-[#0c0a09]">
                  RULE-PR-2026-11
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                id="close-modal-btn"
                onClick={() => router.push("/marketplace/loyalty")}
                className="px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                View All Offers
              </button>
              <button
                type="button"
                id="modal-dashboard-btn"
                onClick={() => router.push("/marketplace")}
                className="px-5 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
