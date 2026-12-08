"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  LoyaltyBurnWizardFrame,
  computeCoveredMenuValue,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

const VALIDITY_PRESETS: Array<{ val: "same_day" | 3 | 7 | 15 | 30; label: string }> = [
  { val: "same_day", label: "Same Day" },
  { val: 3, label: "3 Days" },
  { val: 7, label: "7 Days" },
  { val: 15, label: "15 Days" },
  { val: 30, label: "30 Days" },
];

export function LoyaltyBurnStep5View() {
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

  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );

  const coveredValue = useMemo(
    () => computeCoveredMenuValue(state, catalogItems, selectedItems),
    [state, catalogItems, selectedItems],
  );

  const isPresetValidity = VALIDITY_PRESETS.some(
    (p) => p.val === state.claimValidityDays,
  );
  const [customValidityOpen, setCustomValidityOpen] = useState(
    () => !isPresetValidity,
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const resolvedHeroImage =
    state.visualAssetSource === "custom_banner" && state.customAssetUrl.trim()
      ? state.customAssetUrl.trim()
      : selectedItems.find((i) => i.imageUrl)?.imageUrl || "";

  const validityLabel =
    state.claimValidityDays === "same_day"
      ? "Same Day"
      : `${state.claimValidityDays} ${
          Number(state.claimValidityDays) === 1 ? "Day" : "Days"
        }`;

  const simulatedDates = useMemo(() => {
    const start = new Date();
    const daysToAdd =
      state.claimValidityDays === "same_day"
        ? 0
        : Math.max(1, Number(state.claimValidityDays) || 7);
    const expiry = new Date(start.getTime() + daysToAdd * 86_400_000);
    const fmt = (dt: Date) =>
      dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const fmtFull = (dt: Date) =>
      dt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    return {
      claimDate: fmt(start),
      expiryDate: fmt(expiry),
      expiryFull: fmtFull(expiry),
      daysToAdd,
    };
  }, [state.claimValidityDays]);

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(5);
    setStatusNotice(
      savedId
        ? "Redemption channels & validity rules saved."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 5) return;
    const savedId = await saveDraftToBackend(Math.max(5, targetStep));
    router.push(getStepUrl(targetStep, savedId));
  };

  const handleContinue = async () => {
    setValidationError(null);
    if (!state.claimChannels.qr && !state.claimChannels.cashier) {
      setValidationError(
        "Enable at least one claim touchpoint (Customer QR Menu or Cashier POS).",
      );
      return;
    }
    if (
      !state.orderTypes.dine_in &&
      !state.orderTypes.takeaway &&
      !state.orderTypes.delivery
    ) {
      setValidationError("Select at least one valid order type.");
      return;
    }
    if (
      state.claimValidityDays !== "same_day" &&
      (!Number.isFinite(Number(state.claimValidityDays)) ||
        Number(state.claimValidityDays) < 1)
    ) {
      setValidationError("Custom validity days must be at least 1 day.");
      return;
    }
    if (
      !state.verificationModes.qr_scan &&
      !state.verificationModes.manual_code &&
      !state.verificationModes.mobile_otp
    ) {
      setValidationError("Enable at least one POS verification method.");
      return;
    }

    const savedId = await saveDraftToBackend(6);
    router.push(getStepUrl(6, savedId));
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

      {/* 1. How Customers Claim This Reward */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
              touch_app
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              1. How Customers Claim This Reward
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Specify touchpoints where members can convert accumulated points
            into a digital reward pass.
          </p>
        </div>

        <div className="space-y-3">
          <label
            className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
              state.claimChannels.qr
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white hover:bg-stone-50"
            }`}
          >
            <input
              type="checkbox"
              checked={state.claimChannels.qr}
              onChange={(e) =>
                updateState({
                  claimChannels: {
                    ...state.claimChannels,
                    qr: e.target.checked,
                  },
                })
              }
              className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
            />
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Claim Through Customer QR Menu
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-700">
                  Digital First
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-stone-600 mt-1 leading-relaxed">
                Guests browse the reward catalog on their phone via table QR,
                burn loyalty points, and instantly receive their digital voucher
                pass.
              </p>
            </div>
          </label>

          <label
            className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
              state.claimChannels.cashier
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white hover:bg-stone-50"
            }`}
          >
            <input
              type="checkbox"
              checked={state.claimChannels.cashier}
              onChange={(e) =>
                updateState({
                  claimChannels: {
                    ...state.claimChannels,
                    cashier: e.target.checked,
                  },
                })
              }
              className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
            />
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Claim Through Cashier POS
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-700">
                  Counter Assisted
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-stone-600 mt-1 leading-relaxed">
                Guests state their registered mobile number at the cashier
                terminal; staff burns required points directly on invoice
                creation.
              </p>
            </div>
          </label>
        </div>
      </section>

      {/* 2. Where Can Customers Redeem */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
              storefront
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              2. Where Can Customers Redeem?
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Define valid ordering channels and dining service types for reward
            fulfillment.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
              Service Channels
            </span>
            <label className="flex items-center gap-2.5 text-xs font-medium text-stone-900 cursor-pointer">
              <input
                type="checkbox"
                checked={state.claimChannels.cashier}
                onChange={(e) =>
                  updateState({
                    claimChannels: {
                      ...state.claimChannels,
                      cashier: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-[#0c0a09] cursor-pointer"
              />
              <span>Cashier Counter POS</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs font-medium text-stone-900 cursor-pointer">
              <input
                type="checkbox"
                checked={state.claimChannels.qr}
                onChange={(e) =>
                  updateState({
                    claimChannels: {
                      ...state.claimChannels,
                      qr: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-[#0c0a09] cursor-pointer"
              />
              <span>Table QR Self-Ordering</span>
            </label>
          </div>

          <div className="p-4 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
              Order Types
            </span>
            {[
              { key: "dine_in" as const, label: "Dine-in Service" },
              { key: "takeaway" as const, label: "Takeaway / Pick-up" },
              { key: "delivery" as const, label: "Direct Delivery" },
            ].map((ot) => {
              const checked = state.orderTypes[ot.key];
              return (
                <label
                  key={ot.key}
                  className="flex items-center gap-2.5 text-xs font-medium text-stone-900 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      updateState({
                        orderTypes: {
                          ...state.orderTypes,
                          [ot.key]: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#0c0a09] cursor-pointer"
                  />
                  <span>{ot.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Reward Claim Validity */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
              schedule
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              3. Reward Claim Validity
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Voucher Claim Window &amp; POS Verification: After claiming with
            points, how long should guests have to redeem?
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {VALIDITY_PRESETS.map((opt) => {
            const active =
              !customValidityOpen && state.claimValidityDays === opt.val;
            return (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => {
                  setCustomValidityOpen(false);
                  updateState({ claimValidityDays: opt.val });
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                  active
                    ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-xs"
                    : "bg-[#faf2ee]/60 text-stone-800 border-stone-200 hover:bg-[#faf2ee]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setCustomValidityOpen(true);
              if (state.claimValidityDays === "same_day") {
                updateState({ claimValidityDays: 14 });
              }
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-all flex items-center justify-center gap-1 ${
              customValidityOpen
                ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-xs"
                : "bg-[#faf2ee]/60 text-stone-800 border-stone-200 hover:bg-[#faf2ee]"
            }`}
          >
            <span>Custom</span>
            <span className="material-symbols-outlined text-[14px]">tune</span>
          </button>
        </div>

        {customValidityOpen && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] p-3.5">
            <label
              htmlFor="custom-validity-days"
              className="text-xs font-semibold text-stone-900"
            >
              Custom Validity Duration
            </label>
            <div className="flex items-center gap-2">
              <input
                id="custom-validity-days"
                type="number"
                min={1}
                max={365}
                value={
                  state.claimValidityDays === "same_day"
                    ? 14
                    : state.claimValidityDays
                }
                onChange={(e) =>
                  updateState({
                    claimValidityDays: Math.max(
                      1,
                      Math.min(365, Number(e.target.value) || 1),
                    ),
                  })
                }
                className="w-20 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-right text-sm font-bold tabular-nums focus:border-[#0c0a09] outline-none"
              />
              <span className="text-xs text-stone-600 font-medium">days</span>
            </div>
          </div>
        )}

        {/* Validity Simulation Timeline */}
        <div className="p-4 rounded-xl bg-[#faf2ee]/80 border border-[#e7e5e4] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
              Validity Simulation
            </span>
            <span className="text-[11px] font-semibold text-stone-600">
              {validityLabel} Redemption Window
            </span>
          </div>
          <svg
            className="w-full h-10"
            fill="none"
            viewBox="0 0 540 40"
            xmlns="http://www.w3.org/2000/svg"
          >
            <line
              stroke="#d6d3d1"
              strokeDasharray="4 4"
              strokeWidth="2"
              x1="20"
              x2="520"
              y1="20"
              y2="20"
            />
            <line
              stroke="#0c0a09"
              strokeWidth="3"
              x1="20"
              x2="420"
              y1="20"
              y2="20"
            />
            <circle fill="#0c0a09" cx="20" cy="20" r="6" />
            <text
              fill="#0c0a09"
              fontSize="9"
              fontWeight="600"
              textAnchor="start"
              x="20"
              y="36"
            >
              {simulatedDates.claimDate} (Claimed)
            </text>
            <circle fill="#904d00" cx="290" cy="20" r="4" />
            <text
              fill="#904d00"
              fontSize="8"
              fontWeight="600"
              textAnchor="middle"
              x="290"
              y="11"
            >
              Expiry Reminder
            </text>
            <circle fill="#059669" cx="420" cy="20" r="6" />
            <text
              fill="#0c0a09"
              fontSize="9"
              fontWeight="600"
              textAnchor="middle"
              x="420"
              y="36"
            >
              {simulatedDates.expiryDate} (Voucher Closes)
            </text>
          </svg>
          <p className="text-[11px] text-stone-600">
            <strong>Example:</strong> Guest claims reward on{" "}
            {simulatedDates.claimDate} → {validityLabel.toLowerCase()} validity
            window → Last redemption date: {simulatedDates.expiryFull} 23:59.
          </p>
        </div>

        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#faf2ee] border border-[#e7e5e4]">
          <span className="material-symbols-outlined text-amber-800 text-[18px] shrink-0 mt-0.5">
            policy
          </span>
          <p className="text-xs text-stone-700 leading-relaxed">
            <strong>Policy Guardrail:</strong> Ending or pausing this campaign
            will <em>not</em> invalidate passes that have already been claimed
            within their active {validityLabel.toLowerCase()} window.
          </p>
        </div>
      </section>

      {/* 4. Redemption Verification */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
              qr_code_scanner
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              4. Redemption Verification
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Select authentication methods permitted for Captains and Cashiers on
            the floor.
          </p>
        </div>

        <div className="space-y-2.5">
          {[
            {
              key: "manual_code" as const,
              title: "Enter Reward Code Manually",
              desc: "Quick fallback: Manual entry of guest's 6-digit alphanumeric reward reference (e.g., RW8421).",
            },
            {
              key: "mobile_otp" as const,
              title: "Verify Customer Account via Mobile Number",
              desc: "Lookup customer ledger directly on POS workstation with mobile & one-time verification.",
            },
          ].map((vm) => {
            const active = state.verificationModes[vm.key];
            return (
              <label
                key={vm.key}
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  active
                    ? "border-[#0c0a09] bg-[#faf2ee]"
                    : "border-stone-200 bg-white hover:bg-stone-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    updateState({
                      verificationModes: {
                        ...state.verificationModes,
                        [vm.key]: !active,
                      },
                    })
                  }
                  className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <span className="block text-xs sm:text-sm font-bold text-[#0c0a09]">
                    {vm.title}
                  </span>
                  <p className="text-[11px] text-stone-600 mt-0.5">{vm.desc}</p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* 5. Operational Redemption Rules & Tax Guardrails */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
              rule
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              5. Operational Redemption Rules
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Standard PREST enforcement policies and excise tax guardrails
            applied to this voucher.
          </p>
        </div>

        <div className="space-y-2 rounded-xl bg-[#faf2ee]/80 border border-[#e7e5e4] p-4 text-xs text-stone-800">
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-emerald-700 text-[16px] shrink-0 mt-0.5">
              check_circle
            </span>
            <span>
              Claimed reward can only be redeemed <strong>once</strong> within
              its {validityLabel.toLowerCase()} validity period.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-emerald-700 text-[16px] shrink-0 mt-0.5">
              check_circle
            </span>
            <span>
              Staff verify the digital pass before kitchen ticket release or
              applying the folio deduction.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-emerald-700 text-[16px] shrink-0 mt-0.5">
              check_circle
            </span>
            <span>
              {state.rewardCategory === "item_redemption" ? (
                <>
                  Eligible dish ({selectedItems.map((i) => i.name).join(", ") || state.title}) injects into the POS invoice at{" "}
                  <strong>{currencySymbol}0.00</strong> covered up to{" "}
                  {currencySymbol}
                  {coveredValue.amount.toLocaleString()}.
                </>
              ) : (
                <>
                  Minimum spend{" "}
                  <strong>
                    {Number(state.minSpendAmount) > 0
                      ? `${currencySymbol}${Number(state.minSpendAmount).toLocaleString()}`
                      : `${currencySymbol}0`}
                  </strong>{" "}
                  checked automatically before applying bill deduction.
                </>
              )}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-emerald-700 text-[16px] shrink-0 mt-0.5">
              check_circle
            </span>
            <span>
              Real-time ledger locks the voucher across all branch terminals
              immediately upon redemption.
            </span>
          </div>
        </div>
      </section>
    </>
  );

  const rightColumn = (
    <>
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-stone-500 text-[18px]">
            smartphone
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Live Customer Mobile Preview
          </span>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          Real-time Sync
        </span>
      </div>

      {/* Smartphone Voucher Mock */}
      <div className="w-full max-w-[360px] mx-auto bg-white p-3.5 rounded-[2rem] shadow-md border-4 border-[#e7e5e4]">
        <div className="flex justify-between items-center px-3 py-1 mb-2 text-stone-400 text-[10px] font-bold">
          <span>9:41</span>
          <div className="w-14 h-2.5 bg-[#0c0a09] rounded-full" />
          <span>5G</span>
        </div>

        <div className="flex items-center justify-between px-2 mb-2.5 text-[#0c0a09]">
          <div className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span className="text-[10px] font-bold tracking-wider uppercase">
              PREST REWARDS
            </span>
          </div>
          <span className="material-symbols-outlined text-[16px]">share</span>
        </div>

        <div className="rounded-xl overflow-hidden border border-stone-200 bg-white shadow-xs">
          <div className="relative h-32 w-full bg-[#0c0a09] overflow-hidden">
            {resolvedHeroImage ? (
              <img
                src={resolvedHeroImage}
                alt={state.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0c0a09] to-stone-800 text-stone-400">
                <span className="material-symbols-outlined text-[36px]">
                  redeem
                </span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-2.5">
              <span className="bg-amber-700 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                Claimed Pass
              </span>
            </div>
          </div>

          <div className="p-4 text-center space-y-3">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0c0a09] uppercase tracking-tight">
                {state.title || "Reward Voucher"}
              </h3>
              <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                {(state.pointsCost || 0).toLocaleString()} Royal Points Burned ·
                Worth {currencySymbol}
                {coveredValue.amount.toLocaleString()}
              </p>
            </div>

            {/* Mobile OTP Verification Pass */}
            <div className="bg-white border border-[#e7e5e4] rounded-xl p-4 flex flex-col items-center justify-center shadow-2xs gap-2">
              <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <span className="material-symbols-outlined text-[24px]">
                  verified_user
                </span>
              </div>
              <p className="text-xs font-bold text-[#0c0a09]">
                Mobile Number OTP Verified
              </p>
              <p className="text-[11px] text-stone-500 text-center">
                Redeem directly at Cashier POS or Online Cart using your
                registered mobile number.
              </p>
            </div>

            <div className="space-y-1 text-left bg-[#faf2ee]/70 p-2.5 rounded-lg text-[11px]">
              <div className="flex justify-between">
                <span className="text-stone-500">Valid Window:</span>
                <span className="font-semibold text-[#0c0a09]">
                  {validityLabel} (Expires {simulatedDates.expiryFull})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Applicable Store:</span>
                <span className="font-semibold text-[#0c0a09]">
                  {activeOrg?.name || "PREST Flagship"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Status:</span>
                <span className="font-semibold text-emerald-700 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Ready to Redeem
                </span>
              </div>
            </div>

            <div className="w-full bg-[#0c0a09] text-white py-2 rounded-lg text-xs font-semibold">
              Apply at Checkout
            </div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Verified with your mobile number &amp; 4-digit OTP
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-4 text-xs">
        <h3 className="font-bold text-[#0c0a09] mb-1 flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-amber-800">
            info
          </span>
          Staff Instruction
        </h3>
        <p className="text-stone-600 leading-relaxed">
          POS &amp; Captain terminals show instant verification confirmation
          when scanned, applying this reward automatically to the active ticket.
        </p>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={5}
      heading="How Can Customers Use This Reward?"
      subheading="Decide where customers can claim and redeem this loyalty reward privilege."
      stepSubtitle="Step 5: Redemption & Validity"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Allowing both Cashier POS and Table QR claiming lets guests redeem rewards seamlessly whether seated or paying at the counter."
      backHref={getStepUrl(4)}
      backLabel="Back to Step 4: Limits"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Review & Publish"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
