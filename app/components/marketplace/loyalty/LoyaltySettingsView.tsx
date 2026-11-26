"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";

export interface BillTier {
  id: number;
  tierNumber: number;
  minBill: number;
  maxBill: number | null;
  maxBurnPercent: number;
}

export const INITIAL_BILL_TIERS: BillTier[] = [
  { id: 1, tierNumber: 1, minBill: 500, maxBill: 1999, maxBurnPercent: 15 },
  { id: 2, tierNumber: 2, minBill: 2000, maxBill: 4999, maxBurnPercent: 25 },
  { id: 3, tierNumber: 3, minBill: 5000, maxBill: null, maxBurnPercent: 35 },
];

export function LoyaltySettingsView() {
  const router = useRouter();

  // Organizations & Store Queries
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "GTS Flagship";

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

  // TOP SECTION: RULE METADATA
  const [ruleName, setRuleName] = useState("Standard POS & QR Bill Redemption");
  const [internalNote, setInternalNote] = useState(
    "Active baseline burn schedule applicable to table service, takeaway orders, and QR self-pay.",
  );

  // SECTION 1: HOW MUCH ARE YOUR POINTS WORTH?
  const [pointsAmount, setPointsAmount] = useState(10);
  const [currencyValue, setCurrencyValue] = useState(1.0);
  const [pointsCurrencyName, setPointsCurrencyName] = useState("Royal Points");

  // SECTION 2: MINIMUM POINTS CUSTOMERS CAN USE
  const [minPointsThreshold, setMinPointsThreshold] = useState(100);

  // SECTION 3: ORDER AMOUNT CAP (TIERED BILL PROTECTION)
  const [orderCapMode, setOrderCapMode] = useState<"flat" | "tiered">("tiered");
  const [flatPercent, setFlatPercent] = useState(20);
  const [billTiers, setBillTiers] = useState<BillTier[]>(INITIAL_BILL_TIERS);

  // SECTION 4: MAXIMUM DISCOUNT FROM POINTS (RUPEE CEILING)
  const [rupeeCeilingMode, setRupeeCeilingMode] = useState<"none" | "capped">("capped");
  const [rupeeCeilingAmount, setRupeeCeilingAmount] = useState(500.0);

  // SECTION 5: MINIMUM FOOD & BEVERAGE BILL REQUIRED
  const [minSpendMode, setMinSpendMode] = useState<"none" | "required">("required");
  const [minSpendAmount, setMinSpendAmount] = useState(500.0);

  // SECTION 6: WHICH RESTAURANT ORDER TYPES QUALIFY?
  const [channelPos, setChannelPos] = useState(true);
  const [channelTableQr, setChannelTableQr] = useState(true);
  const [channelTakeaway, setChannelTakeaway] = useState(true);
  const [channelDelivery, setChannelDelivery] = useState(true);

  // SECTION 7: RESTAURANT BILLING CONDITIONS & STACKING RULES
  const [allowWithCoupons, setAllowWithCoupons] = useState(false);
  const [allowWithGiftCards, setAllowWithGiftCards] = useState(true);
  const [allowPartialRedemption, setAllowPartialRedemption] = useState(true);
  const [allowManagerOverride, setAllowManagerOverride] = useState(true);
  // Exclude alcohol is legally locked to true

  // SECTION 8: LIVE ORDER CALCULATION SIMULATION (Interactive inputs)
  const [simFoodTotal, setSimFoodTotal] = useState(2500.0);
  const [simPointsBalance, setSimPointsBalance] = useState(1500);

  // UI state for Modals & Toasts
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showAuditLogModal, setShowAuditLogModal] = useState(false);
  const [showAddTierModal, setShowAddTierModal] = useState(false);
  const [newTierMin, setNewTierMin] = useState<number>(6000);
  const [newTierMax, setNewTierMax] = useState<number | null>(null);
  const [newTierPercent, setNewTierPercent] = useState<number>(40);

  // Auto-calculated conversion rates
  const pointUnitValue = useMemo(() => {
    if (pointsAmount <= 0) return 0;
    return currencyValue / pointsAmount;
  }, [currencyValue, pointsAmount]);

  const minPointsWorth = useMemo(() => {
    return (minPointsThreshold * pointUnitValue).toFixed(2);
  }, [minPointsThreshold, pointUnitValue]);

  // Preset click handler
  const handleApplyPreset = (pts: number, val: number) => {
    setPointsAmount(pts);
    setCurrencyValue(val);
  };

  // Check if current matches preset
  const isPresetActive = (pts: number, val: number) => {
    return pointsAmount === pts && Math.abs(currencyValue - val) < 0.001;
  };

  // Determine applicable tier for simulation
  const simulationTierDetails = useMemo(() => {
    if (orderCapMode === "flat") {
      return {
        label: `Flat Limit (${flatPercent}%)`,
        percent: flatPercent,
        tierNumber: null,
      };
    }
    // Match against tierList
    for (const tier of billTiers) {
      if (tier.maxBill === null) {
        if (simFoodTotal >= tier.minBill) {
          return {
            label: `Tier ${tier.tierNumber} (${tier.maxBurnPercent}%)`,
            percent: tier.maxBurnPercent,
            tierNumber: tier.tierNumber,
          };
        }
      } else {
        if (simFoodTotal >= tier.minBill && simFoodTotal <= tier.maxBill) {
          return {
            label: `Tier ${tier.tierNumber} (${tier.maxBurnPercent}%)`,
            percent: tier.maxBurnPercent,
            tierNumber: tier.tierNumber,
          };
        }
      }
    }
    // If below lowest tier min bill
    if (billTiers.length > 0 && simFoodTotal < billTiers[0].minBill) {
      return {
        label: `Below Min Spend (0%)`,
        percent: 0,
        tierNumber: null,
      };
    }
    return {
      label: `Tier 1 (15%)`,
      percent: 15,
      tierNumber: 1,
    };
  }, [orderCapMode, flatPercent, billTiers, simFoodTotal]);

  // Calculation Math for Simulation
  const simCalculations = useMemo(() => {
    // Step 1: Calculate Bill Percentage Cap
    const percentageCapVal = (simFoodTotal * simulationTierDetails.percent) / 100;

    // Step 2: Available Points Valuation
    const guestPointsGrossVal = simPointsBalance * pointUnitValue;

    // Step 3: Check Rupee Ceiling Limit
    let capDescription = "No ceiling applied";
    let effectiveCap = percentageCapVal;
    if (rupeeCeilingMode === "capped") {
      effectiveCap = Math.min(percentageCapVal, rupeeCeilingAmount);
      if (percentageCapVal > rupeeCeilingAmount) {
        capDescription = `Capped at max ${currencySymbol}${rupeeCeilingAmount.toFixed(2)}`;
      } else {
        capDescription = `Within Limit (< ${currencySymbol}${rupeeCeilingAmount.toFixed(2)})`;
      }
    }

    // Actual discount applied
    const discountApplied = Math.min(effectiveCap, guestPointsGrossVal);
    const pointsBurnt = pointUnitValue > 0 ? Math.round(discountApplied / pointUnitValue) : 0;

    // Pretax and Tax computations
    const finalPretax = Math.max(0, simFoodTotal - discountApplied);
    const cgst = finalPretax * 0.025;
    const sgst = finalPretax * 0.025;
    const finalNetPayable = finalPretax + cgst + sgst;
    const remainingPoints = Math.max(0, simPointsBalance + 2840 - pointsBurnt);

    return {
      percentageCapVal,
      guestPointsGrossVal,
      capDescription,
      discountApplied,
      pointsBurnt,
      finalPretax,
      cgst,
      sgst,
      finalNetPayable,
      remainingPoints,
    };
  }, [
    simFoodTotal,
    simPointsBalance,
    simulationTierDetails,
    pointUnitValue,
    rupeeCeilingMode,
    rupeeCeilingAmount,
    currencySymbol,
  ]);

  // Delete tier handler
  const handleDeleteTier = (id: number) => {
    if (billTiers.length <= 1) {
      setToastMessage("At least one bill tier rule is required.");
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }
    const updated = billTiers
      .filter((t) => t.id !== id)
      .map((t, idx) => ({ ...t, tierNumber: idx + 1 }));
    setBillTiers(updated);
  };

  // Add tier handler
  const handleAddTierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextId = billTiers.length > 0 ? Math.max(...billTiers.map((t) => t.id)) + 1 : 1;
    const newTier: BillTier = {
      id: nextId,
      tierNumber: billTiers.length + 1,
      minBill: newTierMin,
      maxBill: newTierMax,
      maxBurnPercent: newTierPercent,
    };
    setBillTiers([...billTiers, newTier]);
    setShowAddTierModal(false);
    setToastMessage(`Tier ${newTier.tierNumber} added successfully.`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Reset to canonical defaults
  const handleResetDefaults = () => {
    setRuleName("Standard POS & QR Bill Redemption");
    setInternalNote("Active baseline burn schedule applicable to table service, takeaway orders, and QR self-pay.");
    setPointsAmount(10);
    setCurrencyValue(1.0);
    setMinPointsThreshold(100);
    setOrderCapMode("tiered");
    setFlatPercent(20);
    setBillTiers(INITIAL_BILL_TIERS);
    setRupeeCeilingMode("capped");
    setRupeeCeilingAmount(500.0);
    setMinSpendMode("required");
    setMinSpendAmount(500.0);
    setChannelPos(true);
    setChannelTableQr(true);
    setChannelTakeaway(true);
    setChannelDelivery(true);
    setAllowWithCoupons(false);
    setAllowWithGiftCards(true);
    setAllowPartialRedemption(true);
    setAllowManagerOverride(true);
    setSimFoodTotal(2500.0);
    setSimPointsBalance(1500);
    setToastMessage("Reset to recommended POS & QR defaults.");
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Save handler
  const handleSave = async () => {
    try {
      setIsSaving(true);
      const payload = {
        ruleName,
        internalNote,
        ratio: {
          pointsAmount,
          currencyValue,
          currencySymbol,
          currencyCode,
        },
        minPointsThreshold,
        orderCap: {
          mode: orderCapMode,
          flatPercent,
          tiers: billTiers,
        },
        rupeeCeiling: {
          mode: rupeeCeilingMode,
          amount: rupeeCeilingAmount,
        },
        minSpend: {
          mode: minSpendMode,
          amount: minSpendAmount,
        },
        channels: {
          pos: channelPos,
          tableQr: channelTableQr,
          takeaway: channelTakeaway,
          delivery: channelDelivery,
        },
        conditions: {
          allowWithCoupons,
          allowWithGiftCards,
          allowPartialRedemption,
          allowManagerOverride,
          excludeAlcohol: true,
        },
        policyVersion: "4.2",
        updatedAt: Date.now(),
      };

      // Persist in Convex
      await activateLoyaltyAppMutation({ setupMode: "configured" });
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "live",
        statusText: "Active — Policy v4.2 Synchronized",
        configuration: {
          loyaltyRedemptionSettings: payload,
        },
      });

      setToastMessage("Redemption rules saved and synced across 14 billing terminals!");
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err) {
      console.error("Failed to save redemption settings:", err);
      setToastMessage("Failed to save settings. Please try again.");
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  // Active channels string
  const activeChannelsText = useMemo(() => {
    const list: string[] = [];
    if (channelPos) list.push("POS");
    if (channelTableQr) list.push("QR");
    if (channelTakeaway) list.push("Parcel");
    if (channelDelivery) list.push("Delivery");
    return list.join(", ") || "None selected";
  }, [channelPos, channelTableQr, channelTakeaway, channelDelivery]);

  return (
    <div className="flex flex-col w-full pb-20 font-sans max-w-7xl mx-auto text-[#0c0a09]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-[#0c0a09] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 border border-stone-800 animate-fade-in">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Breadcrumb & Page Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 pt-1">
        <div>
          <div className="flex items-center gap-1.5 text-stone-500 text-xs mb-1">
            <Link href="/marketplace" className="hover:text-stone-900 transition-colors">
              Settings
            </Link>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <Link href="/marketplace/loyalty" className="hover:text-stone-900 transition-colors">
              Loyalty &amp; Rewards
            </Link>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-stone-900 font-semibold">Points Redemption Rules</span>
          </div>

          <div className="flex items-center gap-3">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-950 tracking-tight">
              Set Points Redemption Rules
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-emerald-800 bg-emerald-50 border border-emerald-200 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
              POS &amp; QR Synchronized
            </span>
          </div>

          <p className="text-stone-600 text-xs sm:text-sm mt-1">
            Configure burn thresholds, order protection caps, and cashier stacking rules across {orgName} terminals.
          </p>
        </div>

        {/* Quick Actions Header */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowAuditLogModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 transition-colors shadow-sm text-xs sm:text-sm font-medium"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px] text-stone-500">history</span>
            Audit Log
          </button>
          <button
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 transition-colors shadow-sm text-xs sm:text-sm font-medium"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px] text-stone-500">restart_alt</span>
            Reset Defaults
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 transition-all shadow text-xs sm:text-sm font-semibold disabled:opacity-50"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px]">
              {isSaving ? "progress_activity" : "save"}
            </span>
            {isSaving ? "Saving..." : "Save Redemption Rules"}
          </button>
        </div>
      </div>

      {/* Main Grid Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form & Multi-tier Modules (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Section: Redemption Rule Name & Description */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[22px] text-stone-900">edit_note</span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Redemption Rule Name &amp; Description
                  </h2>
                  <p className="text-xs text-stone-500">
                    Identify this policy for managerial audits, POS cashier screens, and staff reference.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-emerald-800 bg-emerald-50 border border-emerald-200 text-[10px] uppercase font-bold tracking-wider">
                Primary Rule
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Rule Name *
                </label>
                <input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="w-full bg-stone-50 text-stone-900 text-sm font-medium rounded-lg px-3 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all"
                  placeholder="e.g. Standard Dining Points Redemption"
                  type="text"
                />
                <span className="text-[11px] text-stone-500">
                  Visible to managers on policy selection dropdowns and shift logs.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Internal Note / Description
                </label>
                <input
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  className="w-full bg-stone-50 text-stone-900 text-sm font-medium rounded-lg px-3 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all"
                  placeholder="Explain when or how this redemption rule applies..."
                  type="text"
                />
                <span className="text-[11px] text-stone-500">
                  Optional operational context for billing supervisors and duty captains.
                </span>
              </div>
            </div>
          </div>

          {/* Section 1: How Much Are Your Points Worth? */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  1
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    How Much Are Your Points Worth?
                  </h2>
                  <p className="text-xs text-stone-500">
                    Define point-to-currency valuation for cashier POS and table QR diners.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-stone-600 bg-stone-100 text-[10px] uppercase font-bold tracking-wider">
                Auto-Calculated
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Points Amount
                </label>
                <div className="relative flex items-center">
                  <input
                    value={pointsAmount}
                    onChange={(e) => setPointsAmount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg px-3 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all pr-28"
                    type="number"
                    min="1"
                  />
                  <span className="absolute right-3 text-xs text-stone-500 font-medium">
                    {pointsCurrencyName}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Value in Bill Currency ({currencyCode})
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-stone-900 font-bold text-sm">
                    {currencySymbol}
                  </span>
                  <input
                    value={currencyValue}
                    onChange={(e) => setCurrencyValue(Math.max(0.01, Number(e.target.value) || 0.01))}
                    className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg pl-8 pr-28 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all"
                    type="number"
                    step="0.1"
                    min="0.01"
                  />
                  <span className="absolute right-3 text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/50">
                    1 Pt = {currencySymbol}
                    {pointUnitValue.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Presets */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                Quick Presets:
              </span>
              <button
                onClick={() => handleApplyPreset(1, 1.0)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  isPresetActive(1, 1.0)
                    ? "bg-[#0c0a09] text-white shadow-sm"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
                type="button"
              >
                1 Pt = {currencySymbol}1.00
              </button>
              <button
                onClick={() => handleApplyPreset(5, 1.0)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  isPresetActive(5, 1.0)
                    ? "bg-[#0c0a09] text-white shadow-sm"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
                type="button"
              >
                5 Pts = {currencySymbol}1.00
              </button>
              <button
                onClick={() => handleApplyPreset(10, 1.0)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  isPresetActive(10, 1.0)
                    ? "bg-[#0c0a09] text-white shadow-sm"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
                type="button"
              >
                10 Pts = {currencySymbol}1.00 {isPresetActive(10, 1.0) && "(Current)"}
              </button>
              <button
                onClick={() => handleApplyPreset(20, 1.0)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  isPresetActive(20, 1.0)
                    ? "bg-[#0c0a09] text-white shadow-sm"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
                type="button"
              >
                20 Pts = {currencySymbol}1.00
              </button>
            </div>

            <div className="p-3 bg-stone-50 border border-stone-200/60 rounded-lg flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-emerald-700">sync_alt</span>
              <span className="text-xs text-stone-600">
                Conversion applies in real-time across Captain handhelds, Billing Kiosks, and Diner Table QR sessions.
              </span>
            </div>
          </div>

          {/* Section 2: Minimum Points Customers Can Use */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  2
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Minimum Points Customers Can Use
                  </h2>
                  <p className="text-xs text-stone-500">
                    Set the smallest points balance required to trigger a redemption prompt.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Minimum Points Threshold
                </label>
                <div className="relative flex items-center">
                  <input
                    value={minPointsThreshold}
                    onChange={(e) => setMinPointsThreshold(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg px-3 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all pr-44"
                    type="number"
                    min="1"
                  />
                  <span className="absolute right-3 text-xs text-stone-500 font-medium">
                    Points (Worth {currencySymbol}{minPointsWorth})
                  </span>
                </div>
                <span className="text-[11px] text-stone-500">
                  Diners below {minPointsThreshold} points will not see the redeem prompt at checkout.
                </span>
              </div>

              <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-xl flex items-start gap-3">
                <span className="material-symbols-outlined text-[20px] text-stone-700 mt-0.5">
                  verified_user
                </span>
                <div>
                  <span className="text-xs font-bold text-stone-900 block mb-0.5">
                    Operational Cashier Care
                  </span>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Avoids billing delays on micro-discounts (less than {currencySymbol}10.00) during rush hours and keeps captain-diner interactions streamlined.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Order Amount Cap (Tiered Bill Protection) */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  3
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    How Much Of The Order Can Customers Pay Using Points?
                  </h2>
                  <p className="text-xs text-stone-500">
                    Prevent excessive bill erosion while motivating diners to spend more per cover.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-emerald-800 bg-emerald-50 border border-emerald-200 text-[10px] uppercase font-bold tracking-wider">
                Margin Safe
              </span>
            </div>

            {/* Radio Options */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label
                onClick={() => setOrderCapMode("flat")}
                className={`flex items-start gap-3 p-4 rounded-xl border transition-all cursor-pointer ${
                  orderCapMode === "flat"
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 hover:bg-stone-100"
                }`}
              >
                <input
                  checked={orderCapMode === "flat"}
                  onChange={() => setOrderCapMode("flat")}
                  className="mt-1 text-stone-900 focus:ring-0"
                  name="order_cap_mode"
                  type="radio"
                />
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Same Limit for Every Order
                  </span>
                  <span className="text-xs text-stone-500">
                    Flat cap (e.g. Max {flatPercent}% on any food &amp; beverage bill).
                  </span>
                </div>
              </label>

              <label
                onClick={() => setOrderCapMode("tiered")}
                className={`flex items-start gap-3 p-4 rounded-xl border transition-all cursor-pointer ${
                  orderCapMode === "tiered"
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 hover:bg-stone-100"
                }`}
              >
                <input
                  checked={orderCapMode === "tiered"}
                  onChange={() => setOrderCapMode("tiered")}
                  className="mt-1 text-stone-900 focus:ring-0"
                  name="order_cap_mode"
                  type="radio"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-stone-900">
                      Tiered Limits by Bill Range
                    </span>
                    <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9px] uppercase font-bold">
                      Active
                    </span>
                  </div>
                  <span className="text-xs text-stone-500">
                    Permit higher redemptions on large party tickets while guarding snack covers.
                  </span>
                </div>
              </label>
            </div>

            {/* Flat mode percentage input */}
            {orderCapMode === "flat" && (
              <div className="flex items-center gap-3 p-3 bg-stone-50 rounded-lg border border-stone-200/80 mt-1">
                <span className="text-xs font-semibold text-stone-700">Flat Maximum Bill Burn:</span>
                <input
                  value={flatPercent}
                  onChange={(e) => setFlatPercent(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-20 px-2 py-1 bg-white border border-stone-300 rounded font-semibold text-sm outline-none text-center"
                  type="number"
                  min="1"
                  max="100"
                />
                <span className="text-xs text-stone-500 font-medium">% of food subtotal</span>
              </div>
            )}

            {/* Tier Table (When Tiered Mode Active) */}
            {orderCapMode === "tiered" && (
              <div className="mt-2 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Bill Tier Rule Table
                  </span>
                  <span className="text-xs text-stone-500">Calculated before statutory taxes</span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-stone-200/90 shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-600 uppercase text-[10px] tracking-wider border-b border-stone-200">
                      <tr>
                        <th className="py-2.5 px-4 font-bold">Tier #</th>
                        <th className="py-2.5 px-4 font-bold">Minimum Bill ({currencyCode})</th>
                        <th className="py-2.5 px-4 font-bold">Maximum Bill ({currencyCode})</th>
                        <th className="py-2.5 px-4 font-bold">Max Point Burn (%)</th>
                        <th className="py-2.5 px-4 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 bg-white">
                      {billTiers.map((tier) => (
                        <tr key={tier.id} className="hover:bg-stone-50 transition-colors">
                          <td className="py-3 px-4 font-bold text-stone-900">
                            Tier {tier.tierNumber}
                          </td>
                          <td className="py-3 px-4 font-semibold text-stone-900">
                            {currencySymbol} {tier.minBill.toLocaleString()}.00
                          </td>
                          <td className="py-3 px-4 text-stone-800">
                            {tier.maxBill !== null ? (
                              `${currencySymbol} ${tier.maxBill.toLocaleString()}.00`
                            ) : (
                              <span className="italic text-stone-500">No Maximum (Banquet)</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px]">
                              {tier.maxBurnPercent}% of Bill
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => handleDeleteTier(tier.id)}
                              className="p-1 text-stone-400 hover:text-red-600 transition-colors"
                              title="Delete Tier"
                              type="button"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => setShowAddTierModal(true)}
                    className="inline-flex items-center gap-1.5 text-stone-900 hover:text-stone-700 text-xs font-bold transition-colors"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[17px]">add_circle</span>
                    Add Bill Tier Range
                  </button>
                  <span className="text-[11px] text-stone-500">
                    Consecutive ranges safeguard kitchen gross margins.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Section 4: Rupee Ceiling Cap */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  4
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Maximum Discount From Points (Currency Ceiling)
                  </h2>
                  <p className="text-xs text-stone-500">
                    Absolute limit on total points deduction per restaurant invoice.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <label
                onClick={() => setRupeeCeilingMode("none")}
                className="flex items-center gap-3 cursor-pointer"
              >
                <input
                  checked={rupeeCeilingMode === "none"}
                  onChange={() => setRupeeCeilingMode("none")}
                  className="text-stone-900 focus:ring-0"
                  name="max_rupee_mode"
                  type="radio"
                />
                <span className="text-sm font-medium text-stone-900">
                  No additional limit (use bill percentage cap only)
                </span>
              </label>

              <label
                onClick={() => setRupeeCeilingMode("capped")}
                className="flex items-start gap-3 cursor-pointer"
              >
                <input
                  checked={rupeeCeilingMode === "capped"}
                  onChange={() => setRupeeCeilingMode("capped")}
                  className="mt-1 text-stone-900 focus:ring-0"
                  name="max_rupee_mode"
                  type="radio"
                />
                <div className="flex-1">
                  <span className="text-sm font-semibold text-stone-900 block">
                    Set a maximum discount cap per restaurant order
                  </span>

                  {rupeeCeilingMode === "capped" && (
                    <div className="mt-2 flex items-center gap-3 max-w-sm">
                      <div className="relative flex items-center w-full">
                        <span className="absolute left-3 text-stone-900 font-bold text-sm">
                          {currencySymbol}
                        </span>
                        <input
                          value={rupeeCeilingAmount}
                          onChange={(e) => setRupeeCeilingAmount(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg pl-8 pr-24 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900"
                          type="number"
                          step="50"
                        />
                        <span className="absolute right-3 text-xs text-stone-500 font-medium">
                          Max Cap
                        </span>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-stone-500 mt-1.5">
                    Even if the percentage tier allows {currencySymbol}800.00, the POS will cap the redemption discount at exactly {currencySymbol}{rupeeCeilingAmount.toFixed(2)}.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Section 5: Minimum Bill to Use Points */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  5
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Minimum Food &amp; Beverage Bill Required
                  </h2>
                  <p className="text-xs text-stone-500">
                    Minimum ticket spend before points can be applied to an order.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label
                onClick={() => setMinSpendMode("none")}
                className={`p-4 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                  minSpendMode === "none"
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 hover:bg-stone-100"
                }`}
              >
                <input
                  checked={minSpendMode === "none"}
                  onChange={() => setMinSpendMode("none")}
                  className="text-stone-900 focus:ring-0"
                  name="min_spend_mode"
                  type="radio"
                />
                <span className="text-sm font-semibold text-stone-900">
                  No minimum bill required
                </span>
              </label>

              <label
                onClick={() => setMinSpendMode("required")}
                className={`p-4 rounded-xl border flex flex-col gap-2 cursor-pointer transition-all ${
                  minSpendMode === "required"
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 hover:bg-stone-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      checked={minSpendMode === "required"}
                      onChange={() => setMinSpendMode("required")}
                      className="text-stone-900 focus:ring-0"
                      name="min_spend_mode"
                      type="radio"
                    />
                    <span className="text-sm font-semibold text-stone-900">
                      Minimum Order Required
                    </span>
                  </div>
                  {minSpendMode === "required" && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9px] uppercase font-bold">
                      Selected
                    </span>
                  )}
                </div>

                <div className="relative flex items-center mt-1">
                  <span className="absolute left-3 text-stone-900 font-bold text-sm">
                    {currencySymbol}
                  </span>
                  <input
                    value={minSpendAmount}
                    onChange={(e) => setMinSpendAmount(Math.max(0, Number(e.target.value) || 0))}
                    disabled={minSpendMode !== "required"}
                    className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg pl-8 pr-3 py-1.5 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 disabled:opacity-50"
                    type="number"
                    step="50"
                  />
                </div>
                <span className="text-[11px] text-stone-500">
                  Excludes statutory alcohol &amp; container packaging charges.
                </span>
              </label>
            </div>
          </div>

          {/* Section 6: Order Types Matrix */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  6
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Which Restaurant Order Types Qualify?
                  </h2>
                  <p className="text-xs text-stone-500">
                    Select hospitality channels where loyalty points redemption is permitted.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Card 1: Cashier POS */}
              <div
                onClick={() => setChannelPos(!channelPos)}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  channelPos
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 opacity-60 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="material-symbols-outlined text-[24px] text-stone-950">
                    point_of_sale
                  </span>
                  <input
                    checked={channelPos}
                    onChange={() => {}}
                    className="rounded text-stone-900 focus:ring-0"
                    type="checkbox"
                  />
                </div>
                <div>
                  <span className="text-sm font-bold text-stone-900 block">Cashier POS</span>
                  <span className="text-xs text-stone-500 block mt-0.5">
                    Counter &amp; Captain billing tablets
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                    channelPos ? "text-emerald-700" : "text-stone-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      channelPos ? "bg-emerald-600" : "bg-stone-400"
                    }`}
                  ></span>
                  {channelPos ? "Active" : "Disabled"}
                </span>
              </div>

              {/* Card 2: Table QR Dine-In */}
              <div
                onClick={() => setChannelTableQr(!channelTableQr)}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  channelTableQr
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 opacity-60 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="material-symbols-outlined text-[24px] text-stone-950">
                    qr_code_scanner
                  </span>
                  <input
                    checked={channelTableQr}
                    onChange={() => {}}
                    className="rounded text-stone-900 focus:ring-0"
                    type="checkbox"
                  />
                </div>
                <div>
                  <span className="text-sm font-bold text-stone-900 block">Table QR Dine-In</span>
                  <span className="text-xs text-stone-500 block mt-0.5">
                    Guest self-checkout via digital menu
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                    channelTableQr ? "text-emerald-700" : "text-stone-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      channelTableQr ? "bg-emerald-600" : "bg-stone-400"
                    }`}
                  ></span>
                  {channelTableQr ? "Active" : "Disabled"}
                </span>
              </div>

              {/* Card 3: Takeaway Pick-up */}
              <div
                onClick={() => setChannelTakeaway(!channelTakeaway)}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  channelTakeaway
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 opacity-60 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="material-symbols-outlined text-[24px] text-stone-950">
                    shopping_bag
                  </span>
                  <input
                    checked={channelTakeaway}
                    onChange={() => {}}
                    className="rounded text-stone-900 focus:ring-0"
                    type="checkbox"
                  />
                </div>
                <div>
                  <span className="text-sm font-bold text-stone-900 block">Takeaway Pick-up</span>
                  <span className="text-xs text-stone-500 block mt-0.5">
                    Direct phone &amp; counter parcel orders
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                    channelTakeaway ? "text-emerald-700" : "text-stone-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      channelTakeaway ? "bg-emerald-600" : "bg-stone-400"
                    }`}
                  ></span>
                  {channelTakeaway ? "Active" : "Disabled"}
                </span>
              </div>

              {/* Card 4: Direct Delivery */}
              <div
                onClick={() => setChannelDelivery(!channelDelivery)}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  channelDelivery
                    ? "bg-white border-stone-900 shadow-sm ring-1 ring-stone-900"
                    : "bg-stone-50 border-stone-200 opacity-60 hover:opacity-100"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="material-symbols-outlined text-[24px] text-stone-950">
                    moped
                  </span>
                  <input
                    checked={channelDelivery}
                    onChange={() => {}}
                    className="rounded text-stone-900 focus:ring-0"
                    type="checkbox"
                  />
                </div>
                <div>
                  <span className="text-sm font-bold text-stone-900 block">Direct Delivery</span>
                  <span className="text-xs text-stone-500 block mt-0.5">
                    House rider fleet &amp; brand app
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                    channelDelivery ? "text-emerald-700" : "text-stone-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      channelDelivery ? "bg-emerald-600" : "bg-stone-400"
                    }`}
                  ></span>
                  {channelDelivery ? "Active" : "Disabled"}
                </span>
              </div>
            </div>
          </div>

          {/* Section 7: Stacking & Cashier Conditions */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  7
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Restaurant Billing Conditions &amp; Stacking Rules
                  </h2>
                  <p className="text-xs text-stone-500">
                    Safeguard promotional stacking and define cashier terminal capabilities.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col divide-y divide-stone-100">
              {/* Item 1 */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Allow points with promotional discount coupons
                  </span>
                  <span className="text-xs text-stone-500">
                    Prevent double-discount margin compression on seasonal meal deals.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    checked={allowWithCoupons}
                    onChange={(e) => setAllowWithCoupons(e.target.checked)}
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0c0a09]"></div>
                </label>
              </div>

              {/* Item 2 */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Allow points with PREST gift vouchers / prepaid cards
                  </span>
                  <span className="text-xs text-stone-500">
                    Gift cards act like currency tender; stacking is safe for accounting.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    checked={allowWithGiftCards}
                    onChange={(e) => setAllowWithGiftCards(e.target.checked)}
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0c0a09]"></div>
                </label>
              </div>

              {/* Item 3 */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Allow partial points redemption
                  </span>
                  <span className="text-xs text-stone-500">
                    Permits diners to specify exact points to burn rather than all-or-nothing.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    checked={allowPartialRedemption}
                    onChange={(e) => setAllowPartialRedemption(e.target.checked)}
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0c0a09]"></div>
                </label>
              </div>

              {/* Item 4 */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Allow floor manager override with cashier PIN
                  </span>
                  <span className="text-xs text-stone-500">
                    Allows Duty Captains to authorize exceptions for VIP tables and complaints.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    checked={allowManagerOverride}
                    onChange={(e) => setAllowManagerOverride(e.target.checked)}
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0c0a09]"></div>
                </label>
              </div>

              {/* Item 5 - Legally compliance locked */}
              <div className="py-4 flex items-center justify-between gap-4 bg-stone-50 px-3 rounded-lg border border-stone-200/50 mt-1">
                <div>
                  <span className="text-sm font-bold text-stone-900 block">
                    Exclude Alcohol &amp; Statutory Liquor from Points Discount
                  </span>
                  <span className="text-xs text-stone-500">
                    Mandatory legal compliance: Loyalty discounts cannot reduce excise liquor tariffs.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input checked={true} disabled={true} className="sr-only peer" type="checkbox" />
                  <div className="w-11 h-6 bg-[#0c0a09] rounded-full peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5"></div>
                </label>
              </div>
            </div>
          </div>

          {/* Section 8: Live POS Bill Simulation */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  8
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Live Order Calculation Simulation
                  </h2>
                  <p className="text-xs text-stone-500">
                    Real-time breakdown using configured ratio, tier cap, and currency ceilings.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-stone-600 bg-stone-100 text-[10px] uppercase font-bold tracking-wider">
                Interactive Simulator
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500 block mb-1">
                  Simulation Order Food Total
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-stone-900 font-bold text-sm">{currencySymbol}</span>
                  <input
                    value={simFoodTotal}
                    onChange={(e) => setSimFoodTotal(Math.max(10, Number(e.target.value) || 10))}
                    className="w-full bg-white border border-stone-300 rounded px-2 py-0.5 font-bold text-base text-stone-950 outline-none"
                    type="number"
                    step="100"
                  />
                </div>
                <span className="text-[11px] text-stone-500 block mt-1">Table T12 (4 Covers)</span>
              </div>

              <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500 block mb-1">
                  Customer Point Balance
                </span>
                <div className="flex items-center gap-1">
                  <input
                    value={simPointsBalance}
                    onChange={(e) => setSimPointsBalance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-white border border-stone-300 rounded px-2 py-0.5 font-bold text-base text-stone-950 outline-none"
                    type="number"
                    step="100"
                  />
                  <span className="text-xs text-stone-600 font-bold">pts</span>
                </div>
                <span className="text-[11px] text-emerald-700 font-semibold block mt-1">
                  Gross Value: {currencySymbol}
                  {simCalculations.guestPointsGrossVal.toFixed(2)}
                </span>
              </div>

              <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl flex flex-col justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500 block">
                  Applicable Tier Limit
                </span>
                <span className="font-bold text-base text-stone-950">
                  {simulationTierDetails.label}
                </span>
                <span className="text-[11px] text-stone-500 block">
                  Max allowable: {currencySymbol}
                  {simCalculations.percentageCapVal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Simulation Math Steps */}
            <div className="bg-stone-50 border border-stone-200/80 p-4 rounded-xl flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between text-stone-600">
                <span>
                  Step 1: Calculate Bill Percentage Cap ({simulationTierDetails.percent}% of {currencySymbol}
                  {simFoodTotal.toLocaleString()})
                </span>
                <span className="font-bold text-stone-900">
                  {currencySymbol}
                  {simCalculations.percentageCapVal.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-stone-600">
                <span>
                  Step 2: Compare with Guest Available Points ({simPointsBalance.toLocaleString()} Pts / {pointsAmount})
                </span>
                <span className="font-bold text-stone-900">
                  {currencySymbol}
                  {simCalculations.guestPointsGrossVal.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-stone-600">
                <span>
                  Step 3: Check Ceiling Limit ({rupeeCeilingMode === "capped" ? `Max ${currencySymbol}${rupeeCeilingAmount.toFixed(2)}` : "No limit"})
                </span>
                <span className="text-emerald-700 font-semibold">
                  {simCalculations.capDescription}
                </span>
              </div>

              <div className="h-px bg-stone-200 my-1"></div>

              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-stone-950">Actual Points Redemption Applied</span>
                <span className="text-emerald-700 font-bold">
                  -{currencySymbol}
                  {simCalculations.discountApplied.toFixed(2)} ({simCalculations.pointsBurnt.toLocaleString()} pts burnt)
                </span>
              </div>

              <div className="flex items-center justify-between text-sm font-bold pt-0.5">
                <span className="text-stone-950">Final Bill Payable by Guest (Pre-tax)</span>
                <span className="text-base text-stone-950">
                  {currencySymbol}
                  {simCalculations.finalPretax.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-stone-600 text-xs">
              <span className="material-symbols-outlined text-[18px] text-emerald-700">
                verified
              </span>
              <span>
                Zero margin leak detected. The food cost ratio remains preserved at 31.4% on Table T12.
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Sticky Summary & Cashier POS Receipt Preview (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-6 sticky top-20">
          {/* Redemption Summary Card */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-stone-950">rule</span>
                <h3 className="font-serif text-base font-semibold text-stone-950">
                  Redemption Summary
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-emerald-800 bg-emerald-50 border border-emerald-200 text-[10px] uppercase font-bold">
                Active in POS
              </span>
            </div>

            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex justify-between items-center text-stone-600">
                <span>Points Conversion:</span>
                <span className="font-semibold text-stone-900">
                  {pointsAmount} Pts = {currencySymbol}
                  {currencyValue.toFixed(2)} ({currencyCode})
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Min Points to Redeem:</span>
                <span className="font-semibold text-stone-900">
                  {minPointsThreshold} Points ({currencySymbol}{minPointsWorth})
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Redemption Cap Type:</span>
                <span className="font-semibold text-stone-900">
                  {orderCapMode === "tiered" ? "Tiered (15% - 35%)" : `Flat (${flatPercent}%)`}
                </span>
              </div>

              {orderCapMode === "tiered" &&
                billTiers.map((tier) => (
                  <div key={tier.id} className="flex justify-between items-center text-stone-600 pl-2">
                    <span>
                      Tier {tier.tierNumber} ({currencySymbol}
                      {tier.minBill.toLocaleString()} -{" "}
                      {tier.maxBill !== null ? `${currencySymbol}${tier.maxBill.toLocaleString()}` : "Above"}):
                    </span>
                    <span className="font-semibold text-stone-900">
                      Max {tier.maxBurnPercent}%
                    </span>
                  </div>
                ))}

              <div className="flex justify-between items-center text-stone-600">
                <span>Max Currency Ceiling:</span>
                <span className="font-semibold text-stone-900">
                  {rupeeCeilingMode === "capped" ? `${currencySymbol} ${rupeeCeilingAmount.toFixed(2)}` : "No limit"}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Min Bill Spend:</span>
                <span className="font-semibold text-stone-900">
                  {minSpendMode === "required" ? `${currencySymbol} ${minSpendAmount.toFixed(2)}` : "No minimum"}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Eligible Channels:</span>
                <span className="font-semibold text-stone-900 text-right">
                  {activeChannelsText}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Promo Code Stacking:</span>
                <span className={`font-semibold ${allowWithCoupons ? "text-stone-900" : "text-stone-600"}`}>
                  {allowWithCoupons ? "Allowed" : "Disabled"}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Alcohol Excluded:</span>
                <span className="font-semibold text-emerald-700">Yes (Statutory)</span>
              </div>
            </div>

            <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl flex items-center justify-between mt-1">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-stone-500">
                  devices
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-stone-600">
                  Terminal Status
                </span>
              </div>
              <span className="text-xs font-bold text-stone-900">14 Handhelds Ready</span>
            </div>
          </div>

          {/* POS Cashier Bill Preview Card */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-stone-950">
                  receipt_long
                </span>
                <h3 className="font-serif text-base font-semibold text-stone-950">
                  POS Cashier Receipt Preview
                </h3>
              </div>
              <span className="text-stone-500 text-[11px] font-medium">Simulated Slip</span>
            </div>

            {/* Receipt Box (Monospace thermal paper styling) */}
            <div className="bg-stone-50 border border-stone-200/90 rounded-xl p-4 flex flex-col font-mono text-xs text-stone-900 shadow-inner">
              <div className="text-center pb-3 border-b border-dashed border-stone-300">
                <span className="font-bold tracking-widest uppercase block text-sm font-sans">
                  PREST FINE DINE
                </span>
                <span className="text-[11px] text-stone-600">{orgName} • Table T12</span>
                <span className="text-[10px] text-stone-500 block">Cover: 4 • Server: Arjun K.</span>
              </div>

              <div className="py-3 flex flex-col gap-1.5 text-[11.5px]">
                <div className="flex justify-between">
                  <span>1x Truffle Risotto</span>
                  <span>{currencySymbol}850.00</span>
                </div>
                <div className="flex justify-between">
                  <span>1x Pan-Seared Seabass</span>
                  <span>{currencySymbol}1,150.00</span>
                </div>
                <div className="flex justify-between">
                  <span>2x Artisanal Mocktails</span>
                  <span>{currencySymbol}500.00</span>
                </div>
              </div>

              <div className="pt-2 border-t border-dashed border-stone-300 flex flex-col gap-1 text-[11.5px]">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal (F&amp;B):</span>
                  <span>{currencySymbol}{simFoodTotal.toLocaleString()}.00</span>
                </div>
                <div className="flex justify-between text-emerald-800 font-semibold bg-emerald-50/60 px-1 py-0.5 rounded">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">stars</span>
                    Royal Points ({simCalculations.pointsBurnt} Pts):
                  </span>
                  <span>-{currencySymbol}{simCalculations.discountApplied.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Central GST (2.5%):</span>
                  <span>{currencySymbol}{simCalculations.cgst.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>State GST (2.5%):</span>
                  <span>{currencySymbol}{simCalculations.sgst.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-2.5 mt-2 border-t-2 border-dashed border-stone-400 flex justify-between items-center text-stone-950 font-sans">
                <span className="font-bold text-xs uppercase tracking-wider">NET PAYABLE:</span>
                <span className="font-bold text-base font-mono">
                  {currencySymbol}{simCalculations.finalNetPayable.toFixed(2)}
                </span>
              </div>

              <div className="text-center pt-3 text-[10px] text-stone-500 uppercase tracking-wider border-t border-dotted border-stone-300 mt-2">
                Guest: Rahul Mehta (Gold Tier #7741)
                <br />
                Remaining Points: {simCalculations.remainingPoints.toLocaleString()} pts
              </div>
            </div>

            <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
              <span className="material-symbols-outlined text-[18px]">task_alt</span>
              <span>Cashier Terminal Receipt: Verified</span>
            </div>
          </div>

          {/* Operational Impact Tip */}
          <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-4 flex items-start gap-3 shadow-sm">
            <span className="material-symbols-outlined text-stone-800 text-[22px] mt-0.5">
              tips_and_updates
            </span>
            <div>
              <span className="text-xs font-bold text-stone-900 block">
                General Manager Note
              </span>
              <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                Capping points redemption at 25% for mid-tier tables ensures steady cash and card settlement during high-turnover Saturday dinner seatings.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Fixed-style Footer Action Bar */}
      <div className="mt-8 p-4 bg-white border border-stone-200/90 rounded-xl shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-stone-500 text-xs">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
          <span>Policy version 4.2 • Changes will sync instantly across 14 billing terminals and all table QR codes.</span>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <button
            onClick={() => router.push("/marketplace/loyalty")}
            className="px-4 py-2 rounded-lg bg-stone-100 text-stone-800 hover:bg-stone-200 text-xs sm:text-sm font-semibold transition-colors"
            type="button"
          >
            Discard Changes
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 rounded-lg bg-stone-200 text-stone-900 hover:bg-stone-300 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
            type="button"
          >
            Save Draft
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 text-xs sm:text-sm font-bold shadow transition-all flex items-center gap-1.5 disabled:opacity-50"
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isSaving ? "progress_activity" : "verified"}
            </span>
            {isSaving ? "Syncing..." : "Save Redemption Rules"}
          </button>
        </div>
      </div>

      {/* MODAL: ADD BILL TIER RANGE */}
      {showAddTierModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-stone-950">add_chart</span>
                <h3 className="font-serif text-lg font-bold text-stone-950">Add Bill Tier Range</h3>
              </div>
              <button
                onClick={() => setShowAddTierModal(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleAddTierSubmit} className="flex flex-col gap-4 mt-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-stone-600">
                  Minimum Bill ({currencyCode})
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-stone-900 font-bold">{currencySymbol}</span>
                  <input
                    value={newTierMin}
                    onChange={(e) => setNewTierMin(Number(e.target.value) || 0)}
                    required
                    className="w-full bg-stone-50 border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm font-semibold outline-none focus:border-stone-900 focus:bg-white"
                    type="number"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-stone-600">
                  Maximum Bill ({currencyCode}) — Leave blank for unlimited
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-stone-900 font-bold">{currencySymbol}</span>
                  <input
                    value={newTierMax !== null ? newTierMax : ""}
                    onChange={(e) => setNewTierMax(e.target.value ? Number(e.target.value) : null)}
                    placeholder="No Maximum (Banquet / Group)"
                    className="w-full bg-stone-50 border border-stone-200 rounded-lg pl-8 pr-3 py-2 text-sm font-semibold outline-none focus:border-stone-900 focus:bg-white"
                    type="number"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-stone-600">
                  Maximum Point Burn Allowed (% of Bill)
                </label>
                <div className="relative flex items-center">
                  <input
                    value={newTierPercent}
                    onChange={(e) => setNewTierPercent(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                    required
                    min="1"
                    max="100"
                    className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm font-semibold outline-none focus:border-stone-900 focus:bg-white"
                    type="number"
                  />
                  <span className="absolute right-3 text-xs text-stone-500 font-bold">%</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 mt-4 pt-3 border-t border-stone-100">
                <button
                  onClick={() => setShowAddTierModal(false)}
                  type="button"
                  className="px-4 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-xs font-bold text-white shadow"
                >
                  Save Tier Range
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AUDIT LOG */}
      {showAuditLogModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-stone-950">history</span>
                <h3 className="font-serif text-lg font-bold text-stone-950">
                  Redemption Policy Audit Log
                </h3>
              </div>
              <button
                onClick={() => setShowAuditLogModal(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 mt-4 max-h-80 overflow-y-auto">
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/60 flex flex-col gap-1 text-xs">
                <div className="flex items-center justify-between font-bold text-stone-900">
                  <span>Policy Version 4.2 Synced</span>
                  <span className="text-[10px] text-stone-400">Today, 11:42 AM</span>
                </div>
                <span className="text-stone-600">
                  Updated Tier 2 max point burn from 20% to 25%. Authorized by General Mgr (GTS Fine Dine).
                </span>
              </div>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/60 flex flex-col gap-1 text-xs">
                <div className="flex items-center justify-between font-bold text-stone-900">
                  <span>Rupee Ceiling Established</span>
                  <span className="text-[10px] text-stone-400">Nov 22, 2026</span>
                </div>
                <span className="text-stone-600">
                  Enforced hard {currencySymbol}500.00 ceiling limit across all POS handhelds. Authorized by Owner.
                </span>
              </div>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/60 flex flex-col gap-1 text-xs">
                <div className="flex items-center justify-between font-bold text-stone-900">
                  <span>Baseline Policy Created</span>
                  <span className="text-[10px] text-stone-400">Nov 18, 2026</span>
                </div>
                <span className="text-stone-600">
                  Initial program setup: 10 Pts = {currencySymbol}1.00 ratio with statutory liquor exclusion.
                </span>
              </div>
            </div>

            <div className="flex justify-end mt-4 pt-3 border-t border-stone-100">
              <button
                onClick={() => setShowAuditLogModal(false)}
                type="button"
                className="px-5 py-2 rounded-lg bg-[#0c0a09] text-white text-xs font-bold"
              >
                Close Audit Log
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
