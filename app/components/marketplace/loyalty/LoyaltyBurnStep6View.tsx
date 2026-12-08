"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  computeCoveredMenuValue,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

function formatDisplayDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "—";
  const [y, m, d] = dateStr.split("-").map((v) => parseInt(v, 10));
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function LoyaltyBurnStep6View() {
  const router = useRouter();
  const {
    state,
    saveDraftToBackend,
    activateBurnToBackend,
    getStepUrl,
  } = useLoyaltyBurnWizard();

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const currencySymbol = useMemo(
    () => resolveOrganizationCurrency(activeOrg).symbol || "₹",
    [activeOrg],
  );
  const master = useLoyaltyMasterSettings(activeOrg?._id);
  const { items: catalogItems } = useBurnMenuCatalog(activeOrg?._id);

  const [publishError, setPublishError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishedRewardId, setPublishedRewardId] = useState<string | null>(
    null,
  );

  const isDiscount = state.rewardCategory === "discount_reward";
  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );
  const coveredValue = useMemo(
    () => computeCoveredMenuValue(state, catalogItems, selectedItems),
    [state, catalogItems, selectedItems],
  );

  const pointsCashValue = master.pointsToCurrency(state.pointsCost || 0);
  const multiplier =
    pointsCashValue > 0 && coveredValue.amount > 0
      ? Math.round((coveredValue.amount / pointsCashValue) * 10) / 10
      : 0;

  const resolvedThumbnail =
    state.visualAssetSource === "custom_banner" && state.customAssetUrl.trim()
      ? state.customAssetUrl.trim()
      : selectedItems.find((i) => i.imageUrl)?.imageUrl || "";

  const checklistItems = useMemo(() => {
    const hasNameAndCopy = Boolean(state.title.trim());
    const hasRewardTarget = isDiscount
      ? Number(state.discountValue) > 0
      : state.itemSelectionMode === "from_category"
        ? state.selectedCategoryNames.length > 0
        : selectedItems.length > 0;
    const hasValidPoints =
      Number.isFinite(Number(state.pointsCost)) && Number(state.pointsCost) > 0;
    const hasSupplyAndDays =
      (state.unlimitedClaims || Number(state.maxTotalClaims) >= 1) &&
      state.availableDays.length > 0;
    const hasChannelsAndVerify =
      (state.claimChannels.qr || state.claimChannels.cashier) &&
      (state.verificationModes.qr_scan ||
        state.verificationModes.manual_code ||
        state.verificationModes.mobile_otp);
    const hasOrderTypes =
      state.orderTypes.dine_in ||
      state.orderTypes.takeaway ||
      state.orderTypes.delivery;

    return [
      { label: "Reward name & presentation details verified", ok: hasNameAndCopy },
      {
        label: isDiscount
          ? `Discount benefit configured (${
              state.discountMode === "percentage"
                ? `${Number(state.discountValue) || 0}%`
                : `${currencySymbol}${Number(state.discountValue) || 0}`
            })`
          : state.itemSelectionMode === "from_category"
            ? `Eligible categories linked (${state.selectedCategoryNames.length})`
            : `Menu items linked (${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"})`,
        ok: hasRewardTarget,
      },
      {
        label: `Points burn cost calibrated (${(state.pointsCost || 0).toLocaleString()} PTS)`,
        ok: hasValidPoints,
      },
      {
        label: state.unlimitedClaims
          ? "Unlimited supply & service days verified"
          : `Inventory cap defined (${Number(state.maxTotalClaims || 1).toLocaleString()} max)`,
        ok: hasSupplyAndDays,
      },
      {
        label: "QR & POS billing verification configured",
        ok: hasChannelsAndVerify,
      },
      {
        label: "Order types & central loyalty ledger ready",
        ok: hasOrderTypes,
      },
    ];
  }, [state, isDiscount, selectedItems, currencySymbol]);

  const passedChecklistCount = checklistItems.filter((c) => c.ok).length;

  const audienceLabel =
    state.audienceSegment === "all"
      ? "All Registered Diners"
      : state.audienceSegment === "loyalty_members"
        ? "Loyalty Members"
        : state.audienceSegment === "first_time"
          ? "New Customers Only"
          : state.audienceSegment === "returning"
            ? "Returning Guests"
            : state.audienceSegment === "vip_tiers"
              ? state.allowedTiers.join(", ") || "VIP Tiers"
              : `${state.selectedCustomerPhones.length} Selected Guests`;

  const cadenceLabel =
    state.resetCadence === "daily"
      ? "per day"
      : state.resetCadence === "weekly"
        ? "per week"
        : state.resetCadence === "monthly"
          ? "per month"
          : "lifetime";

  const validityLabel =
    state.claimValidityDays === "same_day"
      ? "Same Day"
      : `${state.claimValidityDays} Days from claim`;

  const verificationLabel =
    [
      state.verificationModes.qr_scan ? "QR Scan" : null,
      state.verificationModes.manual_code ? "6-Digit Code" : null,
      state.verificationModes.mobile_otp ? "Mobile Lookup" : null,
    ]
      .filter(Boolean)
      .join(" / ") || "None";

  const orderTypesLabel =
    [
      state.orderTypes.dine_in ? "Dine-in" : null,
      state.orderTypes.takeaway ? "Takeaway" : null,
      state.orderTypes.delivery ? "Delivery" : null,
    ]
      .filter(Boolean)
      .join(", ") || "None";

  const simulatedBillSubtotal = isDiscount
    ? Math.max(Number(state.minSpendAmount) || 500, coveredValue.amount || 500)
    : coveredValue.amount;
  const simulatedDiscountApplied = isDiscount
    ? coveredValue.amount
    : coveredValue.amount;
  const simulatedNetPayable = Math.max(
    0,
    simulatedBillSubtotal - simulatedDiscountApplied,
  );

  const estimatedUnitCost =
    !isDiscount && state.estimatedItemCost !== ""
      ? Number(state.estimatedItemCost) || 0
      : Math.round(coveredValue.amount * 0.35);

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    setPublishError(null);
    const savedId = await saveDraftToBackend(6);
    setStatusNotice(
      savedId
        ? "Saved as draft in Burning Catalog."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleRequestPublish = () => {
    setPublishError(null);
    if (!state.title.trim()) {
      setPublishError("Public Reward Name is required before publishing.");
      return;
    }
    if (!Number.isFinite(Number(state.pointsCost)) || Number(state.pointsCost) <= 0) {
      setPublishError("Points Required must be greater than 0.");
      return;
    }
    setShowPublishModal(true);
  };

  const handleConfirmPublish = async () => {
    setPublishError(null);
    const res = await activateBurnToBackend();
    if (!res.success) {
      setShowPublishModal(false);
      setPublishError(res.error || "Unable to publish reward.");
      return;
    }
    if (res.rewardId) {
      setPublishedRewardId(res.rewardId);
    } else {
      setShowPublishModal(false);
      router.push("/marketplace/loyalty?tab=burning");
    }
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 6) return;
    const savedId = await saveDraftToBackend(targetStep);
    router.push(getStepUrl(targetStep, savedId));
  };

  const leftColumn = (
    <>
      {publishError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px]">error</span>
          <span>{publishError}</span>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">
            check_circle
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Card 1: Reward Details */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-stone-500 text-[18px]">
              redeem
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c0a09]">
              1. Reward Details
            </h2>
          </div>
          <Link
            href={getStepUrl(1)}
            className="text-xs font-semibold text-[#0c0a09] hover:underline flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">edit</span>
            Edit Details
          </Link>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-20 h-20 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] overflow-hidden shrink-0 relative flex items-center justify-center">
            {resolvedThumbnail ? (
              <img
                src={resolvedThumbnail}
                alt={state.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="material-symbols-outlined text-[28px] text-stone-400">
                {isDiscount ? "percent" : "restaurant_menu"}
              </span>
            )}
            <span className="absolute bottom-1 right-1 bg-[#0c0a09]/80 text-white text-[8px] font-bold uppercase px-1 py-0.5 rounded">
              {state.visualAssetSource === "custom_banner" ? "CUSTOM" : "POS SYNC"}
            </span>
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-y-2.5 gap-x-4">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Public Reward Name
              </span>
              <span className="text-sm font-bold text-[#0c0a09]">
                {state.title || "Untitled Reward"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Reward Category
              </span>
              <span className="text-xs sm:text-sm font-medium text-stone-800">
                {isDiscount
                  ? `Discount Reward (${state.discountMode === "percentage" ? "%" : "Flat"})`
                  : `Item Redemption (${state.itemSelectionMode.replace(/_/g, " ")})`}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                {isDiscount ? "Estimated Deduction" : "Regular Menu Value"}
              </span>
              <span className="text-base font-bold tabular-nums text-[#0c0a09]">
                {coveredValue.isRange ? "Up to " : ""}
                {currencySymbol}
                {coveredValue.amount.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                {isDiscount ? "Bill Scope" : "Linked Items"}
              </span>
              <span className="text-xs sm:text-sm font-semibold text-emerald-700">
                {isDiscount
                  ? state.discountScope === "entire_folio"
                    ? "Entire Bill"
                    : `${state.eligibleCategories.length} Categories`
                  : state.itemSelectionMode === "from_category"
                    ? `${state.selectedCategoryNames.join(", ") || "Category pick"}`
                    : `${selectedItems.length} Menu Item${selectedItems.length === 1 ? "" : "s"}`}
              </span>
            </div>
            {state.description.trim() && (
              <div className="sm:col-span-2 pt-2 border-t border-stone-100">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Customer-Facing Description
                </span>
                <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                  {state.description}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Card 2: Points Required & Valuation */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-stone-500 text-[18px]">
              monetization_on
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c0a09]">
              2. Points Required &amp; Valuation
            </h2>
          </div>
          <Link
            href={getStepUrl(3)}
            className="text-xs font-semibold text-[#0c0a09] hover:underline flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">edit</span>
            Edit
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Points Burn Cost
            </span>
            <p className="text-lg font-bold tabular-nums text-[#0c0a09] my-0.5">
              {(state.pointsCost || 0).toLocaleString()}{" "}
              <span className="text-xs font-medium text-stone-500">PTS</span>
            </p>
            <span className="text-[10px] text-stone-500">
              Deducted on claim
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Master Points Value
            </span>
            <p className="text-lg font-bold tabular-nums text-[#0c0a09] my-0.5">
              {currencySymbol}
              {pointsCashValue.toFixed(0)}
            </p>
            <span className="text-[10px] text-stone-500">
              {master.formatRatioLabel(currencySymbol, {
                unit: "pts",
                decimals: 2,
              })}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Value Multiplier
            </span>
            <p className="text-lg font-bold tabular-nums text-emerald-700 my-0.5">
              {multiplier > 0 ? `${multiplier}x` : "—"}
            </p>
            <span className="text-[10px] text-emerald-800">
              Menu value vs cash points
            </span>
          </div>
        </div>
      </section>

      {/* Card 3: Availability & Limits */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-stone-500 text-[18px]">
              tune
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c0a09]">
              3. Availability &amp; Limits
            </h2>
          </div>
          <Link
            href={getStepUrl(4)}
            className="text-xs font-semibold text-[#0c0a09] hover:underline flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">edit</span>
            Edit
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-y-3.5 gap-x-4 text-xs">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Target Eligibility
            </span>
            <span className="font-semibold text-[#0c0a09]">{audienceLabel}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Total Campaign Cap
            </span>
            <span className="font-bold tabular-nums text-[#0c0a09]">
              {state.unlimitedClaims
                ? "Unlimited"
                : `${Number(state.maxTotalClaims || 1).toLocaleString()} Rewards`}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Claim Restrictions
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {state.perCustomerLimit === "unlimited"
                ? "Unlimited / Diner"
                : `Max ${state.perCustomerLimit} (${cadenceLabel})`}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Campaign Window
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {state.scheduleMode === "immediate"
                ? "Immediate Launch"
                : formatDisplayDate(state.startDate)}
              {state.hasEndDate ? ` – ${formatDisplayDate(state.endDate)}` : ""}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Hours &amp; Schedule
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {state.availableDaysScope === "all"
                ? "All Days"
                : state.availableDays.join(", ")}
              :{" "}
              {state.shiftMode === "time_window"
                ? `${state.shiftStartTime} – ${state.shiftEndTime}`
                : "All Day"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Authorized Outlet
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {activeOrg?.name || "GTS Flagship"}
            </span>
          </div>
        </div>
      </section>

      {/* Card 4: Redemption & Verification */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-stone-500 text-[18px]">
              verified
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c0a09]">
              4. Redemption &amp; Verification
            </h2>
          </div>
          <Link
            href={getStepUrl(5)}
            className="text-xs font-semibold text-[#0c0a09] hover:underline flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">edit</span>
            Edit
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-y-3.5 gap-x-4 text-xs">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Claim Channel
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {[
                state.claimChannels.qr ? "Table QR" : null,
                state.claimChannels.cashier ? "Cashier POS" : null,
              ]
                .filter(Boolean)
                .join(" & ") || "None"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Order Type
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {orderTypesLabel}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Voucher Validity
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {validityLabel}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Verification Mode
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {verificationLabel}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Alcohol Excise
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {state.excludeAlcohol ? "Enforced (Excluded)" : "Not Excluded"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Earn on Balance
            </span>
            <span className="font-semibold text-[#0c0a09]">
              {state.allowStackingWithEarn ? "Enabled" : "Disabled"}
            </span>
          </div>
        </div>
      </section>

      {/* Section 5: System Verification & Launch Readiness */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-700 text-[18px]">
              task_alt
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0c0a09]">
              System Verification &amp; Launch Readiness
            </h2>
          </div>
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
              passedChecklistCount === checklistItems.length
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            {passedChecklistCount} OF {checklistItems.length} VERIFIED
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {checklistItems.map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-2 p-2.5 rounded-lg bg-[#faf2ee]/60 border border-[#e7e5e4]/80 text-xs"
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  item.ok
                    ? "bg-emerald-700 text-white"
                    : "bg-amber-600 text-white"
                }`}
              >
                <span className="material-symbols-outlined text-[11px]">
                  {item.ok ? "check" : "priority_high"}
                </span>
              </span>
              <span className="text-stone-800">{item.label}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );

  const rightColumn = (
    <>
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
          Dynamic Live Preview
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider bg-white border border-[#e7e5e4] px-2 py-0.5 rounded text-emerald-700 flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          Real-Time Simulation
        </span>
      </div>

      {/* Preview 1: Digital Pass */}
      <BurnPassPreviewCard
        state={state}
        currencySymbol={currencySymbol}
        catalogItems={catalogItems}
        orgId={activeOrg?._id}
        currentStep={6}
      />

      {/* Preview 2: Cashier POS Terminal Receipt Simulation */}
      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs overflow-hidden">
        <div className="bg-[#faf2ee] px-4 py-2.5 border-b border-[#e7e5e4] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-stone-700">
              point_of_sale
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0c0a09]">
              Cashier POS Terminal Receipt View
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Bill Simulator
          </span>
        </div>

        <div className="p-4 font-mono text-xs space-y-2 bg-[#fcf8f6]/60">
          <div className="flex justify-between text-[10px] font-bold uppercase text-stone-400 border-b border-stone-200 pb-1">
            <span>Item Description</span>
            <span>Qty / Amount</span>
          </div>

          <div className="flex justify-between items-start text-stone-900">
            <div>
              <span className="font-semibold block">
                {isDiscount
                  ? "Qualifying Guest Folio Subtotal"
                  : selectedItems[0]?.name || state.title}
              </span>
              <span className="text-[10px] text-stone-500">
                {isDiscount ? state.discountScope.replace(/_/g, " ") : "POS Menu Item"}
              </span>
            </div>
            <span className="font-semibold tabular-nums">
              1x {currencySymbol}
              {simulatedBillSubtotal.toLocaleString()}
            </span>
          </div>

          <div className="flex justify-between items-center text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
            <span className="font-semibold truncate pr-2">
              REWARD: {state.title} ({(state.pointsCost || 0).toLocaleString()} Pts)
            </span>
            <span className="font-bold tabular-nums shrink-0">
              -{currencySymbol}
              {simulatedDiscountApplied.toLocaleString()}
            </span>
          </div>

          <div className="pt-2 border-t border-stone-200 flex justify-between items-center font-bold text-sm text-[#0c0a09]">
            <span>NET PAYABLE</span>
            <span className="tabular-nums">
              {currencySymbol}
              {simulatedNetPayable.toLocaleString()}
            </span>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[10px] text-stone-500">
            <span>
              Ledger: {(state.pointsCost || 0).toLocaleString()} Points Deducted
            </span>
            <span className="font-bold text-emerald-700">VERIFIED BY POS</span>
          </div>
        </div>
      </div>

      {/* Projected Liability & Cost Impact */}
      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Projected Campaign Analytics
          </span>
          <span className="text-[10px] font-bold text-emerald-700">
            {multiplier > 0 ? `${multiplier}x Value Ratio` : "Calibrated"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-lg bg-[#faf2ee]/70 border border-[#e7e5e4]">
            <span className="block text-[10px] font-bold uppercase text-stone-500">
              {state.unlimitedClaims ? "Unit Cost / Claim" : "Max Cost Exposure"}
            </span>
            <span className="text-base font-bold tabular-nums text-[#0c0a09]">
              {currencySymbol}
              {state.unlimitedClaims
                ? estimatedUnitCost.toLocaleString()
                : (
                    (Number(state.maxTotalClaims) || 1) * estimatedUnitCost
                  ).toLocaleString()}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#faf2ee]/70 border border-[#e7e5e4]">
            <span className="block text-[10px] font-bold uppercase text-stone-500">
              Activation Mode
            </span>
            <span className="text-base font-bold text-emerald-700">
              {state.scheduleMode === "scheduled" ? "Scheduled" : "Instant Live"}
            </span>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <LoyaltyBurnWizardFrame
        currentStep={6}
        heading="Review & Publish Reward"
        subheading="Check all reward details before making it available to your customers."
        stepSubtitle="Step 6: Review & Publish"
        orgId={activeOrg?._id}
        currencySymbol={currencySymbol}
        insightText="You can pause, duplicate, or adjust active rewards anytime from your Burning Catalog dashboard."
        backHref={getStepUrl(5)}
        backLabel="Back to Step 5"
        isSaving={state.isSaving}
        isPrimaryBusy={state.isActivating}
        onSaveDraft={handleSaveDraft}
        onCancel={() => {
          clearLoyaltyBurnWizardDraftStorage();
          router.push("/marketplace/loyalty?tab=burning");
        }}
        onContinue={handleRequestPublish}
        primaryButtonLabel={
          state.isActivating ? "Publishing..." : "Publish Reward"
        }
        onStepNavigate={handleStepNavigate}
        leftColumn={leftColumn}
        rightColumn={rightColumn}
      />

      {showPublishModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0c0a09]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          {publishedRewardId ? (
            <div className="bg-white rounded-2xl border border-[#e7e5e4] max-w-sm w-full p-6 text-center shadow-xl space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center">
                <span className="material-symbols-outlined text-[28px]">
                  check_circle
                </span>
              </div>
              <div>
                <h3 className="font-serif text-xl font-bold text-[#0c0a09]">
                  Reward Published!
                </h3>
                <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                  <strong>{state.title}</strong> is now{" "}
                  {state.scheduleMode === "scheduled"
                    ? `scheduled for ${formatDisplayDate(state.startDate)}`
                    : "live"}
                  .
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href={`/marketplace/loyalty/rewards/performance/${publishedRewardId}`}
                  className="w-full py-2.5 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    query_stats
                  </span>
                  View Reward Analytics
                </Link>
                <Link
                  href="/marketplace/loyalty?tab=burning"
                  className="w-full py-2.5 rounded-lg bg-[#faf2ee] hover:bg-stone-200 text-stone-900 text-xs font-semibold"
                >
                  Return to Loyalty Hub
                </Link>
              </div>
            </div>
          ) : (
          <div className="bg-white rounded-2xl border border-[#e7e5e4] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div className="w-10 h-10 rounded-full bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                <span className="material-symbols-outlined text-[22px]">
                  rocket_launch
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100 cursor-pointer"
                aria-label="Close publish confirmation"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div>
              <h3 className="font-serif text-xl font-bold text-[#0c0a09]">
                Publish {state.title}?
              </h3>
              <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                This reward will immediately become available to eligible
                loyalty diners according to your{" "}
                <strong>
                  {state.scheduleMode === "scheduled"
                    ? `scheduled start (${formatDisplayDate(state.startDate)})`
                    : "live schedule"}
                </strong>
                .
              </p>
            </div>

            <div className="rounded-xl bg-[#faf2ee] border border-[#e7e5e4] p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-stone-500">Max Total Claims</span>
                <span className="font-semibold text-[#0c0a09]">
                  {state.unlimitedClaims
                    ? "Unlimited"
                    : `${Number(state.maxTotalClaims || 1).toLocaleString()} Rewards`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Points Requirement</span>
                <span className="font-semibold text-[#0c0a09]">
                  {(state.pointsCost || 0).toLocaleString()} PTS
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Outlet</span>
                <span className="font-semibold text-[#0c0a09]">
                  {activeOrg?.name || "GTS Flagship"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="px-4 py-2 rounded-lg bg-[#faf2ee] hover:bg-stone-200 text-xs font-semibold text-stone-800 cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={state.isActivating}
                onClick={handleConfirmPublish}
                className="px-4 py-2 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">
                  check_circle
                </span>
                {state.isActivating ? "Publishing..." : "Confirm & Publish"}
              </button>
            </div>
          </div>
          )}
        </div>
      )}
    </>
  );
}
