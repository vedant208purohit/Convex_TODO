"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  BurnResetCadence,
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

const CADENCE_OPTIONS: Array<{ id: BurnResetCadence; label: string }> = [
  { id: "never", label: "Lifetime Total Cap" },
  { id: "daily", label: "Resets Daily" },
  { id: "weekly", label: "Resets Weekly" },
  { id: "monthly", label: "Resets Monthly" },
];

export function LoyaltyBurnStep4View() {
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

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(4);
    setStatusNotice(
      savedId
        ? "Redemption limits saved to draft."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 4) return;
    const savedId = await saveDraftToBackend(Math.max(4, targetStep));
    router.push(getStepUrl(targetStep, savedId));
  };

  const handleContinue = async () => {
    setValidationError(null);
    if (!state.unlimitedClaims) {
      const cap = Number(state.maxTotalClaims);
      if (!Number.isFinite(cap) || cap < 1) {
        setValidationError("Enter a total redemption inventory cap >= 1.");
        return;
      }
    }
    const savedId = await saveDraftToBackend(5);
    router.push(getStepUrl(5, savedId));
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

      {/* Inventory Budget Cap */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="pb-3 mb-4 border-b border-stone-100">
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
            Inventory Controls
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
            1. Global Redemption Stock &amp; Reset Cadence
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            onClick={() => updateState({ unlimitedClaims: true })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              state.unlimitedClaims
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white"
            }`}
          >
            <p className="text-xs font-bold text-stone-950">
              Unlimited Redemptions
            </p>
            <p className="text-[11px] text-stone-600 mt-1">
              No global quota cap while campaign stays active.
            </p>
          </button>

          <button
            type="button"
            onClick={() => updateState({ unlimitedClaims: false })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              !state.unlimitedClaims
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white"
            }`}
          >
            <p className="text-xs font-bold text-stone-950">
              Cap Total Vouchers
            </p>
            <p className="text-[11px] text-stone-600 mt-1">
              Pause redemptions automatically after N claims.
            </p>
          </button>
        </div>

        {!state.unlimitedClaims && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            <div>
              <label
                htmlFor="max-total-claims"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Max Claims Quota
              </label>
              <input
                id="max-total-claims"
                type="number"
                min={1}
                value={state.maxTotalClaims}
                onChange={(e) =>
                  updateState({
                    maxTotalClaims:
                      e.target.value === ""
                        ? ""
                        : Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-bold tabular-nums focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-cadence"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Quota Reset Cadence
              </label>
              <select
                id="reset-cadence"
                value={state.resetCadence}
                onChange={(e) =>
                  updateState({
                    resetCadence: e.target.value as BurnResetCadence,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-medium focus:bg-white focus:border-[#0c0a09] outline-none"
              >
                {CADENCE_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Diner Frequency & Stacking Rules */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="pb-3 mb-4 border-b border-stone-100">
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
            Checkout Guardrails
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
            2. Per-Guest Limits &amp; Compliance Rules
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
          <div>
            <label
              htmlFor="per-customer-limit"
              className="block text-xs font-semibold text-stone-800 mb-1"
            >
              Claims Per Guest (Total)
            </label>
            <select
              id="per-customer-limit"
              value={String(state.perCustomerLimit)}
              onChange={(e) =>
                updateState({
                  perCustomerLimit:
                    e.target.value === "unlimited"
                      ? "unlimited"
                      : Number(e.target.value),
                })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
            >
              <option value="unlimited">Unlimited per guest</option>
              <option value="1">Once per guest (1)</option>
              <option value="2">Up to 2 times per guest</option>
              <option value="5">Up to 5 times per guest</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="per-order-limit"
              className="block text-xs font-semibold text-stone-800 mb-1"
            >
              Vouchers Allowed Per Order Bill
            </label>
            <select
              id="per-order-limit"
              value={String(state.perOrderLimit)}
              onChange={(e) =>
                updateState({
                  perOrderLimit:
                    e.target.value === "unlimited"
                      ? "unlimited"
                      : Number(e.target.value),
                })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
            >
              <option value="1">1 Reward per bill (Recommended)</option>
              <option value="2">Up to 2 Rewards per bill</option>
              <option value="unlimited">No limit per order</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-start gap-3 rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6] cursor-pointer">
            <input
              type="checkbox"
              checked={state.excludeAlcohol}
              onChange={(e) =>
                updateState({ excludeAlcohol: e.target.checked })
              }
              className="mt-0.5 accent-[#0c0a09]"
            />
            <div>
              <p className="text-xs font-bold text-stone-900">
                Enforce Alcohol State Excise Exclusion
              </p>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Prevent points redemption discounts on liquor, beer, and spirits
                folio items.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-stone-200/80 p-3.5 bg-[#fcf8f6] cursor-pointer">
            <input
              type="checkbox"
              checked={state.allowStackingWithEarn}
              onChange={(e) =>
                updateState({ allowStackingWithEarn: e.target.checked })
              }
              className="mt-0.5 accent-[#0c0a09]"
            />
            <div>
              <p className="text-xs font-bold text-stone-900">
                Allow Earning Points on Remaining Paid Balance
              </p>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Guests earn fresh points on the net cash/UPI/card portion after
                applying this reward.
              </p>
            </div>
          </label>
        </div>
      </section>

      {/* Section 3: Channels, Order Types, Voucher Validity & Verification */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
            Redemption Channels
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
            3. Claim Channels, Service Types &amp; Verification
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-bold text-stone-900 mb-2">
              Where Guests Can Claim
            </p>
            <div className="space-y-2">
              {[
                { key: "qr" as const, label: "Table QR / Guest Menu" },
                { key: "cashier" as const, label: "Cashier Counter POS" },
              ].map((ch) => (
                <label
                  key={ch.key}
                  className="flex items-center justify-between rounded-xl border border-stone-200/80 px-3 py-2 text-xs cursor-pointer bg-[#fcf8f6]"
                >
                  <span className="font-semibold text-stone-800">{ch.label}</span>
                  <input
                    type="checkbox"
                    checked={state.claimChannels[ch.key]}
                    onChange={(e) =>
                      updateState({
                        claimChannels: {
                          ...state.claimChannels,
                          [ch.key]: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0c0a09]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-stone-900 mb-2">
              Valid Order Types
            </p>
            <div className="space-y-2">
              {[
                { key: "dine_in" as const, label: "Dine-in Service" },
                { key: "takeaway" as const, label: "Takeaway / Pick-up" },
                { key: "delivery" as const, label: "Direct Delivery" },
              ].map((ot) => (
                <label
                  key={ot.key}
                  className="flex items-center justify-between rounded-xl border border-stone-200/80 px-3 py-2 text-xs cursor-pointer bg-[#fcf8f6]"
                >
                  <span className="font-semibold text-stone-800">{ot.label}</span>
                  <input
                    type="checkbox"
                    checked={state.orderTypes[ot.key]}
                    onChange={(e) =>
                      updateState({
                        orderTypes: {
                          ...state.orderTypes,
                          [ot.key]: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0c0a09]"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
          <div>
            <label
              htmlFor="claim-validity-window"
              className="block text-xs font-bold text-stone-900 mb-1.5"
            >
              Voucher Claim Validity Window
            </label>
            <select
              id="claim-validity-window"
              value={String(state.claimValidityDays)}
              onChange={(e) =>
                updateState({
                  claimValidityDays:
                    e.target.value === "same_day"
                      ? "same_day"
                      : Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm font-medium focus:bg-white focus:border-[#0c0a09] outline-none"
            >
              <option value="same_day">Same Day</option>
              <option value="3">3 Days from claim</option>
              <option value="7">7 Days from claim</option>
              <option value="15">15 Days from claim</option>
              <option value="30">30 Days from claim</option>
            </select>
          </div>

          <div>
            <p className="text-xs font-bold text-stone-900 mb-1.5">
              Staff Verification Modes
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { key: "qr_scan" as const, label: "QR Scan" },
                { key: "manual_code" as const, label: "6-Digit Code" },
                { key: "mobile_otp" as const, label: "Mobile Lookup" },
              ].map((vm) => {
                const active = state.verificationModes[vm.key];
                return (
                  <button
                    key={vm.key}
                    type="button"
                    onClick={() =>
                      updateState({
                        verificationModes: {
                          ...state.verificationModes,
                          [vm.key]: !active,
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      active
                        ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                        : "bg-white text-stone-600 border-stone-200"
                    }`}
                  >
                    {vm.label}
                  </button>
                );
              })}
            </div>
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

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs space-y-2">
        <h3 className="font-bold uppercase tracking-wider text-stone-500 mb-2">
          Configured Caps
        </h3>
        <div className="flex items-center justify-between py-1 border-b border-stone-100">
          <span className="text-stone-500">Global Stock</span>
          <span className="font-bold text-stone-900">
            {state.unlimitedClaims
              ? "Unlimited"
              : `${state.maxTotalClaims || 1} claims (${state.resetCadence})`}
          </span>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-stone-500">Per-Order Cap</span>
          <span className="font-semibold text-stone-900">
            {state.perOrderLimit === "unlimited"
              ? "Unlimited"
              : `${state.perOrderLimit} per bill`}
          </span>
        </div>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={4}
      heading="Limits, Stock Caps & Checkout Rules"
      subheading="Step 4: Set voucher inventory quotas and per-bill redemption guardrails."
      stepSubtitle="Step 4: Limits & Rules"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Limiting redemptions to 1 reward per bill maintains clean POS tax accounting and predictable daily food inventory."
      backHref={getStepUrl(3)}
      backLabel="Back to Step 3"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 5: Validity"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
