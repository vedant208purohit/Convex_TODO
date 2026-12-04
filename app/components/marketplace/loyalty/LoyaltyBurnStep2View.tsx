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
  BurnBannerUploadBox,
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  PASS_THEME_STYLES,
  computeCoveredMenuValue,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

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
    () =>
      selectedItems.find((i) => i.imageUrl)?.imageUrl ||
      (state.itemSelectionMode === "from_category"
        ? catalogItems.find(
            (i) =>
              state.selectedCategoryNames.includes(i.category) && i.imageUrl,
          )?.imageUrl
        : undefined),
    [selectedItems, state.itemSelectionMode, state.selectedCategoryNames, catalogItems],
  );
  const activeThumbnailUrl =
    state.visualAssetSource === "custom_banner" && state.customAssetUrl.trim()
      ? state.customAssetUrl.trim()
      : linkedItemPhotoUrl;

  const coveredValue = useMemo(
    () => computeCoveredMenuValue(state, catalogItems, selectedItems),
    [state, catalogItems, selectedItems],
  );

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(2);
    setStatusNotice(
      savedId
        ? "Reward details saved to draft."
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
    if (!state.description.trim()) {
      setValidationError("Customer-Facing Description is required.");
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

      {/* Section A: Reward Identity & Presentation (Screen 5 7/5 layout) */}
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
            Visible directly inside store wallet &amp; rewards feed
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols */}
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
                placeholder="e.g. Free Cold Coffee"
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

          {/* Right 5 cols: Reward Thumbnail Media */}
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
                    Upload Banner
                  </button>
                </div>
                {state.visualAssetSource === "custom_banner" && (
                  <BurnBannerUploadBox
                    compact
                    orgId={activeOrg?._id}
                    imageUrl={state.customAssetUrl}
                    onUploaded={(url) =>
                      updateState({
                        visualAssetSource: "custom_banner",
                        customAssetUrl: url,
                      })
                    }
                    onRemove={() => updateState({ customAssetUrl: "" })}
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
    </>
  );

  const rightColumn = (
    <>
      <BurnPassPreviewCard
        state={state}
        currencySymbol={currencySymbol}
        catalogItems={catalogItems}
        orgId={activeOrg?._id}
        currentStep={2}
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs space-y-2">
        <h3 className="font-bold uppercase tracking-wider text-stone-500 mb-2">
          Step 1 &amp; 2 Snapshot
        </h3>
        <div className="flex items-center justify-between py-1 border-b border-stone-100">
          <span className="text-stone-500">Category</span>
          <span className="font-bold text-stone-900">
            {state.rewardCategory === "discount_reward"
              ? "Discount Reward"
              : "Item Redemption"}
          </span>
        </div>
        <div className="flex items-center justify-between py-1 border-b border-stone-100">
          <span className="text-stone-500">Covered Menu Value</span>
          <span className="font-semibold text-stone-900 tabular-nums">
            {coveredValue.amount > 0
              ? `${coveredValue.isRange ? "Up to " : ""}${currencySymbol}${coveredValue.amount.toLocaleString()}`
              : "Set in Step 1"}
          </span>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-stone-500">Points Valuation</span>
          <span className="font-semibold text-amber-800">
            Configured Next (Step 3)
          </span>
        </div>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={2}
      heading="Reward Details & Presentation"
      subheading="Step 2: Configure public reward name, teaser badge, description, and pass media."
      stepSubtitle="Step 2: Reward Details"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Clear reward names and crisp dish photos double redemption clicks inside your guest rewards feed."
      backHref={getStepUrl(1)}
      backLabel="Back to Step 1"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 3: Points Required"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
