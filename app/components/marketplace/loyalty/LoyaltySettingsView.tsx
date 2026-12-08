"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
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
  const orgName = activeOrg?.name || "Spice Garden";

  // Saved Master Loyalty Settings Query
  const savedSettingsData = useQuery(
    (api.loyalty as any).getLoyaltyRedemptionSettings,
    activeOrg?._id ? { explicitOrgId: activeOrg._id } : {},
  );
  const isMasterConfigured = Boolean(savedSettingsData?.isConfigured);
  const membersWithPointsCount = savedSettingsData?.membersWithPointsCount ?? 0;
  const totalOutstandingPoints = savedSettingsData?.totalOutstandingPoints ?? 0;
  const savedAuditLog = Array.isArray(savedSettingsData?.auditLog)
    ? savedSettingsData.auditLog
    : [];

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const currencyCode = currencyInfo.code || currencyInfo.currencyCode || "INR";
  const countryCode = currencyInfo.countryCode || "IN";

  // Convex mutations
  const saveLoyaltyRedemptionSettingsMutation = useMutation(
    (api.loyalty as any).saveLoyaltyRedemptionSettings,
  );
  const activateLoyaltyAppMutation = useMutation(
    api.loyalty.activateLoyaltyApp,
  );

  // TOP SECTION: RULE METADATA
  const [ruleName, setRuleName] = useState("Standard POS & QR Bill Redemption");
  const [internalNote, setInternalNote] = useState(
    "Active baseline burn schedule applicable to table service, takeaway orders, and QR self-pay.",
  );

  // SECTION 1: HOW MUCH ARE YOUR POINTS WORTH?
  const [pointsAmount, setPointsAmount] = useState<number | "">(10);
  const [currencyValue, setCurrencyValue] = useState<number | "">(1.0);
  const [pointsCurrencyName, setPointsCurrencyName] = useState("Royal Points");

  // SECTION 2: ALLOW CUSTOMERS TO USE POINTS IN CART & BILL (Merged Toggle + Threshold + Caps + Ceiling)
  const [allowRedemptionInCart, setAllowRedemptionInCart] = useState(true);
  const [minPointsThreshold, setMinPointsThreshold] = useState<number | "">(
    100,
  );
  const [orderCapMode, setOrderCapMode] = useState<"flat" | "tiered">("tiered");
  const [flatPercent, setFlatPercent] = useState<number | "">(20);
  const [billTiers, setBillTiers] = useState<BillTier[]>(INITIAL_BILL_TIERS);
  const [rupeeCeilingMode, setRupeeCeilingMode] = useState<"none" | "capped">(
    "capped",
  );
  const [rupeeCeilingAmount, setRupeeCeilingAmount] = useState<number | "">(
    500.0,
  );

  // SECTION 3: WHICH RESTAURANT ORDER TYPES QUALIFY?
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
  const [simFoodTotal, setSimFoodTotal] = useState<number | "">(2500.0);
  const [simPointsBalance, setSimPointsBalance] = useState<number | "">(1500);

  // UI state for Modals, Toasts & Master Settings Lock
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showAuditLogModal, setShowAuditLogModal] = useState(false);
  const [showAddTierModal, setShowAddTierModal] = useState(false);
  const [isEditUnlocked, setIsEditUnlocked] = useState(false);
  const [masterWarningAction, setMasterWarningAction] = useState<
    "unlock" | "save" | "reset" | null
  >(null);
  const [newTierMin, setNewTierMin] = useState<number | "">(6000);
  const [newTierMax, setNewTierMax] = useState<number | null | "">(null);
  const [newTierPercent, setNewTierPercent] = useState<number | "">(40);

  const isLocked = isMasterConfigured && !isEditUnlocked;
  const hasHydratedSettingsRef = useRef(false);

  const hydrateFromSettingsObj = (s: any) => {
    if (!s) return;
    if (typeof s.ruleName === "string") setRuleName(s.ruleName);
    if (typeof s.internalNote === "string") setInternalNote(s.internalNote);
    if (s.ratio) {
      if (s.ratio.pointsAmount !== undefined) setPointsAmount(s.ratio.pointsAmount);
      if (s.ratio.currencyValue !== undefined) setCurrencyValue(s.ratio.currencyValue);
    }
    if (s.minPointsThreshold !== undefined) setMinPointsThreshold(s.minPointsThreshold);
    if (s.orderCap) {
      if (s.orderCap.mode) setOrderCapMode(s.orderCap.mode);
      if (s.orderCap.flatPercent !== undefined) setFlatPercent(s.orderCap.flatPercent);
      if (Array.isArray(s.orderCap.tiers) && s.orderCap.tiers.length > 0) {
        setBillTiers(s.orderCap.tiers);
      }
    }
    if (s.rupeeCeiling) {
      if (s.rupeeCeiling.mode) setRupeeCeilingMode(s.rupeeCeiling.mode);
      if (s.rupeeCeiling.amount !== undefined) setRupeeCeilingAmount(s.rupeeCeiling.amount);
    }
    if (typeof s.allowRedemptionInCart === "boolean") {
      setAllowRedemptionInCart(s.allowRedemptionInCart);
    } else if (typeof s.enableRedemption === "boolean") {
      setAllowRedemptionInCart(s.enableRedemption);
    }
    if (s.channels) {
      if (typeof s.channels.pos === "boolean") setChannelPos(s.channels.pos);
      if (typeof s.channels.tableQr === "boolean") setChannelTableQr(s.channels.tableQr);
      if (typeof s.channels.takeaway === "boolean") setChannelTakeaway(s.channels.takeaway);
      if (typeof s.channels.delivery === "boolean") setChannelDelivery(s.channels.delivery);
    }
    if (s.conditions) {
      if (typeof s.conditions.allowWithCoupons === "boolean") setAllowWithCoupons(s.conditions.allowWithCoupons);
      if (typeof s.conditions.allowWithGiftCards === "boolean") setAllowWithGiftCards(s.conditions.allowWithGiftCards);
      if (typeof s.conditions.allowPartialRedemption === "boolean") setAllowPartialRedemption(s.conditions.allowPartialRedemption);
      if (typeof s.conditions.allowManagerOverride === "boolean") setAllowManagerOverride(s.conditions.allowManagerOverride);
    }
  };

  useEffect(() => {
    if (
      !hasHydratedSettingsRef.current &&
      savedSettingsData?.isConfigured &&
      savedSettingsData?.settings
    ) {
      hydrateFromSettingsObj(savedSettingsData.settings);
      hasHydratedSettingsRef.current = true;
    }
  }, [savedSettingsData]);

  // Safe numeric versions for calculations
  const numPointsAmount =
    typeof pointsAmount === "number" ? pointsAmount : Number(pointsAmount) || 1;
  const numCurrencyValue =
    typeof currencyValue === "number"
      ? currencyValue
      : Number(currencyValue) || 0;
  const numMinPoints =
    typeof minPointsThreshold === "number"
      ? minPointsThreshold
      : Number(minPointsThreshold) || 0;
  const numFlatPercent =
    typeof flatPercent === "number" ? flatPercent : Number(flatPercent) || 0;
  const numRupeeCeiling =
    typeof rupeeCeilingAmount === "number"
      ? rupeeCeilingAmount
      : Number(rupeeCeilingAmount) || 0;
  const numSimFoodTotal =
    typeof simFoodTotal === "number" ? simFoodTotal : Number(simFoodTotal) || 0;
  const numSimPointsBalance =
    typeof simPointsBalance === "number"
      ? simPointsBalance
      : Number(simPointsBalance) || 0;

  // Auto-calculated conversion rates
  const pointUnitValue = useMemo(() => {
    if (numPointsAmount <= 0) return 0;
    return numCurrencyValue / numPointsAmount;
  }, [numCurrencyValue, numPointsAmount]);

  const minPointsWorth = useMemo(() => {
    return (numMinPoints * pointUnitValue).toFixed(2);
  }, [numMinPoints, pointUnitValue]);

  // Preset click handler
  const handleApplyPreset = (pts: number, val: number) => {
    setPointsAmount(pts);
    setCurrencyValue(val);
  };

  // Check if current matches preset
  const isPresetActive = (pts: number, val: number) => {
    return numPointsAmount === pts && Math.abs(numCurrencyValue - val) < 0.001;
  };

  // Determine applicable tier for simulation
  const simulationTierDetails = useMemo(() => {
    if (orderCapMode === "flat") {
      return {
        label: `Flat Limit (${numFlatPercent}%)`,
        percent: numFlatPercent,
        tierNumber: null,
      };
    }
    // Match against tierList
    for (const tier of billTiers) {
      if (tier.maxBill === null) {
        if (numSimFoodTotal >= tier.minBill) {
          return {
            label: `Tier ${tier.tierNumber} (${tier.maxBurnPercent}%)`,
            percent: tier.maxBurnPercent,
            tierNumber: tier.tierNumber,
          };
        }
      } else {
        if (
          numSimFoodTotal >= tier.minBill &&
          numSimFoodTotal <= tier.maxBill
        ) {
          return {
            label: `Tier ${tier.tierNumber} (${tier.maxBurnPercent}%)`,
            percent: tier.maxBurnPercent,
            tierNumber: tier.tierNumber,
          };
        }
      }
    }
    // If below lowest tier min bill, apply Tier 1 base cap percentage (consistent with POS checkout)
    if (billTiers.length > 0 && numSimFoodTotal < billTiers[0].minBill) {
      return {
        label: `Tier ${billTiers[0].tierNumber} (${billTiers[0].maxBurnPercent}%)`,
        percent: billTiers[0].maxBurnPercent,
        tierNumber: billTiers[0].tierNumber,
      };
    }
    return {
      label: `Tier 1 (15%)`,
      percent: 15,
      tierNumber: 1,
    };
  }, [orderCapMode, numFlatPercent, billTiers, numSimFoodTotal]);

  // Calculation Math for Simulation
  const simCalculations = useMemo(() => {
    // Step 1: Calculate Bill Percentage Cap
    const percentageCapVal =
      (numSimFoodTotal * simulationTierDetails.percent) / 100;

    // Step 2: Available Points Valuation
    const guestPointsGrossVal = numSimPointsBalance * pointUnitValue;

    // Step 3: Check Rupee Ceiling Limit
    let capDescription = "No ceiling applied";
    let effectiveCap = percentageCapVal;
    if (rupeeCeilingMode === "capped") {
      effectiveCap = Math.min(percentageCapVal, numRupeeCeiling);
      if (percentageCapVal > numRupeeCeiling) {
        capDescription = `Capped at max ${currencySymbol}${numRupeeCeiling.toFixed(2)}`;
      } else {
        capDescription = `Within Limit (< ${currencySymbol}${numRupeeCeiling.toFixed(2)})`;
      }
    }

    // Actual discount applied
    const discountApplied = Math.min(effectiveCap, guestPointsGrossVal);
    const pointsBurnt =
      pointUnitValue > 0 ? Math.round(discountApplied / pointUnitValue) : 0;

    // Pretax and Tax computations
    const finalPretax = Math.max(0, numSimFoodTotal - discountApplied);
    const cgst = finalPretax * 0.025;
    const sgst = finalPretax * 0.025;
    const finalNetPayable = finalPretax + cgst + sgst;
    const remainingPoints = Math.max(
      0,
      numSimPointsBalance + 2840 - pointsBurnt,
    );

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
    numSimFoodTotal,
    numSimPointsBalance,
    simulationTierDetails,
    pointUnitValue,
    rupeeCeilingMode,
    numRupeeCeiling,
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
    const nextId =
      billTiers.length > 0 ? Math.max(...billTiers.map((t) => t.id)) + 1 : 1;
    const minBillVal =
      typeof newTierMin === "number" ? newTierMin : Number(newTierMin) || 0;
    const maxBillVal =
      newTierMax === "" || newTierMax === null || newTierMax === undefined
        ? null
        : typeof newTierMax === "number"
          ? newTierMax
          : Number(newTierMax) || null;
    const percentVal =
      typeof newTierPercent === "number"
        ? newTierPercent
        : Number(newTierPercent) || 1;
    const newTier: BillTier = {
      id: nextId,
      tierNumber: billTiers.length + 1,
      minBill: minBillVal,
      maxBill: maxBillVal,
      maxBurnPercent: percentVal,
    };
    setBillTiers([...billTiers, newTier]);
    setShowAddTierModal(false);
    setToastMessage(`Tier ${newTier.tierNumber} added successfully.`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const buildPayload = (overrides?: Partial<any>) => ({
    ruleName: overrides?.ruleName ?? ruleName,
    internalNote: overrides?.internalNote ?? internalNote,
    ratio: overrides?.ratio ?? {
      pointsAmount,
      currencyValue,
      currencySymbol,
      currencyCode,
    },
    allowRedemptionInCart:
      overrides?.allowRedemptionInCart ?? allowRedemptionInCart,
    minPointsThreshold: overrides?.minPointsThreshold ?? minPointsThreshold,
    orderCap: overrides?.orderCap ?? {
      mode: orderCapMode,
      flatPercent,
      tiers: billTiers,
    },
    rupeeCeiling: overrides?.rupeeCeiling ?? {
      mode: rupeeCeilingMode,
      amount: rupeeCeilingAmount,
    },
    channels: overrides?.channels ?? {
      pos: channelPos,
      tableQr: channelTableQr,
      takeaway: channelTakeaway,
      delivery: channelDelivery,
    },
    conditions: overrides?.conditions ?? {
      allowWithCoupons,
      allowWithGiftCards,
      allowPartialRedemption,
      allowManagerOverride,
      excludeAlcohol: true,
    },
    policyVersion: "4.2",
    updatedAt: Date.now(),
  });

  const applyDefaultsToState = () => {
    setRuleName("Standard POS & QR Bill Redemption");
    setInternalNote(
      "Active baseline burn schedule applicable to table service, takeaway orders, and QR self-pay.",
    );
    setPointsAmount(10);
    setCurrencyValue(1.0);
    setAllowRedemptionInCart(true);
    setMinPointsThreshold(100);
    setOrderCapMode("tiered");
    setFlatPercent(20);
    setBillTiers(INITIAL_BILL_TIERS);
    setRupeeCeilingMode("capped");
    setRupeeCeilingAmount(500.0);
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
  };

  // Reset to canonical defaults (with warning modal if Master Settings already exist)
  const handleResetDefaults = () => {
    if (isMasterConfigured) {
      setMasterWarningAction("reset");
      return;
    }
    applyDefaultsToState();
    setToastMessage("Reset to recommended POS & QR defaults.");
    setTimeout(() => setToastMessage(null), 3000);
  };

  const executePersistSettings = async ({
    payload,
    resetCustomerPoints,
    actionType,
  }: {
    payload: any;
    resetCustomerPoints: boolean;
    actionType: string;
  }) => {
    try {
      setIsSaving(true);
      await activateLoyaltyAppMutation({
        explicitOrgId: activeOrg?._id,
        setupMode: "configured",
      });
      const res = await saveLoyaltyRedemptionSettingsMutation({
        explicitOrgId: activeOrg?._id,
        settings: payload,
        resetCustomerPoints,
        actionType,
      });

      setIsEditUnlocked(false);
      setMasterWarningAction(null);
      if (actionType === "initial_setup") {
        setToastMessage(
          "Master redemption rules saved & locked! Opening Loyalty Dashboard...",
        );
        setTimeout(() => {
          router.push("/marketplace/loyalty");
        }, 500);
      } else if (resetCustomerPoints && res?.resetCount > 0) {
        setToastMessage(
          `Master settings saved & locked. Reset ${res.resetCount} customer balance(s) (${res.resetPointsTotal.toLocaleString()} pts) to 0.`,
        );
      } else {
        setToastMessage(
          "Master redemption rules saved and locked successfully!",
        );
      }
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err) {
      console.error("Failed to save redemption settings:", err);
      setToastMessage("Failed to save settings. Please try again.");
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  // Save handler (first-time saves directly; subsequent edits require warning modal confirmation)
  const handleSave = async () => {
    if (isMasterConfigured) {
      setMasterWarningAction("save");
      return;
    }
    await executePersistSettings({
      payload: buildPayload(),
      resetCustomerPoints: false,
      actionType: "initial_setup",
    });
  };

  const handleConfirmMasterWarning = async () => {
    if (masterWarningAction === "unlock") {
      setIsEditUnlocked(true);
      setMasterWarningAction(null);
      setToastMessage(
        "Master settings unlocked. Saving changes will reset all customer points to 0.",
      );
      setTimeout(() => setToastMessage(null), 4000);
    } else if (masterWarningAction === "save") {
      await executePersistSettings({
        payload: buildPayload(),
        resetCustomerPoints: true,
        actionType: "master_edit",
      });
    } else if (masterWarningAction === "reset") {
      applyDefaultsToState();
      const defaultPayload = buildPayload({
        ruleName: "Standard POS & QR Bill Redemption",
        internalNote:
          "Active baseline burn schedule applicable to table service, takeaway orders, and QR self-pay.",
        ratio: {
          pointsAmount: 10,
          currencyValue: 1.0,
          currencySymbol,
          currencyCode,
        },
        allowRedemptionInCart: true,
        minPointsThreshold: 100,
        orderCap: {
          mode: "tiered",
          flatPercent: 20,
          tiers: INITIAL_BILL_TIERS,
        },
        rupeeCeiling: {
          mode: "capped",
          amount: 500.0,
        },
        channels: {
          pos: true,
          tableQr: true,
          takeaway: true,
          delivery: true,
        },
        conditions: {
          allowWithCoupons: false,
          allowWithGiftCards: true,
          allowPartialRedemption: true,
          allowManagerOverride: true,
          excludeAlcohol: true,
        },
      });
      await executePersistSettings({
        payload: defaultPayload,
        resetCustomerPoints: true,
        actionType: "reset_defaults",
      });
    }
  };

  const handleCancelMasterEdit = () => {
    if (savedSettingsData?.settings) {
      hydrateFromSettingsObj(savedSettingsData.settings);
    }
    setIsEditUnlocked(false);
    setToastMessage("Cancelled edits. Master settings remain locked.");
    setTimeout(() => setToastMessage(null), 3000);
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
    <div className="flex flex-col w-full pb-20 font-sans px-6 lg:px-8 text-[#0c0a09]">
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
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide font-sans mb-1">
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
              Points Redemption Rules
            </span>
          </div>

          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-950 tracking-tight flex items-center gap-3 flex-wrap">
            <span>Set Points Redemption Rules</span>
            {isLocked && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-300 text-stone-800 text-[11px] font-bold uppercase tracking-wider">
                <span className="material-symbols-outlined text-[13px]">lock</span>
                Locked
              </span>
            )}
          </h1>
        </div>

        {/* Quick Actions Header */}
        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          <button
            onClick={() => setShowAuditLogModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 transition-colors shadow-sm text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px] text-stone-500">
              history
            </span>
            Audit Log
          </button>
          <button
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 transition-colors shadow-sm text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px] text-stone-500">
              restart_alt
            </span>
            Reset Defaults
          </button>
          {isLocked ? (
            <button
              onClick={() => setMasterWarningAction("unlock")}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 transition-all shadow text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[16px]">
                lock_open
              </span>
              Edit Master Settings
            </button>
          ) : (
            <>
              {isMasterConfigured && isEditUnlocked && (
                <button
                  onClick={handleCancelMasterEdit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 text-stone-800 hover:bg-stone-200 transition-colors text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer"
                  type="button"
                >
                  Cancel Edit
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 transition-all shadow text-xs sm:text-sm font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {isSaving ? "progress_activity" : "save"}
                </span>
                {isSaving ? "Saving..." : "Save Redemption Rules"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Master Settings Notice / Lock Banner */}
      {isLocked ? (
        <div className="mb-6 p-4 rounded-xl bg-white border border-stone-300 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-900 shrink-0">
              <span className="material-symbols-outlined text-[20px]">lock</span>
            </div>
            <div>
              <span className="text-xs font-bold text-stone-950 uppercase tracking-wider block">
                Master Loyalty Settings Locked
              </span>
              <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                These redemption rules are locked after initial setup so customer point balances remain consistent. If you unlock and change these master settings (or reset defaults),{" "}
                <strong className="text-rose-700 font-semibold">
                  all customers&apos; earned points will be reset to 0.
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMasterWarningAction("unlock")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[15px]">lock_open</span>
            <span>Edit Master Settings</span>
          </button>
        </div>
      ) : isMasterConfigured && isEditUnlocked ? (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
              <span className="material-symbols-outlined text-[20px]">warning</span>
            </div>
            <div>
              <span className="text-xs font-bold text-rose-900 uppercase tracking-wider block">
                Master Edit Mode Active — Customer Points Will Reset on Save
              </span>
              <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">
                You have unlocked Master Loyalty Settings. Saving updated settings or resetting defaults will{" "}
                <strong>reset all existing customers&apos; point balances to 0</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelMasterEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
          >
            Cancel &amp; Re-Lock
          </button>
        </div>
      ) : (
        <div className="mb-6 p-4 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] shadow-xs flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shrink-0">
            <span className="material-symbols-outlined text-[18px]">shield_lock</span>
          </div>
          <div>
            <span className="text-xs font-bold text-[#0c0a09] block">
              First-Time Master Settings Setup
            </span>
            <p className="text-xs text-[#5e5e5e] mt-0.5 leading-relaxed">
              Configure your point valuation and redemption rules carefully before saving. Once saved, these master settings will be locked — any future edit or reset to defaults will reset all earned customer points to 0.
            </p>
          </div>
        </div>
      )}

      {/* Main Grid Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form & Multi-tier Modules (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <fieldset
            disabled={isLocked}
            className={
              isLocked
                ? "flex flex-col gap-6 opacity-80 [&_*]:cursor-not-allowed"
                : "flex flex-col gap-6"
            }
          >
          {/* Section: Redemption Rule Name & Description */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[22px] text-stone-900">
                  edit_note
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Redemption Rule Name &amp; Description
                  </h2>
                  <p className="text-xs text-stone-500">
                    Identify this policy for managerial audits, POS cashier
                    screens, and staff reference.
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
                    Define point-to-currency valuation for cashier POS and table
                    QR diners.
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
                    onChange={(e) => {
                      const v = e.target.value;
                      setPointsAmount(v === "" ? "" : Number(v));
                    }}
                    onBlur={() => {
                      if (
                        pointsAmount === "" ||
                        isNaN(Number(pointsAmount)) ||
                        Number(pointsAmount) < 1
                      ) {
                        setPointsAmount(1);
                      }
                    }}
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
                    onChange={(e) => {
                      const v = e.target.value;
                      setCurrencyValue(v === "" ? "" : Number(v));
                    }}
                    onBlur={() => {
                      if (
                        currencyValue === "" ||
                        isNaN(Number(currencyValue)) ||
                        Number(currencyValue) <= 0
                      ) {
                        setCurrencyValue(0.1);
                      }
                    }}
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
                10 Pts = {currencySymbol}1.00{" "}
                {isPresetActive(10, 1.0) && "(Current)"}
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
              <span className="material-symbols-outlined text-[18px] text-emerald-700">
                sync_alt
              </span>
              <span className="text-xs text-stone-600">
                Conversion applies in real-time across Captain handhelds,
                Billing Kiosks, and Diner Table QR sessions.
              </span>
            </div>
          </div>

          {/* Section 2: Unified Allow Customers to Use Points in Cart & Bill (Merged Old 2, 3, 4) */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-6">
            {/* Section 2 Header + Toggle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-stone-200/80 gap-3">
              <div className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold mt-0.5 shrink-0">
                  2
                </span>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-serif text-lg font-semibold text-stone-950">
                      Allow Customers to Use Points in Cart &amp; Bill
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border ${
                        allowRedemptionInCart
                          ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                          : "text-stone-600 bg-stone-100 border-stone-200"
                      }`}
                    >
                      {allowRedemptionInCart ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Unified burn rules controlling points eligibility, tiered order caps, and maximum rupee discounts at checkout.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-stone-50 px-3.5 py-2 rounded-xl border border-stone-200/80 shrink-0 self-start md:self-center">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-stone-900">
                    Redemption in Cart &amp; POS
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      allowRedemptionInCart
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}
                  >
                    {allowRedemptionInCart
                      ? "Enabled / Operational"
                      : "Disabled (Hidden in Cart)"}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    checked={allowRedemptionInCart}
                    onChange={(e) => setAllowRedemptionInCart(e.target.checked)}
                    aria-label="Allow Customers to Use Points in Cart & Bill"
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0c0a09]"></div>
                </label>
              </div>
            </div>

            {!allowRedemptionInCart && (
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 flex items-center gap-2.5 text-xs text-amber-900">
                <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0">
                  visibility_off
                </span>
                <span>
                  Points display &amp; redemption are turned off in the Cart and Cashier POS. Enable this toggle and save to show points to customers during checkout.
                </span>
              </div>
            )}

            <div
              className={
                allowRedemptionInCart
                  ? "flex flex-col gap-6"
                  : "flex flex-col gap-6 opacity-50 pointer-events-none select-none"
              }
            >
              {/* Sub-Rule A: Minimum Points Threshold */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-900 text-[10px] font-bold uppercase tracking-wider">
                    Sub-Rule A
                  </span>
                  <h3 className="text-sm font-semibold text-stone-900">
                    Minimum Points Threshold to Redeem
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                      Minimum Points Threshold
                    </label>
                    <div className="relative flex items-center">
                      <input
                        value={minPointsThreshold}
                        onChange={(e) => {
                          const v = e.target.value;
                          setMinPointsThreshold(v === "" ? "" : Number(v));
                        }}
                        onBlur={() => {
                          if (
                            minPointsThreshold === "" ||
                            isNaN(Number(minPointsThreshold)) ||
                            Number(minPointsThreshold) < 1
                          ) {
                            setMinPointsThreshold(10);
                          }
                        }}
                        className="w-full bg-stone-50 text-stone-900 text-sm font-semibold rounded-lg px-3 py-2 border border-stone-200 outline-none focus:bg-white focus:border-stone-900 transition-all pr-44"
                        type="number"
                        min="1"
                      />
                      <span className="absolute right-3 text-xs text-stone-500 font-medium">
                        Points (Worth {currencySymbol}
                        {minPointsWorth})
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-500">
                      Diners below {minPointsThreshold || 0} points will not see the
                      redeem prompt at checkout.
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
                        Avoids billing delays on micro-discounts (less than{" "}
                        {currencySymbol}10.00) during rush hours and keeps
                        captain-diner interactions streamlined.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-px bg-stone-200/80" />

              {/* Sub-Rule B: Order Percentage Limit & Tiered Caps */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-900 text-[10px] font-bold uppercase tracking-wider">
                      Sub-Rule B
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900">
                      Order Percentage Limit &amp; Tiered Caps
                    </h3>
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
                        Flat cap (e.g. Max {flatPercent}% on any food &amp; beverage
                        bill).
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
                        Permit higher redemptions on large party tickets while
                        guarding snack covers.
                      </span>
                    </div>
                  </label>
                </div>

                {/* Flat mode percentage input */}
                {orderCapMode === "flat" && (
                  <div className="flex items-center gap-3 p-3 bg-stone-50 rounded-lg border border-stone-200/80 mt-1">
                    <span className="text-xs font-semibold text-stone-700">
                      Flat Maximum Bill Burn:
                    </span>
                    <input
                      value={flatPercent}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "") {
                          setFlatPercent("");
                        } else {
                          const n = Number(v);
                          setFlatPercent(Math.min(100, Math.max(1, n)));
                        }
                      }}
                      onBlur={() => {
                        if (
                          flatPercent === "" ||
                          isNaN(Number(flatPercent)) ||
                          Number(flatPercent) < 1
                        ) {
                          setFlatPercent(1);
                        }
                      }}
                      className="w-20 px-2 py-1 bg-white border border-stone-300 rounded font-semibold text-sm outline-none text-center"
                      type="number"
                      min="1"
                      max="100"
                    />
                    <span className="text-xs text-stone-500 font-medium">
                      % of food subtotal
                    </span>
                  </div>
                )}

                {/* Tier Table (When Tiered Mode Active) */}
                {orderCapMode === "tiered" && (
                  <div className="mt-1 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                        Bill Tier Rule Table
                      </span>
                      <span className="text-xs text-stone-500">
                        Calculated before statutory taxes
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-stone-200/90 shadow-sm">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-stone-50 text-stone-600 uppercase text-[10px] tracking-wider border-b border-stone-200">
                          <tr>
                            <th className="py-2.5 px-4 font-bold">Tier #</th>
                            <th className="py-2.5 px-4 font-bold">
                              Minimum Bill ({currencyCode})
                            </th>
                            <th className="py-2.5 px-4 font-bold">
                              Maximum Bill ({currencyCode})
                            </th>
                            <th className="py-2.5 px-4 font-bold">
                              Max Point Burn (%)
                            </th>
                            <th className="py-2.5 px-4 font-bold text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 bg-white">
                          {billTiers.map((tier) => (
                            <tr
                              key={tier.id}
                              className="hover:bg-stone-50 transition-colors"
                            >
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
                                  <span className="italic text-stone-500">
                                    No Maximum (Banquet)
                                  </span>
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
                                  <span className="material-symbols-outlined text-[17px]">
                                    delete
                                  </span>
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
                        <span className="material-symbols-outlined text-[17px]">
                          add_circle
                        </span>
                        Add Bill Tier Range
                      </button>
                      <span className="text-[11px] text-stone-500">
                        Consecutive ranges safeguard kitchen gross margins.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="h-px bg-stone-200/80" />

              {/* Sub-Rule C: Maximum Discount Ceiling (Currency / Rupee Cap) */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-900 text-[10px] font-bold uppercase tracking-wider">
                    Sub-Rule C
                  </span>
                  <h3 className="text-sm font-semibold text-stone-900">
                    Maximum Discount Ceiling (Currency Cap)
                  </h3>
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
                              onChange={(e) => {
                                const v = e.target.value;
                                setRupeeCeilingAmount(v === "" ? "" : Number(v));
                              }}
                              onBlur={() => {
                                if (
                                  rupeeCeilingAmount === "" ||
                                  isNaN(Number(rupeeCeilingAmount)) ||
                                  Number(rupeeCeilingAmount) < 1
                                ) {
                                  setRupeeCeilingAmount(50);
                                }
                              }}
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
                        Even if the percentage tier allows {currencySymbol}800.00,
                        the POS will cap the redemption discount at exactly{" "}
                        {currencySymbol}
                        {numRupeeCeiling.toFixed(2)}.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Order Types Matrix */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  3
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Which Restaurant Order Types Qualify?
                  </h2>
                  <p className="text-xs text-stone-500">
                    Select hospitality channels where loyalty points redemption
                    is permitted.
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
                  <span className="text-sm font-bold text-stone-900 block">
                    Cashier POS
                  </span>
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
                  <span className="text-sm font-bold text-stone-900 block">
                    Table QR Dine-In
                  </span>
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
                  <span className="text-sm font-bold text-stone-900 block">
                    Takeaway Pick-up
                  </span>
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
                  <span className="text-sm font-bold text-stone-900 block">
                    Direct Delivery
                  </span>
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

          {/* Section 4: Stacking & Cashier Conditions (Coming Soon) */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 opacity-60">
                <span className="w-6 h-6 rounded-full bg-stone-400 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  4
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Restaurant Billing Conditions &amp; Stacking Rules
                  </h2>
                  <p className="text-xs text-stone-500">
                    Safeguard promotional stacking and define cashier terminal
                    capabilities.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-600 text-[10px] font-bold uppercase tracking-wider shrink-0">
                Coming Soon
              </span>
            </div>

            <div className="flex flex-col divide-y divide-stone-100 opacity-50 pointer-events-none select-none">
              {/* Item 1 */}
              <div className="py-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-semibold text-stone-900 block">
                    Allow points with promotional discount coupons
                  </span>
                  <span className="text-xs text-stone-500">
                    Prevent double-discount margin compression on seasonal meal
                    deals.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input
                    checked={allowWithCoupons}
                    disabled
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
                    Gift cards act like currency tender; stacking is safe for
                    accounting.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input
                    checked={allowWithGiftCards}
                    disabled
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
                    Permits diners to specify exact points to burn rather than
                    all-or-nothing.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input
                    checked={allowPartialRedemption}
                    disabled
                    onChange={(e) =>
                      setAllowPartialRedemption(e.target.checked)
                    }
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
                    Allows Duty Captains to authorize exceptions for VIP tables
                    and complaints.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input
                    checked={allowManagerOverride}
                    disabled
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
                    Mandatory legal compliance: Loyalty discounts cannot reduce
                    excise liquor tariffs.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed">
                  <input
                    checked={true}
                    disabled={true}
                    className="sr-only peer"
                    type="checkbox"
                  />
                  <div className="w-11 h-6 bg-[#0c0a09] rounded-full peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5"></div>
                </label>
              </div>
            </div>
          </div>
          </fieldset>

          {/* Section 5: Live POS Bill Simulation */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#0c0a09] text-white flex items-center justify-center text-xs font-bold">
                  5
                </span>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-stone-950">
                    Live Order Calculation Simulation
                  </h2>
                  <p className="text-xs text-stone-500">
                    Real-time breakdown using configured ratio, tier cap, and
                    currency ceilings.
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
                  <span className="text-stone-900 font-bold text-sm">
                    {currencySymbol}
                  </span>
                  <input
                    value={simFoodTotal}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSimFoodTotal(v === "" ? "" : Number(v));
                    }}
                    onBlur={() => {
                      if (
                        simFoodTotal === "" ||
                        isNaN(Number(simFoodTotal)) ||
                        Number(simFoodTotal) < 1
                      ) {
                        setSimFoodTotal(100);
                      }
                    }}
                    className="w-full bg-white border border-stone-300 rounded px-2 py-0.5 font-bold text-base text-stone-950 outline-none"
                    type="number"
                    step="100"
                  />
                </div>
                <span className="text-[11px] text-stone-500 block mt-1">
                  Table T12 (4 Covers)
                </span>
              </div>

              <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500 block mb-1">
                  Customer Point Balance
                </span>
                <div className="flex items-center gap-1">
                  <input
                    value={simPointsBalance}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSimPointsBalance(v === "" ? "" : Number(v));
                    }}
                    onBlur={() => {
                      if (
                        simPointsBalance === "" ||
                        isNaN(Number(simPointsBalance)) ||
                        Number(simPointsBalance) < 0
                      ) {
                        setSimPointsBalance(0);
                      }
                    }}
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
                  Step 1: Calculate Bill Percentage Cap (
                  {simulationTierDetails.percent}% of {currencySymbol}
                  {simFoodTotal.toLocaleString()})
                </span>
                <span className="font-bold text-stone-900">
                  {currencySymbol}
                  {simCalculations.percentageCapVal.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-stone-600">
                <span>
                  Step 2: Compare with Guest Available Points (
                  {numSimPointsBalance.toLocaleString()} Pts /{" "}
                  {pointsAmount || 1})
                </span>
                <span className="font-bold text-stone-900">
                  {currencySymbol}
                  {simCalculations.guestPointsGrossVal.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-stone-600">
                <span>
                  Step 3: Check Ceiling Limit (
                  {rupeeCeilingMode === "capped"
                    ? `Max ${currencySymbol}${numRupeeCeiling.toFixed(2)}`
                    : "No limit"}
                  )
                </span>
                <span className="text-emerald-700 font-semibold">
                  {simCalculations.capDescription}
                </span>
              </div>

              <div className="h-px bg-stone-200 my-1"></div>

              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-stone-950">
                  Actual Points Redemption Applied
                </span>
                <span className="text-emerald-700 font-bold">
                  -{currencySymbol}
                  {simCalculations.discountApplied.toFixed(2)} (
                  {simCalculations.pointsBurnt.toLocaleString()} pts burnt)
                </span>
              </div>

              <div className="flex items-center justify-between text-sm font-bold pt-0.5">
                <span className="text-stone-950">
                  Final Bill Payable by Guest (Pre-tax)
                </span>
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
                Zero margin leak detected. The food cost ratio remains preserved
                at 31.4% on Table T12.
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
                <span className="material-symbols-outlined text-[20px] text-stone-950">
                  rule
                </span>
                <h3 className="font-serif text-base font-semibold text-stone-950">
                  Redemption Summary
                </h3>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-bold ${
                  allowRedemptionInCart
                    ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                    : "text-amber-800 bg-amber-50 border-amber-200"
                }`}
              >
                {allowRedemptionInCart ? "Active in POS" : "Hidden in Cart"}
              </span>
            </div>

            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex justify-between items-center text-stone-600">
                <span>Redemption in Cart &amp; POS:</span>
                <span
                  className={`font-semibold ${allowRedemptionInCart ? "text-emerald-700" : "text-amber-700"}`}
                >
                  {allowRedemptionInCart ? "Enabled" : "Disabled"}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Points Conversion:</span>
                <span className="font-semibold text-stone-900">
                  {pointsAmount || 1} Pts = {currencySymbol}
                  {numCurrencyValue.toFixed(2)} ({currencyCode})
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Min Points to Redeem:</span>
                <span className="font-semibold text-stone-900">
                  {minPointsThreshold || 0} Points ({currencySymbol}
                  {minPointsWorth})
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Redemption Cap Type:</span>
                <span className="font-semibold text-stone-900">
                  {orderCapMode === "tiered"
                    ? "Tiered (15% - 35%)"
                    : `Flat (${numFlatPercent}%)`}
                </span>
              </div>

              {orderCapMode === "tiered" &&
                billTiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="flex justify-between items-center text-stone-600 pl-2"
                  >
                    <span>
                      Tier {tier.tierNumber} ({currencySymbol}
                      {tier.minBill.toLocaleString()} -{" "}
                      {tier.maxBill !== null
                        ? `${currencySymbol}${tier.maxBill.toLocaleString()}`
                        : "Above"}
                      ):
                    </span>
                    <span className="font-semibold text-stone-900">
                      Max {tier.maxBurnPercent}%
                    </span>
                  </div>
                ))}

              <div className="flex justify-between items-center text-stone-600">
                <span>Max Currency Ceiling:</span>
                <span className="font-semibold text-stone-900">
                  {rupeeCeilingMode === "capped"
                    ? `${currencySymbol} ${numRupeeCeiling.toFixed(2)}`
                    : "No limit"}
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
                <span
                  className={`font-semibold ${allowWithCoupons ? "text-stone-900" : "text-stone-600"}`}
                >
                  {allowWithCoupons ? "Allowed" : "Disabled"}
                </span>
              </div>

              <div className="flex justify-between items-center text-stone-600">
                <span>Alcohol Excluded:</span>
                <span className="font-semibold text-emerald-700">
                  Yes (Statutory)
                </span>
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
              <span className="text-xs font-bold text-stone-900">
                14 Handhelds Ready
              </span>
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
              <span className="text-stone-500 text-[11px] font-medium">
                Simulated Slip
              </span>
            </div>

            {/* Receipt Box (Monospace thermal paper styling) */}
            <div className="bg-stone-50 border border-stone-200/90 rounded-xl p-4 flex flex-col font-mono text-xs text-stone-900 shadow-inner">
              <div className="text-center pb-3 border-b border-dashed border-stone-300">
                <span className="font-bold tracking-widest uppercase block text-sm font-sans">
                  PREST FINE DINE
                </span>
                <span className="text-[11px] text-stone-600">
                  {orgName} • Table T12
                </span>
                <span className="text-[10px] text-stone-500 block">
                  Cover: 4 • Server: Arjun K.
                </span>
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
                  <span>
                    {currencySymbol}
                    {simFoodTotal.toLocaleString()}.00
                  </span>
                </div>
                <div className="flex justify-between text-emerald-800 font-semibold bg-emerald-50/60 px-1 py-0.5 rounded">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">
                      stars
                    </span>
                    Royal Points ({simCalculations.pointsBurnt} Pts):
                  </span>
                  <span>
                    -{currencySymbol}
                    {simCalculations.discountApplied.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Central GST (2.5%):</span>
                  <span>
                    {currencySymbol}
                    {simCalculations.cgst.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>State GST (2.5%):</span>
                  <span>
                    {currencySymbol}
                    {simCalculations.sgst.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="pt-2.5 mt-2 border-t-2 border-dashed border-stone-400 flex justify-between items-center text-stone-950 font-sans">
                <span className="font-bold text-xs uppercase tracking-wider">
                  NET PAYABLE:
                </span>
                <span className="font-bold text-base font-mono">
                  {currencySymbol}
                  {simCalculations.finalNetPayable.toFixed(2)}
                </span>
              </div>

              <div className="text-center pt-3 text-[10px] text-stone-500 uppercase tracking-wider border-t border-dotted border-stone-300 mt-2">
                Guest: Rahul Mehta (#7741)
                <br />
                Remaining Points:{" "}
                {simCalculations.remainingPoints.toLocaleString()} pts
              </div>
            </div>

            <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
              <span className="material-symbols-outlined text-[18px]">
                task_alt
              </span>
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
                Capping points redemption at 25% for mid-tier tables ensures
                steady cash and card settlement during high-turnover Saturday
                dinner seatings.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Fixed-style Footer Action Bar */}
      <div className="mt-8 p-4 bg-white border border-stone-200/90 rounded-xl shadow-sm flex items-center justify-end gap-3">
          <button
            onClick={() => router.push("/marketplace/loyalty")}
            className="px-4 py-2 rounded-lg bg-stone-100 text-stone-800 hover:bg-stone-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            type="button"
          >
            {isLocked ? "Back to Dashboard" : "Discard Changes"}
          </button>
          {isLocked ? (
            <button
              onClick={() => setMasterWarningAction("unlock")}
              className="px-5 py-2 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 text-xs sm:text-sm font-bold shadow transition-all flex items-center gap-1.5 cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[18px]">
                lock_open
              </span>
              Edit Master Settings
            </button>
          ) : (
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 text-xs sm:text-sm font-bold shadow transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSaving ? "progress_activity" : "verified"}
              </span>
              {isSaving ? "Syncing..." : "Save Redemption Rules"}
            </button>
          )}
        </div>

      {/* MODAL: MASTER SETTINGS WARNING & POINT RESET CONFIRMATION */}
      {masterWarningAction && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-scale-up">
            <div className="flex items-start gap-3 pb-3 border-b border-stone-100">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                <span className="material-symbols-outlined text-[22px]">
                  warning
                </span>
              </div>
              <div className="flex-1">
                <h3 className="font-serif text-lg font-bold text-stone-950">
                  {masterWarningAction === "unlock"
                    ? "Unlock Master Loyalty Settings?"
                    : masterWarningAction === "reset"
                      ? "Reset Master Settings to Defaults?"
                      : "Save Changes & Reset Customer Points?"}
                </h3>
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  {masterWarningAction === "unlock" ? (
                    <>
                      Master settings define the cash value and burn limits of your loyalty points. If you modify and save these rules,{" "}
                      <strong className="text-rose-700">
                        all existing customers&apos; earned points will be reset to 0
                      </strong>
                      .
                    </>
                  ) : (
                    <>
                      Applying new Master Loyalty Settings or resetting defaults changes the point valuation policy. Continuing will{" "}
                      <strong className="text-rose-700">
                        permanently reset all customers&apos; current point balances to 0
                      </strong>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>

            {membersWithPointsCount > 0 && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-rose-900 flex items-center justify-between">
                <span>Affected Customer Accounts:</span>
                <span className="font-bold">
                  {membersWithPointsCount} customer(s) •{" "}
                  {totalOutstandingPoints.toLocaleString()} pts
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 mt-5 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setMasterWarningAction(null)}
                className="px-4 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmMasterWarning}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white shadow cursor-pointer disabled:opacity-50 ${
                  masterWarningAction === "unlock"
                    ? "bg-[#0c0a09] hover:bg-stone-800"
                    : "bg-rose-700 hover:bg-rose-800"
                }`}
              >
                {isSaving
                  ? "Processing..."
                  : masterWarningAction === "unlock"
                    ? "Yes, Unlock for Editing"
                    : masterWarningAction === "reset"
                      ? "Reset Defaults & Zero Points"
                      : "Confirm Save & Reset Points to 0"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD BILL TIER RANGE */}
      {showAddTierModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-stone-950">
                  add_chart
                </span>
                <h3 className="font-serif text-lg font-bold text-stone-950">
                  Add Bill Tier Range
                </h3>
              </div>
              <button
                onClick={() => setShowAddTierModal(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form
              onSubmit={handleAddTierSubmit}
              className="flex flex-col gap-4 mt-4"
            >
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-stone-600">
                  Minimum Bill ({currencyCode})
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-stone-900 font-bold">
                    {currencySymbol}
                  </span>
                  <input
                    value={newTierMin}
                    onChange={(e) => {
                      const v = e.target.value;
                      setNewTierMin(v === "" ? "" : Number(v));
                    }}
                    onBlur={() => {
                      if (
                        newTierMin === "" ||
                        isNaN(Number(newTierMin)) ||
                        Number(newTierMin) < 0
                      ) {
                        setNewTierMin(0);
                      }
                    }}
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
                  <span className="absolute left-3 text-stone-900 font-bold">
                    {currencySymbol}
                  </span>
                  <input
                    value={
                      newTierMax !== null && newTierMax !== undefined
                        ? newTierMax
                        : ""
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      setNewTierMax(v === "" ? "" : Number(v));
                    }}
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
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "") {
                        setNewTierPercent("");
                      } else {
                        const n = Number(v);
                        setNewTierPercent(Math.min(100, Math.max(1, n)));
                      }
                    }}
                    onBlur={() => {
                      if (
                        newTierPercent === "" ||
                        isNaN(Number(newTierPercent)) ||
                        Number(newTierPercent) < 1
                      ) {
                        setNewTierPercent(1);
                      }
                    }}
                    required
                    min="1"
                    max="100"
                    className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm font-semibold outline-none focus:border-stone-900 focus:bg-white"
                    type="number"
                  />
                  <span className="absolute right-3 text-xs text-stone-500 font-bold">
                    %
                  </span>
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
                <span className="material-symbols-outlined text-[22px] text-stone-950">
                  history
                </span>
                <h3 className="font-serif text-lg font-bold text-stone-950">
                  Redemption Policy Audit Log
                </h3>
              </div>
              <button
                onClick={() => setShowAuditLogModal(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-3 mt-4 max-h-80 overflow-y-auto">
              {savedAuditLog.length > 0 ? (
                savedAuditLog.map((entry: any) => (
                  <div
                    key={entry.id}
                    className="p-3 bg-stone-50 rounded-xl border border-stone-200/60 flex flex-col gap-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-stone-900">
                      <span>{entry.title}</span>
                      <span className="text-[10px] text-stone-400">
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : "Recorded"}
                      </span>
                    </div>
                    <span className="text-stone-600">{entry.summary}</span>
                  </div>
                ))
              ) : (
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200/60 text-xs text-stone-500 text-center">
                  No saved master policy changes recorded yet. Save your initial redemption rules to create the first audit entry.
                </div>
              )}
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
