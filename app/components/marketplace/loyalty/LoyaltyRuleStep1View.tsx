"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";

import {
  useLoyaltyWizard,
  CustomerSegment,
  clearLoyaltyWizardDraftStorage,
} from "./LoyaltyWizardContext";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

export type { CustomerSegment };

interface SuggestionChip {
  label: string;
  defaultName: string;
}

const SUGGESTIONS: SuggestionChip[] = [
  { label: "Regular Order Points", defaultName: "Regular Order Points" },
  { label: "First Order Bonus", defaultName: "First Order Bonus" },
  { label: "Weekend Extra Points", defaultName: "Weekend Extra Points" },
  { label: "High Value Order Bonus", defaultName: "High Value Order Bonus" },
  {
    label: "Returning Customer Bonus",
    defaultName: "Returning Customer Bonus",
  },
];

export function LoyaltyRuleStep1View() {
  const router = useRouter();

  // Unified Wizard State
  const {
    state: wizardState,
    updateState: updateWizardState,
    saveDraftToBackend,
    getStepUrl,
  } = useLoyaltyWizard();

  const ruleName = wizardState.ruleName;
  const ruleDescription = wizardState.ruleDescription;
  const selectedSegment = wizardState.customerSegment;
  const selectedCustomerPhones = wizardState.selectedCustomerPhones || [];

  const setRuleName = (val: string) => updateWizardState({ ruleName: val });
  const setRuleDescription = (val: string) =>
    updateWizardState({ ruleDescription: val });
  const setSelectedSegment = (val: CustomerSegment) =>
    updateWizardState({ customerSegment: val });
  const setSelectedCustomerPhones = (phones: string[]) =>
    updateWizardState({ selectedCustomerPhones: phones });

  const [isSaving, setIsSaving] = useState(false);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");

  // Dynamic Store info
  const organizations = useQuery(api.organizations.list);
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";
  const storeCustomersRaw = useQuery(
    (api.loyalty as any).listStoreCustomers,
    activeOrg?._id ? { explicitOrgId: activeOrg._id } : {},
  );
  const storeCustomers: Array<{
    phoneKey: string;
    phone: string;
    name: string;
    email?: string;
    ordersCount: number;
    pointsBalance: number;
  }> = Array.isArray(storeCustomersRaw) ? storeCustomersRaw : [];

  const filteredStoreCustomers = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    if (!q) return storeCustomers;
    return storeCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.phoneKey.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)),
    );
  }, [storeCustomers, customerSearchQuery]);

  const toggleCustomerSelection = (phoneKey: string) => {
    if (selectedCustomerPhones.includes(phoneKey)) {
      setSelectedCustomerPhones(
        selectedCustomerPhones.filter((p) => p !== phoneKey),
      );
    } else {
      setSelectedCustomerPhones([...selectedCustomerPhones, phoneKey]);
    }
  };

  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const master = useLoyaltyMasterSettings(activeOrg?._id);

  // Segment labels for display
  const segmentLabels: Record<
    CustomerSegment,
    { title: string; subtitle: string }
  > = {
    all: {
      title: "Everyone",
      subtitle: `Any customer ordering at ${orgName}`,
    },
    first_time: {
      title: "First-Time Customers",
      subtitle: `Diners placing their very first order at ${orgName}`,
    },
    returning: {
      title: "Returning Customers",
      subtitle: `Diners who have ordered at least once before at ${orgName}`,
    },
    loyalty_members: {
      title: "Loyalty Members",
      subtitle: `Coming soon — Store rewards member tiers`,
    },
    selected_custom: {
      title:
        selectedCustomerPhones.length > 0
          ? `Selected Customers (${selectedCustomerPhones.length})`
          : "Selected Customers",
      subtitle:
        selectedCustomerPhones.length > 0
          ? `${selectedCustomerPhones.length} customer${selectedCustomerPhones.length > 1 ? "s" : ""} selected for this offer`
          : `Choose specific customers from your directory`,
    },
  };

  // Save draft action
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(1);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        statusText: "Draft Rule Saved (Step 1)",
        configuration: {
          draftRule: {
            step: 1,
            ruleName,
            ruleDescription,
            customerSegment: selectedSegment,
            selectedCustomerPhones,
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

  // Continue to Step 2
  const handleContinue = async () => {
    const savedRuleId = await saveDraftToBackend(1);
    router.push(getStepUrl(2, savedRuleId));
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pt-2">
        <div className="flex flex-col">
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
              Step 1 of 6
            </span>
          </div>
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            Create New Points Rule
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
            Choose a name and customer qualification criteria for this points
            offer.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-end">
          <button
            type="button"
            onClick={() => {
              clearLoyaltyWizardDraftStorage();
              router.push("/marketplace/loyalty");
            }}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-stone-200/80 text-stone-800 shadow-xs hover:bg-stone-50 transition-colors text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">
              bookmark_border
            </span>
            <span>{isSaving ? "Saving..." : "Save as Draft"}</span>
          </button>
        </div>
      </div>

      {/* 6-Step Stepper Progress Bar */}
      <div className="w-full bg-white rounded-xl shadow-xs border border-stone-200/70 p-3 sm:p-4 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-3 items-center">
          {/* Step 1: Active */}
          <div className="flex items-center gap-2 bg-black text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-black flex items-center justify-center text-xs font-bold shrink-0">
              1
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Step 1
              </span>
              <span className="block text-xs truncate font-semibold">
                Name &amp; Guests
              </span>
            </div>
          </div>

          {/* Step 2 */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(2))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-400 bg-stone-50 border border-stone-100 hover:bg-stone-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-semibold shrink-0">
              2
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 2
              </span>
              <span className="block text-xs truncate text-stone-600 font-medium">
                How They Earn
              </span>
            </div>
          </button>

          {/* Step 3 */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(3))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-400 bg-stone-50 border border-stone-100 hover:bg-stone-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-semibold shrink-0">
              3
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 3
              </span>
              <span className="block text-xs truncate text-stone-600 font-medium">
                Orders Count
              </span>
            </div>
          </button>

          {/* Step 4 */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(4))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-400 bg-stone-50 border border-stone-100 hover:bg-stone-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-semibold shrink-0">
              4
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 4
              </span>
              <span className="block text-xs truncate text-stone-600 font-medium">
                Thresholds
              </span>
            </div>
          </button>

          {/* Step 5 */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(5))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-400 bg-stone-50 border border-stone-100 hover:bg-stone-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-semibold shrink-0">
              5
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 5
              </span>
              <span className="block text-xs truncate text-stone-600 font-medium">
                Dates &amp; Caps
              </span>
            </div>
          </button>

          {/* Step 6 */}
          <button
            type="button"
            onClick={() => router.push(getStepUrl(6))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-400 bg-stone-50 border border-stone-100 hover:bg-stone-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-5 h-5 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-semibold shrink-0">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 6
              </span>
              <span className="block text-xs truncate text-stone-600 font-medium">
                Check &amp; Launch
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Main Content Layout (Form vs Live Rule Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Side: 8 Cols */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Section 1: Rule Details */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-stone-200/70">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-900">
                  1. Give Your Rule a Name
                </h2>
              </div>
              <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider bg-stone-100 px-2 py-0.5 rounded">
                Metadata
              </span>
            </div>

            <div className="space-y-4">
              {/* Rule Name Input */}
              <div>
                <label
                  className="block text-xs sm:text-sm font-semibold text-stone-900 mb-1"
                  htmlFor="rule-name-input"
                >
                  Rule Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    id="rule-name-input"
                    type="text"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="e.g. Festival Shopping Bonus"
                    className="w-full bg-stone-50 text-stone-900 text-xs sm:text-sm px-3.5 py-2.5 rounded-lg border border-stone-200 focus:outline-none focus:border-stone-900 focus:bg-white shadow-xs transition-colors"
                  />
                  <span className="material-symbols-outlined absolute right-3 top-2.5 text-stone-400 text-[18px]">
                    drive_file_rename_outline
                  </span>
                </div>

                {/* Quick Suggestion Chips */}
                <div className="mt-2.5 flex flex-wrap gap-1.5 items-center">
                  <span className="text-[10px] uppercase font-bold text-stone-500 mr-1 tracking-wider">
                    Suggestions:
                  </span>
                  {SUGGESTIONS.map((chip, idx) => {
                    const isSelected = ruleName === chip.defaultName;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setRuleName(chip.defaultName)}
                        className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-black text-white font-semibold shadow-xs"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description Textarea */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    className="text-xs sm:text-sm font-semibold text-stone-900"
                    htmlFor="rule-desc-input"
                  >
                    Short Description (Optional)
                  </label>
                  <span className="text-xs text-stone-400">Optional</span>
                </div>
                <textarea
                  id="rule-desc-input"
                  rows={3}
                  value={ruleDescription}
                  onChange={(e) => setRuleDescription(e.target.value)}
                  placeholder={`For example: Customers get 200 points when they spend ${currencySymbol}2,000 or more.`}
                  className="w-full bg-stone-50 text-stone-900 text-xs sm:text-sm px-3.5 py-2.5 rounded-lg border border-stone-200 focus:outline-none focus:border-stone-900 focus:bg-white shadow-xs transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Which Customers Should Receive These Points? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-stone-200/70">
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#0c0a09]" />
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-900">
                  2. Which Customers Should Get These Points?
                </h2>
              </div>
              <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider bg-stone-100 px-2 py-0.5 rounded">
                Segmentation
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-600 mb-4">
              Choose who qualifies to receive points on their restaurant bill.
            </p>

            {/* Customer Segments Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {/* 1. Everyone */}
              <div
                onClick={() => setSelectedSegment("all")}
                className={`cursor-pointer rounded-xl p-4 shadow-xs relative flex flex-col justify-between h-38 transition-all ${
                  selectedSegment === "all"
                    ? "bg-black text-white shadow-md active:scale-[0.99]"
                    : "bg-stone-50 hover:bg-stone-100/80 border border-stone-200/60 text-stone-900"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      selectedSegment === "all"
                        ? "bg-white/20 text-white"
                        : "bg-stone-200 text-stone-900"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      public
                    </span>
                  </div>
                  {selectedSegment === "all" && (
                    <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[14px] font-bold">
                        check
                      </span>
                    </span>
                  )}
                </div>
                <div>
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      selectedSegment === "all"
                        ? "text-white"
                        : "text-stone-900"
                    }`}
                  >
                    Everyone
                  </p>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 line-clamp-2 ${
                      selectedSegment === "all"
                        ? "text-stone-300"
                        : "text-stone-500"
                    }`}
                  >
                    Every customer who places an order.
                  </p>
                </div>
              </div>

              {/* 2. First-Time Customers */}
              <div
                onClick={() => setSelectedSegment("first_time")}
                className={`cursor-pointer rounded-xl p-4 shadow-xs relative flex flex-col justify-between h-38 transition-all ${
                  selectedSegment === "first_time"
                    ? "bg-black text-white shadow-md active:scale-[0.99]"
                    : "bg-stone-50 hover:bg-stone-100/80 border border-stone-200/60 text-stone-900"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      selectedSegment === "first_time"
                        ? "bg-white/20 text-white"
                        : "bg-stone-200 text-stone-900"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      person_add
                    </span>
                  </div>
                  {selectedSegment === "first_time" && (
                    <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[14px] font-bold">
                        check
                      </span>
                    </span>
                  )}
                </div>
                <div>
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      selectedSegment === "first_time"
                        ? "text-white"
                        : "text-stone-900"
                    }`}
                  >
                    First-Time Customers
                  </p>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 line-clamp-2 ${
                      selectedSegment === "first_time"
                        ? "text-stone-300"
                        : "text-stone-500"
                    }`}
                  >
                    Customers placing their very first order.
                  </p>
                </div>
              </div>

              {/* 3. Returning Customers */}
              <div
                onClick={() => setSelectedSegment("returning")}
                className={`cursor-pointer rounded-xl p-4 shadow-xs relative flex flex-col justify-between h-38 transition-all ${
                  selectedSegment === "returning"
                    ? "bg-black text-white shadow-md active:scale-[0.99]"
                    : "bg-stone-50 hover:bg-stone-100/80 border border-stone-200/60 text-stone-900"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      selectedSegment === "returning"
                        ? "bg-white/20 text-white"
                        : "bg-stone-200 text-stone-900"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      replay
                    </span>
                  </div>
                  {selectedSegment === "returning" && (
                    <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[14px] font-bold">
                        check
                      </span>
                    </span>
                  )}
                </div>
                <div>
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      selectedSegment === "returning"
                        ? "text-white"
                        : "text-stone-900"
                    }`}
                  >
                    Returning Customers
                  </p>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 line-clamp-2 ${
                      selectedSegment === "returning"
                        ? "text-stone-300"
                        : "text-stone-500"
                    }`}
                  >
                    Customers who have ordered at least once before.
                  </p>
                </div>
              </div>

              {/* 4. Loyalty Members (Coming Soon) */}
              <div
                aria-disabled="true"
                className="rounded-xl p-4 shadow-2xs relative flex flex-col justify-between h-38 bg-stone-100/70 border border-stone-200/50 opacity-60 cursor-not-allowed select-none"
              >
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded-lg bg-stone-200 flex items-center justify-center text-stone-500">
                    <span className="material-symbols-outlined text-[20px]">
                      military_tech
                    </span>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[9px] uppercase tracking-wider bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded font-bold">
                      Coming Soon
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-stone-400">
                      V2 Feature
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-stone-600">
                    Loyalty Members
                  </p>
                  <p className="text-[11px] sm:text-xs mt-0.5 line-clamp-2 text-stone-400">
                    Customers registered in your loyalty program.
                  </p>
                </div>
              </div>

              {/* 5. Selected Customers */}
              <div
                onClick={() => {
                  setSelectedSegment("selected_custom");
                  setCustomerDropdownOpen(true);
                }}
                className={`cursor-pointer rounded-xl p-4 shadow-xs relative flex flex-col justify-between h-38 transition-all ${
                  selectedSegment === "selected_custom"
                    ? "bg-black text-white shadow-md active:scale-[0.99]"
                    : "bg-stone-50 hover:bg-stone-100/80 border border-stone-200/60 text-stone-900"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      selectedSegment === "selected_custom"
                        ? "bg-white/20 text-white"
                        : "bg-stone-200 text-stone-900"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      manage_accounts
                    </span>
                  </div>
                  {selectedSegment === "selected_custom" && (
                    <span className="w-5 h-5 rounded-full bg-[#0c0a09] text-white flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[14px] font-bold">
                        check
                      </span>
                    </span>
                  )}
                </div>
                <div>
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      selectedSegment === "selected_custom"
                        ? "text-white"
                        : "text-stone-900"
                    }`}
                  >
                    Selected Customers
                  </p>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 line-clamp-2 ${
                      selectedSegment === "selected_custom"
                        ? "text-stone-300"
                        : "text-stone-500"
                    }`}
                  >
                    {selectedSegment === "selected_custom" &&
                    selectedCustomerPhones.length > 0
                      ? `${selectedCustomerPhones.length} customer${selectedCustomerPhones.length > 1 ? "s" : ""} chosen`
                      : "Choose specific customers from directory."}
                  </p>
                </div>
              </div>

              {/* 6. Subscription Members (Disabled Roadmap) */}
              <div className="rounded-xl p-4 shadow-2xs relative flex flex-col justify-between h-38 bg-stone-100/70 border border-stone-200/50 opacity-60 cursor-not-allowed">
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded-lg bg-stone-200 flex items-center justify-center text-stone-500">
                    <span className="material-symbols-outlined text-[20px]">
                      card_membership
                    </span>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[9px] uppercase tracking-wider bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded font-bold">
                      Coming Soon
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-stone-400">
                      V2 Feature
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-stone-600">
                    Subscription Members
                  </p>
                  <p className="text-[11px] sm:text-xs text-stone-400 mt-0.5 line-clamp-2">
                    Customers with an active VIP subscription tier.
                  </p>
                </div>
              </div>
            </div>

            {/* Selected Customers Directory Dropdown Picker */}
            {selectedSegment === "selected_custom" && (
              <div className="mt-4 p-4 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Select Customers from Directory
                    </h3>
                    <p className="text-[11px] text-[#5e5e5e]">
                      Only orders matching selected customer phone numbers will
                      earn points across Cashier &amp; Online/QR.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#0c0a09] text-white">
                      {selectedCustomerPhones.length} Selected
                    </span>
                    {storeCustomers.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCustomerPhones(
                            storeCustomers.map((c) => c.phoneKey),
                          )
                        }
                        className="text-[11px] font-semibold text-[#0c0a09] hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                    )}
                    {selectedCustomerPhones.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCustomerPhones([])}
                        className="text-[11px] font-semibold text-stone-500 hover:text-stone-900 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Dropdown Toggle Control */}
                <button
                  type="button"
                  onClick={() =>
                    setCustomerDropdownOpen((prev) => !prev)
                  }
                  className="w-full flex items-center justify-between gap-2 bg-white border border-[#e7e5e4] hover:border-[#0c0a09] px-3.5 py-2.5 rounded-lg text-xs sm:text-sm text-[#0c0a09] font-medium shadow-2xs transition-colors cursor-pointer"
                >
                  <span className="truncate">
                    {selectedCustomerPhones.length === 0
                      ? "Click to choose customers from your restaurant..."
                      : `${selectedCustomerPhones.length} customer${selectedCustomerPhones.length > 1 ? "s" : ""} selected`}
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-[#7a716b] shrink-0">
                    {customerDropdownOpen ? "expand_less" : "expand_more"}
                  </span>
                </button>

                {/* Open Multi-Select Dropdown Panel */}
                {customerDropdownOpen && (
                  <div className="bg-white border border-[#e7e5e4] rounded-xl shadow-sm overflow-hidden">
                    <div className="p-2.5 border-b border-stone-100 flex items-center gap-2 bg-stone-50/70">
                      <span className="material-symbols-outlined text-[16px] text-stone-400">
                        search
                      </span>
                      <input
                        type="text"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="Search by customer name or phone number..."
                        className="w-full bg-transparent text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none"
                      />
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-stone-100">
                      {filteredStoreCustomers.length === 0 ? (
                        <div className="p-4 text-center text-xs text-stone-500">
                          {storeCustomers.length === 0
                            ? "No customers found in your directory yet."
                            : "No customers match your search."}
                        </div>
                      ) : (
                        filteredStoreCustomers.map((cust) => {
                          const isChecked = selectedCustomerPhones.includes(
                            cust.phoneKey,
                          );
                          return (
                            <label
                              key={cust.phoneKey}
                              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                isChecked
                                  ? "bg-[#faf2ee]/80"
                                  : "hover:bg-stone-50"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    toggleCustomerSelection(cust.phoneKey)
                                  }
                                  className="w-4 h-4 accent-[#0c0a09] rounded cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-stone-900 truncate">
                                    {cust.name}
                                  </p>
                                  <p className="text-[11px] text-stone-500 truncate">
                                    {cust.phone}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-semibold text-stone-500">
                                {cust.ordersCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200/70">
                                    {cust.ordersCount} order
                                    {cust.ordersCount > 1 ? "s" : ""}
                                  </span>
                                )}
                                {cust.pointsBalance > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {cust.pointsBalance} pts
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* Selected Customer Chips */}
                {selectedCustomerPhones.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCustomerPhones.map((phoneKey) => {
                      const found = storeCustomers.find(
                        (c) => c.phoneKey === phoneKey,
                      );
                      return (
                        <span
                          key={phoneKey}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#e7e5e4] text-[11px] font-medium text-[#0c0a09]"
                        >
                          <span>
                            {found && found.name !== "Valued Guest"
                              ? `${found.name} (${found.phone})`
                              : phoneKey}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCustomerSelection(phoneKey)}
                            aria-label={`Remove ${phoneKey}`}
                            className="text-stone-400 hover:text-stone-900 cursor-pointer flex items-center"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              close
                            </span>
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {selectedCustomerPhones.length === 0 && (
                  <p className="text-[11px] text-amber-700 font-medium">
                    Select at least 1 customer above so qualifying orders earn
                    points.
                  </p>
                )}
              </div>
            )}

            {/* Eligibility Notice Banner */}
            <div className="mt-4 p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 flex items-start gap-2.5 text-stone-800">
              <span className="material-symbols-outlined text-blue-600 text-[20px] shrink-0 mt-0.5">
                info
              </span>
              <div className="text-xs leading-relaxed text-stone-700">
                <strong className="text-stone-900">Eligibility Notice:</strong>{" "}
                {selectedSegment === "all" ? (
                  <>
                    Choosing{" "}
                    <strong className="text-stone-900">Everyone</strong> means
                    anyone dining in, ordering takeaway, or ordering table QR
                    can earn points when they reach the required bill amount.
                  </>
                ) : (
                  <>
                    Only guests categorized under{" "}
                    <strong className="text-stone-900">
                      {segmentLabels[selectedSegment].title}
                    </strong>{" "}
                    will be rewarded points upon checkout.
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Wizard Navigation Controls */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                clearLoyaltyWizardDraftStorage();
                router.push("/marketplace/loyalty");
              }}
              className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving}
                className="px-4 py-2 rounded-lg bg-white border border-stone-200/80 text-stone-800 shadow-xs hover:bg-stone-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save as Draft"}
              </button>
              <button
                type="button"
                onClick={handleContinue}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-black text-white hover:bg-stone-800 text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer active:scale-[0.98]"
              >
                <span>Continue to How Customers Earn</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Rule Summary Card (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Live Configuration Manifest */}
          <div className="bg-white rounded-xl shadow-xs border border-stone-200/70 p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-stone-900 text-[20px]">
                  fact_check
                </span>
                <h3 className="font-serif text-base sm:text-lg font-bold text-stone-900">
                  Live Summary
                </h3>
              </div>
              <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-stone-100 px-2 py-0.5 rounded">
                DRAFT
              </span>
            </div>

            <div className="space-y-3">
              {/* Param 1: Offer Name */}
              <div className="p-3 bg-stone-50 rounded-lg border border-stone-100">
                <span className="block text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-0.5">
                  Offer Name
                </span>
                <p className="text-xs sm:text-sm font-semibold text-stone-900 truncate">
                  {ruleName.trim() || "Untitled Points Rule"}
                </p>
              </div>

              {/* Param 2: Customers Included */}
              <div className="p-3 bg-stone-50 rounded-lg border border-stone-100">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                    Customers Included
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">
                    check_circle
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-stone-900">
                  {segmentLabels[selectedSegment].title}
                </p>
                <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                  {segmentLabels[selectedSegment].subtitle}
                </span>
              </div>

              {/* Param 3: How Customers Earn */}
              <div className="p-3 bg-stone-50/60 rounded-lg border border-dashed border-stone-200">
                <span className="block text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-0.5">
                  How Customers Earn
                </span>
                <div className="flex items-center gap-1.5 text-stone-500 text-xs italic">
                  <span className="material-symbols-outlined text-[15px]">
                    pending
                  </span>
                  <span>Not set yet (Next step)</span>
                </div>
              </div>

              {/* Param 4: Orders Included */}
              <div className="p-3 bg-stone-50/60 rounded-lg border border-dashed border-stone-200">
                <span className="block text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-0.5">
                  Orders Included
                </span>
                <div className="flex items-center gap-1.5 text-stone-500 text-xs italic">
                  <span className="material-symbols-outlined text-[15px]">
                    sync_alt
                  </span>
                  <span>All dining channels (Pending)</span>
                </div>
              </div>

              {/* Rule Pipeline Status */}
              <div className="pt-2 flex items-center justify-between text-xs text-stone-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0c0a09] animate-pulse" />
                  <span className="font-medium">Setup Progress</span>
                </div>
                <span className="font-bold text-stone-900">Step 1 of 6</span>
              </div>

              {/* Progress mini-meter */}
              <div className="w-full bg-stone-50 rounded-lg p-3 border border-stone-100 flex items-center gap-3">
                <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                  <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-stone-200"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                    />
                    <path
                      className="text-black"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray="16.6, 100"
                      strokeLinecap="round"
                      strokeWidth="3.5"
                    />
                  </svg>
                  <span className="absolute text-[11px] font-bold text-stone-900">
                    16%
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900">
                    16% Completed
                  </p>
                  <p className="text-[11px] text-stone-500">
                    5 quick steps remaining
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Operational Insight Card */}
          <div className="bg-[#eff4ff]/60 rounded-xl p-4 border border-blue-100 shadow-xs">
            <div className="flex items-center gap-1.5 text-stone-900 mb-1">
              <span className="material-symbols-outlined text-[18px]">
                lightbulb
              </span>
              <span className="text-[10px] uppercase font-bold tracking-wider">
                Hospitality Insight
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              High-ticket bonuses motivate tables to add fine wine or curated
              desserts to breach the target tier.
            </p>
            <div className="mt-2.5 pt-2 border-t border-blue-100/60 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              <span className="text-[11px] text-stone-500 font-medium">
                Standard fine dine upsell average: +18.4%
              </span>
            </div>
          </div>

          {/* Currency & System Parameter Tag */}
          <div className="bg-white rounded-xl p-3.5 shadow-xs border border-stone-200/70 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center text-stone-900">
                <span className="material-symbols-outlined text-[18px]">
                  payments
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase font-bold tracking-wider text-stone-400">
                  Value of Points
                </span>
                <span className="block text-xs font-semibold text-stone-900">
                  {master.formatRatioLabel(currencySymbol, {
                    unit: "Points",
                    decimals: 2,
                  })}
                </span>
              </div>
            </div>
            <span className="text-[9px] uppercase font-bold tracking-wider bg-stone-100 text-stone-600 px-2 py-0.5 rounded">
              {master.isConfigured ? "Locked Setting" : "Fixed Rate"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
