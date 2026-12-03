"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
} from "./LoyaltyWizardContext";
import { TimePickerInput } from "./TimePickerInput";
import { formatIsoToCountryDate } from "./DatePickerInput";

export function LoyaltyRuleStep5View() {
  const router = useRouter();
  const {
    state: wizardState,
    updateState: updateWizardState,
    saveDraftToBackend,
    getStepUrl,
  } = useLoyaltyWizard();

  const [isSaving, setIsSaving] = useState(false);

  // Convex Queries and Mutations
  const organizations = useQuery(api.organizations.list);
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
  const storeTimeZoneIana = useMemo(() => {
    const raw =
      (activeOrg as any)?.organizationTimeZone || defaultTz || "Asia/Kolkata";
    return raw.includes("/") ? raw.split(" ")[0] : "Asia/Kolkata";
  }, [activeOrg, defaultTz]);

  const getStoreNowParts = () => {
    const now = new Date();
    try {
      const dateParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: storeTimeZoneIana,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
      const timeStr = new Intl.DateTimeFormat("en-US", {
        timeZone: storeTimeZoneIana,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(now);
      const endPlus30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const endIso = new Intl.DateTimeFormat("en-CA", {
        timeZone: storeTimeZoneIana,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(endPlus30);
      return {
        todayIso: dateParts,
        currentTime12: timeStr,
        defaultEndIso: endIso,
      };
    } catch {
      const todayIso = now.toISOString().slice(0, 10);
      const endPlus30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      return {
        todayIso,
        currentTime12: now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        defaultEndIso: endPlus30.toISOString().slice(0, 10),
      };
    }
  };

  const storeNow = useMemo(getStoreNowParts, [storeTimeZoneIana]);

  // Step 5 State bindings
  const scheduleType = wizardState.scheduleType || "range";
  const startDate =
    scheduleType === "immediate"
      ? storeNow.todayIso
      : wizardState.startDate || storeNow.todayIso;
  const endDate = wizardState.endDate || storeNow.defaultEndIso;
  const step5StartTime =
    scheduleType === "immediate"
      ? storeNow.currentTime12
      : wizardState.step5StartTime || "10:00 AM";
  const step5EndTime = wizardState.step5EndTime || "11:59 PM";
  const unlimitedOrders = wizardState.unlimitedOrders || false;
  const maxTotalOrders = wizardState.maxTotalOrders ?? 1000;
  const unlimitedPoints = wizardState.unlimitedPoints || false;
  const maxTotalPoints = wizardState.maxTotalPoints ?? 200000;
  const customerLimitType =
    wizardState.customerLimitType === "once" ? "once" : "multiple";
  const ordersPerDayLimit = wizardState.ordersPerDayLimit ?? 1;
  const totalOrdersPerCustomer = wizardState.totalOrdersPerCustomer ?? 10;
  const autoActivateOnStart = wizardState.autoActivateOnStart ?? true;

  // Keep Start Date & Time synced to current moment when Start Now is active
  useEffect(() => {
    if (scheduleType === "immediate") {
      const fresh = getStoreNowParts();
      const updates: Record<string, any> = {};
      if (wizardState.startDate !== fresh.todayIso) {
        updates.startDate = fresh.todayIso;
      }
      if (wizardState.step5StartTime !== fresh.currentTime12) {
        updates.step5StartTime = fresh.currentTime12;
      }
      if (!wizardState.endDate || wizardState.endDate < fresh.todayIso) {
        updates.endDate = fresh.defaultEndIso;
      }
      if (Object.keys(updates).length > 0) {
        updateWizardState(updates);
      }
    }
  }, [scheduleType, storeTimeZoneIana]);

  const handleSelectScheduleType = (
    nextType: "immediate" | "range" | "ongoing",
  ) => {
    const fresh = getStoreNowParts();
    if (nextType === "immediate") {
      updateWizardState({
        scheduleType: "immediate",
        startDate: fresh.todayIso,
        step5StartTime: fresh.currentTime12,
        endDate:
          !wizardState.endDate || wizardState.endDate < fresh.todayIso
            ? fresh.defaultEndIso
            : wizardState.endDate,
      });
      return;
    }
    if (nextType === "range") {
      updateWizardState({
        scheduleType: "range",
        startDate:
          !wizardState.startDate || wizardState.startDate < fresh.todayIso
            ? fresh.todayIso
            : wizardState.startDate,
        endDate:
          !wizardState.endDate || wizardState.endDate < fresh.todayIso
            ? fresh.defaultEndIso
            : wizardState.endDate,
      });
      return;
    }
    updateWizardState({
      scheduleType: "ongoing",
      startDate:
        !wizardState.startDate || wizardState.startDate < fresh.todayIso
          ? fresh.todayIso
          : wizardState.startDate,
    });
  };

  // Duration calculation
  const durationText = useMemo(() => {
    if (scheduleType === "ongoing") return "Runs continuously (No end date)";
    if (!startDate || !endDate) {
      return scheduleType === "immediate"
        ? "Active immediately upon launch"
        : "Scheduled Campaign";
    }
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    if (isNaN(start) || isNaN(end) || end < start) {
      return scheduleType === "immediate"
        ? "Active immediately upon launch"
        : "Scheduled Campaign";
    }
    const diffDays = Math.max(
      1,
      Math.ceil((end - start) / (1000 * 60 * 60 * 24)),
    );
    return scheduleType === "immediate"
      ? `Starts now — runs for ${diffDays} Day${diffDays > 1 ? "s" : ""}`
      : `Runs for ${diffDays} Day${diffDays > 1 ? "s" : ""}`;
  }, [scheduleType, startDate, endDate]);

  // Order types summary text for sidebar
  const orderTypesSummary = useMemo(() => {
    const types: string[] = [];
    if (wizardState.orderTypes?.dine_in) types.push("Dine-in");
    if (wizardState.orderTypes?.takeaway) types.push("Takeaway");
    if (wizardState.orderTypes?.delivery) types.push("Delivery");
    return types.length > 0 ? types.join(", ") : "All order types";
  }, [wizardState.orderTypes]);

  // Draft Save Handler
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(5);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        statusText: "Draft Rule Saved (Step 5)",
        configuration: {
          draftRule: {
            ...wizardState,
            currentStep: 5,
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
    const savedRuleId = await saveDraftToBackend(5);
    router.push(getStepUrl(6, savedRuleId));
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
            Step 5 of 6
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1">
          <div>
            <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
              Create New Points Rule
            </h1>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
              Choose when this points offer runs and how many times customers
              can use it.
            </p>
          </div>
          <div className="hidden md:flex items-center gap-2 bg-[#faf2ee] px-3.5 py-1.5 rounded-lg border border-[#e7e5e4]">
            <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5e5e5e]">
              Step 5 of 6 Active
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

          {/* Step 4 (Completed) */}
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

          {/* Step 5 (Active) */}
          <div className="flex items-center gap-2 bg-[#0c0a09] text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-[#0c0a09] flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs">
              5
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Current Step
              </span>
              <span className="block text-xs truncate font-bold text-white">
                Dates &amp; Limits
              </span>
            </div>
          </div>

          {/* Step 6 (Upcoming) */}
          <div className="flex items-center gap-2 bg-stone-50 border border-stone-200/60 px-3 py-2 rounded-lg text-stone-400 opacity-60">
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-500 flex items-center justify-center text-xs font-medium shrink-0">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider font-semibold">
                Final Step
              </span>
              <span className="block text-xs truncate font-medium text-stone-500">
                Check &amp; Start
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Configuration (8 cols) & Right Summary (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CONFIGURATION FORM (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Section 1: When Will This Offer Run? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 01
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Schedule &amp; Duration
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                    calendar_month
                  </span>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                    1. When Will This Offer Run?
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Choose the start and end dates for this points offer.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider border border-[#e7e5e4]">
                Required
              </span>
            </div>

            {/* Schedule Options Radio Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {/* Option 1: Start Now */}
              <label
                onClick={() => handleSelectScheduleType("immediate")}
                className={`cursor-pointer flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                  scheduleType === "immediate"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                }`}
              >
                <input
                  type="radio"
                  name="schedule_type"
                  checked={scheduleType === "immediate"}
                  onChange={() => handleSelectScheduleType("immediate")}
                  className="mt-0.5 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Start Now
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Launches immediately upon saving
                  </p>
                </div>
              </label>

              {/* Option 2: Choose Start & End Dates */}
              <label
                onClick={() => handleSelectScheduleType("range")}
                className={`cursor-pointer flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                  scheduleType === "range"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                }`}
              >
                <input
                  type="radio"
                  name="schedule_type"
                  checked={scheduleType === "range"}
                  onChange={() => handleSelectScheduleType("range")}
                  className="mt-0.5 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Choose Start &amp; End Dates
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Finite scheduled period
                  </p>
                </div>
              </label>

              {/* Option 3: No End Date */}
              <label
                onClick={() => handleSelectScheduleType("ongoing")}
                className={`cursor-pointer flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
                  scheduleType === "ongoing"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                }`}
              >
                <input
                  type="radio"
                  name="schedule_type"
                  checked={scheduleType === "ongoing"}
                  onChange={() => handleSelectScheduleType("ongoing")}
                  className="mt-0.5 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    No End Date
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Runs until turned off manually
                  </p>
                </div>
              </label>
            </div>

            {/* Date & Time Pickers Grid */}
            <div className="p-4 sm:p-5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Start Date & Time (Locked to current date/time when Start Now is selected) */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Start Date &amp; Time
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="date"
                        value={startDate}
                        disabled={scheduleType === "immediate"}
                        onChange={(e) =>
                          updateWizardState({ startDate: e.target.value })
                        }
                        className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer disabled:opacity-75 disabled:bg-stone-100 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="w-32">
                      <TimePickerInput
                        value={step5StartTime}
                        disabled={scheduleType === "immediate"}
                        onChange={(val) =>
                          updateWizardState({ step5StartTime: val })
                        }
                        countryCode={countryCode}
                      />
                    </div>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">
                    {scheduleType === "immediate"
                      ? `Live Now • Timezone: ${timezoneLabel}`
                      : `Timezone: ${timezoneLabel}`}
                  </span>
                </div>

                {/* End Date & Time (Enabled unless No End Date / ongoing is selected) */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    End Date &amp; Time
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="date"
                        value={endDate}
                        min={startDate}
                        disabled={scheduleType === "ongoing"}
                        onChange={(e) =>
                          updateWizardState({ endDate: e.target.value })
                        }
                        className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer disabled:opacity-50 disabled:bg-stone-100 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="w-32">
                      <TimePickerInput
                        value={step5EndTime}
                        disabled={scheduleType === "ongoing"}
                        onChange={(val) =>
                          updateWizardState({ step5EndTime: val })
                        }
                        countryCode={countryCode}
                      />
                    </div>
                  </div>
                  <span className="text-[11px] text-[#0c0a09] font-semibold">
                    {durationText}
                  </span>
                </div>
              </div>
            </div>

            {/* Banner Explanation */}
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60 text-xs text-[#5e5e5e]">
              <span className="material-symbols-outlined text-[#0c0a09] text-[18px] shrink-0 mt-0.5">
                info
              </span>
              <p className="leading-relaxed">
                <strong className="text-[#0c0a09] font-semibold">
                  What happens after the end date:
                </strong>{" "}
                Customers will no longer earn bonus points, but any points they
                already earned stay safely in their loyalty account.
              </p>
            </div>
          </div>

          {/* Section 2: Total Campaign Usage Limits */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 02
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Safety Guardrails
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                    tune
                  </span>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                    2. Total Points and Order Limits
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Set an overall limit on how many orders or points can be given
                  across all restaurant branches.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider border border-[#e7e5e4]">
                Safety Guardrail
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Max Orders */}
              <div className="bg-[#faf2ee] p-4 rounded-xl border border-[#e7e5e4] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Total Number of Orders
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        id="unlimited_orders"
                        checked={unlimitedOrders}
                        onChange={(e) =>
                          updateWizardState({
                            unlimitedOrders: e.target.checked,
                          })
                        }
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer rounded"
                      />
                      <label
                        htmlFor="unlimited_orders"
                        className="text-xs text-[#5e5e5e] cursor-pointer select-none"
                      >
                        No limit
                      </label>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5e5e5e] mb-3">
                    Cap checkout transactions eligible for bonus.
                  </p>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    disabled={unlimitedOrders}
                    value={unlimitedOrders ? "" : maxTotalOrders}
                    placeholder={unlimitedOrders ? "Unlimited" : "1,000"}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateWizardState({
                        maxTotalOrders:
                          v === "" ? "" : Math.max(0, parseInt(v, 10) || 0),
                      });
                    }}
                    onBlur={() => {
                      if (
                        !unlimitedOrders &&
                        (maxTotalOrders === "" || isNaN(Number(maxTotalOrders)))
                      ) {
                        updateWizardState({ maxTotalOrders: 1000 });
                      }
                    }}
                    className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-bold text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all disabled:bg-stone-100 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <span className="absolute right-3 top-2.5 text-[10px] uppercase font-bold tracking-wider text-[#7a716b] pointer-events-none">
                    Orders
                  </span>
                </div>
              </div>

              {/* Max Points Distributed */}
              <div className="bg-[#faf2ee] p-4 rounded-xl border border-[#e7e5e4] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Maximum Points Given
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        id="unlimited_points"
                        checked={unlimitedPoints}
                        onChange={(e) =>
                          updateWizardState({
                            unlimitedPoints: e.target.checked,
                          })
                        }
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer rounded"
                      />
                      <label
                        htmlFor="unlimited_points"
                        className="text-xs text-[#5e5e5e] cursor-pointer select-none"
                      >
                        No limit
                      </label>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5e5e5e] mb-3">
                    Financial exposure protection threshold.
                  </p>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    disabled={unlimitedPoints}
                    value={unlimitedPoints ? "" : maxTotalPoints}
                    placeholder={unlimitedPoints ? "Unlimited" : "200,000"}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateWizardState({
                        maxTotalPoints:
                          v === "" ? "" : Math.max(0, parseInt(v, 10) || 0),
                      });
                    }}
                    onBlur={() => {
                      if (
                        !unlimitedPoints &&
                        (maxTotalPoints === "" || isNaN(Number(maxTotalPoints)))
                      ) {
                        updateWizardState({ maxTotalPoints: 200000 });
                      }
                    }}
                    className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-bold text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all disabled:bg-stone-100 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <span className="absolute right-3 top-2.5 text-[10px] uppercase font-bold tracking-wider text-[#7a716b] pointer-events-none">
                    Points
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[#5e5e5e] bg-[#faf2ee] px-3.5 py-2.5 rounded-lg border border-[#e7e5e4]/60">
              <span className="material-symbols-outlined text-[16px] text-[#0c0a09] shrink-0">
                autorenew
              </span>
              <span className="text-xs">
                This offer will automatically pause if the total points or
                orders limit is reached.
              </span>
            </div>
          </div>

          {/* Section 3: Per-Customer Limits */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Section 03
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Customer Frequency
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                    person_check
                  </span>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                    3. How Many Times Can One Customer Get Points?
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Control how many times a single customer can earn points from
                  this offer.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {/* Radio 1: Once */}
              <label
                onClick={() => updateWizardState({ customerLimitType: "once" })}
                className={`cursor-pointer flex items-center justify-between p-3.5 rounded-xl border transition-all ${
                  customerLimitType === "once"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/40"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="customer_limit"
                    checked={customerLimitType === "once"}
                    onChange={() =>
                      updateWizardState({ customerLimitType: "once" })
                    }
                    className="accent-[#0c0a09] w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-[#0c0a09]">
                    Only once per customer
                  </span>
                </div>
                <span className="text-[11px] text-[#5e5e5e]">
                  Great for first-time customer bonuses
                </span>
              </label>

              {/* Radio 2: Multiple */}
              <label
                onClick={() =>
                  updateWizardState({ customerLimitType: "multiple" })
                }
                className={`cursor-pointer flex items-center justify-between p-3.5 rounded-xl border transition-all ${
                  customerLimitType === "multiple"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/40"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="customer_limit"
                    checked={customerLimitType === "multiple"}
                    onChange={() =>
                      updateWizardState({ customerLimitType: "multiple" })
                    }
                    className="accent-[#0c0a09] w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Multiple times per customer
                  </span>
                </div>
                <span className="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#0c0a09] text-white">
                  Great for regular spending offers
                </span>
              </label>
            </div>

            {/* Sub-controls for Multiple */}
            {customerLimitType === "multiple" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#faf2ee] border border-[#e7e5e4]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#0c0a09]">
                      How many times per day?
                    </label>
                    <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Anti-Gaming
                    </span>
                  </div>
                  <div className="relative">
                    <select
                      value={ordersPerDayLimit}
                      onChange={(e) =>
                        updateWizardState({
                          ordersPerDayLimit:
                            e.target.value === "unlimited"
                              ? "unlimited"
                              : parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer appearance-none"
                    >
                      <option value="1">1 order per day</option>
                      <option value="2">2 orders per day</option>
                      <option value="unlimited">Unlimited per day</option>
                    </select>
                    <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[#7a716b] text-[18px] pointer-events-none">
                      expand_more
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">
                    Prevents splitting bills during a single meal.
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-[#0c0a09]">
                    Total times per customer?
                  </label>
                  <div className="relative">
                    <select
                      value={totalOrdersPerCustomer}
                      onChange={(e) =>
                        updateWizardState({
                          totalOrdersPerCustomer:
                            e.target.value === "unlimited"
                              ? "unlimited"
                              : parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm px-3 py-2 rounded-lg shadow-2xs focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer appearance-none"
                    >
                      <option value="10">10 times during this offer</option>
                      <option value="5">5 times during this offer</option>
                      <option value="3">3 times during this offer</option>
                      <option value="unlimited">
                        Unlimited during this offer
                      </option>
                    </select>
                    <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-[#7a716b] text-[18px] pointer-events-none">
                      expand_more
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">
                    Resets if rule is renewed or duplicated.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Rule Status on Completion */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center shrink-0 text-[#0c0a09]">
                <span className="material-symbols-outlined text-[22px]">
                  verified
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09]">
                    Status when saved:
                  </h3>
                  <span className="bg-[#0c0a09] text-white text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded">
                    {scheduleType === "immediate"
                      ? "ACTIVE IMMEDIATELY"
                      : "SCHEDULED"}
                  </span>
                </div>
                <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                  {scheduleType === "immediate"
                    ? "Will start immediately upon activation."
                    : `Will start automatically on ${formatIsoToCountryDate(
                        startDate,
                        countryCode,
                      )} at ${step5StartTime} (${timezoneLabel.split(" ")[0]}).`}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none bg-[#faf2ee] px-3.5 py-2.5 rounded-xl border border-[#e7e5e4] w-full md:w-auto">
              <input
                type="checkbox"
                checked={autoActivateOnStart}
                onChange={(e) =>
                  updateWizardState({ autoActivateOnStart: e.target.checked })
                }
                className="w-4 h-4 accent-[#0c0a09] rounded cursor-pointer"
              />
              <span className="text-xs font-semibold text-[#0c0a09]">
                Start offer automatically on{" "}
                {formatIsoToCountryDate(startDate, countryCode)} at{" "}
                {step5StartTime}
              </span>
            </label>
          </div>

          {/* Bottom Navigation Tier */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Link
              href={getStepUrl(4)}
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
                onClick={handleContinue}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold shadow-xs transition-opacity cursor-pointer active:scale-[0.98]"
              >
                <span>Continue to Check &amp; Start</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR: LIVE RULE SUMMARY (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="sticky top-20 bg-white rounded-xl p-5 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  receipt_long
                </span>
                <h3 className="font-serif text-base sm:text-lg font-semibold text-[#0c0a09]">
                  Live Summary
                </h3>
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] text-[#5e5e5e] border border-[#e7e5e4]">
                DRAFT
              </span>
            </div>

            {/* Offer Name */}
            <div className="bg-[#faf2ee] p-3.5 rounded-xl border border-[#e7e5e4]">
              <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                Offer Name
              </span>
              <p className="font-serif text-base font-semibold text-[#0c0a09] mt-0.5">
                {wizardState.ruleName || "High Value Order Bonus"}
              </p>
              <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                Category: Premium Dining Tier Acceleration
              </p>
            </div>

            {/* Progress Bar Mini */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-[#5e5e5e]">
                  Setup Progress
                </span>
                <span className="font-bold text-[#0c0a09]">83%</span>
              </div>
              <div className="w-full bg-[#faf2ee] h-2 rounded-full overflow-hidden border border-[#e7e5e4]/60">
                <div
                  className="bg-[#0c0a09] h-full rounded-full transition-all duration-300"
                  style={{ width: "83%" }}
                />
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Step 5 of 6 (83%)
              </span>
            </div>

            {/* Configured Specs Breakdown */}
            <div className="flex flex-col gap-2.5 pt-1">
              {/* When It Runs */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px] mt-0.5 shrink-0">
                  event
                </span>
                <div className="min-w-0 flex-1">
                  <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                    When It Runs
                  </span>
                  <p className="text-xs font-bold text-[#0c0a09] mt-0.5 truncate">
                    {scheduleType === "immediate"
                      ? "Immediate Launch"
                      : scheduleType === "ongoing"
                        ? `Starts ${formatIsoToCountryDate(startDate, countryCode)}`
                        : `${formatIsoToCountryDate(
                            startDate,
                            countryCode,
                          )} – ${formatIsoToCountryDate(endDate, countryCode)}`}
                  </p>
                  <p className="text-[11px] text-[#0c0a09] font-medium">
                    {durationText}
                  </p>
                </div>
              </div>

              {/* Total Limits */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px] mt-0.5 shrink-0">
                  pie_chart
                </span>
                <div className="min-w-0 flex-1">
                  <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                    Total Limit
                  </span>
                  <p className="text-xs font-bold text-[#0c0a09] mt-0.5">
                    {unlimitedOrders
                      ? "Unlimited orders"
                      : `${(Number(maxTotalOrders) || 0).toLocaleString()} orders max`}
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    {unlimitedPoints
                      ? "Unlimited Points total budget"
                      : `${(Number(maxTotalPoints) || 0).toLocaleString()} Points total budget`}
                  </p>
                </div>
              </div>

              {/* Per-Customer Limit */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px] mt-0.5 shrink-0">
                  repeat
                </span>
                <div className="min-w-0 flex-1">
                  <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                    Per-Customer Limit
                  </span>
                  <p className="text-xs font-bold text-[#0c0a09] mt-0.5">
                    {customerLimitType === "once"
                      ? "1 order per customer"
                      : totalOrdersPerCustomer === "unlimited"
                        ? "Unlimited orders"
                        : `Up to ${totalOrdersPerCustomer} orders`}
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    {customerLimitType === "once"
                      ? "First-time incentive only"
                      : ordersPerDayLimit === "unlimited"
                        ? "Unlimited orders per day"
                        : `Max ${ordersPerDayLimit} order${ordersPerDayLimit > 1 ? "s" : ""} per day`}
                  </p>
                </div>
              </div>

              {/* Eligible Branches & Order Types */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]/60">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px] mt-0.5 shrink-0">
                  storefront
                </span>
                <div className="min-w-0 flex-1">
                  <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                    Eligible Branches
                  </span>
                  <p className="text-xs font-bold text-[#0c0a09] mt-0.5 truncate">
                    {wizardState.branchScope === "all"
                      ? `${orgName} (All Locations)`
                      : `${wizardState.selectedBranches.length} Selected Branches`}
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    {orderTypesSummary} ({currencySymbol}
                    {wizardState.minOrderSpend.toLocaleString()} minimum bill)
                  </p>
                </div>
              </div>
            </div>

            {/* Global Expiry Callout */}
            <div className="bg-[#faf2ee] p-3 rounded-lg border border-[#e7e5e4]/60 flex items-start gap-2">
              <span className="material-symbols-outlined text-[#0c0a09] text-[16px] shrink-0 mt-0.5">
                info
              </span>
              <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                <strong className="text-[#0c0a09] font-medium">Note:</strong>{" "}
                Global points expiration (90 days) applies to balances and is
                managed in{" "}
                <Link
                  href="/marketplace/loyalty"
                  className="text-[#0c0a09] underline font-medium"
                >
                  Loyalty Settings
                </Link>
                .
              </p>
            </div>

            {/* Visual Decorative Card */}
            <div className="relative rounded-xl overflow-hidden h-28 bg-[#0c0a09] mt-1 shadow-2xs border border-[#e7e5e4]">
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-3.5">
                <p className="text-[10px] uppercase font-bold tracking-wider text-white">
                  PREST Fine Dine Guest Recognition
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
