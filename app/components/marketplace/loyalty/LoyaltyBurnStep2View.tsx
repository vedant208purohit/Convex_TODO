"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  BurnPassTheme,
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  PASS_THEME_STYLES,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

const POINT_PRESETS = [100, 250, 500, 1000, 2500];
const PASS_THEME_KEYS: BurnPassTheme[] = ["noir", "amber", "emerald", "navy"];

export function LoyaltyBurnStep2View() {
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

  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showPhotoEditor, setShowPhotoEditor] = useState(
    state.visualAssetSource === "custom_banner",
  );

  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );
  const linkedItemPhotoUrl = useMemo(
    () => selectedItems.find((i) => i.imageUrl)?.imageUrl,
    [selectedItems],
  );
  const activeThumbnailUrl =
    state.visualAssetSource === "custom_banner" && state.customAssetUrl.trim()
      ? state.customAssetUrl.trim()
      : linkedItemPhotoUrl;

  const pointsCost = Math.max(0, Number(state.pointsCost) || 0);
  const pointsCashValue = master.pointsToCurrency(pointsCost);

  const estimatedRetailBenefit = useMemo(() => {
    if (state.rewardCategory === "discount_reward") {
      if (state.discountMode === "flat") {
        return Number(state.discountValue) || 0;
      }
      if (state.hasMaxCap && Number(state.maxDiscountCap) > 0) {
        return Number(state.maxDiscountCap);
      }
      const minSpend = Number(state.minSpendAmount) || 500;
      return Math.round((minSpend * (Number(state.discountValue) || 0)) / 100);
    }
    if (selectedItems.length > 0) {
      const avg =
        selectedItems.reduce((sum, i) => sum + i.price, 0) / selectedItems.length;
      return state.itemSelectionMode === "multi_choice_bundle"
        ? Math.round(avg * (state.bundlePickCount || 2))
        : Math.round(avg);
    }
    return 0;
  }, [state, selectedItems]);

  const effectiveYieldRatio = useMemo(() => {
    if (pointsCashValue <= 0 || estimatedRetailBenefit <= 0) return null;
    return ((estimatedRetailBenefit / pointsCashValue) * 100).toFixed(0);
  }, [pointsCashValue, estimatedRetailBenefit]);

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(2);
    setStatusNotice(
      savedId
        ? "Draft & points calibration saved."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 2) return;
    const savedId = await saveDraftToBackend(Math.max(2, targetStep));
    router.push(getStepUrl(targetStep, savedId));
  };

  const handleContinue = async () => {
    setValidationError(null);
    if (!state.title.trim()) {
      setValidationError("Public Reward Name is required.");
      return;
    }
    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      setValidationError("Points Required to Redeem must be greater than 0.");
      return;
    }
    const savedId = await saveDraftToBackend(3);
    router.push(getStepUrl(3, savedId));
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

      {/* Section A: Reward Identity & Presentation (Screen 5 7/5 editorial grid) */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09]">
              A
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Reward Identity &amp; Presentation
            </h2>
          </div>
          <span className="text-xs text-stone-500">
            Visible inside guest wallet &amp; POS display
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols: Title, Tagline, Description & Pass Finish */}
          <div className="sm:col-span-7 space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="burn-reward-title"
                  className="text-xs font-semibold text-stone-800"
                >
                  Public Reward Name <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-stone-400 tabular-nums">
                  {state.title.length}/75 characters
                </span>
              </div>
              <input
                id="burn-reward-title"
                type="text"
                maxLength={75}
                value={state.title}
                onChange={(e) => updateState({ title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 bg-stone-50 text-sm font-medium focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="burn-reward-badge"
                  className="text-xs font-semibold text-stone-800"
                >
                  Reward Tagline / Subtitle
                </label>
                <span className="text-[11px] text-stone-400">
                  Short teaser badge
                </span>
              </div>
              <input
                id="burn-reward-badge"
                type="text"
                maxLength={48}
                value={state.badgeLabel}
                onChange={(e) => updateState({ badgeLabel: e.target.value })}
                placeholder="MEMBER REWARD"
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 bg-stone-50 text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="burn-reward-desc"
                  className="text-xs font-semibold text-stone-800"
                >
                  Customer-Facing Description{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-stone-400">
                  Wallet pass copy
                </span>
              </div>
              <textarea
                id="burn-reward-desc"
                rows={3}
                value={state.description}
                onChange={(e) => updateState({ description: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 bg-stone-50 text-sm focus:bg-white focus:border-[#0c0a09] outline-none resize-none"
              />
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-800">
                Pass Card Finish
              </span>
              <div className="flex items-center gap-2">
                {PASS_THEME_KEYS.map((key) => {
                  const t = PASS_THEME_STYLES[key];
                  const active = state.passTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => updateState({ passTheme: key })}
                      title={t.name}
                      aria-label={t.name}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? "border-amber-600 scale-110 ring-2 ring-amber-200"
                          : "border-stone-200"
                      }`}
                      style={{ backgroundColor: t.swatch }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Reward Thumbnail Media (Screen 5 parity) */}
          <div className="sm:col-span-5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-800">
                Reward Thumbnail Media
              </span>
              <span className="text-[11px] text-stone-400">
                1:1 or 16:9 Aspect
              </span>
            </div>

            <div className="relative w-full h-44 rounded-xl overflow-hidden border border-[#e7e5e4] bg-[#faf2ee] flex flex-col items-center justify-center group">
              {state.rewardCategory === "item_redemption" ? (
                activeThumbnailUrl ? (
                  <img
                    src={activeThumbnailUrl}
                    alt={state.title || "Reward Thumbnail"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center px-4 text-center">
                    <div className="w-11 h-11 rounded-full bg-white border border-[#e7e5e4] flex items-center justify-center mb-2 text-[#0c0a09]">
                      <span className="material-symbols-outlined text-[22px]">
                        local_cafe
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-stone-800">
                      {selectedItems.length > 0
                        ? selectedItems[0].name
                        : "POS Menu Item Asset"}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Uses live menu photo when uploaded in POS
                    </p>
                  </div>
                )
              ) : (
                <div
                  className={`w-full h-full p-4 flex flex-col justify-between ${PASS_THEME_STYLES[state.passTheme].cardBg}`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">
                    {state.badgeLabel || "VIP PRIVILEGE"}
                  </span>
                  <div>
                    <p className="font-serif text-xl font-normal text-white">
                      {state.discountMode === "percentage"
                        ? `${Number(state.discountValue) || 0}% OFF`
                        : `${currencySymbol}${(Number(state.discountValue) || 0).toLocaleString()} OFF`}
                    </p>
                    <p className="text-[11px] text-white/80 truncate mt-0.5">
                      {state.title || "Discount Pass"}
                    </p>
                  </div>
                </div>
              )}

              {state.rewardCategory === "item_redemption" && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCustom = !showPhotoEditor;
                    setShowPhotoEditor(nextCustom);
                    if (nextCustom) {
                      updateState({ visualAssetSource: "custom_banner" });
                    }
                  }}
                  className="absolute bottom-2.5 right-2.5 bg-white/95 hover:bg-white text-[#0c0a09] text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#e7e5e4] shadow-xs flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    photo_camera
                  </span>
                  <span>Change Photo</span>
                </button>
              )}
            </div>

            {state.rewardCategory === "item_redemption" && showPhotoEditor && (
              <div className="space-y-2 rounded-lg border border-[#e7e5e4] bg-[#faf2ee]/60 p-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateState({ visualAssetSource: "pos_item_photo" })
                    }
                    className={`flex-1 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      state.visualAssetSource === "pos_item_photo"
                        ? "bg-[#0c0a09] text-white"
                        : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    POS Photo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateState({ visualAssetSource: "custom_banner" })
                    }
                    className={`flex-1 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      state.visualAssetSource === "custom_banner"
                        ? "bg-[#0c0a09] text-white"
                        : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    Custom URL
                  </button>
                </div>
                {state.visualAssetSource === "custom_banner" && (
                  <input
                    type="url"
                    aria-label="Custom Thumbnail Image URL"
                    value={state.customAssetUrl}
                    onChange={(e) =>
                      updateState({ customAssetUrl: e.target.value })
                    }
                    placeholder="https://cdn.example.com/reward.jpg"
                    className="w-full px-2.5 py-1.5 rounded border border-stone-200 bg-white text-xs focus:border-[#0c0a09] outline-none"
                  />
                )}
              </div>
            )}

            <p className="text-[11px] text-stone-500">
              Synchronized across digital customer pass &amp; POS display.
            </p>
          </div>
        </div>
      </section>

      {/* Section B: Points Valuation & Economic Calibration Matrix */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 text-stone-800">
              B
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
              Points Valuation &amp; Economic Calibration
            </h2>
          </div>
          <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/70">
            {master.formatRatioLabel(currencySymbol, {
              unit: "pts",
              decimals: 2,
            })}
          </span>
        </div>

        <div className="rounded-xl bg-[#faf2ee] border border-stone-200/80 p-4 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <label
                htmlFor="burn-points-cost"
                className="block text-xs font-bold uppercase tracking-wider text-stone-700"
              >
                Points Required to Redeem
              </label>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Deducted from customer wallet when reward is claimed.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateState({ pointsCost: Math.max(50, pointsCost - 50) })
                }
                className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
              >
                -50
              </button>
              <input
                id="burn-points-cost"
                type="number"
                min={1}
                step={10}
                value={pointsCost}
                onChange={(e) =>
                  updateState({
                    pointsCost: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-28 text-center px-3 py-2 rounded-xl border border-stone-300 bg-white text-lg font-bold tabular-nums focus:border-[#0c0a09] outline-none"
              />
              <button
                type="button"
                onClick={() => updateState({ pointsCost: pointsCost + 50 })}
                className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
              >
                +50
              </button>
            </div>
          </div>

          <div className="mt-4">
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

          <div className="mt-3 flex flex-wrap gap-2">
            {POINT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateState({ pointsCost: preset })}
                className={`px-3 py-1 rounded-full text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                  pointsCost === preset
                    ? "bg-[#0c0a09] text-white"
                    : "bg-white border border-stone-200 text-stone-700 hover:bg-stone-100"
                }`}
              >
                {preset.toLocaleString()} pts
              </button>
            ))}
          </div>
        </div>

        {/* Margin Calibration Readout */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Points Cash Value
            </p>
            <p className="text-lg font-serif font-bold text-stone-950 mt-1 tabular-nums">
              {currencySymbol}
              {pointsCashValue.toFixed(0)}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Based on Loyalty Settings rate
            </p>
          </div>

          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Estimated Benefit Value
            </p>
            <p className="text-lg font-serif font-bold text-stone-950 mt-1 tabular-nums">
              {estimatedRetailBenefit > 0
                ? `${currencySymbol}${estimatedRetailBenefit.toLocaleString()}`
                : "Flexible"}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {state.rewardCategory === "discount_reward"
                ? "Max folio deduction"
                : "Linked catalog average"}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Diner Value Index
            </p>
            <p className="text-lg font-serif font-bold text-emerald-700 mt-1 tabular-nums">
              {effectiveYieldRatio ? `${effectiveYieldRatio}%` : "Calibrated"}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Retail benefit vs points par
            </p>
          </div>
        </div>

        {state.rewardCategory === "item_redemption" && (
          <div className="mt-4 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="burn-kitchen-cost"
                className="block text-xs font-bold text-stone-900"
              >
                Estimated Kitchen Cost ({currencySymbol})
              </label>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Optional internal food cost to track restaurant gross margin.
              </p>
            </div>
            <div className="flex items-center gap-3">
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
              {estimatedRetailBenefit > 0 &&
                Number(state.estimatedItemCost) >= 0 &&
                state.estimatedItemCost !== "" && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                    Margin{" "}
                    {Math.max(
                      0,
                      100 -
                        Math.round(
                          (Number(state.estimatedItemCost) / estimatedRetailBenefit) *
                            100,
                        ),
                    )}
                    %
                  </span>
                )}
            </div>
          </div>
        )}
      </section>
    </>
  );

  const rightColumn = (
    <>
      <BurnPassPreviewCard
        state={state}
        currencySymbol={currencySymbol}
        catalogItems={catalogItems}
        orgId={activeOrg?._id}
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
          Calibration Health Check
        </h3>
        <ul className="space-y-2.5 text-xs text-stone-700">
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[16px] text-emerald-600 mt-0.5">
              check_circle
            </span>
            <span>
              <strong>{pointsCost.toLocaleString()} pts</strong> equals{" "}
              <strong>
                {currencySymbol}
                {pointsCashValue.toFixed(0)}
              </strong>{" "}
              at your master loyalty ratio.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[16px] text-amber-700 mt-0.5">
              insights
            </span>
            <span>
              Sweet spot rewards convert best around 200-500 pts so guests
              experience frequent redemptions without margin erosion.
            </span>
          </li>
        </ul>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={2}
      heading="Reward Details & Points Calibration"
      subheading="Step 2: Refine diner wallet presentation and calibrate exact points cost."
      stepSubtitle="Step 2: Points Calibration"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Balanced points pricing keeps redemption rates healthy around 20-30% while protecting dish margins."
      backHref={getStepUrl(1)}
      backLabel="Back to Step 1"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 3: Tier Access"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
