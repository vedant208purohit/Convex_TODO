"use client";

import React, { useMemo, useRef, useState } from "react";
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

const POINT_PRESETS = [500, 800, 1000, 1200, 1500, 2000];

export function LoyaltyBurnStep3View() {
  const router = useRouter();
  const { state, updateState, saveDraftToBackend, getStepUrl } =
    useLoyaltyBurnWizard();

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const currencySymbol = useMemo(
    () => resolveOrganizationCurrency(activeOrg).symbol || "₹",
    [activeOrg],
  );
  const master = useLoyaltyMasterSettings(activeOrg?._id);
  const { items: catalogItems } = useBurnMenuCatalog(activeOrg?._id);
  const pointsInputRef = useRef<HTMLInputElement | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );

  const pointsCost = Math.max(0, Number(state.pointsCost) || 0);
  const pointsCashValue = master.pointsToCurrency(pointsCost);

  const estimatedRetailBenefit = useMemo(
    () => computeCoveredMenuValue(state, catalogItems, selectedItems).amount,
    [state, catalogItems, selectedItems],
  );

  const valueMultiplier = useMemo(() => {
    if (pointsCashValue <= 0 || estimatedRetailBenefit <= 0) return null;
    return (estimatedRetailBenefit / pointsCashValue).toFixed(1);
  }, [pointsCashValue, estimatedRetailBenefit]);

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(3);
    setStatusNotice(
      savedId
        ? "Points threshold & margin calibration saved."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 3) return;
    const savedId = await saveDraftToBackend(Math.max(3, targetStep));
    router.push(getStepUrl(targetStep, savedId));
  };

  const handleContinue = async () => {
    setValidationError(null);
    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      setValidationError("Points Required must be greater than 0.");
      return;
    }
    const savedId = await saveDraftToBackend(4);
    router.push(getStepUrl(4, savedId));
  };

  const leftColumn = (
    <>
      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px]">error</span>
          <span>{validationError}</span>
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

      {/* Required Points Threshold (Screen 6 exact controls in PREST styling) */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
              Valuation Model
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Required Points Threshold
            </h2>
          </div>
          <span className="text-xs text-stone-500">
            Customer balance deducted on redemption
          </span>
        </div>

        {/* Main Points Display Box */}
        <div className="rounded-xl bg-[#faf2ee] border border-[#e7e5e4] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-white border border-[#e7e5e4] shadow-xs flex items-center justify-center text-[#0c0a09]">
              <span className="material-symbols-outlined text-[22px]">
                stars
              </span>
            </div>
            <input
              ref={pointsInputRef}
              id="burn-points-cost"
              type="number"
              min={1}
              step={10}
              aria-label="Points Required to Redeem"
              value={pointsCost}
              onChange={(e) =>
                updateState({
                  pointsCost: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-32 px-3 py-2 rounded-xl border border-stone-300 bg-white text-2xl font-serif font-bold text-[#0c0a09] tabular-nums focus:border-[#0c0a09] outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateState({ pointsCost: Math.max(50, pointsCost - 50) })
              }
              className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              -50
            </button>
            <button
              type="button"
              onClick={() => updateState({ pointsCost: pointsCost + 50 })}
              className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              +50
            </button>
            <div className="text-right pl-2">
              <div className="text-base font-bold text-[#0c0a09] leading-tight">
                PTS
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                ROYAL LOYALTY UNITS
              </div>
            </div>
          </div>
        </div>

        {/* Range Slider */}
        <div>
          <input
            type="range"
            min={50}
            max={5000}
            step={25}
            value={Math.min(5000, Math.max(50, pointsCost))}
            onChange={(e) =>
              updateState({ pointsCost: Number(e.target.value) || 50 })
            }
            aria-label="Points Calibration Slider"
            className="w-full accent-[#0c0a09] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] text-stone-500 mt-1 tabular-nums">
            <span>50 pts</span>
            <span>1,000 pts</span>
            <span>2,500 pts</span>
            <span>5,000 pts</span>
          </div>
        </div>

        {/* Quick Selection Presets */}
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Quick Selection Presets
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {POINT_PRESETS.map((preset) => {
              const active = pointsCost === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateState({ pointsCost: preset })}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums flex items-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0c0a09] text-white shadow-xs"
                      : "bg-stone-100 text-stone-800 hover:bg-stone-200"
                  }`}
                >
                  <span>{preset.toLocaleString()} pts</span>
                  {active && (
                    <span className="material-symbols-outlined text-[14px]">
                      check
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                pointsInputRef.current?.focus();
                pointsInputRef.current?.select();
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-700 hover:bg-stone-50 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">edit</span>
              <span>Custom</span>
            </button>
          </div>
        </div>

        {/* Economics Readout Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100">
          <div className="rounded-xl border border-[#e7e5e4] p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Points Cash Value
            </p>
            <p className="text-lg font-serif font-bold text-[#0c0a09] mt-1 tabular-nums">
              {currencySymbol}
              {pointsCashValue.toFixed(0)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {master.formatRatioLabel(currencySymbol, {
                unit: "pts",
                decimals: 2,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[#e7e5e4] p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Regular Menu Benefit
            </p>
            <p className="text-lg font-serif font-bold text-[#0c0a09] mt-1 tabular-nums">
              {estimatedRetailBenefit > 0
                ? `${currencySymbol}${estimatedRetailBenefit.toLocaleString()}`
                : "Flexible"}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {state.rewardCategory === "discount_reward"
                ? "Max folio deduction"
                : "Summed catalog value"}
            </p>
          </div>

          <div className="rounded-xl border border-[#e7e5e4] p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Value Multiplier
            </p>
            <p className="text-lg font-serif font-bold text-emerald-700 mt-1 tabular-nums">
              {valueMultiplier ? `${valueMultiplier}x` : "Calibrated"}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Perceived guest value
            </p>
          </div>
        </div>
      </section>

      {/* Kitchen Cost & Food Margin Card (Screen 6) */}
      {state.rewardCategory === "item_redemption" && (
        <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-emerald-700">
                  health_and_safety
                </span>
                <label
                  htmlFor="burn-kitchen-cost"
                  className="font-serif text-base sm:text-lg font-bold text-[#0c0a09]"
                >
                  Kitchen Cost &amp; Food Margin
                </label>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Estimated food cost vs{" "}
                {estimatedRetailBenefit > 0
                  ? `${currencySymbol}${estimatedRetailBenefit.toLocaleString()} regular selling value`
                  : "selected menu items"}
                .
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-stone-500">
                {currencySymbol}
              </span>
              <input
                id="burn-kitchen-cost"
                type="number"
                min={0}
                value={state.estimatedItemCost}
                onChange={(e) =>
                  updateState({
                    estimatedItemCost:
                      e.target.value === ""
                        ? ""
                        : Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-24 text-center px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-bold tabular-nums focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>
          </div>

          {estimatedRetailBenefit > 0 &&
            Number(state.estimatedItemCost) >= 0 &&
            state.estimatedItemCost !== "" && (() => {
              const costPct = Math.min(
                100,
                Math.max(
                  0,
                  Math.round(
                    (Number(state.estimatedItemCost) / estimatedRetailBenefit) *
                      100,
                  ),
                ),
              );
              const marginPct = Math.max(0, 100 - costPct);
              return (
                <div className="rounded-lg bg-[#faf2ee] p-3.5 border border-[#e7e5e4]">
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 tabular-nums">
                    <span>Cost: {costPct}%</span>
                    <span className="text-[#0c0a09]">Margin: {marginPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-stone-200 overflow-hidden flex">
                    <div
                      className="bg-amber-600 h-full"
                      style={{ width: `${costPct}%` }}
                    />
                    <div
                      className="bg-[#0c0a09] h-full"
                      style={{ width: `${marginPct}%` }}
                    />
                  </div>
                </div>
              );
            })()}
        </section>
      )}
    </>
  );

  const rightColumn = (
    <>
      <BurnPassPreviewCard
        state={state}
        currencySymbol={currencySymbol}
        catalogItems={catalogItems}
        orgId={activeOrg?._id}
        currentStep={3}
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs space-y-2.5">
        <div className="flex items-center justify-between pb-2 border-b border-stone-100">
          <h3 className="font-bold uppercase tracking-wider text-stone-500">
            Reward Summary
          </h3>
          <span className="font-bold px-2 py-0.5 rounded bg-[#0c0a09] text-white text-[10px]">
            Step 3 of 6
          </span>
        </div>
        <div className="flex items-center justify-between py-1 border-b border-stone-100">
          <span className="text-stone-500">Points Required</span>
          <span className="font-bold text-[#0c0a09] tabular-nums">
            {pointsCost.toLocaleString()} Points
          </span>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-stone-500">Customer Benefit</span>
          <span className="font-semibold text-stone-900">
            {state.rewardCategory === "discount_reward"
              ? `${currencySymbol}${estimatedRetailBenefit.toLocaleString()} savings`
              : "Complimentary food/drink"}
          </span>
        </div>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={3}
      heading="How Many Points Are Needed?"
      subheading="Step 3: Decide how many loyalty points customers must collect to claim this reward."
      stepSubtitle="Step 3: Points Required"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Safe hospitality margin protection: keep item food cost under 30% so high-perceived perks preserve gross margin."
      backHref={getStepUrl(2)}
      backLabel="Back to Step 2: Details"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Availability & Limits"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
