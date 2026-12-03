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
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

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

  const isDiscount = state.rewardCategory === "discount_reward";
  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );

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

  const handlePublish = async () => {
    setPublishError(null);
    if (!state.title.trim()) {
      setPublishError("Reward title is required before publishing.");
      return;
    }
    if (!Number.isFinite(Number(state.pointsCost)) || Number(state.pointsCost) <= 0) {
      setPublishError("Points cost must be greater than 0.");
      return;
    }

    const res = await activateBurnToBackend();
    if (!res.success) {
      setPublishError(res.error || "Unable to publish reward.");
      return;
    }
    router.push("/marketplace/loyalty?tab=burning");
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

      {/* Summary Grid */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-stone-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
              Final Audit
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
              Review Complete Burning Reward Blueprint
            </h2>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            Ready to Launch
          </span>
        </div>

        {/* Step 1 Summary */}
        <div className="rounded-xl border border-stone-200/80 p-4 bg-[#fcf8f6]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
              1. Reward Type &amp; Catalog Configuration
            </h3>
            <Link
              href={getStepUrl(1)}
              className="text-xs font-semibold text-amber-800 hover:underline"
            >
              Edit
            </Link>
          </div>
          <p className="text-sm font-bold text-stone-950">{state.title}</p>
          <p className="text-xs text-stone-600 mt-1">
            Category:{" "}
            <strong>{isDiscount ? "Discount Reward" : "Item Redemption"}</strong>{" "}
            ·{" "}
            {isDiscount
              ? state.discountMode === "percentage"
                ? `${Number(state.discountValue) || 0}% Off${state.hasMaxCap ? ` (Max ${currencySymbol}${Number(state.maxDiscountCap) || 0})` : ""}`
                : `${currencySymbol}${(Number(state.discountValue) || 0).toLocaleString()} Flat Off`
              : state.itemSelectionMode === "from_category"
                ? `Category pick (${state.selectedCategoryNames.join(", ") || "None"})`
                : `${selectedItems.length} linked POS items (${state.itemSelectionMode === "multi_choice_bundle" ? `Pick ${state.bundlePickCount}` : "Specific Item"})`}
          </p>
        </div>

        {/* Step 2 Summary */}
        <div className="rounded-xl border border-stone-200/80 p-4 bg-[#fcf8f6]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
              2. Points Calibration
            </h3>
            <Link
              href={getStepUrl(2)}
              className="text-xs font-semibold text-amber-800 hover:underline"
            >
              Edit
            </Link>
          </div>
          <p className="text-sm font-bold text-stone-950 tabular-nums">
            {(state.pointsCost || 0).toLocaleString()} Points Required
          </p>
          <p className="text-xs text-stone-600 mt-1">
            Equivalent Cash Valuation: {currencySymbol}
            {master.pointsToCurrency(state.pointsCost || 0).toFixed(0)} (
            {master.formatRatioLabel(currencySymbol, { unit: "pts", decimals: 2 })})
          </p>
        </div>

        {/* Step 3, 4, 5 Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                3. Tier Access
              </h4>
              <Link
                href={getStepUrl(3)}
                className="text-[11px] font-semibold text-amber-800 hover:underline"
              >
                Edit
              </Link>
            </div>
            <p className="text-xs font-bold text-stone-900">
              {state.audienceSegment === "all"
                ? "All Guests"
                : state.audienceSegment === "loyalty_members"
                  ? "Loyalty Members"
                  : state.audienceSegment === "first_time"
                    ? "New Customers Only"
                    : state.audienceSegment === "returning"
                      ? "Returning Guests"
                      : state.audienceSegment === "vip_tiers"
                        ? `${state.allowedTiers.join(", ")}`
                        : `${state.selectedCustomerPhones.length} Selected Guests`}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                4. Limits &amp; Channels
              </h4>
              <Link
                href={getStepUrl(4)}
                className="text-[11px] font-semibold text-amber-800 hover:underline"
              >
                Edit
              </Link>
            </div>
            <p className="text-xs font-bold text-stone-900">
              {state.unlimitedClaims
                ? "Unlimited Claims"
                : `Cap ${state.maxTotalClaims} (${state.resetCadence})`}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Validity:{" "}
              {state.claimValidityDays === "same_day"
                ? "Same Day"
                : `${state.claimValidityDays} Days`}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6]">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                5. Validity
              </h4>
              <Link
                href={getStepUrl(5)}
                className="text-[11px] font-semibold text-amber-800 hover:underline"
              >
                Edit
              </Link>
            </div>
            <p className="text-xs font-bold text-stone-900">
              {state.scheduleMode === "immediate"
                ? "Launch Immediately"
                : `Starts ${state.startDate}`}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Days: {state.availableDaysScope === "all" ? "All Days" : state.availableDays.join(", ")}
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
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs">
        <h3 className="font-bold uppercase tracking-wider text-stone-500 mb-3">
          Activation Behavior
        </h3>
        <p className="text-stone-600 leading-relaxed">
          Publishing validates points cost and schedule windows, updates reward
          status to{" "}
          <strong>
            {state.scheduleMode === "scheduled" ? "Scheduled" : "Active"}
          </strong>
          , and surfaces the reward across POS billing and QR diner checkout.
        </p>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={6}
      heading="Review & Publish Burning Reward"
      subheading="Step 6: Verify every parameter before making this reward live in your Burning Catalog."
      stepSubtitle="Step 6: Check & Launch"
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
      onContinue={handlePublish}
      primaryButtonLabel={
        state.isActivating ? "Publishing..." : "Publish Reward"
      }
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
