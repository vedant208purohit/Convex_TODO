"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  BurnAudienceSegment,
  BurnAvailableDaysScope,
  BurnResetCadence,
  clearLoyaltyBurnWizardDraftStorage,
  parseScheduleTimestamp,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";
import { TimePickerInput } from "./TimePickerInput";

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAY_LIST = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const WEEKEND_LIST = ["Sat", "Sun"];

const AUDIENCE_OPTIONS: Array<{
  id: BurnAudienceSegment;
  title: string;
  desc: string;
  footerLabel: string;
  icon: string;
  comingSoon?: boolean;
}> = [
  {
    id: "all",
    title: "All Customers",
    desc: "Every registered loyalty diner in your central registry can claim this reward.",
    footerLabel: "ALL REGISTERED",
    icon: "groups",
  },
  {
    id: "first_time",
    title: "New Customers Only",
    desc: "Restricted to the guest's first qualifying order at any venue branch.",
    footerLabel: "WELCOME INCENTIVE",
    icon: "fiber_new",
  },
  {
    id: "returning",
    title: "Returning Guests",
    desc: "Guests who have completed at least one prior order.",
    footerLabel: "RETENTION SEGMENT",
    icon: "autorenew",
  },
  {
    id: "vip_tiers",
    title: "VIP Tier Members",
    desc: "Exclusive privilege reserved strictly for Gold and Platinum tier patrons.",
    footerLabel: "TIER LEVEL 3 & 4",
    icon: "workspace_premium",
    comingSoon: true,
  },
];

const TIER_CHOICES = ["Bronze", "Silver", "Gold", "Platinum", "VIP"];

const CADENCE_OPTIONS: Array<{ id: BurnResetCadence; label: string }> = [
  { id: "never", label: "Lifetime total" },
  { id: "daily", label: "Per day" },
  { id: "weekly", label: "Per week" },
  { id: "monthly", label: "Per month" },
];

function inferAvailableDaysScope(days: string[]): BurnAvailableDaysScope {
  if (days.length === 7 && WEEK_DAYS.every((d) => days.includes(d))) {
    return "all";
  }
  if (
    days.length === WEEKDAY_LIST.length &&
    WEEKDAY_LIST.every((d) => days.includes(d))
  ) {
    return "weekdays";
  }
  if (
    days.length === WEEKEND_LIST.length &&
    WEEKEND_LIST.every((d) => days.includes(d))
  ) {
    return "weekends";
  }
  return "custom";
}

function formatShortDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "—";
  const [y, m, d] = dateStr.split("-").map((v) => parseInt(v, 10));
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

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

  const storeCustomersRaw = useQuery(
    (api.loyalty as any).listStoreCustomers,
    activeOrg?._id ? { explicitOrgId: activeOrg._id } : "skip",
  );
  const storeCustomers: Array<{
    phoneKey: string;
    phone: string;
    name: string;
    pointsBalance: number;
  }> = Array.isArray(storeCustomersRaw) ? storeCustomersRaw : [];

  const [customerSearch, setCustomerSearch] = useState("");
  const [preferCustomQuota, setPreferCustomQuota] = useState(
    () =>
      state.perCustomerLimit !== "unlimited" &&
      !(state.perCustomerLimit === 1 && state.resetCadence === "never"),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return storeCustomers;
    return storeCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.phoneKey.toLowerCase().includes(q),
    );
  }, [storeCustomers, customerSearch]);

  const claimLimitMode: "unlimited" | "once" | "custom" =
    state.perCustomerLimit === "unlimited"
      ? "unlimited"
      : !preferCustomQuota &&
          state.perCustomerLimit === 1 &&
          state.resetCadence === "never"
        ? "once"
        : "custom";

  const totalPool = state.unlimitedClaims
    ? null
    : Math.max(1, Number(state.maxTotalClaims) || 1);
  const claimedYet = Math.max(0, Number(state.totalClaimsUsed) || 0);
  const remainingPool =
    totalPool !== null ? Math.max(0, totalPool - claimedYet) : null;
  const poolUsagePct =
    totalPool && totalPool > 0
      ? Math.min(100, Math.round((claimedYet / totalPool) * 100))
      : 0;

  const toggleTier = (tier: string) => {
    const exists = state.allowedTiers.includes(tier);
    updateState({
      allowedTiers: exists
        ? state.allowedTiers.filter((t) => t !== tier)
        : [...state.allowedTiers, tier],
    });
  };

  const toggleCustomerPhone = (phoneKey: string) => {
    const exists = state.selectedCustomerPhones.includes(phoneKey);
    updateState({
      selectedCustomerPhones: exists
        ? state.selectedCustomerPhones.filter((p) => p !== phoneKey)
        : [...state.selectedCustomerPhones, phoneKey],
    });
  };

  const toggleDay = (day: string) => {
    const exists = state.availableDays.includes(day);
    const nextDays = exists
      ? state.availableDays.filter((d) => d !== day)
      : WEEK_DAYS.filter((d) => state.availableDays.includes(d) || d === day);
    updateState({
      availableDays: nextDays,
      availableDaysScope: inferAvailableDaysScope(nextDays),
    });
  };

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(4);
    setStatusNotice(
      savedId
        ? "Availability & limits saved to draft."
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
    if (state.audienceSegment === "vip_tiers" && state.allowedTiers.length === 0) {
      setValidationError("Select at least one VIP Loyalty Tier.");
      return;
    }
    if (
      state.audienceSegment === "selected_custom" &&
      state.selectedCustomerPhones.length === 0
    ) {
      setValidationError("Select at least one guest for private eligibility.");
      return;
    }
    if (!state.unlimitedClaims) {
      const cap = Number(state.maxTotalClaims);
      if (!Number.isFinite(cap) || cap < 1) {
        setValidationError("Total Reward Quantity cap must be at least 1.");
        return;
      }
    }
    if (state.perCustomerLimit !== "unlimited") {
      const perCust = Number(state.perCustomerLimit);
      if (!Number.isFinite(perCust) || perCust < 1) {
        setValidationError("Allowed claims per diner must be at least 1.");
        return;
      }
    }
    if (state.availableDays.length === 0) {
      setValidationError("Select at least one valid service day.");
      return;
    }
    if (state.hasEndDate) {
      const endTs = parseScheduleTimestamp(state.endDate, state.endTime, true);
      if (!endTs) {
        setValidationError("Please enter a valid Campaign End Date.");
        return;
      }
      if (state.scheduleMode === "scheduled") {
        const startTs = parseScheduleTimestamp(
          state.startDate,
          state.startTime,
          false,
        );
        if (!startTs || endTs <= startTs) {
          setValidationError("End Date & Time must be after Start Date & Time.");
          return;
        }
      }
    } else if (state.scheduleMode === "scheduled") {
      if (!parseScheduleTimestamp(state.startDate, state.startTime, false)) {
        setValidationError("Please enter a valid Campaign Start Date.");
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

      {/* 01 Customer Eligibility */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[11px] font-bold text-[#0c0a09]">
              01
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Customer Eligibility
            </h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Audience Criteria
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {AUDIENCE_OPTIONS.map((opt) => {
            const active = state.audienceSegment === opt.id && !opt.comingSoon;
            const reachFooter =
              opt.id === "all" && storeCustomers.length > 0
                ? `REACH: ${storeCustomers.length.toLocaleString()} DINERS`
                : opt.footerLabel;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={opt.comingSoon}
                onClick={() => {
                  if (!opt.comingSoon) {
                    updateState({ audienceSegment: opt.id });
                  }
                }}
                className={`text-left rounded-xl p-3.5 border-2 transition-all flex flex-col justify-between ${
                  opt.comingSoon
                    ? "border-[#e7e5e4] bg-stone-50/80 text-stone-500 cursor-not-allowed opacity-80"
                    : active
                      ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs cursor-pointer"
                      : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900 cursor-pointer"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold">{opt.title}</span>
                    {opt.comingSoon ? (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                        Coming Soon
                      </span>
                    ) : (
                      <span
                        className={`material-symbols-outlined text-[16px] ${
                          active ? "text-emerald-300" : "text-stone-500"
                        }`}
                      >
                        {active ? "check_circle" : opt.icon}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      active ? "text-stone-300" : "text-stone-600"
                    }`}
                  >
                    {opt.desc}
                  </p>
                </div>
                <div
                  className={`mt-3 pt-2 border-t flex items-center justify-between text-[10px] font-bold uppercase tracking-wider ${
                    active
                      ? "border-stone-800 text-stone-300"
                      : "border-stone-200/70 text-stone-500"
                  }`}
                >
                  <span>{reachFooter}</span>
                  <span className="material-symbols-outlined text-[14px]">
                    {opt.icon}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {state.audienceSegment === "vip_tiers" && (
          <div className="mt-4 pt-4 border-t border-stone-100">
            <p className="text-xs font-bold text-stone-900 mb-2">
              Select Eligible VIP Tiers
            </p>
            <div className="flex flex-wrap gap-2">
              {TIER_CHOICES.map((tier) => {
                const active = state.allowedTiers.includes(tier);
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => toggleTier(tier)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      active
                        ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                        : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    {tier}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {state.audienceSegment === "selected_custom" && (
          <div className="mt-4 pt-4 border-t border-stone-100 space-y-3">
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search guest by name or phone..."
              className="w-full px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
            />
            {filteredCustomers.length === 0 ? (
              <p className="text-xs text-stone-500 py-2">
                No store loyalty guests matched your filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {filteredCustomers.map((c) => {
                  const selected = state.selectedCustomerPhones.includes(c.phoneKey);
                  return (
                    <button
                      key={c.phoneKey}
                      type="button"
                      onClick={() => toggleCustomerPhone(c.phoneKey)}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 border text-left cursor-pointer ${
                        selected
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-stone-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {c.phone} · {c.pointsBalance.toLocaleString()} pts
                        </p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          selected
                            ? "bg-[#0c0a09] border-[#0c0a09] text-white"
                            : "border-stone-300"
                        }`}
                      >
                        {selected && (
                          <span className="material-symbols-outlined text-[12px]">
                            check
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 02 Total Reward Quantity */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[11px] font-bold text-[#0c0a09]">
              02
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Total Reward Quantity
            </h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Cap &amp; Supply
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updateState({ unlimitedClaims: true })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex items-center justify-between ${
              state.unlimitedClaims
                ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs"
                : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900"
            }`}
          >
            <div>
              <p className="text-xs font-bold">Unlimited Rewards</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  state.unlimitedClaims ? "text-stone-300" : "text-stone-600"
                }`}
              >
                No aggregate inventory cap
              </p>
            </div>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                state.unlimitedClaims
                  ? "bg-stone-800 text-emerald-300"
                  : "bg-white text-stone-500 border border-stone-200"
              }`}
            >
              No Cap
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateState({ unlimitedClaims: false })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex items-center justify-between ${
              !state.unlimitedClaims
                ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs"
                : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900"
            }`}
          >
            <div>
              <p className="text-xs font-bold">Limited Rewards</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  !state.unlimitedClaims ? "text-stone-300" : "text-stone-600"
                }`}
              >
                Auto-pause once stock hits zero
              </p>
            </div>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                !state.unlimitedClaims
                  ? "bg-stone-800 text-emerald-300"
                  : "bg-white text-stone-500 border border-stone-200"
              }`}
            >
              Hard Ceiling
            </span>
          </button>
        </div>

        {!state.unlimitedClaims && (
          <div className="rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Capacity Value
                </p>
                <label
                  htmlFor="max-total-claims"
                  className="text-xs font-semibold text-stone-900"
                >
                  Maximum aggregate claims allowable
                </label>
              </div>
              <div className="flex items-center gap-2">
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
                  className="w-28 bg-white border border-stone-200 text-right font-bold text-base tabular-nums py-1.5 px-3 rounded-lg text-[#0c0a09] focus:border-[#0c0a09] outline-none"
                />
                <span className="text-xs font-medium text-stone-600">
                  vouchers
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="h-2 w-full bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0c0a09] transition-all"
                  style={{ width: `${poolUsagePct}%` }}
                />
              </div>
              <div className="grid grid-cols-3 text-xs pt-1">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Total Pool
                  </span>
                  <span className="font-bold text-base tabular-nums text-[#0c0a09]">
                    {totalPool?.toLocaleString()}
                  </span>
                </div>
                <div className="text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Claimed Yet
                  </span>
                  <span className="font-bold text-base tabular-nums text-stone-500">
                    {claimedYet.toLocaleString()}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Remaining Available
                  </span>
                  <span className="font-bold text-base tabular-nums text-emerald-700">
                    {remainingPool?.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-white border border-stone-200/80 p-3 text-xs text-stone-600">
              <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0 mt-0.5">
                info
              </span>
              <span>
                When quantity reaches zero, new claims will automatically pause
                on the Guest App and Captain Terminals.
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 03 Customer Claim Limit */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[11px] font-bold text-[#0c0a09]">
              03
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Customer Claim Limit
            </h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Per-Diner Restriction
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setPreferCustomQuota(false);
              updateState({ perCustomerLimit: "unlimited" });
            }}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
              claimLimitMode === "unlimited"
                ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs"
                : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold">Unlimited Claims</span>
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    claimLimitMode === "unlimited"
                      ? "text-emerald-300"
                      : "text-stone-400"
                  }`}
                >
                  {claimLimitMode === "unlimited"
                    ? "check_circle"
                    : "all_inclusive"}
                </span>
              </div>
              <p
                className={`text-[11px] ${
                  claimLimitMode === "unlimited"
                    ? "text-stone-300"
                    : "text-stone-600"
                }`}
              >
                No per-guest restriction while points allow
              </p>
            </div>
            <span
              className={`mt-3 pt-2 border-t text-[10px] font-bold uppercase tracking-wider ${
                claimLimitMode === "unlimited"
                  ? "border-stone-800 text-stone-300"
                  : "border-stone-200/70 text-stone-500"
              }`}
            >
              Unlimited Per Diner
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPreferCustomQuota(false);
              updateState({ perCustomerLimit: 1, resetCadence: "never" });
            }}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
              claimLimitMode === "once"
                ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs"
                : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold">Once Only</span>
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    claimLimitMode === "once"
                      ? "text-emerald-300"
                      : "text-stone-400"
                  }`}
                >
                  {claimLimitMode === "once" ? "check_circle" : "person_off"}
                </span>
              </div>
              <p
                className={`text-[11px] ${
                  claimLimitMode === "once"
                    ? "text-stone-300"
                    : "text-stone-600"
                }`}
              >
                Single lifetime claim per customer
              </p>
            </div>
            <span
              className={`mt-3 pt-2 border-t text-[10px] font-bold uppercase tracking-wider ${
                claimLimitMode === "once"
                  ? "border-stone-800 text-stone-300"
                  : "border-stone-200/70 text-stone-500"
              }`}
            >
              Lifetime Restriction
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPreferCustomQuota(true);
              if (state.perCustomerLimit === "unlimited") {
                updateState({ perCustomerLimit: 2 });
              }
            }}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
              claimLimitMode === "custom"
                ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-xs"
                : "border-[#e7e5e4] bg-[#faf2ee]/40 hover:bg-[#faf2ee] text-stone-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold">Custom Limit</span>
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    claimLimitMode === "custom"
                      ? "text-emerald-300"
                      : "text-stone-400"
                  }`}
                >
                  {claimLimitMode === "custom" ? "check_circle" : "tune"}
                </span>
              </div>
              <p
                className={`text-[11px] ${
                  claimLimitMode === "custom"
                    ? "text-stone-300"
                    : "text-stone-600"
                }`}
              >
                Define exact quota &amp; claiming cycle
              </p>
            </div>
            <span
              className={`mt-3 pt-2 border-t text-[10px] font-bold uppercase tracking-wider ${
                claimLimitMode === "custom"
                  ? "border-stone-800 text-stone-300"
                  : "border-stone-200/70 text-stone-500"
              }`}
            >
              Configurable Limits
            </span>
          </button>
        </div>

        {claimLimitMode === "custom" && (
          <div className="rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200/70">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Allowed Claims Per Diner
                </p>
                <label
                  htmlFor="per-customer-limit-input"
                  className="text-xs font-semibold text-stone-900"
                >
                  Enter claim limit per customer
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="per-customer-limit-input"
                  type="number"
                  min={1}
                  value={
                    typeof state.perCustomerLimit === "number"
                      ? state.perCustomerLimit
                      : 1
                  }
                  onChange={(e) => {
                    const parsed = Math.max(1, Number(e.target.value) || 1);
                    setPreferCustomQuota(true);
                    updateState({ perCustomerLimit: parsed });
                  }}
                  className="w-24 bg-white border border-stone-200 text-right font-bold text-base tabular-nums py-1.5 px-3 rounded-lg text-[#0c0a09] focus:border-[#0c0a09] outline-none"
                />
                <span className="text-xs font-medium text-stone-600">
                  claims / diner
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Cadence &amp; Frequency Reset
                </span>
                <span className="text-[11px] text-stone-500">
                  Quota refresh cycle
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CADENCE_OPTIONS.map((cadence) => {
                  const active = state.resetCadence === cadence.id;
                  return (
                    <button
                      key={cadence.id}
                      type="button"
                      onClick={() => updateState({ resetCadence: cadence.id })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border cursor-pointer transition-all ${
                        active
                          ? "bg-white border-[#0c0a09] text-[#0c0a09] shadow-2xs"
                          : "bg-white/60 border-stone-200 text-stone-600 hover:bg-white"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          active ? "bg-emerald-600" : "bg-stone-300"
                        }`}
                      />
                      {cadence.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      </section>

      {/* 04 Campaign Period */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[11px] font-bold text-[#0c0a09]">
              04
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Campaign Period
            </h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Time Horizon · {state.timezone}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updateState({ scheduleMode: "immediate" })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex items-center justify-between ${
              state.scheduleMode === "immediate"
                ? "border-[#0c0a09] bg-[#0c0a09] text-white"
                : "border-stone-200 bg-[#faf2ee]/40 text-stone-900"
            }`}
          >
            <div>
              <p className="text-xs font-bold">Start immediately</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  state.scheduleMode === "immediate"
                    ? "text-stone-300"
                    : "text-stone-600"
                }`}
              >
                Available right after publishing
              </p>
            </div>
            <span
              className={`material-symbols-outlined text-[18px] ${
                state.scheduleMode === "immediate"
                  ? "text-emerald-300"
                  : "text-stone-300"
              }`}
            >
              {state.scheduleMode === "immediate"
                ? "radio_button_checked"
                : "radio_button_unchecked"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateState({ scheduleMode: "scheduled" })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex items-center justify-between ${
              state.scheduleMode === "scheduled"
                ? "border-[#0c0a09] bg-[#0c0a09] text-white"
                : "border-stone-200 bg-[#faf2ee]/40 text-stone-900"
            }`}
          >
            <div>
              <p className="text-xs font-bold">Schedule for Later</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  state.scheduleMode === "scheduled"
                    ? "text-stone-300"
                    : "text-stone-600"
                }`}
              >
                Set future campaign launch date &amp; time
              </p>
            </div>
            <span
              className={`material-symbols-outlined text-[18px] ${
                state.scheduleMode === "scheduled"
                  ? "text-emerald-300"
                  : "text-stone-300"
              }`}
            >
              {state.scheduleMode === "scheduled"
                ? "radio_button_checked"
                : "radio_button_unchecked"}
            </span>
          </button>
        </div>

        <div className="rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1.5">
                Campaign Start
              </span>
              {state.scheduleMode === "scheduled" ? (
                <div className="flex gap-2">
                  <input
                    id="burn-start-date"
                    type="date"
                    value={state.startDate}
                    onChange={(e) => updateState({ startDate: e.target.value })}
                    className="flex-1 bg-white border border-stone-200 text-[#0c0a09] text-xs sm:text-sm font-medium px-3 py-2 rounded-lg focus:border-[#0c0a09] outline-none"
                  />
                  <div className="w-32">
                    <TimePickerInput
                      id="burn-start-time"
                      value={state.startTime}
                      onChange={(val) => updateState({ startTime: val })}
                    />
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-lg bg-white border border-stone-200 text-xs font-semibold text-stone-700">
                  Starts immediately upon launch
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Campaign Conclusion
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.hasEndDate}
                    onChange={(e) =>
                      updateState({ hasEndDate: e.target.checked })
                    }
                    className="accent-[#0c0a09]"
                  />
                  Set End Date
                </label>
              </div>
              {state.hasEndDate ? (
                <div className="flex gap-2">
                  <input
                    id="burn-end-date"
                    type="date"
                    value={state.endDate}
                    min={
                      state.scheduleMode === "scheduled"
                        ? state.startDate
                        : undefined
                    }
                    onChange={(e) => updateState({ endDate: e.target.value })}
                    className="flex-1 bg-white border border-stone-200 text-[#0c0a09] text-xs sm:text-sm font-medium px-3 py-2 rounded-lg focus:border-[#0c0a09] outline-none"
                  />
                  <div className="w-32">
                    <TimePickerInput
                      id="burn-end-time"
                      value={state.endTime}
                      onChange={(val) => updateState({ endTime: val })}
                    />
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-lg bg-white border border-stone-200 text-xs font-semibold text-stone-500">
                  No expiration date (ongoing)
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-stone-600 pt-1">
            <span className="material-symbols-outlined text-[16px] text-[#0c0a09]">
              schedule
            </span>
            <span>
              After the end date, unredeemed claimed vouchers remain valid until
              their individual expiration deadline.
            </span>
          </div>
        </div>
      </section>

      {/* 05 Available Days & Dining Windows */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[11px] font-bold text-[#0c0a09]">
              05
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0c0a09]">
              Available Days &amp; Dining Windows
            </h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Service Recurrence
          </span>
        </div>

        {/* Valid Days 7-button Matrix */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Valid Days
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              {[
                {
                  id: "all" as const,
                  label: "All Days",
                  days: [...WEEK_DAYS],
                },
                {
                  id: "weekdays" as const,
                  label: "Weekdays Only",
                  days: WEEKDAY_LIST,
                },
                {
                  id: "weekends" as const,
                  label: "Weekends Only",
                  days: WEEKEND_LIST,
                },
              ].map((preset, idx) => (
                <React.Fragment key={preset.id}>
                  {idx > 0 && <span className="text-stone-300">|</span>}
                  <button
                    type="button"
                    onClick={() =>
                      updateState({
                        availableDaysScope: preset.id,
                        availableDays: preset.days,
                      })
                    }
                    className={`uppercase tracking-wider font-bold cursor-pointer ${
                      state.availableDaysScope === preset.id
                        ? "text-[#0c0a09] underline underline-offset-4"
                        : "text-stone-500 hover:text-stone-900"
                    }`}
                  >
                    {preset.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((day) => {
              const active = state.availableDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  aria-pressed={active}
                  className={`py-2.5 rounded-lg flex flex-col items-center justify-center transition-all cursor-pointer border ${
                    active
                      ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                      : "bg-[#faf2ee]/60 text-stone-500 border-stone-200 hover:bg-[#faf2ee]"
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider">
                    {day}
                  </span>
                  <span
                    className={`material-symbols-outlined text-[14px] mt-0.5 ${
                      active ? "text-emerald-300 opacity-100" : "opacity-0"
                    }`}
                  >
                    check
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Shift Period */}
        <div className="space-y-3 pt-3 border-t border-stone-100">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
            Shift Period
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => updateState({ shiftMode: "all_day" })}
              className={`text-left rounded-xl p-3.5 border-2 flex items-center justify-between cursor-pointer transition-all ${
                state.shiftMode === "all_day"
                  ? "border-[#0c0a09] bg-[#0c0a09] text-white"
                  : "border-stone-200 bg-[#faf2ee]/40 text-stone-900"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px]">
                  all_inclusive
                </span>
                <span className="text-xs font-bold">
                  All Day (Full Service)
                </span>
              </div>
              <span
                className={`material-symbols-outlined text-[18px] ${
                  state.shiftMode === "all_day"
                    ? "text-emerald-300"
                    : "text-stone-300"
                }`}
              >
                {state.shiftMode === "all_day"
                  ? "check_circle"
                  : "radio_button_unchecked"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updateState({ shiftMode: "time_window" })}
              className={`text-left rounded-xl p-3.5 border-2 flex items-center justify-between cursor-pointer transition-all ${
                state.shiftMode === "time_window"
                  ? "border-[#0c0a09] bg-[#0c0a09] text-white"
                  : "border-stone-200 bg-[#faf2ee]/40 text-stone-900"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-amber-400">
                  wine_bar
                </span>
                <div>
                  <span className="block text-xs font-bold">
                    Selected Time Window
                  </span>
                  <span
                    className={`block text-[10px] font-bold uppercase tracking-wider ${
                      state.shiftMode === "time_window"
                        ? "text-stone-300"
                        : "text-stone-500"
                    }`}
                  >
                    {state.shiftStartTime} – {state.shiftEndTime}
                  </span>
                </div>
              </div>
              <span
                className={`material-symbols-outlined text-[18px] ${
                  state.shiftMode === "time_window"
                    ? "text-emerald-300"
                    : "text-stone-300"
                }`}
              >
                {state.shiftMode === "time_window"
                  ? "check_circle"
                  : "radio_button_unchecked"}
              </span>
            </button>
          </div>

          {state.shiftMode === "time_window" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] p-4">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                  Window Start Time
                </span>
                <TimePickerInput
                  id="shift-start-time"
                  value={state.shiftStartTime}
                  onChange={(val) => updateState({ shiftStartTime: val })}
                />
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                  Window End Time
                </span>
                <TimePickerInput
                  id="shift-end-time"
                  value={state.shiftEndTime}
                  onChange={(val) => updateState({ shiftEndTime: val })}
                />
              </div>
            </div>
          )}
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
        currentStep={4}
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs space-y-3">
        <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
          <span className="font-bold uppercase tracking-wider text-stone-700">
            Availability Matrix
          </span>
          <span className="text-[10px] font-bold bg-[#faf2ee] border border-[#e7e5e4] px-2 py-0.5 rounded text-[#0c0a09]">
            STEP 4 / 6
          </span>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-start justify-between py-1 border-b border-stone-100">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Audience Criteria
              </span>
              <span className="text-stone-700 font-medium">
                Eligible Customers
              </span>
            </div>
            <span className="font-bold text-stone-900 text-right">
              {AUDIENCE_OPTIONS.find((a) => a.id === state.audienceSegment)?.title}
            </span>
          </div>

          <div className="flex items-start justify-between py-1 border-b border-stone-100">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Supply Allocation
              </span>
              <span className="text-stone-700 font-medium">
                Total Reward Quantity
              </span>
            </div>
            <span className="font-bold text-stone-900 text-right tabular-nums">
              {state.unlimitedClaims
                ? "Unlimited Pool"
                : `${Number(state.maxTotalClaims || 1).toLocaleString()} Rewards Cap`}
            </span>
          </div>

          <div className="flex items-start justify-between py-1 border-b border-stone-100">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Usage Restriction
              </span>
              <span className="text-stone-700 font-medium">Claim Frequency</span>
            </div>
            <span className="font-bold text-stone-900 text-right">
              {state.perCustomerLimit === "unlimited"
                ? "Unlimited / Diner"
                : `${state.perCustomerLimit} · ${
                    CADENCE_OPTIONS.find((c) => c.id === state.resetCadence)
                      ?.label || "Lifetime"
                  }`}
            </span>
          </div>

          <div className="flex items-start justify-between py-1 border-b border-stone-100">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Campaign Window
              </span>
              <span className="text-stone-700 font-medium">Active Dates</span>
            </div>
            <span className="font-bold text-stone-900 text-right">
              {state.scheduleMode === "immediate"
                ? "Immediate"
                : formatShortDate(state.startDate)}
              {state.hasEndDate ? ` – ${formatShortDate(state.endDate)}` : ""}
            </span>
          </div>

          <div className="flex items-start justify-between py-1">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Weekly Shift
              </span>
              <span className="text-stone-700 font-medium">Recurring Hours</span>
            </div>
            <div className="text-right">
              <span className="font-bold text-stone-900 block">
                {state.availableDaysScope === "all"
                  ? "All Days"
                  : state.availableDays.join(", ") || "None"}
              </span>
              <span className="text-[10px] font-bold uppercase text-amber-800">
                {state.shiftMode === "time_window"
                  ? `${state.shiftStartTime} – ${state.shiftEndTime}`
                  : "All Day"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={4}
      heading="When Can Customers Get This Reward?"
      subheading="Choose who can claim this reward, when it is available, and how many times it can be claimed across your hospitality portfolio."
      stepSubtitle="Step 4: Availability & Limits"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Limiting claims to targeted Happy Hour slots (4:00 PM - 7:00 PM) boosts early table turns before peak dinner service arrives."
      backHref={getStepUrl(3)}
      backLabel="Back to Step 3: Points"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Redemption & Validity"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
