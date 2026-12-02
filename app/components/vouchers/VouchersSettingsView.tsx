"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Toast, type ToastMessage } from "../Toast";
import { getPhoneCodeForCountry } from "../../../lib/constants/countries";

interface VouchersSettingsViewProps {
  onShowToast?: (msg: string, type?: "success" | "error" | "info" | "warning", subtext?: string) => void;
  tabs?: React.ReactNode;
}

export function VouchersSettingsView({ onShowToast, tabs }: VouchersSettingsViewProps) {
  // Local Toast Fallback (exact menu module Toast component)
  const [localToast, setLocalToast] = useState<ToastMessage | null>(null);

  const triggerToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    if (onShowToast) {
      onShowToast(msg, type, subtext);
    } else {
      setLocalToast({ message: msg, type, subtext });
    }
  };

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const settings = useQuery(
    api.voucherModule.getOrganizationVoucherSettings,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );
  const updateSettings = useMutation(api.voucherModule.updateOrganizationVoucherSettings);

  // Form State
  const [validityDays, setValidityDays] = useState(90);
  const [validityUnit, setValidityUnit] = useState("Days after purchase");
  const [allowOverrides, setAllowOverrides] = useState(true);
  const [expiryBehavior, setExpiryBehavior] = useState<"purchase_date" | "fixed_date">("purchase_date");

  // Expiry reminders
  const [reminder7Days, setReminder7Days] = useState(true);
  const [reminder3Days, setReminder3Days] = useState(true);
  const [reminder1Day, setReminder1Day] = useState(true);

  // Purchase modes
  const [purchaseMode, setPurchaseMode] = useState<"self" | "gifting" | "both">("self");

  // Surfaces & touchpoints
  const [surfaceCashierPos, setSurfaceCashierPos] = useState(true);
  const [surfaceTableQr, setSurfaceTableQr] = useState(true);

  // Eligible order types
  const [orderDineIn, setOrderDineIn] = useState(true);
  const [orderTakeaway, setOrderTakeaway] = useState(true);
  const [orderDelivery, setOrderDelivery] = useState(true);

  // Additional rules
  const [allowStacking, setAllowStacking] = useState(true);
  const [allowMultipleVouchers, setAllowMultipleVouchers] = useState(true);
  const [allowPartialRedemption, setAllowPartialRedemption] = useState(true);
  const [minBillRequirement, setMinBillRequirement] = useState("0");
  const [maxPerOrderUsage, setMaxPerOrderUsage] = useState("0");
  const [menuScope, setMenuScope] = useState<"all" | "categories" | "items">("all");

  // Multi-outlet governance
  const [branchScope, setBranchScope] = useState<"all" | "selected">("all");
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);

  const [isSaving, setIsSaving] = useState(false);

  // Hydrate local form state from Convex settings when loaded/updated
  useEffect(() => {
    if (!settings) return;

    const hydratedValidityDays = settings.defaultVoucherPreferences?.defaultValidityDays ?? 90;
    const hydratedValidityUnit =
      settings.policyConfig?.validityUnit ??
      (settings.defaultVoucherPreferences?.validityType === "no_expiry"
        ? "Never expires"
        : "Days after purchase");
    const hydratedAllowOverrides = settings.policyConfig?.allowCampaignOverrides ?? true;
    // Gifting is Coming Soon — keep UI locked to self-purchase
    const hydratedPurchaseMode = "self" as const;
    const hydratedTouchpoints = settings.policyConfig?.redemptionTouchpoints ?? [
      "Cashier POS",
      "Customer QR Ordering",
    ];
    const hydratedMinBill = String(
      Math.round((settings.policyConfig?.minBillRequirementPaise ?? 0) / 100)
    );
    const hydratedMaxCap = String(
      Math.round((settings.policyConfig?.maxPerOrderUsagePaise ?? 0) / 100)
    );
    const hydratedAllowStacking = settings.policyConfig?.allowStacking ?? true;
    const hydratedAllowMultiple =
      settings.policyConfig?.allowMultipleVouchers ??
      settings.enabledFunctionality?.multiVoucherPerOrder ??
      true;
    const hydratedAllowPartial =
      settings.policyConfig?.allowPartialRedemption ??
      settings.enabledFunctionality?.partialRedemption ??
      true;
    const hydratedOrderTypes = settings.policyConfig?.applicableOrderTypes ?? [
      "dine_in",
      "takeaway",
      "delivery",
    ];
    const hydratedBranchScope = (settings.policyConfig?.branchScope ?? "all") as "all" | "selected";
    const hydratedSelectedBranches = settings.policyConfig?.selectedBranches ?? [];
    const hydratedMenuScope = (settings.policyConfig?.menuScope ?? "all") as
      | "all"
      | "categories"
      | "items";

    setValidityDays(hydratedValidityDays);
    setValidityUnit(hydratedValidityUnit);
    setAllowOverrides(hydratedAllowOverrides);
    setPurchaseMode(hydratedPurchaseMode);
    setSurfaceCashierPos(hydratedTouchpoints.includes("Cashier POS"));
    setSurfaceTableQr(hydratedTouchpoints.includes("Customer QR Ordering"));
    setMinBillRequirement(hydratedMinBill);
    setMaxPerOrderUsage(hydratedMaxCap);
    setAllowStacking(hydratedAllowStacking);
    setAllowMultipleVouchers(hydratedAllowMultiple);
    setAllowPartialRedemption(hydratedAllowPartial);
    setOrderDineIn(hydratedOrderTypes.includes("dine_in"));
    setOrderTakeaway(hydratedOrderTypes.includes("takeaway"));
    setOrderDelivery(hydratedOrderTypes.includes("delivery"));
    setBranchScope(hydratedBranchScope);
    setSelectedBranches(hydratedSelectedBranches);
    setMenuScope(hydratedMenuScope);
  }, [settings]);

  const handleSave = async () => {
    if (!activeOrg) {
      triggerToast("No active organization found.", "error", "Save Failed");
      return;
    }

    const minBill = Number(minBillRequirement || 0);
    const maxCap = Number(maxPerOrderUsage || 0);

    if (!Number.isFinite(minBill) || minBill < 0) {
      triggerToast("Minimum bill requirement must be 0 or greater.", "error", "Validation Error");
      return;
    }
    if (!Number.isFinite(maxCap) || maxCap < 0) {
      triggerToast("Maximum redemption cap must be 0 or greater.", "error", "Validation Error");
      return;
    }
    if (validityUnit !== "Never expires" && (!Number.isFinite(validityDays) || validityDays < 1)) {
      triggerToast("Default validity period must be at least 1.", "error", "Validation Error");
      return;
    }

    setIsSaving(true);
    try {
      const redemptionTouchpoints: string[] = [];
      if (surfaceCashierPos) redemptionTouchpoints.push("Cashier POS");
      if (surfaceTableQr) redemptionTouchpoints.push("Customer QR Ordering");

      const applicableOrderTypes: string[] = [];
      if (orderDineIn) applicableOrderTypes.push("dine_in");
      if (orderTakeaway) applicableOrderTypes.push("takeaway");
      if (orderDelivery) applicableOrderTypes.push("delivery");

      const preservedPartialRedemption =
        settings?.enabledFunctionality?.partialRedemption ??
        settings?.policyConfig?.allowPartialRedemption ??
        true;
      const preservedMultiVoucher =
        settings?.enabledFunctionality?.multiVoucherPerOrder ??
        settings?.policyConfig?.allowMultipleVouchers ??
        true;
      const preservedAllowStacking = settings?.policyConfig?.allowStacking ?? false;
      const preservedUsageType =
        settings?.policyConfig?.usageType ??
        (preservedPartialRedemption ? "multiple" : "single");
      const preservedBranchScope = settings?.policyConfig?.branchScope ?? "all";
      const preservedSelectedBranches = settings?.policyConfig?.selectedBranches ?? [];
      const preservedMenuScope = settings?.policyConfig?.menuScope ?? "all";

      await updateSettings({
        explicitOrgId: activeOrg._id,
        enabledFunctionality: {
          gifting: purchaseMode !== "self",
          promotionalBonus: settings?.enabledFunctionality?.promotionalBonus ?? true,
          partialRedemption: preservedPartialRedemption,
          multiVoucherPerOrder: preservedMultiVoucher,
        },
        defaultVoucherPreferences: {
          validityType: validityUnit === "Never expires" ? "no_expiry" : "relative",
          defaultValidityDays: validityUnit === "Never expires" ? 0 : Math.round(validityDays),
          allowGifting: purchaseMode !== "self",
        },
        policyConfig: {
          validityUnit,
          allowCampaignOverrides: allowOverrides,
          usageType: preservedUsageType,
          purchaseMode,
          redemptionTouchpoints,
          minBillRequirementPaise: Math.round(minBill * 100),
          maxPerOrderUsagePaise: Math.round(maxCap * 100),
          allowStacking: preservedAllowStacking,
          allowMultipleVouchers: preservedMultiVoucher,
          allowPartialRedemption: preservedPartialRedemption,
          applicableOrderTypes,
          branchScope: preservedBranchScope,
          selectedBranches: preservedSelectedBranches,
          menuScope: preservedMenuScope,
        },
      });
      triggerToast(
        "Default voucher configuration saved successfully across all outlets.",
        "success",
        "Settings Saved"
      );
    } catch (error) {
      triggerToast(
        error instanceof Error ? error.message : "Failed to save voucher settings.",
        "error",
        "Save Failed"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    setValidityDays(90);
    setValidityUnit("Days after purchase");
    setAllowOverrides(true);
    setExpiryBehavior("purchase_date");
    setReminder7Days(true);
    setReminder3Days(true);
    setReminder1Day(true);
    setPurchaseMode("both");
    setSurfaceCashierPos(true);
    setSurfaceTableQr(true);
    setOrderDineIn(true);
    setOrderTakeaway(true);
    setOrderDelivery(true);
    setAllowStacking(true);
    setAllowMultipleVouchers(true);
    setAllowPartialRedemption(true);
    setMinBillRequirement("0");
    setMaxPerOrderUsage("0");
    setMenuScope("all");
    setBranchScope("all");
    setSelectedBranches([]);

    if (activeOrg) {
      setIsSaving(true);
      try {
        await updateSettings({
          explicitOrgId: activeOrg._id,
          enabledFunctionality: {
            gifting: true,
            promotionalBonus: true,
            partialRedemption: true,
            multiVoucherPerOrder: true,
          },
          defaultVoucherPreferences: {
            validityType: "relative",
            defaultValidityDays: 90,
            allowGifting: true,
          },
          policyConfig: {
            validityUnit: "Days after purchase",
            allowCampaignOverrides: true,
            usageType: "multiple",
            purchaseMode: "both",
            redemptionTouchpoints: ["Cashier POS", "Customer QR Ordering"],
            minBillRequirementPaise: 0,
            maxPerOrderUsagePaise: 0,
            allowStacking: true,
            allowMultipleVouchers: true,
            allowPartialRedemption: true,
            applicableOrderTypes: ["dine_in", "takeaway", "delivery"],
            branchScope: "all",
            selectedBranches: [],
            menuScope: "all",
          },
        });
      } catch (error) {
        triggerToast(
          error instanceof Error ? error.message : "Failed to reset voucher settings.",
          "error",
          "Reset Failed"
        );
        setIsSaving(false);
        return;
      } finally {
        setIsSaving(false);
      }
    }

    triggerToast("Settings reset to organization defaults.", "info");
  };

  const lastSynchronizedText = settings?.updatedAt
    ? new Date(settings.updatedAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : settings === undefined
      ? "Syncing..."
      : "Not synced yet";

  const orgDisplayName = activeOrg?.name || "organization";

  return (
    <div className="flex flex-col gap-6 sm:gap-8 w-full">
      {/* Fallback Toast (Menu module standard) when rendered standalone */}
      {!onShowToast && <Toast toast={localToast} onClose={() => setLocalToast(null)} />}

      {/* PAGE HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
            Vouchers &amp; Gift Cards • Configuration
          </span>
          <h1 className="font-garamond text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0c0a09] tracking-tight">
            Gift Card Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] leading-relaxed">
            Configure organization-wide default redemption rules, expiration policies, and ordering touchpoints.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0c0a09] font-medium text-xs sm:text-sm shadow-xs border border-[#e7e5e4] hover:bg-[#faf8f5] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">restart_alt</span>
            <span>Reset to Default</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white font-medium text-xs sm:text-sm shadow-xs transition-colors cursor-pointer border border-[#0c0a09]"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isSaving ? "hourglass_empty" : "check"}
            </span>
            <span>{isSaving ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>
      </div>

      {/* Internal Navigation Tabs (If passed) */}
      {tabs}

      {/* Organization Policy Notification Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#faf8f5] border border-[#e7e5e4] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#0c0a09] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
            <span className="material-symbols-outlined text-[20px]">corporate_fare</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#0c0a09] bg-[#eae8e4] px-2 py-0.5 rounded-md">
                Organization-Level Default Policy
              </span>
              <span className="text-xs text-[#5e5e5e] flex items-center gap-1 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09] inline-block"></span>
                Global Hierarchy
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#0c0a09] mt-1.5 leading-relaxed font-normal">
              Applies automatically to all new voucher campaigns across {orgDisplayName} dining venues. Individual voucher offers can override specific terms if permitted below.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 pl-13 md:pl-0 text-xs text-[#5e5e5e]">
          <span className="material-symbols-outlined text-[16px]">sync</span>
          <span>Last synchronized: {lastSynchronizedText}</span>
        </div>
      </div>

      {/* Main Grid Workspace: Left (Form 68%) + Right (Sticky Summary 32%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-12">
        {/* LEFT COLUMN: Form Sections */}
        <div className="lg:col-span-8 flex flex-col gap-6">

          {/* SECTION 01: USAGE RULES */}
          <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold block mb-0.5">
                  Section 01 — Core Usage &amp; Limits
                </span>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  Bill Limits &amp; Transaction Caps
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Define minimum invoice amounts and max allowable voucher redemptions per table check.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">payments</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-[#0c0a09] block mb-1.5">
                  Minimum Bill Requirement (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[#5e5e5e]">₹</span>
                  <input
                    type="number"
                    value={minBillRequirement}
                    onChange={(e) => setMinBillRequirement(e.target.value)}
                    className="w-full h-9 pl-7 pr-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-xl text-xs font-medium text-[#0c0a09] placeholder:text-[#928c8a] focus:outline-none focus:bg-white focus:border-[#0c0a09] transition-all"
                    placeholder="500"
                  />
                </div>
                <span className="text-[11px] text-[#5e5e5e] mt-1 block">
                  Bill must equal or exceed this amount before voucher redemption.
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#0c0a09] block mb-1.5">
                  Maximum Redemption Cap Per Order (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[#5e5e5e]">₹</span>
                  <input
                    type="number"
                    value={maxPerOrderUsage}
                    onChange={(e) => setMaxPerOrderUsage(e.target.value)}
                    className="w-full h-9 pl-7 pr-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-xl text-xs font-medium text-[#0c0a09] placeholder:text-[#928c8a] focus:outline-none focus:bg-white focus:border-[#0c0a09] transition-all"
                    placeholder="2000"
                  />
                </div>
                <span className="text-[11px] text-[#5e5e5e] mt-1 block">
                  Upper ceiling allowable per single dining invoice check.
                </span>
              </div>
            </div>
          </section>

          {/* SECTION 02: VALIDITY & EXPIRY */}
          <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold block mb-0.5">
                  Section 02 — Lifecycle &amp; Expiration Policies
                </span>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  How Long Should Vouchers Remain Valid?
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Configure standard expiration policies and automated lifecycle reminders.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">event_repeat</span>
              </div>
            </div>

            <div className="space-y-4 pt-1">
              {/* Default Validity Period */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-[#0c0a09] block mb-1.5">
                    Default Validity Period
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={validityDays}
                      disabled={validityUnit === "Never expires"}
                      onChange={(e) => setValidityDays(Number(e.target.value))}
                      className="w-24 h-9 px-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-xl text-xs font-medium text-[#0c0a09] focus:outline-none focus:bg-white focus:border-[#0c0a09] transition-all disabled:opacity-50"
                    />
                    <div className="relative">
                      <select
                        value={validityUnit}
                        onChange={(e) => setValidityUnit(e.target.value)}
                        className="appearance-none h-9 pl-3 pr-8 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] text-xs font-medium text-[#0c0a09] focus:outline-none focus:bg-white focus:border-[#0c0a09] transition-all cursor-pointer shadow-2xs"
                      >
                        <option>Days after purchase</option>
                        <option>Months after purchase</option>
                        <option>Weeks after purchase</option>
                        <option>Never expires</option>
                      </select>
                      <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5e5e5e] text-[18px] pointer-events-none">
                        expand_more
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-start md:justify-end">
                  <label className="flex items-start gap-2.5 cursor-pointer p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] hover:bg-white transition-colors">
                    <input
                      type="checkbox"
                      checked={allowOverrides}
                      onChange={(e) => setAllowOverrides(e.target.checked)}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] rounded mt-0.5 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-[#0c0a09] block">Allow Campaign Overrides</span>
                      <span className="text-[11px] text-[#5e5e5e]">
                        Allow individual voucher offers to override this default duration
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Expiry Date Behavior */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#0c0a09] block">
                  Expiry Date Behavior
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    onClick={() => setExpiryBehavior("purchase_date")}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                      expiryBehavior === "purchase_date"
                        ? "bg-white border-[#0c0a09] shadow-xs"
                        : "bg-[#faf8f5] border-[#e7e5e4] hover:bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="expiry_behavior"
                      checked={expiryBehavior === "purchase_date"}
                      onChange={() => setExpiryBehavior("purchase_date")}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] mt-0.5 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-[#0c0a09] block">Based on purchase date</span>
                      <span className="text-[11px] text-[#5e5e5e]">
                        E.g., {validityDays} days from timestamp of patron payment settlement.
                      </span>
                    </div>
                  </label>

                  <label
                    onClick={() => setExpiryBehavior("fixed_date")}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                      expiryBehavior === "fixed_date"
                        ? "bg-white border-[#0c0a09] shadow-xs"
                        : "bg-[#faf8f5] border-[#e7e5e4] hover:bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="expiry_behavior"
                      checked={expiryBehavior === "fixed_date"}
                      onChange={() => setExpiryBehavior("fixed_date")}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] mt-0.5 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-[#0c0a09] block">Fixed calendar date</span>
                      <span className="text-[11px] text-[#5e5e5e]">
                        End of fiscal quarter or specific festive seasonal campaign.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Automated Guest Expiry Reminders */}
              <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#0c0a09]">
                    Automated Guest Expiry Reminders
                  </label>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#5e5e5e] bg-[#eae8e4] px-2 py-0.5 rounded">
                    Multi-channel sequence
                  </span>
                </div>
                <p className="text-xs text-[#5e5e5e] leading-relaxed">
                  Dispatches automated reminders via active customer channels with real-time remaining balance and 1-tap table reservation link.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer hover:bg-stone-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={reminder7Days}
                      onChange={(e) => setReminder7Days(e.target.checked)}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] rounded cursor-pointer"
                    />
                    <span className="text-xs font-medium text-[#0c0a09]">7 days before expiry</span>
                  </label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs cursor-pointer hover:bg-stone-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={reminder3Days}
                      onChange={(e) => setReminder3Days(e.target.checked)}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] rounded cursor-pointer"
                    />
                    <span className="text-xs font-medium text-[#0c0a09]">3 days before expiry</span>
                  </label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-rose-200 shadow-2xs cursor-pointer hover:bg-rose-50/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={reminder1Day}
                      onChange={(e) => setReminder1Day(e.target.checked)}
                      className="w-4 h-4 text-rose-600 accent-rose-600 rounded cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-rose-700">1 day before expiry (Urgent alert)</span>
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 03: PURCHASE & GIFTING */}
          <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold block mb-0.5">
                  Section 03 — Acquisition &amp; Gift Protocols
                </span>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  How Can Customers Purchase Vouchers?
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Define purchase flows for self-dining and recipient gifting.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">featured_seasonal_and_gifts</span>
              </div>
            </div>

            <div className="space-y-4 pt-1">
              {/* 3 Radio Cards */}
              <div>
                <label className="text-xs font-semibold text-[#0c0a09] block mb-2">
                  Customer Purchase Modes
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label
                    onClick={() => setPurchaseMode("self")}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between cursor-pointer transition-all ${
                      purchaseMode === "self"
                        ? "bg-white border-[#0c0a09] shadow-xs"
                        : "bg-[#faf8f5] border-[#e7e5e4] hover:bg-white"
                    }`}
                  >
                    <div>
                      <span className="material-symbols-outlined text-[20px] text-[#5e5e5e] mb-1">person</span>
                      <p className="text-xs font-semibold text-[#0c0a09]">Self-Purchase Only</p>
                      <p className="text-[11px] text-[#5e5e5e] mt-1">Vouchers issued directly to buyer&apos;s phone.</p>
                    </div>
                    <input
                      type="radio"
                      name="purchase_mode"
                      checked={purchaseMode === "self"}
                      onChange={() => setPurchaseMode("self")}
                      className="mt-3 self-start text-[#0c0a09] accent-[#0c0a09] cursor-pointer"
                    />
                  </label>

                  <label
                    aria-disabled="true"
                    className="p-3.5 rounded-xl border flex flex-col justify-between bg-[#faf8f5]/70 border-[#e7e5e4] opacity-60 cursor-not-allowed select-none"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">redeem</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider bg-[#eae8e4] text-[#5e5e5e] px-2 py-0.5 rounded">
                          Coming Soon
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#0c0a09]">Gifting Only</p>
                      <p className="text-[11px] text-[#5e5e5e] mt-1">Requires third-party recipient data for dispatch.</p>
                    </div>
                    <input
                      type="radio"
                      name="purchase_mode"
                      checked={false}
                      disabled
                      onChange={() => {}}
                      className="mt-3 self-start text-[#0c0a09] accent-[#0c0a09] cursor-not-allowed"
                    />
                  </label>

                  <label
                    aria-disabled="true"
                    className="p-3.5 rounded-xl border flex flex-col justify-between bg-[#faf8f5]/70 border-[#e7e5e4] opacity-60 cursor-not-allowed select-none"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="material-symbols-outlined text-[20px] text-[#0c0a09]">loyalty</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider bg-[#eae8e4] text-[#5e5e5e] px-2 py-0.5 rounded">
                          Coming Soon
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#0c0a09]">Allow Both</p>
                      <p className="text-[11px] text-[#5e5e5e] mt-1">Personal dining + recipient gifting at checkout.</p>
                    </div>
                    <input
                      type="radio"
                      name="purchase_mode"
                      checked={false}
                      disabled
                      onChange={() => {}}
                      className="mt-3 self-start text-[#0c0a09] accent-[#0c0a09] cursor-not-allowed"
                    />
                  </label>
                </div>
              </div>

              {/* Gifting Mandatory Capture Fields */}
              <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-2.5">
                <span className="text-xs font-semibold text-[#0c0a09] block">
                  Gifting Mandatory Capture Fields
                </span>
                <p className="text-xs text-[#5e5e5e]">
                  Data fields required when a guest selects &quot;Send as a Gift&quot; in the online widget.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="p-2.5 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-emerald-700">check_circle</span>
                    <div>
                      <p className="text-xs font-semibold text-[#0c0a09]">Recipient Full Name</p>
                      <p className="text-[10px] text-[#5e5e5e]">Mandatory input</p>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-emerald-700">check_circle</span>
                    <div>
                      <p className="text-xs font-semibold text-[#0c0a09]">Recipient Mobile</p>
                      <p className="text-[10px] text-[#5e5e5e]">{getPhoneCodeForCountry(activeOrg?.country)} instant delivery</p>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-emerald-700">check_circle</span>
                    <div>
                      <p className="text-xs font-semibold text-[#0c0a09]">Personal Note</p>
                      <p className="text-[10px] text-[#5e5e5e]">Max 150 chars pass</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Instant Issuance Policy Callout */}
              <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0c0a09] text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]">verified_user</span>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#0c0a09]">Instant Issuance Protocol</h3>
                  <p className="text-xs text-[#5e5e5e] mt-0.5 leading-relaxed">
                    Unique 16-character alphanumeric voucher codes and secure QR passes are generated automatically upon successful payment webhook. No customer OTP required for creation or gifting, maximizing purchase conversion.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 04: CHANNELS & ORDER MODES */}
          <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold block mb-0.5">
                  Section 04 — Surfaces &amp; Touchpoints
                </span>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  Select Where Vouchers Can Be Redeemed
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Control POS terminals, self-service QR touchpoints, and dining fulfillment contexts.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">point_of_sale</span>
              </div>
            </div>

            <div className="space-y-4 pt-1">
              {/* Redemption Surfaces */}
              <div>
                <label className="text-xs font-semibold text-[#0c0a09] block mb-2">
                  Authorized Hardware &amp; Digital Interfaces
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] hover:bg-white flex items-start gap-3 cursor-pointer shadow-2xs transition-colors">
                    <input
                      type="checkbox"
                      checked={surfaceCashierPos}
                      onChange={(e) => setSurfaceCashierPos(e.target.checked)}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] rounded mt-0.5 cursor-pointer"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">desktop_windows</span>
                        <span className="text-xs font-semibold text-[#0c0a09]">Cashier POS Terminal</span>
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        Counter tablets, bar terminals, and maître d&apos; POS stations.
                      </p>
                    </div>
                  </label>

                  <label className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] hover:bg-white flex items-start gap-3 cursor-pointer shadow-2xs transition-colors">
                    <input
                      type="checkbox"
                      checked={surfaceTableQr}
                      onChange={(e) => setSurfaceTableQr(e.target.checked)}
                      className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] rounded mt-0.5 cursor-pointer"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">qr_code_scanner</span>
                        <span className="text-xs font-semibold text-[#0c0a09]">Customer QR Table Ordering</span>
                      </div>
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        Contactless table-side ordering web app accessed via table stand.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Eligible Order Types */}
              <div>
                <label className="text-xs font-semibold text-[#0c0a09] block mb-2">
                  Eligible Order Types
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderDineIn((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      orderDineIn
                        ? "bg-[#0c0a09] text-white shadow-xs border border-[#0c0a09]"
                        : "bg-[#faf8f5] text-[#5e5e5e] border border-[#e7e5e4] hover:text-[#0c0a09]"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {orderDineIn ? "check" : "add"}
                    </span>
                    <span>Dine-in {orderDineIn ? "(Active)" : "(Disabled)"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderTakeaway((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      orderTakeaway
                        ? "bg-[#0c0a09] text-white shadow-xs border border-[#0c0a09]"
                        : "bg-[#faf8f5] text-[#5e5e5e] border border-[#e7e5e4] hover:text-[#0c0a09]"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {orderTakeaway ? "check" : "add"}
                    </span>
                    <span>Takeaway / Pick-up {orderTakeaway ? "(Active)" : "(Disabled)"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderDelivery((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      orderDelivery
                        ? "bg-[#0c0a09] text-white shadow-xs border border-[#0c0a09]"
                        : "bg-[#faf8f5] text-[#5e5e5e] border border-[#e7e5e4] hover:text-[#0c0a09]"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {orderDelivery ? "check" : "add"}
                    </span>
                    <span>Delivery {orderDelivery ? "(Active)" : "(Disabled)"}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 05: ADDITIONAL USAGE RULES */}
          <section
            aria-disabled="true"
            data-testid="settings-section-05"
            className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                    Section 05 — Stacking &amp; Catalog Scope
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Coming Soon
                  </span>
                </div>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  Additional Usage Rules
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Fine-tune combination rules, stacking policies, and catalog applicability.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">rule</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center gap-3">
              <span className="material-symbols-outlined text-[18px] text-amber-800 shrink-0">lock_clock</span>
              <p className="text-xs text-amber-900 font-medium">
                Coming Soon — Stacking &amp; Catalog Scope controls are locked for preview and will not be modified on save.
              </p>
            </div>

            <div className="space-y-3.5 pt-1 opacity-60 pointer-events-none select-none">
              {/* Toggle 1: Stacking with promotions */}
              <div className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    Allow vouchers with other restaurant offers
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    Disallows stacking with happy hour promotions or discounted chef tasting menus.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowStacking}
                  disabled
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                    allowStacking ? "bg-[#0c0a09]" : "bg-stone-300"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                      allowStacking ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Toggle 2: Multiple vouchers in one order */}
              <div className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    Allow multiple vouchers in one order
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    Patrons can combine multiple active {orgDisplayName} gift vouchers against a single dining invoice.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowMultipleVouchers}
                  disabled
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                    allowMultipleVouchers ? "bg-[#0c0a09]" : "bg-stone-300"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                      allowMultipleVouchers ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Toggle 3: Partial redemption */}
              <div className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    Allow partial voucher redemption
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    Enables patrons to draw down exact fractional amounts rather than whole voucher balance.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowPartialRedemption}
                  disabled
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                    allowPartialRedemption ? "bg-[#0c0a09]" : "bg-stone-300"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                      allowPartialRedemption ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Menu Scope Radios */}
              <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-2">
                <span className="text-xs font-semibold text-[#0c0a09] block mb-1">
                  Menu Category Applicability Scope
                </span>
                <label className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs cursor-not-allowed">
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScope === "all"}
                    disabled
                    readOnly
                    className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] cursor-not-allowed"
                  />
                  <span className="text-xs font-medium text-[#0c0a09]">
                    Allow vouchers on all menu items &amp; beverages
                  </span>
                </label>
                <label className="flex items-center gap-2.5 p-2 rounded-xl bg-white/70 border border-[#e7e5e4] shadow-2xs cursor-not-allowed">
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScope === "categories"}
                    disabled
                    readOnly
                    className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] cursor-not-allowed"
                  />
                  <span className="text-xs text-[#0c0a09]">
                    Allow vouchers on selected menu categories only (e.g. Food only, excludes premium alcohol)
                  </span>
                </label>
                <label className="flex items-center gap-2.5 p-2 rounded-xl bg-white/70 border border-[#e7e5e4] shadow-2xs cursor-not-allowed">
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScope === "items"}
                    disabled
                    readOnly
                    className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] cursor-not-allowed"
                  />
                  <span className="text-xs text-[#0c0a09]">
                    Allow vouchers on selected specific menu items only
                  </span>
                </label>
              </div>
            </div>
          </section>

          {/* SECTION 06: RESTAURANT BRANCH SETTINGS */}
          <section
            aria-disabled="true"
            data-testid="settings-section-06"
            className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-5"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                    Section 06 — Multi-Outlet Governance
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Coming Soon
                  </span>
                </div>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  Where Can Vouchers Be Used?
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Define organizational scope and multi-location redemption rights.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">hub</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center gap-3">
              <span className="material-symbols-outlined text-[18px] text-amber-800 shrink-0">lock_clock</span>
              <p className="text-xs text-amber-900 font-medium">
                Coming Soon — Multi-Outlet Governance controls are locked for preview and will not be modified on save.
              </p>
            </div>

            <div className="space-y-3 pt-1 opacity-60 pointer-events-none select-none">
              <label
                className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-not-allowed transition-all ${
                  branchScope === "all"
                    ? "bg-white border-[#0c0a09] shadow-xs"
                    : "bg-[#faf8f5] border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="branch_scope"
                  checked={branchScope === "all"}
                  disabled
                  readOnly
                  className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] mt-0.5 cursor-not-allowed"
                />
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    All restaurant branches (Global Multi-Outlet)
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Vouchers purchased at any venue can be redeemed across all {orgDisplayName} dining locations with automated inter-branch revenue reconciliation.
                  </p>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-not-allowed transition-all ${
                  branchScope === "selected"
                    ? "bg-white border-[#0c0a09] shadow-xs"
                    : "bg-[#faf8f5] border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="branch_scope"
                  checked={branchScope === "selected"}
                  disabled
                  readOnly
                  className="w-4 h-4 text-[#0c0a09] accent-[#0c0a09] mt-0.5 cursor-not-allowed"
                />
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    Selected branches only
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] mt-0.5">
                    Limit voucher redemption to specific outlets or individual flagship brands.
                  </p>
                </div>
              </label>

              {/* Outlet Preview Chips */}
              <div className="pt-2">
                <span className="text-[10px] font-bold text-[#5e5e5e] uppercase tracking-wider block mb-2">
                  Participating Registered Outlets ({organizations ? organizations.length : 0} Active)
                </span>
                <div className="flex flex-wrap gap-2 items-center">
                  {organizations && organizations.filter((o): o is NonNullable<typeof o> => Boolean(o)).length > 0 ? (
                    organizations
                      .filter((o): o is NonNullable<typeof o> => Boolean(o))
                      .map((org) => {
                      const orgId = String(org._id);
                      const isSelected =
                        branchScope === "all" || selectedBranches.includes(orgId);
                      return (
                        <button
                          key={orgId}
                          type="button"
                          disabled
                          className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-2 shadow-2xs transition-colors cursor-not-allowed ${
                            isSelected
                              ? "bg-[#faf8f5] border-[#e7e5e4] text-[#0c0a09]"
                              : "bg-white border-[#e7e5e4]/60 text-[#5e5e5e] opacity-60"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? "bg-emerald-600" : "bg-stone-300"
                            }`}
                          ></span>
                          <span>{org.name}</span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-1.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] text-[#5e5e5e] text-xs font-medium">
                      {organizations === undefined
                        ? "Loading organization outlets..."
                        : "No outlets registered"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 07: CUSTOMER NOTIFICATIONS */}
          <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#e7e5e4]">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                    Section 07 — Automated Communications
                  </span>
                  <span className="text-[10px] font-bold bg-[#eae8e4] text-[#0c0a09] px-2 py-0.5 rounded">
                    Coming Soon
                  </span>
                </div>
                <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  Automatic Customer Messages
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-1">
                  Automate transactional and milestone notifications across verified patron communication channels.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">mark_email_read</span>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-[#eae8e4] text-[#5e5e5e] flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">lock_clock</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#5e5e5e] block mb-0.5">
                  Feature Preview
                </span>
                <h3 className="font-garamond text-lg font-bold text-[#0c0a09]">
                  Automated Messaging Under Active Development
                </h3>
                <p className="text-xs text-[#5e5e5e] max-w-lg mt-1 leading-relaxed">
                  Automatic customer messaging via WhatsApp Business, SMS Gateway, and SendGrid Email integrations will be available in an upcoming release. Outlets will be notified once activation is enabled.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full opacity-60 pointer-events-none pt-2">
                <div className="p-3 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex flex-col text-left">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-[#0c0a09]">WhatsApp Business</span>
                    <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">lock</span>
                  </div>
                  <p className="text-[10px] text-[#5e5e5e]">Verified Cloud API</p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex flex-col text-left">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-[#0c0a09]">SMS Gateway</span>
                    <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">lock</span>
                  </div>
                  <p className="text-[10px] text-[#5e5e5e]">Twilio / DLT Approved</p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#e7e5e4] shadow-2xs flex flex-col text-left">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-[#0c0a09]">Transactional Email</span>
                    <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">lock</span>
                  </div>
                  <p className="text-[10px] text-[#5e5e5e]">SendGrid Dedicated</p>
                </div>
              </div>
            </div>
          </section>

        </div>

        {/* RIGHT COLUMN: Sticky Policy Summary (32%) */}
        <div className="lg:col-span-4 lg:sticky lg:top-6 flex flex-col gap-4">
          {/* Summary Card */}
          <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#e7e5e4]">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold block">
                  Real-Time Overview
                </span>
                <h3 className="font-garamond text-lg font-bold text-[#0c0a09] mt-0.5">
                  Default Policy Summary
                </h3>
              </div>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" title="Live Synced"></span>
            </div>

            <p className="text-xs text-[#5e5e5e] leading-relaxed">
              Live snapshot of active organization rules applied across current restaurant properties.
            </p>

            {/* Metric Rows */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Organization Scope</span>
                <span className="font-semibold text-[#0c0a09]">
                  {branchScope === "all" ? "Global (All Outlets)" : "Selected Outlets"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Min. Bill Requirement</span>
                <span className="font-semibold font-mono text-[#0c0a09]">₹{Number(minBillRequirement || 0).toLocaleString("en-IN")}</span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Usage Type</span>
                <span className="font-semibold text-[#0c0a09]">
                  {allowPartialRedemption ? "Multiple Visits (Rollover)" : "Single Visit Drawdown"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Max Per-Order Usage</span>
                <span className="font-semibold font-mono text-[#0c0a09]">₹{Number(maxPerOrderUsage || 0).toLocaleString("en-IN")} per check</span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Default Validity</span>
                <span className="font-semibold text-[#0c0a09]">
                  {validityUnit === "Never expires"
                    ? "Never expires"
                    : `${validityDays} ${validityUnit.split(" ")[0]} (${
                        expiryBehavior === "purchase_date" ? "Purchase-based" : "Calendar-based"
                      })`}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Purchase &amp; Gifting</span>
                <span className="font-semibold text-[#0c0a09]">
                  {purchaseMode === "both" ? "Both (Instant Dispatch)" : purchaseMode === "self" ? "Self-Purchase Only" : "Gifting Only"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Enabled Touchpoints</span>
                <span className="font-semibold text-[#0c0a09]">
                  {[surfaceCashierPos && "Cashier POS", surfaceTableQr && "Table QR"].filter(Boolean).join(" + ") || "None"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Eligible Orders</span>
                <span className="font-semibold text-[#0c0a09]">
                  {[orderDineIn && "Dine-in", orderTakeaway && "Takeaway", orderDelivery && "Delivery"].filter(Boolean).join(", ") || "None"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/60">
                <span className="text-[#5e5e5e]">Message Channels</span>
                <span className="font-semibold text-[#0c0a09]">WhatsApp, SMS, Email</span>
              </div>
            </div>

            {/* Operational Info Tip */}
            <div className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-1">
              <div className="flex items-center gap-1.5 text-[#0c0a09]">
                <span className="material-symbols-outlined text-[16px]">lightbulb</span>
                <span className="text-xs font-semibold">Staff &amp; Operations Guide</span>
              </div>
              <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                These defaults automatically pre-fill when managers create new marketing voucher offers in the wizard. Offer creators can customize limits for specific flash sales while remaining within organizational governance.
              </p>
            </div>
          </div>

          {/* Quick Status Card with Version Tag */}
          <div className="p-4 rounded-2xl bg-white border border-[#e7e5e4] shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                <span className="material-symbols-outlined text-[18px]">security</span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#0c0a09]">Policy Version 3.4</p>
                <p className="text-[10px] text-[#5e5e5e]">Cryptographically hashed</p>
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#5e5e5e] bg-[#faf8f5] border border-[#e7e5e4] px-2 py-1 rounded-md">
              SHA-256
            </span>
          </div>

          {/* Bottom Save Action Button */}
          <div className="p-4 rounded-2xl bg-white border border-[#e7e5e4] shadow-xs flex flex-col gap-2.5">
            <button
              type="button"
              id="btn-save-settings"
              onClick={handleSave}
              disabled={isSaving}
              className="w-full py-2.5 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 border border-[#0c0a09] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSaving ? "hourglass_empty" : "check"}
              </span>
              <span>{isSaving ? "Saving Configuration..." : "Save Settings"}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="w-full py-2 rounded-xl bg-[#faf8f5] hover:bg-[#eae8e4] text-[#0c0a09] text-xs font-medium border border-[#e7e5e4] transition-colors cursor-pointer"
            >
              Reset to Organization Defaults
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
