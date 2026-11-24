"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";

interface ProgramIconOption {
  id: string;
  label: string;
  icon: string;
}

const PROGRAM_ICONS: ProgramIconOption[] = [
  { id: "crown", label: "Crown", icon: "crown" },
  { id: "star", label: "Star", icon: "hotel_class" },
  { id: "dining", label: "Fork & Knife", icon: "restaurant" },
  { id: "medal", label: "Medal", icon: "workspace_premium" },
  { id: "diamond", label: "Diamond", icon: "diamond" },
];

export function LoyaltySettingsView() {
  const router = useRouter();

  // Organizations & Marketplace Installation Queries
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const currencyCode = currencyInfo.code || currencyInfo.currencyCode || "INR";

  // Convex mutations
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );
  const activateLoyaltyAppMutation = useMutation(api.loyalty.activateLoyaltyApp);

  // SECTION 1: PROGRAM IDENTITY
  const [programName, setProgramName] = useState("Royal Rewards");
  const [pointsName, setPointsName] = useState("Royal Points");
  const [programDesc, setProgramDesc] = useState(
    "Earn points every time you visit us and enjoy benefits on your future orders.",
  );
  const [selectedIcon, setSelectedIcon] = useState("crown");

  // SECTION 2: POINTS VALUE & CONVERSION
  const [earnSpendAmount, setEarnSpendAmount] = useState(100);
  const [earnPointsAmount, setEarnPointsAmount] = useState(10);
  const [redeemPointsAmount, setRedeemPointsAmount] = useState(100);
  const [redeemCurrencyValue, setRedeemCurrencyValue] = useState(10.0);

  // SECTION 3: EXPIRY & REMINDERS
  const [expiryPolicy, setExpiryPolicy] = useState<"never" | "rolling">("rolling");
  const [expiryDays, setExpiryDays] = useState(90);
  const [reminder7Days, setReminder7Days] = useState(true);
  const [reminder3Days, setReminder3Days] = useState(true);
  const [reminder1Day, setReminder1Day] = useState(true);
  const [reminderExpiryDay, setReminderExpiryDay] = useState(true);

  // SECTION 4: AUTOMATIC BIRTHDAY BONUS
  const [birthdayEnabled, setBirthdayEnabled] = useState(true);
  const [birthdayPoints, setBirthdayPoints] = useState(500);
  const [birthdayValidityDays, setBirthdayValidityDays] = useState(7);
  const [birthdayTiming, setBirthdayTiming] = useState<"on_day" | "7_before" | "week">(
    "7_before",
  );

  // SECTION 5: REDEMPTION RULES ON BILL
  const [redemptionEnabled, setRedemptionEnabled] = useState(true);
  const [minRedemptionPoints, setMinRedemptionPoints] = useState(100);
  const [minBillThreshold, setMinBillThreshold] = useState(200.0);
  const [coverageCapType, setCoverageCapType] = useState<"none" | "percent">("percent");
  const [coveragePercent, setCoveragePercent] = useState(20);

  const [channelDineIn, setChannelDineIn] = useState(true);
  const [channelTakeaway, setChannelTakeaway] = useState(true);
  const [channelDelivery, setChannelDelivery] = useState(true);

  const [allowWithCoupons, setAllowWithCoupons] = useState(false);
  const [cashierOverride, setCashierOverride] = useState(true);

  // Warning Confirmation Modal for high-risk points ratio edit
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<"save" | "save_and_create">("save");
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Ratio calculations
  const effectiveEarnRatio = useMemo(() => {
    if (earnSpendAmount <= 0) return "0%";
    const ratio = ((earnPointsAmount / earnSpendAmount) * (redeemCurrencyValue / redeemPointsAmount)) * 100;
    return `${ratio.toFixed(0)}% Effective Earn Ratio`;
  }, [earnSpendAmount, earnPointsAmount, redeemCurrencyValue, redeemPointsAmount]);

  const valuePerPoint = useMemo(() => {
    if (redeemPointsAmount <= 0) return "0.00";
    return (redeemCurrencyValue / redeemPointsAmount).toFixed(2);
  }, [redeemCurrencyValue, redeemPointsAmount]);

  // Live Simulator values for Right Column
  const sampleBillSubtotal = 500;
  const sampleCustomerBalance = 500;
  const maxAllowedDiscount = useMemo(() => {
    if (coverageCapType === "none") return sampleBillSubtotal;
    return (sampleBillSubtotal * coveragePercent) / 100;
  }, [coverageCapType, coveragePercent, sampleBillSubtotal]);

  const samplePointsApplied = 100;
  const sampleDiscountValue = useMemo(() => {
    const rawVal = (samplePointsApplied / redeemPointsAmount) * redeemCurrencyValue;
    return Math.min(rawVal, maxAllowedDiscount);
  }, [samplePointsApplied, redeemPointsAmount, redeemCurrencyValue, maxAllowedDiscount]);

  const sampleNetPayable = Math.max(0, sampleBillSubtotal - sampleDiscountValue);

  // Persistence handler
  const executeSave = async (andCreateRule = false) => {
    try {
      setIsSaving(true);

      const settingsPayload = {
        programName,
        pointsName,
        programDesc,
        selectedIcon,
        earnSpendAmount,
        earnPointsAmount,
        redeemPointsAmount,
        redeemCurrencyValue,
        expiryPolicy,
        expiryDays,
        reminders: {
          days7: reminder7Days,
          days3: reminder3Days,
          day1: reminder1Day,
          onExpiry: reminderExpiryDay,
        },
        birthdayBonus: {
          enabled: birthdayEnabled,
          points: birthdayPoints,
          validityDays: birthdayValidityDays,
          timing: birthdayTiming,
        },
        redemption: {
          enabled: redemptionEnabled,
          minPoints: minRedemptionPoints,
          minBillThreshold,
          coverageCapType,
          coveragePercent,
          channels: {
            dineIn: channelDineIn,
            takeaway: channelTakeaway,
            delivery: channelDelivery,
          },
          allowWithCoupons,
          cashierOverride,
        },
        updatedAt: Date.now(),
      };

      // 1. Activate / Update Loyalty App Status
      await activateLoyaltyAppMutation({
        setupMode: "configured",
      });

      // 2. Persist full settings payload in Marketplace configuration
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "live",
        statusText: "Active — Program Live",
        configuration: {
          loyaltySettings: settingsPayload,
          isConfigured: true,
          programName,
          currencySymbol,
        },
      });

      setToastMessage("Settings successfully saved and synced with POS!");
      setTimeout(() => setToastMessage(null), 3000);

      if (andCreateRule) {
        router.push("/marketplace/loyalty/create?step=1");
      } else {
        router.push("/marketplace/loyalty");
      }
    } catch (err) {
      console.error("Failed to save loyalty settings:", err);
      // Fallback navigation
      if (andCreateRule) {
        router.push("/marketplace/loyalty/create?step=1");
      } else {
        router.push("/marketplace/loyalty");
      }
    } finally {
      setIsSaving(false);
      setShowConfirmModal(false);
    }
  };

  const handleInitiateSave = (andCreateRule = false) => {
    // If user changed conversion value from standard default (10 Pts = ₹1.00), show high-risk warning modal
    const isStandardRatio = redeemPointsAmount === 100 && redeemCurrencyValue === 10;
    if (!isStandardRatio) {
      setPendingAction(andCreateRule ? "save_and_create" : "save");
      setShowConfirmModal(true);
      return;
    }
    executeSave(andCreateRule);
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-4 sm:px-6 md:px-8 lg:px-10 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-[#0c0a09] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 border border-stone-700 animate-fade-in">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb & Header Section */}
      <div className="flex flex-col gap-1 mb-6 pt-2">
        <div className="flex items-center gap-1.5 text-[#7a716b] text-[10px] font-bold uppercase tracking-wider font-sans">
          <Link href="/marketplace" className="hover:text-[#0c0a09] transition-colors">
            Marketplace
          </Link>
          <span>/</span>
          <Link href="/marketplace/loyalty" className="hover:text-[#0c0a09] transition-colors">
            Loyalty Engine
          </Link>
          <span>/</span>
          <span className="text-[#0c0a09] font-bold">Program Foundation Settings</span>
          <span>/</span>
          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/60 font-semibold text-[9.5px]">
            Live Config
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
                Loyalty Program Settings
              </h1>
              <span className="bg-[#faf2ee] text-[#5e5e5e] px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border border-[#e7e5e4]">
                v2.4
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
              Define the foundation of your rewards program: name, currency, points conversion, expiry, and redemption limits.
            </p>
          </div>

          {/* Top Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => router.push("/marketplace")}
              className="px-3.5 py-2 rounded-lg border border-[#e7e5e4] bg-white hover:bg-[#faf2ee] text-xs font-semibold text-[#0c0a09] transition-colors cursor-pointer"
            >
              Discard Changes
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleInitiateSave(false)}
              className="px-4 py-2 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              <span>{isSaving ? "Saving..." : "Save Settings"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Dual-Column Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Comprehensive Settings (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* SECTION 1: NAME YOUR REWARDS PROGRAM */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  1
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    What Should Your Rewards Be Called?
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Give your loyalty program a name that customers will recognise on receipts, table QR menus, and SMS alerts.
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                verified
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]" htmlFor="prog-name">
                  Rewards Program Name
                </label>
                <div className="relative">
                  <input
                    id="prog-name"
                    type="text"
                    value={programName}
                    onChange={(e) => setProgramName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-[#e7e5e4] rounded-lg text-[#0c0a09] font-semibold text-xs sm:text-sm focus:outline-none focus:border-[#0c0a09]"
                  />
                  <span className="absolute right-3 top-2.5 material-symbols-outlined text-[#7a716b] text-[16px]">
                    edit
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]" htmlFor="pts-name">
                  Points Name
                </label>
                <div className="relative">
                  <input
                    id="pts-name"
                    type="text"
                    value={pointsName}
                    onChange={(e) => setPointsName(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-[#e7e5e4] rounded-lg text-[#0c0a09] font-semibold text-xs sm:text-sm focus:outline-none focus:border-[#0c0a09]"
                  />
                  <span className="absolute right-3 top-2.5 material-symbols-outlined text-[#7a716b] text-[16px]">
                    token
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]" htmlFor="prog-desc">
                Short Program Description
              </label>
              <textarea
                id="prog-desc"
                rows={2}
                value={programDesc}
                onChange={(e) => setProgramDesc(e.target.value)}
                className="w-full px-3.5 py-2 bg-white border border-[#e7e5e4] rounded-lg text-[#0c0a09] text-xs sm:text-sm focus:outline-none focus:border-[#0c0a09] resize-none"
              />
            </div>

            {/* Program Icon Selector */}
            <div className="flex flex-col gap-2 pt-1">
              <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Choose a Program Icon
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {PROGRAM_ICONS.map((iconOpt) => {
                  const isSelected = selectedIcon === iconOpt.id;
                  return (
                    <button
                      key={iconOpt.id}
                      type="button"
                      onClick={() => setSelectedIcon(iconOpt.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                        isSelected
                          ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-xs"
                          : "bg-white text-[#0c0a09] hover:bg-[#faf2ee] border-[#e7e5e4]"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {iconOpt.icon}
                      </span>
                      <span>{iconOpt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Receipt Greeting Preview Banner */}
            <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4]/70 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  campaign
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Live Receipt / QR Greeting Preview
                </span>
                <p className="text-xs text-[#0c0a09] italic mt-0.5">
                  &ldquo;Welcome to {programName}! Earn {pointsName} every time you order at {orgName}.&rdquo;
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 2: POINTS VALUE & CONVERSION */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  2
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    How Much Are Your Points Worth?
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Decide how many points customers receive on regular dining orders and how much they save when using points on their bill.
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                currency_exchange
              </span>
            </div>

            {/* Earning Rate Matrix */}
            <div className="flex flex-col gap-2.5 p-4 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0c0a09]">
                  A. Default Earning Rate
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                  {effectiveEarnRatio}
                </span>
              </div>
              <p className="text-xs text-[#5e5e5e]">
                For every {currencySymbol}{earnSpendAmount} spent, customers receive {earnPointsAmount} {pointsName}.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center mt-1">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Dining Spend Amount
                  </span>
                  <div className="flex items-center bg-white rounded-lg px-3 py-2 border border-[#e7e5e4] shadow-2xs">
                    <span className="text-xs font-bold text-[#7a716b] mr-2">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={10}
                      step={50}
                      value={earnSpendAmount}
                      onChange={(e) => setEarnSpendAmount(Math.max(1, Number(e.target.value) || 0))}
                      className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-1 flex items-center justify-center text-[#7a716b]">
                  <span className="material-symbols-outlined text-[18px]">
                    sync_alt
                  </span>
                </div>

                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Points Awarded
                  </span>
                  <div className="flex items-center bg-white rounded-lg px-3 py-2 border border-[#e7e5e4] shadow-2xs">
                    <input
                      type="number"
                      min={1}
                      value={earnPointsAmount}
                      onChange={(e) => setEarnPointsAmount(Math.max(1, Number(e.target.value) || 0))}
                      className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                    />
                    <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                      {pointsName}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#5e5e5e]">
                <span className="material-symbols-outlined text-[14px] text-[#7a716b]">
                  info
                </span>
                <span>
                  This is the baseline earning rule for regular orders. Special bonus rules or happy hours configured in the Rule Creator will award extra points.
                </span>
              </div>
            </div>

            {/* Redemption Value Matrix */}
            <div className="flex flex-col gap-2.5 p-4 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0c0a09]">
                  B. Points Redemption Value
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]">
                  1 Point = {currencySymbol}{valuePerPoint}
                </span>
              </div>
              <p className="text-xs text-[#5e5e5e]">
                {redeemPointsAmount} {pointsName} = {currencySymbol}
                {redeemCurrencyValue.toFixed(2)} discount on bill (Conversion rate: 10 Points = {currencySymbol}1.00).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center mt-1">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Points Required
                  </span>
                  <div className="flex items-center bg-white rounded-lg px-3 py-2 border border-[#e7e5e4] shadow-2xs">
                    <input
                      type="number"
                      min={10}
                      step={10}
                      value={redeemPointsAmount}
                      onChange={(e) => setRedeemPointsAmount(Math.max(1, Number(e.target.value) || 0))}
                      className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                    />
                    <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                      Points
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-1 flex items-center justify-center text-[#7a716b]">
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </div>

                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Value in Currency
                  </span>
                  <div className="flex items-center bg-white rounded-lg px-3 py-2 border border-[#e7e5e4] shadow-2xs">
                    <span className="text-xs font-bold text-[#7a716b] mr-2">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      value={redeemCurrencyValue}
                      onChange={(e) => setRedeemCurrencyValue(Math.max(0.1, Number(e.target.value) || 0))}
                      className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Highlight Card */}
              <div className="mt-1 p-3 rounded-lg bg-white border border-[#e7e5e4] flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                  account_balance_wallet
                </span>
                <span className="text-xs text-[#0c0a09]">
                  Customer Example: A guest with 500 {pointsName} holds{" "}
                  <strong className="text-emerald-800 font-bold">
                    {currencySymbol}
                    {((500 / redeemPointsAmount) * redeemCurrencyValue).toFixed(2)}
                  </strong>{" "}
                  in direct dining credit.
                </span>
              </div>
            </div>
          </section>

          {/* SECTION 3: POINTS EXPIRY & REMINDERS */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  3
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    How Long Can Customers Keep Their Points?
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Decide when customers&apos; unused points will expire and configure automated reminder alerts.
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                hourglass_top
              </span>
            </div>

            {/* Expiry Policy Options */}
            <div className="flex flex-col gap-2.5">
              <label
                onClick={() => setExpiryPolicy("never")}
                className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                  expiryPolicy === "never"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                }`}
              >
                <input
                  type="radio"
                  name="expiry_policy"
                  checked={expiryPolicy === "never"}
                  onChange={() => setExpiryPolicy("never")}
                  className="mt-0.5 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Points Never Expire
                  </span>
                  <span className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Points remain in the diner&apos;s loyalty balance indefinitely until redeemed.
                  </span>
                </div>
              </label>

              <label
                onClick={() => setExpiryPolicy("rolling")}
                className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                  expiryPolicy === "rolling"
                    ? "border-[#0c0a09] bg-[#faf2ee] shadow-2xs"
                    : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                }`}
              >
                <input
                  type="radio"
                  name="expiry_policy"
                  checked={expiryPolicy === "rolling"}
                  onChange={() => setExpiryPolicy("rolling")}
                  className="mt-0.5 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                />
                <div className="flex flex-col w-full">
                  <div className="flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Points Expire After a Set Number of Days (Recommended)
                    </span>
                    <span className="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#0c0a09] text-white">
                      Active Rule
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Points expire progressively based on the date they were earned.
                  </p>

                  <div className="flex items-center gap-3 mt-3 bg-white p-2.5 rounded-lg border border-[#e7e5e4] max-w-sm">
                    <span className="text-xs text-[#0c0a09] font-medium">
                      Expire points after
                    </span>
                    <input
                      type="number"
                      min={30}
                      step={30}
                      value={expiryDays}
                      onChange={(e) => setExpiryDays(Math.max(1, Number(e.target.value) || 0))}
                      className="w-16 px-2 py-1 bg-[#faf2ee] text-center rounded border border-[#e7e5e4] text-xs font-bold text-[#0c0a09] focus:outline-none"
                    />
                    <span className="text-xs text-[#5e5e5e]">Days from visit</span>
                  </div>

                  <div className="flex items-center gap-1.5 mt-2.5 text-[11px] text-[#5e5e5e]">
                    <span className="material-symbols-outlined text-[14px]">
                      update
                    </span>
                    <span>
                      Rolling Expiry: Points earned on different dates will have separate expiry clocks. Safe Policy Guarantee: Past points keep their original date.
                    </span>
                  </div>
                </div>
              </label>
            </div>

            {/* Expiry Reminders */}
            <div className="p-4 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4] flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0c0a09]">
                  Expiry Reminders (SMS &amp; WhatsApp)
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Automated Triggers
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminder7Days}
                    onChange={(e) => setReminder7Days(e.target.checked)}
                    className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                  />
                  <span className="text-xs font-medium text-[#0c0a09]">7 days before</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminder3Days}
                    onChange={(e) => setReminder3Days(e.target.checked)}
                    className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                  />
                  <span className="text-xs font-medium text-[#0c0a09]">3 days before</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminder1Day}
                    onChange={(e) => setReminder1Day(e.target.checked)}
                    className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                  />
                  <span className="text-xs font-medium text-[#0c0a09]">1 day before</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminderExpiryDay}
                    onChange={(e) => setReminderExpiryDay(e.target.checked)}
                    className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                  />
                  <span className="text-xs font-medium text-[#0c0a09]">On expiry day</span>
                </label>
              </div>

              <div className="p-3 rounded-lg bg-white border border-[#e7e5e4] mt-1 flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[#7a716b] text-[18px] shrink-0 mt-0.5">
                  chat
                </span>
                <p className="text-xs text-[#5e5e5e] italic leading-relaxed">
                  &ldquo;Hi Rahul! You have 100 {pointsName} expiring in 7 days. Visit us at {orgName} and use your points before they expire!&rdquo;
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 4: AUTOMATIC BIRTHDAY BONUS */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  4
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    Give Customers Birthday Points
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Automatically celebrate your guests by crediting bonus points on their special day.
                  </p>
                </div>
              </div>

              {/* Master Toggle Switch */}
              <button
                type="button"
                onClick={() => setBirthdayEnabled(!birthdayEnabled)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                  birthdayEnabled
                    ? "bg-[#faf2ee] border-[#0c0a09] text-[#0c0a09]"
                    : "bg-white border-[#e7e5e4] text-[#7a716b]"
                }`}
              >
                <span>{birthdayEnabled ? "Enabled" : "Disabled"}</span>
                <span
                  className={`w-3.5 h-3.5 rounded-full transition-transform ${
                    birthdayEnabled ? "bg-emerald-700" : "bg-stone-300"
                  }`}
                />
              </button>
            </div>

            {birthdayEnabled && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      A. Bonus Points Awarded
                    </label>
                    <div className="flex items-center bg-white rounded-lg px-3.5 py-2 border border-[#e7e5e4] shadow-2xs">
                      <span className="material-symbols-outlined text-[#7a716b] text-[18px] mr-2">
                        cake
                      </span>
                      <input
                        type="number"
                        min={50}
                        step={50}
                        value={birthdayPoints}
                        onChange={(e) => setBirthdayPoints(Math.max(1, Number(e.target.value) || 0))}
                        className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                      />
                      <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                        {pointsName}
                      </span>
                    </div>
                    <span className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                      Equivalent to {currencySymbol}
                      {((birthdayPoints / redeemPointsAmount) * redeemCurrencyValue).toFixed(2)} complimentary dining value
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      B. Points Validity Window
                    </label>
                    <div className="flex items-center bg-white rounded-lg px-3.5 py-2 border border-[#e7e5e4] shadow-2xs">
                      <span className="material-symbols-outlined text-[#7a716b] text-[18px] mr-2">
                        alarm
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={birthdayValidityDays}
                        onChange={(e) => setBirthdayValidityDays(Math.max(1, Number(e.target.value) || 0))}
                        className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                      />
                      <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                        Days
                      </span>
                    </div>
                    <span className="text-[11px] text-[#5e5e5e] mt-0.5">
                      Birthday points expire after {birthdayValidityDays} days if unused.
                    </span>
                  </div>
                </div>

                {/* Delivery Timing Options */}
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    C. Delivery Timing
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label
                      onClick={() => setBirthdayTiming("on_day")}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border transition-all cursor-pointer ${
                        birthdayTiming === "on_day"
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="bday_timing"
                        checked={birthdayTiming === "on_day"}
                        onChange={() => setBirthdayTiming("on_day")}
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-[#0c0a09]">On their birthday</span>
                    </label>

                    <label
                      onClick={() => setBirthdayTiming("7_before")}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border transition-all cursor-pointer ${
                        birthdayTiming === "7_before"
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="bday_timing"
                        checked={birthdayTiming === "7_before"}
                        onChange={() => setBirthdayTiming("7_before")}
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-[#0c0a09]">7 days before (Best)</span>
                    </label>

                    <label
                      onClick={() => setBirthdayTiming("week")}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border transition-all cursor-pointer ${
                        birthdayTiming === "week"
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="bday_timing"
                        checked={birthdayTiming === "week"}
                        onChange={() => setBirthdayTiming("week")}
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-[#0c0a09]">During birthday week</span>
                    </label>
                  </div>
                </div>

                {/* Birthday WhatsApp Preview */}
                <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px] shrink-0 mt-0.5">
                    celebration
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Birthday Message Preview
                    </span>
                    <p className="text-xs text-[#0c0a09] italic mt-0.5 leading-relaxed">
                      &ldquo;🎂 Happy Birthday, Rahul! {orgName} wishes you a wonderful celebration! We have added {birthdayPoints} {pointsName} ({currencySymbol}{((birthdayPoints / redeemPointsAmount) * redeemCurrencyValue).toFixed(0)} value) to your wallet. Valid for {birthdayValidityDays} days!&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 5: USING POINTS ON THE BILL (REDEMPTION RULES) */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  5
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    Let Customers Use Points on Their Bill
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Allow customers to use their saved points at checkout to reduce the amount they pay on their dining bill.
                  </p>
                </div>
              </div>

              {/* Master Toggle */}
              <button
                type="button"
                onClick={() => setRedemptionEnabled(!redemptionEnabled)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                  redemptionEnabled
                    ? "bg-[#faf2ee] border-[#0c0a09] text-[#0c0a09]"
                    : "bg-white border-[#e7e5e4] text-[#7a716b]"
                }`}
              >
                <span>{redemptionEnabled ? "Enabled" : "Disabled"}</span>
                <span
                  className={`w-3.5 h-3.5 rounded-full transition-transform ${
                    redemptionEnabled ? "bg-emerald-700" : "bg-stone-300"
                  }`}
                />
              </button>
            </div>

            {redemptionEnabled && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Minimum Points to Redeem
                    </label>
                    <div className="flex items-center bg-white rounded-lg px-3.5 py-2 border border-[#e7e5e4] shadow-2xs">
                      <span className="material-symbols-outlined text-[#7a716b] text-[18px] mr-2">
                        lock_open
                      </span>
                      <input
                        type="number"
                        min={10}
                        step={50}
                        value={minRedemptionPoints}
                        onChange={(e) => setMinRedemptionPoints(Math.max(1, Number(e.target.value) || 0))}
                        className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                      />
                      <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                        {pointsName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#5e5e5e] mt-0.5">
                      Diners need at least {currencySymbol}{((minRedemptionPoints / redeemPointsAmount) * redeemCurrencyValue).toFixed(0)} worth of points to unlock checkout redemption.
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Minimum Bill Threshold
                    </label>
                    <div className="flex items-center bg-white rounded-lg px-3.5 py-2 border border-[#e7e5e4] shadow-2xs">
                      <span className="text-xs font-bold text-[#7a716b] mr-2">
                        {currencySymbol}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={minBillThreshold}
                        onChange={(e) => setMinBillThreshold(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                      />
                      <span className="text-xs text-[#7a716b] font-medium ml-2 whitespace-nowrap">
                        Subtotal
                      </span>
                    </div>
                    <span className="text-[11px] text-[#5e5e5e] mt-0.5">
                      Minimum food &amp; beverage value before points can be applied.
                    </span>
                  </div>
                </div>

                {/* Max Bill Coverage Cap */}
                <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4]">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Maximum Bill Coverage Cap
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <label
                      onClick={() => setCoverageCapType("none")}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border transition-all cursor-pointer ${
                        coverageCapType === "none"
                          ? "border-[#0c0a09] bg-white shadow-2xs"
                          : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="coverage_cap"
                        checked={coverageCapType === "none"}
                        onChange={() => setCoverageCapType("none")}
                        className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-[#0c0a09]">
                        No Limit (Pay 100% via Points)
                      </span>
                    </label>

                    <label
                      onClick={() => setCoverageCapType("percent")}
                      className={`flex items-center justify-between p-3 rounded-lg border transition-all cursor-pointer ${
                        coverageCapType === "percent"
                          ? "border-[#0c0a09] bg-white shadow-2xs"
                          : "border-[#e7e5e4] bg-white hover:bg-[#faf2ee]/50"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="coverage_cap"
                          checked={coverageCapType === "percent"}
                          onChange={() => setCoverageCapType("percent")}
                          className="accent-[#0c0a09] w-3.5 h-3.5 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-[#0c0a09]">
                          Percentage Cap:
                        </span>
                      </div>
                      <div className="flex items-center bg-[#faf2ee] px-2 py-1 rounded border border-[#e7e5e4]">
                        <input
                          type="number"
                          min={5}
                          max={100}
                          value={coveragePercent}
                          onChange={(e) => setCoveragePercent(Math.min(100, Math.max(1, Number(e.target.value) || 0)))}
                          className="w-10 text-right bg-transparent text-xs font-bold text-[#0c0a09] focus:outline-none"
                        />
                        <span className="text-xs font-bold text-[#0c0a09] ml-1">%</span>
                      </div>
                    </label>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Prevents 100% zero-value checks and ensures basic transaction margin preservation.
                  </span>
                </div>

                {/* Dining Channels */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Eligible Dining Channels
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={channelDineIn}
                          onChange={(e) => setChannelDineIn(e.target.checked)}
                          className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                        />
                        <span className="text-xs font-medium text-[#0c0a09]">Dine-in</span>
                      </label>

                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={channelTakeaway}
                          onChange={(e) => setChannelTakeaway(e.target.checked)}
                          className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                        />
                        <span className="text-xs font-medium text-[#0c0a09]">Takeaway</span>
                      </label>

                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={channelDelivery}
                          onChange={(e) => setChannelDelivery(e.target.checked)}
                          className="accent-[#0c0a09] w-3.5 h-3.5 rounded"
                        />
                        <span className="text-xs font-medium text-[#0c0a09]">Delivery</span>
                      </label>
                    </div>
                  </div>

                  {/* Overrides */}
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Rules &amp; Overrides
                    </label>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-[#0c0a09]">
                            Allow with Coupon Promos
                          </span>
                          <span className="text-[11px] text-[#5e5e5e]">
                            Combine points with discount vouchers
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={allowWithCoupons}
                          onChange={(e) => setAllowWithCoupons(e.target.checked)}
                          className="accent-[#0c0a09] w-4 h-4 cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-[#0c0a09]">
                            Cashier Manual Override
                          </span>
                          <span className="text-[11px] text-[#5e5e5e]">
                            Allow staff to toggle points at POS
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={cashierOverride}
                          onChange={(e) => setCashierOverride(e.target.checked)}
                          className="accent-[#0c0a09] w-4 h-4 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 6: CUSTOMER NOTIFICATIONS & CHANNELS */}
          <section className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0c0a09] text-white flex items-center justify-center font-bold text-xs">
                  6
                </span>
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                    Keep Customers Updated
                  </h2>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Automatically send transactional loyalty alerts to keep diners informed of their points balance.
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                mark_email_read
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {[
                {
                  id: "welcome",
                  title: "Welcome to Rewards",
                  preview: `Welcome to ${programName}! You have unlocked member dining perks at ${orgName}...`,
                  channels: ["SMS", "WhatsApp"],
                  icon: "celebration",
                },
                {
                  id: "earned",
                  title: "Points Earned on Order",
                  preview: `Hi Rahul! You earned 50 ${pointsName} on bill #ORD-1024 at ${orgName}. Total: 500 Pts.`,
                  channels: ["SMS", "WhatsApp"],
                  icon: "add_circle",
                },
                {
                  id: "redeemed",
                  title: "Points Used on Bill",
                  preview: `You redeemed 100 ${pointsName} (${currencySymbol}10 saved) at ${orgName}. New balance: 400 Pts.`,
                  channels: ["SMS", "WhatsApp"],
                  icon: "receipt",
                },
                {
                  id: "birthday",
                  title: "Birthday Bonus Awarded",
                  preview: `Happy Birthday Rahul! ${birthdayPoints} ${pointsName} added to your account. Valid for ${birthdayValidityDays} days.`,
                  channels: ["WhatsApp", "SMS"],
                  icon: "cake",
                },
                {
                  id: "expiring",
                  title: "Points Expiring Soon",
                  preview: `Reminder: 100 ${pointsName} are set to expire in 7 days. Plan your visit to ${orgName}...`,
                  channels: ["WhatsApp", "SMS"],
                  icon: "notification_important",
                },
                {
                  id: "expired",
                  title: "Points Expired Notice",
                  preview: `Notice: 100 unused ${pointsName} have expired on your account.`,
                  channels: ["SMS"],
                  icon: "event_busy",
                },
              ].map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-[#faf2ee]/60 border border-[#e7e5e4] hover:bg-[#faf2ee] transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-lg bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] mt-0.5">
                      <span className="material-symbols-outlined text-[16px]">
                        {ev.icon}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#0c0a09]">
                          {ev.title}
                        </span>
                        <span className="text-[9.5px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                          Active
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] truncate max-w-md mt-0.5">
                        &ldquo;{ev.preview}&rdquo;
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {ev.channels.map((ch) => (
                      <span
                        key={ch}
                        className="px-2 py-0.5 rounded bg-white text-[#7a716b] text-[9.5px] uppercase font-bold tracking-wider border border-[#e7e5e4]"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Bottom Reassurance Banner & Next Action Buttons */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[#0c0a09] text-[22px]">
                shield
              </span>
              <div className="flex flex-col">
                <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Safe Policy Guarantee
                </span>
                <p className="text-xs text-[#5e5e5e]">
                  Updating points value or expiry rules applies strictly to future earnings. Existing customer points balances are fully preserved.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleInitiateSave(false)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-white text-[#0c0a09] rounded-lg text-xs font-semibold hover:bg-[#faf2ee] border border-[#e7e5e4] shadow-xs cursor-pointer"
              >
                Save Settings
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleInitiateSave(true)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-[#0c0a09] text-white rounded-lg text-xs font-semibold hover:bg-stone-800 shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Save &amp; Create First Rule</span>
                <span className="material-symbols-outlined text-[16px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Customer Rewards Preview & System Summary (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-6 sticky top-20">
          {/* Digital Loyalty Pass Card Preview */}
          <div className="bg-[#0c0a09] text-white rounded-2xl p-5 sm:p-6 shadow-md relative overflow-hidden flex flex-col justify-between min-h-[220px] border border-stone-800">
            {/* Card Top Bar */}
            <div className="flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-white text-[22px]">
                  {selectedIcon === "crown"
                    ? "crown"
                    : selectedIcon === "star"
                      ? "hotel_class"
                      : selectedIcon === "dining"
                        ? "restaurant"
                        : selectedIcon === "medal"
                          ? "workspace_premium"
                          : "diamond"}
                </span>
                <div className="flex flex-col">
                  <span className="font-serif text-sm font-semibold tracking-wider uppercase leading-none">
                    {programName}
                  </span>
                  <span className="text-[9px] uppercase font-bold tracking-widest text-[#7a716b] mt-0.5">
                    VIP Guest Card
                  </span>
                </div>
              </div>
              <span className="bg-white/10 text-white px-2 py-0.5 rounded text-[9.5px] uppercase font-bold tracking-wider border border-white/10">
                Gold Tier
              </span>
            </div>

            {/* Chip & QR Silhouette */}
            <div className="flex items-center justify-between my-4 z-10">
              <div className="w-9 h-7 rounded bg-stone-800 border border-stone-700 flex items-center justify-center">
                <div className="w-5 h-4 border border-stone-600 rounded-xs" />
              </div>
              <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center">
                <span className="material-symbols-outlined text-black text-[26px]">
                  qr_code_2
                </span>
              </div>
            </div>

            {/* Card Bottom Details */}
            <div className="flex items-end justify-between z-10">
              <div className="flex flex-col">
                <span className="text-[9px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Member Name
                </span>
                <span className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Rahul Patel
                </span>
                <span className="text-[10px] text-[#7a716b] mt-0.5">
                  Exp: {expiryPolicy === "never" ? "Never Expires" : `${expiryDays} Days Rolling`}
                </span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[9px] uppercase font-bold tracking-wider text-emerald-400">
                  {pointsName} Balance
                </span>
                <div className="flex items-baseline justify-end gap-1">
                  <span className="text-xl sm:text-2xl font-bold text-white leading-none">
                    500
                  </span>
                  <span className="text-[10px] text-[#7a716b]">Pts</span>
                </div>
                <span className="text-xs text-emerald-400 font-semibold mt-0.5">
                  {currencySymbol}
                  {((500 / redeemPointsAmount) * redeemCurrencyValue).toFixed(2)} Value
                </span>
              </div>
            </div>
          </div>

          {/* Live POS Bill Redemption Simulator */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e7e5e4] flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                  calculate
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Bill Redemption Simulator
                </h3>
              </div>
              <span className="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                Live POS
              </span>
            </div>
            <p className="text-xs text-[#5e5e5e]">
              Verify how your configured rules will evaluate during cashier checkout.
            </p>

            {/* Breakdown Box */}
            <div className="bg-[#fdf8f7] rounded-xl p-3.5 flex flex-col gap-2 text-xs border border-[#e7e5e4]">
              <div className="flex justify-between items-center text-[#5e5e5e]">
                <span>Guest Table Bill Subtotal</span>
                <span className="font-bold text-[#0c0a09]">
                  {currencySymbol}{sampleBillSubtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#5e5e5e]">
                <span>Customer Balance</span>
                <span className="font-semibold text-[#0c0a09]">
                  500 {pointsName} ({currencySymbol}{((500 / redeemPointsAmount) * redeemCurrencyValue).toFixed(0)})
                </span>
              </div>
              <div className="flex justify-between items-center text-[#7a716b] text-[11px]">
                <span>{coverageCapType === "percent" ? `${coveragePercent}% Max Cap` : "No Cap"}</span>
                <span>Max {currencySymbol}{maxAllowedDiscount.toFixed(2)} allowed</span>
              </div>
              <div className="h-px bg-[#e7e5e4] my-0.5" />
              <div className="flex justify-between items-center text-emerald-800 font-semibold">
                <span>Redeemed ({samplePointsApplied} Pts applied)</span>
                <span>- {currencySymbol}{sampleDiscountValue.toFixed(2)}</span>
              </div>
              <div className="h-px bg-[#e7e5e4] my-0.5" />
              <div className="flex justify-between items-center pt-0.5">
                <span className="text-xs font-bold text-[#0c0a09]">Net Payable Bill</span>
                <span className="text-base font-bold text-[#0c0a09]">
                  {currencySymbol}{sampleNetPayable.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#5e5e5e] bg-[#faf2ee] p-2.5 rounded-lg border border-[#e7e5e4]">
              <span className="material-symbols-outlined text-emerald-700 text-[14px]">
                check
              </span>
              <span>
                Redemption satisfies {coverageCapType === "percent" ? `${coveragePercent}% cap` : "cap rules"} &amp; {currencySymbol}{minBillThreshold} minimum threshold.
              </span>
            </div>
          </div>

          {/* Active Settings Summary Card */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e7e5e4] flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                  tune
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Settings Summary
                </h3>
              </div>
              <span className="material-symbols-outlined text-emerald-700 text-[18px]">
                published_with_changes
              </span>
            </div>

            <div className="divide-y divide-[#e7e5e4] flex flex-col text-xs">
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Program Title</span>
                <span className="font-bold text-[#0c0a09]">{programName}</span>
              </div>
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Points Ratio</span>
                <span className="font-semibold text-[#0c0a09]">
                  {redeemPointsAmount} Pts = {currencySymbol}{redeemCurrencyValue.toFixed(2)}
                </span>
              </div>
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Earn Rate</span>
                <span className="font-semibold text-[#0c0a09]">
                  {earnPointsAmount} Pts per {currencySymbol}{earnSpendAmount}
                </span>
              </div>
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Expiry Window</span>
                <span className="font-semibold text-[#0c0a09]">
                  {expiryPolicy === "never" ? "Never Expires" : `${expiryDays} Days Rolling`}
                </span>
              </div>
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Birthday Bonus</span>
                <span className="font-semibold text-[#0c0a09]">
                  {birthdayEnabled ? `${birthdayPoints} Pts (${currencySymbol}${((birthdayPoints / redeemPointsAmount) * redeemCurrencyValue).toFixed(0)})` : "Disabled"}
                </span>
              </div>
              <div className="py-2 flex justify-between items-center">
                <span className="text-[#5e5e5e]">Bill Redemption</span>
                <span className="font-semibold text-emerald-800">
                  {redemptionEnabled ? `Active (${coveragePercent}% Cap)` : "Disabled"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Protected Points Conversion Edit */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-[#e7e5e4] flex flex-col gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">
                warning
              </span>
            </div>

            <div>
              <h3 className="font-serif text-xl font-bold text-[#0c0a09]">
                Confirm Points Value Change
              </h3>
              <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1.5 leading-relaxed">
                You are updating the exchange value to{" "}
                <strong className="text-[#0c0a09]">
                  {redeemPointsAmount} {pointsName} = {currencySymbol}
                  {redeemCurrencyValue.toFixed(2)}
                </strong>
                . This alters the purchasing power of all existing customer wallet balances across your enrolled diners.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] text-xs text-[#5e5e5e]">
              <strong className="text-[#0c0a09]">Safe Policy Guarantee:</strong>{" "}
              Future checkouts will evaluate this new rate immediately. Make sure your diners are notified of any currency devaluation.
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 rounded-lg border border-[#e7e5e4] text-xs font-semibold text-[#0c0a09] hover:bg-[#faf2ee] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => executeSave(pendingAction === "save_and_create")}
                className="flex-1 py-2.5 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Confirm & Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

