"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  BurnAudienceSegment,
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

const AUDIENCE_OPTIONS: Array<{
  id: BurnAudienceSegment;
  title: string;
  desc: string;
  icon: string;
}> = [
  {
    id: "all",
    title: "All Guests",
    desc: "Any diner with sufficient points balance can redeem this reward.",
    icon: "groups",
  },
  {
    id: "loyalty_members",
    title: "Enrolled Loyalty Members",
    desc: "Restricted to registered loyalty phone numbers verified at POS or QR.",
    icon: "verified_user",
  },
  {
    id: "first_time",
    title: "New Customers Only",
    desc: "Restricted to guests placing their first qualifying order at the venue.",
    icon: "fiber_new",
  },
  {
    id: "returning",
    title: "Returning Guests",
    desc: "Available to repeat diners who have completed prior orders.",
    icon: "autorenew",
  },
  {
    id: "vip_tiers",
    title: "Specific Loyalty Tiers",
    desc: "Reserve high-value privileges exclusively for selected VIP tiers.",
    icon: "workspace_premium",
  },
  {
    id: "selected_custom",
    title: "Selected Guests (Private Invite)",
    desc: "Hand-pick specific regular diners for targeted surprise perks.",
    icon: "person_add",
  },
];

const TIER_CHOICES = ["Bronze", "Silver", "Gold", "Platinum", "VIP"];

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

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(3);
    setStatusNotice(
      savedId
        ? "Tier access rules saved to draft."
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
    if (state.audienceSegment === "vip_tiers" && state.allowedTiers.length === 0) {
      setValidationError("Select at least one Loyalty Tier.");
      return;
    }
    if (
      state.audienceSegment === "selected_custom" &&
      state.selectedCustomerPhones.length === 0
    ) {
      setValidationError("Select at least one guest for a private reward.");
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

      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="pb-3 mb-4 border-b border-stone-100">
          <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
            Audience Targeting
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
            Who Can Unlock &amp; Burn Points for This Reward?
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {AUDIENCE_OPTIONS.map((opt) => {
            const active = state.audienceSegment === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateState({ audienceSegment: opt.id })}
                className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
                  active
                    ? "border-[#0c0a09] bg-[#faf2ee]"
                    : "border-stone-200/80 bg-white hover:border-stone-300"
                }`}
              >
                <div className="flex items-center gap-2.5 mb-1.5">
                  <span className="material-symbols-outlined text-[20px] text-stone-800">
                    {opt.icon}
                  </span>
                  <span className="font-serif text-base font-bold text-stone-950">
                    {opt.title}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>

        {state.audienceSegment === "vip_tiers" && (
          <div className="mt-5 pt-4 border-t border-stone-100">
            <p className="text-xs font-bold text-stone-900 mb-2.5">
              Select Eligible Loyalty Tiers
            </p>
            <div className="flex flex-wrap gap-2">
              {TIER_CHOICES.map((tier) => {
                const active = state.allowedTiers.includes(tier);
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => toggleTier(tier)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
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
          <div className="mt-5 pt-4 border-t border-stone-100 space-y-3">
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search guest by name or phone..."
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
            />
            {filteredCustomers.length === 0 ? (
              <p className="text-xs text-stone-500 py-3">
                No store loyalty guests matched your filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                {filteredCustomers.map((c) => {
                  const selected = state.selectedCustomerPhones.includes(c.phoneKey);
                  return (
                    <button
                      key={c.phoneKey}
                      type="button"
                      onClick={() => toggleCustomerPhone(c.phoneKey)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 border text-left cursor-pointer ${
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
          Eligibility Summary
        </h3>
        <div className="flex items-center justify-between py-1.5 border-b border-stone-100">
          <span className="text-stone-500">Audience Segment</span>
          <span className="font-bold text-stone-900">
            {AUDIENCE_OPTIONS.find((a) => a.id === state.audienceSegment)?.title}
          </span>
        </div>
        {state.audienceSegment === "vip_tiers" && (
          <div className="flex items-center justify-between py-1.5">
            <span className="text-stone-500">Selected Tiers</span>
            <span className="font-semibold text-stone-900">
              {state.allowedTiers.join(", ") || "None"}
            </span>
          </div>
        )}
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={3}
      heading="Tier Access & Guest Eligibility"
      subheading="Step 3: Control which loyalty segments or VIP tiers can claim this reward."
      stepSubtitle="Step 3: Tier Access"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Exclusive VIP tier perks encourage guests to climb spend milestones while keeping acquisition offers open to all."
      backHref={getStepUrl(2)}
      backLabel="Back to Step 2"
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 4: Limits"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
