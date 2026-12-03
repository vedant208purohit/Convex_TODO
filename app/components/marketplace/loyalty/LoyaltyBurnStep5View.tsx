"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  clearLoyaltyBurnWizardDraftStorage,
  parseScheduleTimestamp,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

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

  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(5);
    setStatusNotice(
      savedId
        ? "Schedule & validity saved to draft."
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
    if (state.hasEndDate) {
      const endTs = parseScheduleTimestamp(state.endDate, state.endTime, true);
      if (!endTs) {
        setValidationError("Please pick a valid End Date.");
        return;
      }
      if (state.scheduleMode === "scheduled") {
        const startTs = parseScheduleTimestamp(
          state.startDate,
          state.startTime,
          false,
        );
        if (!startTs) {
          setValidationError("Please pick a valid Start Date.");
          return;
        }
        if (endTs <= startTs) {
          setValidationError("End Date & Time must be after Start Date & Time.");
          return;
        }
      }
    } else if (state.scheduleMode === "scheduled") {
      const startTs = parseScheduleTimestamp(
        state.startDate,
        state.startTime,
        false,
      );
      if (!startTs) {
        setValidationError("Please pick a valid Start Date.");
        return;
      }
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

      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
              Schedule Policy
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
              1. Activation Window
            </h2>
          </div>
          <span className="text-xs font-medium text-stone-500">
            Timezone: {state.timezone}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            onClick={() => updateState({ scheduleMode: "immediate" })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              state.scheduleMode === "immediate"
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[18px]">bolt</span>
              <span className="text-xs font-bold text-stone-950">
                Activate Immediately on Publish
              </span>
            </div>
            <p className="text-[11px] text-stone-600">
              Reward goes live right away for POS and QR guests.
            </p>
          </button>

          <button
            type="button"
            onClick={() => updateState({ scheduleMode: "scheduled" })}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              state.scheduleMode === "scheduled"
                ? "border-[#0c0a09] bg-[#faf2ee]"
                : "border-stone-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[18px]">
                calendar_clock
              </span>
              <span className="text-xs font-bold text-stone-950">
                Schedule Future Launch
              </span>
            </div>
            <p className="text-[11px] text-stone-600">
              Wait until a chosen launch date &amp; time before activating.
            </p>
          </button>
        </div>

        {state.scheduleMode === "scheduled" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 mb-4">
            <div>
              <label
                htmlFor="burn-start-date"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Launch Start Date
              </label>
              <input
                id="burn-start-date"
                type="date"
                value={state.startDate}
                onChange={(e) => updateState({ startDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="burn-start-time"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Launch Time
              </label>
              <input
                id="burn-start-time"
                type="text"
                value={state.startTime}
                onChange={(e) => updateState({ startTime: e.target.value })}
                placeholder="09:00 AM"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
              />
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-stone-100">
          <label className="flex items-center justify-between cursor-pointer mb-3">
            <div>
              <p className="text-xs font-bold text-stone-900">
                Set Campaign End Date
              </p>
              <p className="text-[11px] text-stone-500">
                Automatically expire this reward after a seasonal window.
              </p>
            </div>
            <input
              type="checkbox"
              checked={state.hasEndDate}
              onChange={(e) => updateState({ hasEndDate: e.target.checked })}
              className="accent-[#0c0a09] w-4 h-4"
            />
          </label>

          {state.hasEndDate && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="burn-end-date"
                  className="block text-xs font-semibold text-stone-800 mb-1"
                >
                  End Date
                </label>
                <input
                  id="burn-end-date"
                  type="date"
                  value={state.endDate}
                  onChange={(e) => updateState({ endDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="burn-end-time"
                  className="block text-xs font-semibold text-stone-800 mb-1"
                >
                  End Time
                </label>
                <input
                  id="burn-end-time"
                  type="text"
                  value={state.endTime}
                  onChange={(e) => updateState({ endTime: e.target.value })}
                  placeholder="11:00 PM"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Service Days Recurrence */}
        <div className="pt-4 mt-4 border-t border-stone-100">
          <p className="text-xs font-bold text-stone-900 mb-2">
            2. Available Days &amp; Service Recurrence
          </p>
          <div className="flex flex-wrap gap-2 mb-3">
            {[
              {
                id: "all" as const,
                label: "All Days",
                days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
              },
              {
                id: "weekdays" as const,
                label: "Weekdays Only",
                days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
              },
              {
                id: "weekends" as const,
                label: "Weekends Only",
                days: ["Sat", "Sun"],
              },
              { id: "custom" as const, label: "Custom Days", days: state.availableDays },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateState({
                    availableDaysScope: opt.id,
                    availableDays: opt.days,
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  state.availableDaysScope === opt.id
                    ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                    : "bg-white text-stone-600 border-stone-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {state.availableDaysScope === "custom" && (
            <div className="flex flex-wrap gap-1.5">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
                const active = state.availableDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      updateState({
                        availableDays: active
                          ? state.availableDays.filter((d) => d !== day)
                          : [...state.availableDays, day],
                      })
                    }
                    className={`px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer ${
                      active
                        ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                        : "bg-[#fcf8f6] text-stone-600 border-stone-200"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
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
      />

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 text-xs space-y-2">
        <h3 className="font-bold uppercase tracking-wider text-stone-500 mb-2">
          Validity Window
        </h3>
        <div className="flex items-center justify-between py-1 border-b border-stone-100">
          <span className="text-stone-500">Launch Mode</span>
          <span className="font-bold text-stone-900">
            {state.scheduleMode === "immediate"
              ? "Immediate"
              : `${state.startDate} (${state.startTime})`}
          </span>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-stone-500">Expiration</span>
          <span className="font-semibold text-stone-900">
            {state.hasEndDate
              ? `${state.endDate} (${state.endTime})`
              : "Ongoing (No End Date)"}
          </span>
        </div>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={5}
      heading="Validity & Redemption Schedule"
      subheading="Step 5: Choose immediate launch or scheduled seasonal start and end dates."
      stepSubtitle="Step 5: Validity"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Scheduled seasonal redemptions let you queue festive perks early and automatically retire them on time."
      backHref={getStepUrl(4)}
      backLabel="Back to Step 4"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 6: Review & Publish"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
