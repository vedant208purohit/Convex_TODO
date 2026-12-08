"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Toast, ToastMessage } from "./Toast";
import {
  generateDefxKotPlainString,
  KotOrder,
} from "../utils/defxReceiptFormatter";

// ==========================================
// PIXEL-PERFECT SWITCH / TOGGLE COMPONENT
// ==========================================

interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}

function Switch({ checked, onChange, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange();
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#0c0a09] focus:ring-offset-2 ${
        disabled ? "opacity-40 cursor-not-allowed" : ""
      } ${checked ? "bg-[#0c0a09]" : "bg-gray-200"}`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// Small Switch variant for inner cards
function SmallSwitch({ checked, onChange, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange();
      }}
      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#0c0a09] focus:ring-offset-2 ${
        disabled ? "opacity-40 cursor-not-allowed" : ""
      } ${checked ? "bg-[#0c0a09]" : "bg-gray-200"}`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// ==========================================
// ICONS
// ==========================================

function StorefrontIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
      <path d="M2 7h20" />
      <path d="M22 7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2" />
    </svg>
  );
}

function RestaurantIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2v20" />
      <path d="M18 2h-4v6a2 2 0 0 0 2 2h2" />
      <path d="M6 2v20" />
      <path d="M6 2h4v6a2 2 0 0 1-2 2H6" />
    </svg>
  );
}

function MallIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

function MopedIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5.5" cy="17.5" r="2.5" />
      <circle cx="18.5" cy="17.5" r="2.5" />
      <path d="M15 6h5v3l-2.5 3" />
      <path d="M9 18h6" />
      <path d="M13 11h-4l-3 4" />
    </svg>
  );
}

function CalendarIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function StoreIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function CashierIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <line x1="2" x2="22" y1="10" y2="10" />
    </svg>
  );
}

function ChevronDownIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function ChevronUpIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

function BoltIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function WarningIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function VerifiedIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function SyncIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.5 2v6h-6" />
      <path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
    </svg>
  );
}

function EditIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

function SearchIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

// Helper to format time strings (e.g., "11:00" -> "11:00 AM", "23:59" -> "11:59 PM", GMT/ISO dates -> "11:00 AM")
function formatTimeString(timeStr: string): string {
  if (!timeStr) return "";
  const clean = timeStr.trim();

  // Case 1: Already AM/PM format (e.g. "11:00 AM", "11:59 PM")
  if (/^\d{1,2}:\d{2}\s*(AM|PM|am|pm)$/i.test(clean)) {
    return clean.toUpperCase();
  }

  // Case 2: 24-hour format string (e.g. "11:00", "23:59", "11:00:00")
  const match24 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    let h = parseInt(match24[1], 10);
    const m = match24[2];
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    const hStr = h < 10 ? `0${h}` : `${h}`;
    return `${hStr}:${m} ${ampm}`;
  }

  // Case 3: Embedded time string (e.g. "Mon May 08 2023 11:00:00 GMT+0530" or ISO "2023-05-08T11:00:00.000+05:30")
  const timeInStrMatch = clean.match(/(\d{2}):(\d{2}):(\d{2})/);
  if (timeInStrMatch) {
    let h = parseInt(timeInStrMatch[1], 10);
    const m = timeInStrMatch[2];
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    const hStr = h < 10 ? `0${h}` : `${h}`;
    return `${hStr}:${m} ${ampm}`;
  }

  return clean;
}

const DAYS_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function TimingScheduleDisplay({ timings }: { timings: any }) {
  if (!timings || typeof timings !== "object") return null;

  return (
    <div className="mt-3 p-4 bg-white border border-[#e7e5e4] rounded-md max-w-md space-y-2.5 shadow-sm">
      {DAYS_ORDER.map((day) => {
        const dayConfig = timings[day];
        const isOpen = dayConfig?.is_open ?? true;
        const hours = dayConfig?.hours ?? [];

        return (
          <div
            key={day}
            className={`flex items-center justify-between text-xs transition-opacity ${
              isOpen ? "text-[#141010]" : "text-[#8a7e75] opacity-50"
            }`}
          >
            <span className="font-medium text-sm font-sans">{day}</span>
            <div className="text-right font-sans font-medium text-xs">
              {!isOpen ? (
                <span className="text-rose-600 font-semibold">Closed</span>
              ) : hours.length > 0 ? (
                hours.map((h: any, idx: number) => (
                  <div key={idx}>
                    {formatTimeString(h.start_time)} – {formatTimeString(h.end_time)}
                  </div>
                ))
              ) : (
                <span className="text-[#8a7e75] italic">No hours set</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type TabType = "general" | "serviceModes" | "cashier" | "kds" | "paymentGateway";

export function OrganizationFeatures() {
  const searchParams = useSearchParams();
  const initialSubtab = (searchParams?.get("subtab") || searchParams?.get("tab")) as TabType | null;
  const [activeTab, setActiveTab] = useState<TabType>(
    initialSubtab && ["general", "serviceModes", "cashier", "kds", "paymentGateway"].includes(initialSubtab)
      ? initialSubtab
      : "general"
  );

  // Feedback notifications (Standard Toast matching Menu page)
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({
      id: String(Date.now()),
      type,
      message: text,
    });
  };

  // ------------------------------------------
  // CONVEX HOOKS
  // ------------------------------------------

  // 1. Store Organization Record Query & Mutation
  const organizations = useQuery(api.organizations.list);
  const org = organizations?.[0] ?? null;
  const isOrgLoading = organizations === undefined;
  const updateOrg = useMutation(api.organizations.update);

  // 2. Store Feature Flags Query & Mutations
  const featuresList = useQuery(api.organizationFeatures.list, {});
  const isFeaturesLoading = featuresList === undefined;
  const toggleFeature = useMutation(api.organizationFeatures.toggle);
  const initializeDefaults = useMutation(api.organizationFeatures.initializeDefaults);

  // 3. Schedule Pickups Query & Mutations
  const scheduleConfig = useQuery(api.organizationSchedulePickups.get, {});
  const updateScheduleConfig = useMutation(api.organizationSchedulePickups.update);

  // Auto-initialize feature flag defaults if none exist or if missing KDS defaults
  useEffect(() => {
    if (featuresList !== undefined && org?._id) {
      const hasMissingKds = KDS_FEATURES_CONFIG.some(
        (cfg) => !featuresList.some((f) => f.featureKey === cfg.key)
      );
      if (featuresList.length === 0 || hasMissingKds) {
        initializeDefaults({ organizationId: org._id }).catch((err) => {
          console.error("Failed to initialize feature defaults:", err);
        });
      }
    }
  }, [featuresList, org?._id, initializeDefaults]);

  // Count active modes (Dine in, Takeaway, Delivery, Scheduled Delivery, Scheduled Pickup)
  const activeModesCount = [
    org?.isDineIn !== false,
    org?.isTakeAway,
    org?.isDelivery,
    org?.scheduledDelivery,
    org?.scheduledPickup,
  ].filter(Boolean).length;

  // Count active cashier flags
  const cashierKeys = [
    "show_table_tab_in_cashier",
    "show_member_number_on_cashier_card",
    "show_table_on_cashier_card",
    "show_waiter_on_cashier_card",
    "skip_payment_on_cashier_card",
    "skip_phone_number_required",
  ];
  const activeCashierFlagsCount = cashierKeys.filter((key) => {
    return featuresList?.find((f) => f.featureKey === key)?.active ?? false;
  }).length;

  // Helper function to get feature flag by key with proper default fallback
  const getFeatureFlag = (key: string) => {
    const found = featuresList?.find((f) => f.featureKey === key);
    if (found !== undefined) return found.active;
    const kdsDef = KDS_FEATURES_CONFIG.find((f) => f.key === key);
    if (kdsDef !== undefined) return kdsDef.defaultActive;
    return false;
  };

  // Count active KDS printing flags
  const activeKdsFlagsCount = KDS_FEATURES_CONFIG.filter((cfg) => {
    return getFeatureFlag(cfg.key);
  }).length;

  // Helper handler for feature flag toggle
  const handleFeatureToggle = async (featureKey: string, currentActive: boolean) => {
    try {
      await toggleFeature({
        organizationId: org?._id,
        featureKey,
        active: !currentActive,
      });
      showToast(`Feature flag updated successfully.`);
    } catch (err: any) {
      showToast(err.message || "Failed to update feature flag", "error");
    }
  };

  // Helper handler for org capability toggle
  const handleOrgToggle = async (key: string, currentValue: boolean, extraPayload: Record<string, any> = {}) => {
    if (!org?._id) return;
    try {
      await updateOrg({
        id: org._id,
        [key]: !currentValue,
        ...extraPayload,
      });
      showToast(`Setting updated successfully.`);
    } catch (err: any) {
      showToast(err.message || "Failed to update setting", "error");
    }
  };

  // Channel toggle guard ensuring at least one main service mode remains enabled
  const handleChannelToggle = async (key: "isDineIn" | "isTakeAway" | "isDelivery", currentValue: boolean) => {
    if (!org?._id) return;
    if (currentValue) {
      const dineIn = key === "isDineIn" ? false : Boolean(org.isDineIn !== false);
      const takeaway = key === "isTakeAway" ? false : Boolean(org.isTakeAway);
      const delivery = key === "isDelivery" ? false : Boolean(org.isDelivery);

      if (!dineIn && !takeaway && !delivery) {
        showToast("At least one service mode (Dine-in, Takeaway, or Delivery) must remain enabled.", "error");
        return;
      }
    }

    try {
      await updateOrg({
        id: org._id,
        [key]: !currentValue,
      });
      showToast("Service mode updated successfully.");
    } catch (err: any) {
      showToast(err.message || "Failed to update service mode", "error");
    }
  };

  // Generic Billing Type Toggle with minimum 1 payment mode guard per service mode
  const handleBillingTypeToggle = async (targetKey: string, oppositeKey: string) => {
    if (!org?._id) return;
    const currentTarget = Boolean((org as Record<string, any>)[targetKey]);
    const currentOpposite = Boolean((org as Record<string, any>)[oppositeKey]);

    if (currentTarget && !currentOpposite) {
      showToast("At least one payment mode must remain enabled.", "error");
      return;
    }

    try {
      await updateOrg({
        id: org._id,
        [targetKey]: !currentTarget,
      });
      showToast("Payment mode updated successfully.");
    } catch (err: any) {
      showToast(err.message || "Failed to update payment mode", "error");
    }
  };

  // ------------------------------------------
  // RENDER STATES
  // ------------------------------------------

  if (isOrgLoading || isFeaturesLoading) {
    return (
      <div className="py-16 text-center">
        <div className="w-8 h-8 mx-auto border-2 border-[#141010] border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-medium text-[#5e5e5e]">Loading Features Settings...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden relative">

      {/* Fixed / Sticky Top Header (Title + Subtitle + Pill + Sub-tabs) */}
      <div className="shrink-0 space-y-4 bg-[#fdf8f7] pb-3 border-b border-[#e7e5e4]">
        {/* Page Header Title Section & Metric Pill */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="font-garamond text-[30px] font-normal tracking-tight text-[#141010] leading-none">
              Features
            </h1>
            <p className="font-sans text-sm text-[#5e5e5e] mt-1.5 leading-normal">
              Configure operational feature flags and POS terminal preferences.
            </p>
          </div>

          {/* Dynamic Metric Pill depending on active tab */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#e7e5e4] rounded-full shadow-sm text-xs font-medium text-[#141010]">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {activeTab === "cashier" ? (
              <span>{activeCashierFlagsCount} of 6 Flags Active</span>
            ) : activeTab === "serviceModes" ? (
              <span>{activeModesCount} of 5 Modes Active</span>
            ) : activeTab === "kds" ? (
              <span>{activeKdsFlagsCount} of {KDS_FEATURES_CONFIG.length} Flags Active</span>
            ) : activeTab === "paymentGateway" ? (
              <span>1 Active Primary Gateway</span>
            ) : (
              <span>Store Features Active</span>
            )}
          </div>
        </div>

        {/* Horizontal Header Tabs */}
        <div className="flex items-center gap-8 text-sm font-medium pt-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("general")}
            className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "general"
                ? "text-[#141010] border-b-2 border-[#0c0a09] font-semibold"
                : "text-[#5e5e5e] hover:text-[#141010]"
            }`}
          >
            <span>General</span>
            {activeTab === "general" && <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("serviceModes")}
            className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "serviceModes"
                ? "text-[#141010] border-b-2 border-[#0c0a09] font-semibold"
                : "text-[#5e5e5e] hover:text-[#141010]"
            }`}
          >
            <span>Service Modes</span>
            {activeTab === "serviceModes" && <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cashier")}
            className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "cashier"
                ? "text-[#141010] border-b-2 border-[#0c0a09] font-semibold"
                : "text-[#5e5e5e] hover:text-[#141010]"
            }`}
          >
            <span>Cashier</span>
            {activeTab === "cashier" && <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("kds")}
            className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "kds"
                ? "text-[#141010] border-b-2 border-[#0c0a09] font-semibold"
                : "text-[#5e5e5e] hover:text-[#141010]"
            }`}
          >
            <span>Kitchen & KDS</span>
            {activeTab === "kds" && <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("paymentGateway")}
            className={`pb-2.5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "paymentGateway"
                ? "text-[#141010] border-b-2 border-[#0c0a09] font-semibold"
                : "text-[#5e5e5e] hover:text-[#141010]"
            }`}
          >
            <span>Payment Gateway Selection</span>
            {activeTab === "paymentGateway" && <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]" />}
          </button>
        </div>
      </div>

      {/* Scrollable Bottom Area (Content below sub-tabs) */}
      <div className="flex-1 overflow-y-auto pt-4 space-y-6 pr-1">
        {activeTab === "general" && (
          <GeneralSection
            org={org}
            getFeatureFlag={getFeatureFlag}
            handleOrgToggle={handleOrgToggle}
            handleFeatureToggle={handleFeatureToggle}
          />
        )}
        {activeTab === "serviceModes" && (
          <ServiceModesSection
            org={org}
            updateOrg={updateOrg}
            scheduleConfig={scheduleConfig}
            updateScheduleConfig={updateScheduleConfig}
            handleOrgToggle={handleOrgToggle}
            handleChannelToggle={handleChannelToggle}
            handleBillingTypeToggle={handleBillingTypeToggle}
            showToast={showToast}
          />
        )}
        {activeTab === "cashier" && (
          <CashierSection
            getFeatureFlag={getFeatureFlag}
            handleFeatureToggle={handleFeatureToggle}
          />
        )}
        {activeTab === "kds" && (
          <KdsPrintingSection
            getFeatureFlag={getFeatureFlag}
            handleFeatureToggle={handleFeatureToggle}
          />
        )}
        {activeTab === "paymentGateway" && (
          <PaymentGatewaySection
            org={org}
            showToast={showToast}
          />
        )}


      </div>

      {/* Floating Standard Toast Component (Matching Menu page) */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

// ==========================================
// 1. GENERAL SECTION
// ==========================================

interface GeneralSectionProps {
  org: any;
  getFeatureFlag: (key: string) => boolean;
  handleOrgToggle: (key: string, currentValue: boolean) => void;
  handleFeatureToggle: (key: string, currentActive: boolean) => void;
}

function GeneralSection({ org, getFeatureFlag, handleOrgToggle, handleFeatureToggle }: GeneralSectionProps) {
  const isVeg = org?.isVeg ?? false;
  const autoAccept = getFeatureFlag("auto_accept");

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        {/* Card Header */}
        <div className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between border-b border-[#e7e5e4] bg-[#fdf8f7]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3.5">
            <StorefrontIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                General Store Preferences
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Configure core culinary rules and baseline operating parameters for this outlet
              </p>
            </div>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-6 space-y-4 bg-white">
          {/* Setting 1: Pure Vegetarian Restaurant */}
          <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between hover:bg-neutral-50/40 transition-colors">
            <div className="pr-4">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-[#141010]">Pure Vegetarian Restaurant</h4>
                <span className="px-2 py-0.5 text-[10px] uppercase font-semibold tracking-wider rounded bg-[#f1edec] text-[#5e5e5e]">
                  Menu Taxonomy
                </span>
              </div>
              <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed max-w-2xl">
                Does this restaurant serve only vegetarian food? Toggle this setting to define your restaurant as vegetarian-only. Green vegetarian tags will be enforced across all menu items and POS terminals automatically.
              </p>
            </div>
            <Switch checked={isVeg} onChange={() => handleOrgToggle("isVeg", isVeg)} />
          </div>

          {/* Setting 2: Auto-accept Orders */}
          <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between hover:bg-neutral-50/40 transition-colors">
            <div className="pr-4">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-[#141010]">Auto-accept orders?</h4>
                <span className="px-2 py-0.5 text-[10px] uppercase font-semibold tracking-wider rounded bg-[#0c0a09] text-white">
                  Order Workflow Automation
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200/80 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Coming Soon
                </span>
              </div>
              <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed max-w-2xl">
                Enable this setting to automatically accept all incoming orders and dispatch Kitchen Order Tickets (KOT) directly to station displays. Disable it if you prefer to review and accept orders manually at the terminal.
              </p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-[#141010] font-medium">
                <BoltIcon className="w-4 h-4 text-[#0c0a09]" />
                <span>Active trigger: Web QR, Mobile Aggregators, and Table Side self-service</span>
              </div>
            </div>
            <Switch checked={false} disabled onChange={() => {}} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 2. SERVICE MODES SECTION
// ==========================================

interface ServiceModesProps {
  org: any;
  updateOrg: any;
  scheduleConfig: any;
  updateScheduleConfig: any;
  handleOrgToggle: (key: string, currentValue: boolean, extra?: any) => void;
  handleChannelToggle: (key: "isDineIn" | "isTakeAway" | "isDelivery", currentValue: boolean) => void;
  handleBillingTypeToggle: (targetKey: string, oppositeKey: string) => void;
  showToast: (text: string, type?: "success" | "error") => void;
}

function ServiceModesSection({
  org,
  updateOrg,
  scheduleConfig,
  updateScheduleConfig,
  handleOrgToggle,
  handleChannelToggle,
  handleBillingTypeToggle,
  showToast,
}: ServiceModesProps) {
  // Accordion open states
  const [openDineIn, setOpenDineIn] = useState(true);
  const [openTakeaway, setOpenTakeaway] = useState(true);
  const [openDelivery, setOpenDelivery] = useState(true);
  const [openSchedDelivery, setOpenSchedDelivery] = useState(true);
  const [openSchedPickup, setOpenSchedPickup] = useState(true);

  // Porter Lag Time state
  const [lagTime, setLagTime] = useState<string>(String(org?.porterLagTime ?? 0));

  useEffect(() => {
    setLagTime(String(org?.porterLagTime ?? 0));
  }, [org?.porterLagTime]);

  const handlePorterLagTimeBlur = async () => {
    const num = parseInt(lagTime, 10);
    const validLagTime = isNaN(num) ? 0 : num;
    if (validLagTime !== (org?.porterLagTime ?? 0)) {
      try {
        await updateOrg({
          id: org._id,
          porterLagTime: validLagTime,
        });
        showToast("Lag time updated successfully.");
      } catch (err: any) {
        showToast(err.message || "Failed to update lag time", "error");
      }
    }
  };

  // Schedule Delivery Form States
  const schedDeliveryOrderTimeLimit = scheduleConfig?.advanceScheduleDeliveryOrderTimeLimit ?? "24";
  const [schedDeliveryLimitVal, setSchedDeliveryLimitVal] = useState<number>(scheduleConfig?.advanceDeliveryLimit ?? 1);
  const [schedDeliveryLimitType, setSchedDeliveryLimitType] = useState<string>(scheduleConfig?.advanceDeliveryLimitType ?? "Months");
  const [schedDeliverySlotSize, setSchedDeliverySlotSize] = useState<string>(scheduleConfig?.deliveryTimeSlotSize ?? "15 mins");

  // Schedule Pickup Form States
  const schedPickupOrderTimeLimit = scheduleConfig?.advanceOrderTimeLimit ?? "24";
  const [schedPickupLimitVal, setSchedPickupLimitVal] = useState<number>(scheduleConfig?.advancePickupLimit ?? 1);
  const [schedPickupLimitType, setSchedPickupLimitType] = useState<string>(scheduleConfig?.advancePickupLimitType ?? "Months");
  const [schedPickupSlotSize, setSchedPickupSlotSize] = useState<string>(scheduleConfig?.pickupTimeSlotSize ?? "15 mins");
  const [pickupAddressMode, setPickupAddressMode] = useState<"org" | "custom">("custom");

  const [pickupAddrLine1, setPickupAddrLine1] = useState(scheduleConfig?.pickupAddressLine1 ?? "34, Shreeji Nagar, Bhatkuwa road mumbai");
  const [pickupAddrLine2, setPickupAddrLine2] = useState(scheduleConfig?.pickupAddressLine2 ?? "Opposite Central Park");
  const [pickupCity, setPickupCity] = useState(scheduleConfig?.city ?? "Mumbai");
  const [pickupZipcode, setPickupZipcode] = useState(scheduleConfig?.zipcode ?? "400001");
  const [pickupState, setPickupState] = useState(scheduleConfig?.state ?? "Maharashtra");
  const [pickupCountry, setPickupCountry] = useState(scheduleConfig?.country ?? "India");

  useEffect(() => {
    if (scheduleConfig) {
      if (scheduleConfig.advanceDeliveryLimit !== undefined) setSchedDeliveryLimitVal(scheduleConfig.advanceDeliveryLimit);
      if (scheduleConfig.advanceDeliveryLimitType !== undefined) setSchedDeliveryLimitType(scheduleConfig.advanceDeliveryLimitType);
      if (scheduleConfig.deliveryTimeSlotSize !== undefined) setSchedDeliverySlotSize(scheduleConfig.deliveryTimeSlotSize);

      if (scheduleConfig.advancePickupLimit !== undefined) setSchedPickupLimitVal(scheduleConfig.advancePickupLimit);
      if (scheduleConfig.advancePickupLimitType !== undefined) setSchedPickupLimitType(scheduleConfig.advancePickupLimitType);
      if (scheduleConfig.pickupTimeSlotSize !== undefined) setSchedPickupSlotSize(scheduleConfig.pickupTimeSlotSize);

      if (scheduleConfig.pickupAddressLine1) setPickupAddrLine1(scheduleConfig.pickupAddressLine1);
      if (scheduleConfig.pickupAddressLine2) setPickupAddrLine2(scheduleConfig.pickupAddressLine2);
      if (scheduleConfig.city) setPickupCity(scheduleConfig.city);
      if (scheduleConfig.zipcode) setPickupZipcode(scheduleConfig.zipcode);
      if (scheduleConfig.state) setPickupState(scheduleConfig.state);
      if (scheduleConfig.country) setPickupCountry(scheduleConfig.country);
    }
  }, [scheduleConfig]);

  // Handle Save Scheduled Delivery Config
  const handleSaveSchedDelivery = async () => {
    try {
      await updateScheduleConfig({
        advanceScheduleDeliveryOrderTimeLimit: schedDeliveryOrderTimeLimit,
        advanceDeliveryLimit: Number(schedDeliveryLimitVal),
        advanceDeliveryLimitType: schedDeliveryLimitType,
        deliveryTimeSlotSize: schedDeliverySlotSize,
      });
      showToast("Scheduled delivery settings saved successfully.");
    } catch (err: any) {
      showToast(err.message || "Failed to save scheduled delivery config", "error");
    }
  };

  // Handle Save Scheduled Pickup Config
  const handleSaveSchedPickup = async () => {
    try {
      await updateScheduleConfig({
        advanceOrderTimeLimit: schedPickupOrderTimeLimit,
        advancePickupLimit: Number(schedPickupLimitVal),
        advancePickupLimitType: schedPickupLimitType,
        pickupTimeSlotSize: schedPickupSlotSize,
        pickupAddressLine1: pickupAddrLine1,
        pickupAddressLine2: pickupAddrLine2,
        city: pickupCity,
        zipcode: pickupZipcode,
        state: pickupState,
        country: pickupCountry,
      });
      showToast("Scheduled pickup settings saved successfully.");
    } catch (err: any) {
      showToast(err.message || "Failed to save scheduled pickup config", "error");
    }
  };

  // Fetch Organization Operational Timings Handler
  const handleFetchOrgTimings = async (type: "delivery" | "pickup") => {
    if (!org?.operationTiming) {
      showToast("No store operation timings found to fetch.", "error");
      return;
    }
    try {
      // Normalize store operational timings to conform strictly to Convex validator schema: { is_open, hours }
      const normalizedTimings = Object.fromEntries(
        Object.entries(org.operationTiming).map(([day, schedule]: [string, any]) => [
          day,
          {
            is_open: Boolean(schedule?.is_open),
            hours: Array.isArray(schedule?.hours)
              ? schedule.hours.map((hour: any) => ({
                  start_time: String(hour?.start_time ?? ""),
                  end_time: String(hour?.end_time ?? ""),
                }))
              : [],
          },
        ])
      );

      if (type === "delivery") {
        await updateScheduleConfig({
          deliveryTimings: normalizedTimings,
        });
        showToast("Fetched store operational timings for Delivery.");
      } else {
        await updateScheduleConfig({
          pickupTimings: normalizedTimings,
        });
        showToast("Fetched store operational timings for Pickup.");
      }
    } catch (err: any) {
      showToast(err.message || "Failed to fetch operational timings", "error");
    }
  };

  // Use Organization Address Handler
  const handleUseOrgAddress = () => {
    setPickupAddressMode("org");
    if (org) {
      if (org.addressLine1) setPickupAddrLine1(org.addressLine1);
      if (org.addressLine2) setPickupAddrLine2(org.addressLine2);
      if (org.city) setPickupCity(org.city);
      if (org.zipCode) setPickupZipcode(org.zipCode);
      if (org.state) setPickupState(org.state);
      if (org.country) setPickupCountry(org.country);
      showToast("Populated address from store organization profile.");
    }
  };

  return (
    <div className="space-y-4">
      {/* -------------------------------------- */}
      {/* 1. DINE IN ACCORDION */}
      {/* -------------------------------------- */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        <div
          onClick={() => setOpenDineIn((prev) => !prev)}
          className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/60 transition-colors select-none"
        >
          <div className="flex items-center gap-3.5">
            <RestaurantIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                Dine in
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Table seating, guest cover counts, and floor-plan order management
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Switch
              checked={org?.isDineIn !== false}
              onChange={() => handleChannelToggle("isDineIn", org?.isDineIn !== false)}
            />
            <button type="button" className="text-[#5e5e5e] hover:text-[#141010] transition-colors">
              {openDineIn ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {openDineIn && (
          <div className="px-6 pb-6 pt-2 border-t border-[#e7e5e4]/60 bg-[#fdf8f7]/50 space-y-4">
            <p className="text-xs italic text-[#5e5e5e]">
              Note: Turn on the billing types according to your needs. (Turn on any one)
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Prepaid Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-3">
                  <h4 className="text-sm font-semibold text-[#141010]">Prepaid</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Prepaid means customers pay for their order upfront before receiving the service or meal.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.dineinPrepaid ?? false}
                  disabled={!(org?.isDineIn ?? false)}
                  onChange={() => handleBillingTypeToggle("dineinPrepaid", "dineinPospaid")}
                />
              </div>

              {/* Postpaid Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-3">
                  <h4 className="text-sm font-semibold text-[#141010]">Postpaid</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Postpaid allows them to pay after they have finished dining or received their service.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.dineinPospaid ?? false}
                  disabled={!(org?.isDineIn ?? false)}
                  onChange={() => handleBillingTypeToggle("dineinPospaid", "dineinPrepaid")}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* -------------------------------------- */}
      {/* 2. TAKEAWAY ACCORDION */}
      {/* -------------------------------------- */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        <div
          onClick={() => setOpenTakeaway((prev) => !prev)}
          className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/60 transition-colors select-none"
        >
          <div className="flex items-center gap-3.5">
            <MallIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                Takeaway
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Counter takeaway, express pickup tokens, and packaging buffers
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Switch
              checked={org?.isTakeAway ?? false}
              onChange={() => handleChannelToggle("isTakeAway", org?.isTakeAway ?? false)}
            />
            <button type="button" className="text-[#5e5e5e] hover:text-[#141010] transition-colors">
              {openTakeaway ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {openTakeaway && (
          <div className="px-6 pb-6 pt-2 border-t border-[#e7e5e4]/60 bg-[#fdf8f7]/50 space-y-4">
            <p className="text-xs italic text-[#5e5e5e]">
              Note: Turn on the billing types according to your needs.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Online Payment Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-3">
                  <h4 className="text-sm font-semibold text-[#141010]">Online payment</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Customers pay for their takeaway order online or in advance before arriving at the restaurant to collect it.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.takeAwayOnlinePayment ?? false}
                  disabled={!(org?.isTakeAway ?? false)}
                  onChange={() => handleBillingTypeToggle("takeAwayOnlinePayment", "takeAwayCashPayment")}
                />
              </div>

              {/* Cash Payment Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-3">
                  <h4 className="text-sm font-semibold text-[#141010]">Cash payment</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Customers place their takeaway order and pay at the restaurant when they come to pick it up.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.takeAwayCashPayment ?? false}
                  disabled={!(org?.isTakeAway ?? false)}
                  onChange={() => handleBillingTypeToggle("takeAwayCashPayment", "takeAwayOnlinePayment")}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* -------------------------------------- */}
      {/* 3. DELIVERY ACCORDION */}
      {/* -------------------------------------- */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        <div
          onClick={() => setOpenDelivery((prev) => !prev)}
          className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/60 transition-colors select-none"
        >
          <div className="flex items-center gap-3.5">
            <MopedIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                Delivery
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Direct door-to-door fulfillment and third-party aggregator routing
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Switch
              checked={org?.isDelivery ?? false}
              onChange={() => handleChannelToggle("isDelivery", org?.isDelivery ?? false)}
            />
            <button type="button" className="text-[#5e5e5e] hover:text-[#141010] transition-colors">
              {openDelivery ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {openDelivery && (
          <div className="px-6 pb-6 pt-2 border-t border-[#e7e5e4]/60 bg-[#fdf8f7]/50 space-y-4">
            <p className="text-xs italic text-[#5e5e5e]">
              Note: Turn on the payment options according to your operational needs.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Online Payment Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-2">
                  <h4 className="text-sm font-semibold text-[#141010]">Online payment</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Customers pay immediately through digital methods when placing the order.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.deliveryOnlinePayment ?? false}
                  disabled={!(org?.isDelivery ?? false)}
                  onChange={() => handleBillingTypeToggle("deliveryOnlinePayment", "deliveryCashOnDelivery")}
                />
              </div>

              {/* Cash on Delivery Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-2">
                  <h4 className="text-sm font-semibold text-[#141010]">Cash on delivery</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Customers can choose to pay in cash when the order is delivered to them.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.deliveryCashOnDelivery ?? false}
                  disabled={!(org?.isDelivery ?? false)}
                  onChange={() => handleBillingTypeToggle("deliveryCashOnDelivery", "deliveryOnlinePayment")}
                />
              </div>

              {/* Use Delivery Aggregator Card */}
              <div className="p-4 bg-white border border-[#e7e5e4] rounded-md flex items-start justify-between">
                <div className="pr-2">
                  <h4 className="text-sm font-semibold text-[#141010]">Use Delivery aggregator</h4>
                  <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                    Manage and streamline your delivery process by integrating with delivery aggregators.
                  </p>
                </div>
                <SmallSwitch
                  checked={org?.deliveryAggregator ?? false}
                  disabled={!(org?.isDelivery ?? false)}
                  onChange={() => handleOrgToggle("deliveryAggregator", org?.deliveryAggregator ?? false)}
                />
              </div>
            </div>

            {/* Aggregator Details Panel if Active */}
            {org?.deliveryAggregator && (
              <div className="pt-3 border-t border-[#e7e5e4] space-y-3 bg-white p-4 rounded-md border border-[#e7e5e4]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      if (org?.deliverPartner !== "porter") {
                        try {
                          await updateOrg({ id: org._id, deliverPartner: "porter" });
                          showToast("Delivery partner set to Porter.");
                        } catch (err: any) {
                          showToast(err.message || "Failed to update delivery partner", "error");
                        }
                      }
                    }}
                    className={`px-4 py-2 rounded-md border text-xs font-bold transition-all ${
                      org?.deliverPartner === "porter"
                        ? "border-[#0c0a09] bg-[#0c0a09] text-white"
                        : "border-[#e7e5e4] text-[#141010] bg-white hover:bg-neutral-50"
                    }`}
                  >
                    Porter
                  </button>

                  <div className="px-4 py-2 rounded-md border border-[#e7e5e4] text-xs font-medium text-[#8a7e75] bg-neutral-50 opacity-50 cursor-not-allowed">
                    Zomato
                  </div>

                  <div className="px-4 py-2 rounded-md border border-[#e7e5e4] text-xs font-medium text-[#8a7e75] bg-neutral-50 opacity-50 cursor-not-allowed">
                    Swiggy
                  </div>
                </div>

                <div className="space-y-1 max-w-xs">
                  <label className="text-xs font-semibold text-[#141010]">
                    Restaurant Lag time (in minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={lagTime}
                    onChange={(e) => setLagTime(e.target.value)}
                    onBlur={handlePorterLagTimeBlur}
                    placeholder="Enter lag time"
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                  />
                  <p className="text-[11px] text-[#5e5e5e] pt-0.5 leading-relaxed">
                    Lag time is the preparation time your restaurant needs before the delivery partner arrives.
                  </p>
                </div>

                <div className="flex items-start gap-2.5 p-3 bg-amber-50 rounded-md border border-amber-200/80 text-amber-900">
                  <WarningIcon className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed">
                    Using Porter Delivery Service will disable the Cash on Delivery option for delivery orders. Similarly, enabling Cash on Delivery will not allow the use of Porter Delivery Service. Please choose carefully to ensure seamless operations.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* -------------------------------------- */}
      {/* 4. SCHEDULED DELIVERY ACCORDION (FORM) */}
      {/* -------------------------------------- */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        <div
          onClick={() => setOpenSchedDelivery((prev) => !prev)}
          className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/60 transition-colors select-none"
        >
          <div className="flex items-center gap-3.5">
            <CalendarIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                Scheduled delivery
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Pre-order intake limits, operating delivery slots, and timing buffers
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Switch
              checked={org?.scheduledDelivery ?? false}
              onChange={() => handleOrgToggle("scheduledDelivery", org?.scheduledDelivery ?? false, {
                scheduledDeliveryOnlinePayment: !(org?.scheduledDelivery ?? false) ? true : org?.scheduledDeliveryOnlinePayment,
              })}
            />
            <button type="button" className="text-[#5e5e5e] hover:text-[#141010] transition-colors">
              {openSchedDelivery ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {openSchedDelivery && (
          <div className="px-6 pb-6 pt-5 border-t border-[#e7e5e4]/60 bg-[#fdf8f7]/40 space-y-6">
            {/* 1. Advance Order Time Limit */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Advance order time limit
              </label>
              <p className="text-xs text-[#5e5e5e]">Set how far in advance customers can place delivery orders.</p>
              <div className="flex items-center gap-2 pt-1">
                {["12", "24", "48", "72"].map((hrs) => {
                  const isSelected = schedDeliveryOrderTimeLimit === hrs;
                  return (
                    <button
                      key={hrs}
                      type="button"
                      onClick={async () => {
                        try {
                          await updateScheduleConfig({ advanceScheduleDeliveryOrderTimeLimit: hrs });
                          showToast("Updated advance delivery order time limit.");
                        } catch (err: any) {
                          showToast(err.message, "error");
                        }
                      }}
                      className={`px-4 py-2 border rounded text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-sm"
                          : "border-[#e7e5e4] bg-white text-[#141010] hover:border-[#5e5e5e]"
                      }`}
                    >
                      {hrs}hrs
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#8a7e75] italic">
                Example: Restricting orders to be placed at least 24 hours before the desired delivery time.
              </p>
            </div>

            {/* 2. Advance Pickup Limit */}
            <div className="space-y-2 max-w-md">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Advance pickup limit <span className="text-rose-500">*</span>
              </label>
              <p className="text-xs text-[#5e5e5e]">Control how early customers can book a delivery order.</p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min="1"
                  value={schedDeliveryLimitVal}
                  onChange={(e) => setSchedDeliveryLimitVal(Number(e.target.value))}
                  className="w-24 px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                />
                <select
                  value={schedDeliveryLimitType}
                  onChange={(e) => setSchedDeliveryLimitType(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                >
                  <option value="Months">Months</option>
                  <option value="Days">Days</option>
                  <option value="Weeks">Weeks</option>
                </select>
              </div>
              <p className="text-[11px] text-[#8a7e75] italic">
                Example: you can set the limit to 7 days or 1 month, enabling customers to conveniently plan their delivery within this timeframe.
              </p>
            </div>

            {/* 3. Delivery Timings & Fetch Trigger */}
            <div className="space-y-2">
              <div className="flex items-center justify-between max-w-lg">
                <label className="text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans flex items-center gap-1.5">
                  <span>Delivery timings</span>
                  <EditIcon className="w-4 h-4 text-[#5e5e5e]" />
                </label>
              </div>
              <p className="text-xs text-[#5e5e5e]">Set specific delivery timings.</p>

              <div className="flex items-center gap-4 pt-1 max-w-lg">
                <button
                  type="button"
                  onClick={() => handleFetchOrgTimings("delivery")}
                  className="px-4 py-2 border border-[#e7e5e4] bg-white hover:bg-neutral-50 rounded text-xs font-medium text-[#141010] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <SyncIcon className="w-4 h-4 text-[#141010]" />
                  <span>Fetch Organization's operational timings</span>
                </button>
              </div>

              {/* Day-by-Day Operational Schedule Display (Reference from Old Project) */}
              <TimingScheduleDisplay timings={scheduleConfig?.deliveryTimings} />
            </div>

            {/* 4. Delivery Time Slot Size */}
            <div className="space-y-2 max-w-md">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Delivery time slot size
              </label>
              <p className="text-xs text-[#5e5e5e]">e.g. 30 mins slots will show open slots at 8:00, 8:30, 9:00 etc.</p>
              <select
                value={schedDeliverySlotSize}
                onChange={(e) => setSchedDeliverySlotSize(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
              >
                <option value="15 mins">15 mins</option>
                <option value="30 mins">30 mins</option>
                <option value="45 mins">45 mins</option>
                <option value="60 mins">60 mins</option>
              </select>
            </div>

            {/* Save Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSaveSchedDelivery}
                className="px-5 py-2 bg-[#0c0a09] text-white rounded text-xs font-medium hover:bg-neutral-800 transition-colors shadow-sm cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      {/* -------------------------------------- */}
      {/* 5. SCHEDULED PICKUP ACCORDION (FORM) */}
      {/* -------------------------------------- */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden transition-all">
        <div
          onClick={() => setOpenSchedPickup((prev) => !prev)}
          className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-50/60 transition-colors select-none"
        >
          <div className="flex items-center gap-3.5">
            <StoreIcon className="w-5 h-5 text-[#141010]" />
            <div>
              <h3 className="text-base font-semibold text-[#141010]">
                Scheduled pickup
              </h3>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Pre-set window slots, custom curbside counter address, and packing buffers
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Switch
              checked={org?.scheduledPickup ?? false}
              onChange={() => handleOrgToggle("scheduledPickup", org?.scheduledPickup ?? false, {
                scheduledPickupOnlinePayment: !(org?.scheduledPickup ?? false) ? true : org?.scheduledPickupOnlinePayment,
              })}
            />
            <button type="button" className="text-[#5e5e5e] hover:text-[#141010] transition-colors">
              {openSchedPickup ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {openSchedPickup && (
          <div className="px-6 pb-6 pt-5 border-t border-[#e7e5e4]/60 bg-[#fdf8f7]/40 space-y-6">
            {/* 1. Advance Order Time Limit */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Advance order time limit
              </label>
              <p className="text-xs text-[#5e5e5e]">Set how far in advance customers can place pickup orders.</p>
              <div className="flex items-center gap-2 pt-1">
                {["12", "24", "48", "72"].map((hrs) => {
                  const isSelected = schedPickupOrderTimeLimit === hrs;
                  return (
                    <button
                      key={hrs}
                      type="button"
                      onClick={async () => {
                        try {
                          await updateScheduleConfig({ advanceOrderTimeLimit: hrs });
                          showToast("Updated advance pickup order time limit.");
                        } catch (err: any) {
                          showToast(err.message, "error");
                        }
                      }}
                      className={`px-4 py-2 border rounded text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-sm"
                          : "border-[#e7e5e4] bg-white text-[#141010] hover:border-[#5e5e5e]"
                      }`}
                    >
                      {hrs}hrs
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#8a7e75] italic">
                Example: Restricting orders to be placed at least 24 hours before the desired pickup time.
              </p>
            </div>

            {/* 2. Advance Pickup Limit */}
            <div className="space-y-2 max-w-md">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Advance pickup limit <span className="text-rose-500">*</span>
              </label>
              <p className="text-xs text-[#5e5e5e]">Control how early customers can book a pickup order.</p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min="1"
                  value={schedPickupLimitVal}
                  onChange={(e) => setSchedPickupLimitVal(Number(e.target.value))}
                  className="w-24 px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                />
                <select
                  value={schedPickupLimitType}
                  onChange={(e) => setSchedPickupLimitType(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                >
                  <option value="Months">Months</option>
                  <option value="Days">Days</option>
                  <option value="Weeks">Weeks</option>
                </select>
              </div>
              <p className="text-[11px] text-[#8a7e75] italic">
                Example: you can set the limit to 7 days or 1 month, enabling customers to conveniently plan their pickups within this timeframe.
              </p>
            </div>

            {/* 3. Pickups Timings */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans flex items-center gap-1.5">
                <span>Pickups timings</span>
                <EditIcon className="w-4 h-4 text-[#5e5e5e]" />
              </label>
              <p className="text-xs text-[#5e5e5e]">Set specific pickups timings.</p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleFetchOrgTimings("pickup")}
                  className="px-4 py-2 border border-[#e7e5e4] bg-white hover:bg-neutral-50 rounded text-xs font-medium text-[#141010] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <SyncIcon className="w-4 h-4 text-[#141010]" />
                  <span>Fetch Organization's operational timings</span>
                </button>
              </div>

              {/* Day-by-Day Operational Schedule Display (Reference from Old Project) */}
              <TimingScheduleDisplay timings={scheduleConfig?.pickupTimings} />
            </div>

            {/* 4. Pickup Time Slot Size */}
            <div className="space-y-2 max-w-md">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Pickup time slot size
              </label>
              <p className="text-xs text-[#5e5e5e]">e.g. 30 mins slots will show open slots at 8:00, 8:30, 9:00 etc.</p>
              <select
                value={schedPickupSlotSize}
                onChange={(e) => setSchedPickupSlotSize(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
              >
                <option value="15 mins">15 mins</option>
                <option value="30 mins">30 mins</option>
                <option value="45 mins">45 mins</option>
                <option value="60 mins">60 mins</option>
              </select>
            </div>

            {/* 5. Pickup Address Section */}
            <div className="space-y-3 pt-2">
              <label className="block text-xs font-semibold text-[#141010] uppercase tracking-wider font-sans">
                Pickup address
              </label>
              <p className="text-xs text-[#5e5e5e]">Provide the exact address where customers can collect their orders.</p>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleUseOrgAddress}
                  className={`px-4 py-2 border text-xs font-medium rounded transition-colors cursor-pointer ${
                    pickupAddressMode === "org"
                      ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-sm"
                      : "border-[#e7e5e4] bg-white text-[#141010] hover:bg-neutral-50"
                  }`}
                >
                  Use organization address
                </button>
                <button
                  type="button"
                  onClick={() => setPickupAddressMode("custom")}
                  className={`px-4 py-2 border text-xs font-medium rounded transition-colors cursor-pointer ${
                    pickupAddressMode === "custom"
                      ? "border-[#0c0a09] bg-[#0c0a09] text-white shadow-sm"
                      : "border-[#e7e5e4] bg-white text-[#141010] hover:bg-neutral-50"
                  }`}
                >
                  Add custom address
                </button>
              </div>

              <div className="pt-3 max-w-xl space-y-3.5 bg-white p-5 border border-[#e7e5e4] rounded-md">
                <div>
                  <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">
                    Address Line 1 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pickupAddrLine1}
                    onChange={(e) => setPickupAddrLine1(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">
                    Address Line 2 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pickupAddrLine2}
                    onChange={(e) => setPickupAddrLine2(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">City</label>
                    <input
                      type="text"
                      value={pickupCity}
                      readOnly
                      disabled
                      className="w-full px-3 py-2 text-sm bg-neutral-50 border border-[#e7e5e4] rounded text-[#5e5e5e] cursor-not-allowed focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">Zip code</label>
                    <input
                      type="text"
                      value={pickupZipcode}
                      onChange={(e) => setPickupZipcode(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#e7e5e4] rounded text-[#141010] focus:outline-none focus:border-[#0c0a09]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">State</label>
                    <input
                      type="text"
                      value={pickupState}
                      readOnly
                      disabled
                      className="w-full px-3 py-2 text-sm bg-neutral-50 border border-[#e7e5e4] rounded text-[#5e5e5e] cursor-not-allowed focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5e5e5e] mb-1 font-sans">Country</label>
                    <input
                      type="text"
                      value={pickupCountry}
                      readOnly
                      disabled
                      className="w-full px-3 py-2 text-sm bg-neutral-50 border border-[#e7e5e4] rounded text-[#5e5e5e] cursor-not-allowed focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Save Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSaveSchedPickup}
                className="px-5 py-2 bg-[#0c0a09] text-white rounded text-xs font-medium hover:bg-neutral-800 transition-colors shadow-sm cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 3. CASHIER SECTION
// ==========================================

interface CashierSectionProps {
  getFeatureFlag: (key: string) => boolean;
  handleFeatureToggle: (key: string, currentActive: boolean) => void;
}

const CASHIER_FEATURES_CONFIG = [
  {
    key: "show_table_tab_in_cashier",
    title: "Show table tab in Cashier",
    description: "Enable this feature to display restaurant tables on the cashier screen. Turn it off to hide table views from the cashier interface.",
  },
  {
    key: "show_member_number_on_cashier_card",
    title: "Member count input",
    description: "Turn this on to record and track the number of guests for each table through the cashier screen.",
  },
  {
    key: "show_table_on_cashier_card",
    title: "Include tables on cashier card",
    description: "Add table details to the cashier card for improved management and convenience.",
  },
  {
    key: "show_waiter_on_cashier_card",
    title: "Waiter details on cashier card",
    description: "Add waiter information to the cashier card for better order tracking.",
  },
  {
    key: "skip_payment_on_cashier_card",
    title: "Cashier skip payment",
    description: "Enable a feature to skip payments in cashier card for quicker order handling and post-paid settlement.",
  },
  {
    key: "skip_phone_number_required",
    title: "Phone number not required",
    description: "Allow cashiers to proceed without entering a customer's phone number.",
  },
];

function CashierSection({ getFeatureFlag, handleFeatureToggle }: CashierSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredFeatures = CASHIER_FEATURES_CONFIG.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.title.toLowerCase().includes(q) ||
      item.key.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden">
        {/* Card Header & Search Bar */}
        <div className="sticky top-0 z-10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e7e5e4] bg-[#fdf8f7]/95 backdrop-blur-sm">
          <div className="max-w-xl">
            <h3 className="text-base font-semibold text-[#141010]">
              POS Terminal Customization
            </h3>
            <p className="text-xs text-[#5e5e5e] mt-0.5">
              Control operational fields, required inputs, and visual ticket cards visible at the cashier terminal.
            </p>
          </div>
          {/* Search Bar Input */}
          <div className="relative min-w-[240px] sm:w-72">
            <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5e5e5e]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cashier features..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-[#e7e5e4] rounded-md text-xs text-[#141010] placeholder:text-[#5e5e5e] focus:outline-none focus:border-[#0c0a09] transition-colors"
            />
          </div>
        </div>

        {/* Feature Rows */}
        <div className="divide-y divide-[#e7e5e4]/60">
          {filteredFeatures.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#5e5e5e]">
              No cashier features matching "{searchQuery}"
            </div>
          ) : (
            filteredFeatures.map((item) => {
              const active = getFeatureFlag(item.key);
              return (
                <div
                  key={item.key}
                  className="p-5 transition-colors flex items-start justify-between gap-6 hover:bg-neutral-50/50"
                >
                  <div className="flex-1 pr-4">
                    <div className="flex items-center gap-2.5 mb-1 flex-wrap">
                      <span className="text-sm font-semibold text-[#141010] font-sans">{item.title}</span>
                      <span className="px-2 py-0.5 bg-[#f1edec] text-[#5e5e5e] rounded text-[10px] tracking-wider font-mono">
                        {item.key}
                      </span>
                    </div>
                    <p className="text-xs text-[#5e5e5e] leading-relaxed max-w-2xl">{item.description}</p>
                  </div>
                  <Switch
                    checked={active}
                    onChange={() => handleFeatureToggle(item.key, active)}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 4. KITCHEN & KDS PRINTING SECTION
// ==========================================

export interface KdsFeatureConfigItem {
  key: string;
  title: string;
  category: "Ticket Header & Identification" | "Items & Preparation" | "Automation & Hardware";
  description: string;
  defaultActive: boolean;
}

export const KDS_FEATURES_CONFIG: KdsFeatureConfigItem[] = [
  // 1. Ticket Header & Details
  {
    key: "kds_print_waiter_name",
    title: "Show Waiter / Server Name",
    category: "Ticket Header & Identification",
    description: "Display the server who took the order on the printed KOT so line cooks know who to call.",
    defaultActive: true,
  },
  {
    key: "kds_print_guest_count",
    title: "Show Guest Count (Pax)",
    category: "Ticket Header & Identification",
    description: "Print the number of seated guests to assist line cooks with bread portions and meal timing.",
    defaultActive: false,
  },
  {
    key: "kds_print_customer_info",
    title: "Show Customer Name & Phone",
    category: "Ticket Header & Identification",
    description: "Include customer contact details on takeaway and delivery kitchen tickets for packaging verification.",
    defaultActive: false,
  },
  {
    key: "kds_print_order_type",
    title: "Highlight Order Type Badge",
    category: "Ticket Header & Identification",
    description: "Print high-contrast tags ([DINE-IN], [TAKEAWAY], [DELIVERY]) to immediately orient the kitchen line.",
    defaultActive: true,
  },
  {
    key: "kds_print_timestamp",
    title: "Show Fired Time & Seconds",
    category: "Ticket Header & Identification",
    description: "Include exact timestamp (HH:MM:SS) so expeditor and kitchen management can monitor ticket age and prep lead times.",
    defaultActive: true,
  },

  // 2. Items & Preparation
  {
    key: "kds_print_item_modifiers",
    title: "Show Item Modifiers & Variants",
    category: "Items & Preparation",
    description: "Print indented item modifiers (e.g. Extra Spicy, Less Oil, Jain) beneath each dish description.",
    defaultActive: true,
  },
  {
    key: "kds_print_special_notes",
    title: "Show Custom Cooking Notes",
    category: "Items & Preparation",
    description: "Print custom kitchen instructions and chef preparation requests entered by the waiter or guest.",
    defaultActive: true,
  },
  {
    key: "kds_print_show_prices",
    title: "Print Prices on KOT",
    category: "Items & Preparation",
    description: "Include individual item prices and subtotal on the ticket (turned OFF by default for standard restaurant KOTs).",
    defaultActive: false,
  },
  {
    key: "kds_print_combo_breakdown",
    title: "Expand Combo / Meal Components",
    category: "Items & Preparation",
    description: "Print individual combo components indented under the parent combo package for assembly cooks.",
    defaultActive: true,
  },

  // 3. Automation & Hardware
  {
    key: "kds_auto_print_on_fire",
    title: "Auto-Print KOT on Order Fired",
    category: "Automation & Hardware",
    description: "Automatically dispatch and print KOT ticket to physical kitchen printer when an order arrives on KDS.",
    defaultActive: false,
  },
];

interface KdsPrintingSectionProps {
  getFeatureFlag: (key: string) => boolean;
  handleFeatureToggle: (key: string, currentActive: boolean) => void;
}

function KdsPrintingSection({ getFeatureFlag, handleFeatureToggle }: KdsPrintingSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [showLivePreview, setShowLivePreview] = useState(true);

  const categories = [
    "All",
    "Ticket Header & Identification",
    "Items & Preparation",
    "Automation & Hardware",
  ];

  const filteredFeatures = KDS_FEATURES_CONFIG.filter((item) => {
    const matchesCategory =
      selectedCategory === "All" || item.category === selectedCategory;
    if (!matchesCategory) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.title.toLowerCase().includes(q) ||
      item.key.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  // Sample order for Live KOT Thermal Preview
  const sampleKotOrder: KotOrder = useMemo(
    () => ({
      orderNumber: "ORD#1042",
      tokenNumber: "18",
      kotNumber: "KOT-02",
      orderType: "Dine In",
      table: {
        number: "T-04",
        name: "Table 4",
        sectionName: "AC Hall",
      },
      serverName: "Rahul Sharma",
      waiterName: "Rahul Sharma",
      guestCount: 4,
      customerName: "Priya Sharma",
      customerPhone: "+91 98765 11223",
      stationName: "Main Kitchen",
      createdAt: new Date(),
      firedAt: new Date(),
      specialNotes: "Severe peanut & tree nut allergy",
      allergies: ["Peanuts / Tree Nuts"],
      items: [
        {
          itemName: "Paneer Tikka Butter Masala",
          quantity: 2,
          itemPrice: 32000,
          display_item_price: "Rs.320.00",
          courseName: "Main Course",
          categoryName: "Curries",
          customizations: [
            { optionName: "Extra Spicy", groupName: "Spice Level" },
            { optionName: "Less Oil", groupName: "Oil" },
          ],
          notes: "Cook gravy thick, green chutney on side",
          allergies: [],
        },
        {
          itemName: "Butter Naan",
          quantity: 4,
          itemPrice: 5500,
          display_item_price: "Rs.55.00",
          courseName: "Breads",
          categoryName: "Tandoor",
        },
        {
          itemName: "Executive Veg Thali Combo",
          quantity: 1,
          itemPrice: 35000,
          display_item_price: "Rs.350.00",
          courseName: "Combos",
          subItems: [
            { name: "Dal Makhani (Small)", quantity: 1 },
            { name: "Paneer Sabzi (Small)", quantity: 1 },
            { name: "Jeera Rice", quantity: 1 },
          ],
        },
      ],
    }),
    [],
  );

  const previewKotString = useMemo(() => {
    return generateDefxKotPlainString(sampleKotOrder, getFeatureFlag, 44);
  }, [sampleKotOrder, getFeatureFlag]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="bg-white border border-[#e7e5e4] rounded-lg shadow-sm overflow-hidden">
        <div className="p-6 border-b border-[#e7e5e4] bg-[#fdf8f7]/95 backdrop-blur-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-[#141010]">
                Kitchen & KDS Printing Customization
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                ESC/POS Ready
              </span>
            </div>
            <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
              Configure exactly which operational details appear on physical kitchen tickets (KOT) and station screens. Only enabled options are printed on the receipt.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Search Input */}
            <div className="relative min-w-[220px] sm:w-64">
              <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5e5e5e]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search KDS printing options..."
                className="w-full pl-10 pr-4 py-2 bg-white border border-[#e7e5e4] rounded-md text-xs text-[#141010] placeholder:text-[#5e5e5e] focus:outline-none focus:border-[#0c0a09] transition-colors"
              />
            </div>

            {/* Toggle Live Preview Button */}
            <button
              type="button"
              onClick={() => setShowLivePreview(!showLivePreview)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer border transition-all flex items-center gap-2 shadow-xs select-none ${
                showLivePreview
                  ? "bg-[#1c1917] text-white border-[#1c1917] hover:bg-[#292524]"
                  : "bg-white text-[#1c1917] border-[#d6d3d1] hover:bg-[#faf8f6] hover:border-[#a8a29e]"
              }`}
              style={{
                backgroundColor: showLivePreview ? "#1c1917" : "#ffffff",
                color: showLivePreview ? "#ffffff" : "#1c1917",
              }}
            >
              {showLivePreview ? (
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  style={{ color: "#ffffff" }}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.772M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
                  />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4 shrink-0 text-[#78716c]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                  />
                </svg>
              )}
              <span style={{ color: showLivePreview ? "#ffffff" : "#1c1917" }}>
                {showLivePreview ? "Hide Ticket Preview" : "Show Ticket Preview"}
              </span>
            </button>
          </div>
        </div>

        {/* Category Pills Navigation */}
        <div className="px-6 py-3 bg-[#faf8f6] border-b border-[#e7e5e4] flex items-center gap-2 overflow-x-auto">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            const count =
              cat === "All"
                ? KDS_FEATURES_CONFIG.length
                : KDS_FEATURES_CONFIG.filter((i) => i.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-all shrink-0 ${
                  isSelected
                    ? "bg-[#141010] text-white shadow-sm"
                    : "bg-white text-[#5e5e5e] border border-[#e7e5e4] hover:text-[#141010] hover:bg-stone-50"
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSelected ? "bg-white/20 text-white" : "bg-stone-100 text-[#5e5e5e]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Grid: Feature Rows with Optional Live Thermal Ticket Preview */}
        <div className={`grid ${showLivePreview ? "grid-cols-1 xl:grid-cols-12 gap-0" : "grid-cols-1"}`}>
          {/* Feature Flags List */}
          <div className={`${showLivePreview ? "xl:col-span-7 border-r border-[#e7e5e4]" : "col-span-12"} divide-y divide-[#e7e5e4]/60`}>
            {filteredFeatures.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5e5e5e]">
                No KDS printing features matching "{searchQuery}"
              </div>
            ) : (
              filteredFeatures.map((item) => {
                const active = getFeatureFlag(item.key);
                return (
                  <div
                    key={item.key}
                    className="p-5 hover:bg-neutral-50/60 transition-colors flex items-start justify-between gap-5"
                  >
                    <div className="flex-1 pr-3">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-sm font-semibold text-[#141010] font-sans">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 bg-[#f1edec] text-[#5e5e5e] rounded text-[10px] tracking-wider font-mono">
                          {item.key}
                        </span>
                        <span className="px-2 py-0.5 bg-stone-100 text-[#78716c] rounded text-[10px] font-medium">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#5e5e5e] leading-relaxed max-w-xl">
                        {item.description}
                      </p>
                    </div>
                    <div className="pt-0.5">
                      <Switch
                        checked={active}
                        onChange={() => handleFeatureToggle(item.key, active)}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Live Thermal Receipt Monospace Preview */}
          {showLivePreview && (
            <div className="xl:col-span-5 p-6 bg-[#f7f5f3] flex flex-col items-center justify-start overflow-y-auto max-h-[850px]">
              <div className="w-full max-w-sm">
                <div className="flex items-center justify-between mb-3 text-xs text-[#5e5e5e]">
                  <span className="font-semibold text-[#141010] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    Live 80mm / 44-col Thermal Output
                  </span>
                  <span className="font-mono text-[10px] text-[#78716c]">ESC/POS Simulation</span>
                </div>

                {/* Thermal Ticket Paper Card */}
                <div className="bg-white border border-[#d6d3d1] shadow-md rounded-t-md p-5 font-mono text-[11px] leading-[1.3] text-[#1c1917] whitespace-pre select-text overflow-x-auto relative">
                  {/* Serrated tear line at top */}
                  <div className="absolute top-0 left-0 right-0 h-1 bg-repeat-x border-b border-dashed border-[#a8a29e]" />
                  {previewKotString}
                  {/* Serrated tear blade bottom border */}
                  <div className="mt-4 pt-2 border-t border-dashed border-[#a8a29e] text-center text-[10px] text-[#a8a29e]">
                    --- [ AUTO CUT BLADE ] ---
                  </div>
                </div>

                <p className="text-[11px] text-[#78716c] text-center mt-3 leading-relaxed">
                  Toggle any option on the left to watch this live kitchen ticket adapt in real time!
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 5. PAYMENT GATEWAY SELECTION SECTION
// ==========================================

interface PaymentGatewaySectionProps {
  org: any;
  showToast: (text: string, type?: "success" | "error") => void;
}

function PaymentGatewaySection({ org, showToast }: PaymentGatewaySectionProps) {
  const router = useRouter();
  const gatewayData = useQuery(
    api.paymentGateways.getActivePaymentGateway,
    org?._id ? { organizationId: org._id } : {}
  );
  const setActiveGatewayMutation = useMutation(api.paymentGateways.setActivePaymentGateway);

  const [pendingGateway, setPendingGateway] = useState<"razorpay" | "stripe" | "phonepe" | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);

  const activeGateway = gatewayData?.activeGateway ?? (org?.activePaymentGateway as "razorpay" | "stripe" | "phonepe" | null) ?? null;
  const razorpayConn = gatewayData?.razorpay;
  const stripeConn = gatewayData?.stripe;
  const phonepeConn = gatewayData?.phonepe;

  const isRazorpayConnected = Boolean(
    razorpayConn?.status === "connected" ||
    (org?.razorPayKeyId && org?.razorPayApiKey)
  );
  const isStripeConnected = Boolean(
    stripeConn?.status === "connected" ||
    (org?.stripePublishableKey && org?.stripeSecretKey)
  );
  const isPhonePeConnected = Boolean(phonepeConn?.status === "connected");

  const handleActivateClick = (target: "razorpay" | "stripe" | "phonepe") => {
    if (target === "razorpay" && !isRazorpayConnected) {
      showToast("Cannot activate Razorpay: gateway is not connected. Please connect credentials first.", "error");
      return;
    }
    if (target === "stripe" && !isStripeConnected) {
      showToast("Cannot activate Stripe: gateway is not connected. Please connect credentials first.", "error");
      return;
    }
    if (target === "phonepe" && !isPhonePeConnected) {
      showToast("Cannot activate PhonePe: gateway is not connected. Please connect credentials in Marketplace first.", "error");
      return;
    }

    if (activeGateway === target) {
      return;
    }

    // If switching from one active gateway to another, prompt confirmation
    if (activeGateway && activeGateway !== target) {
      setPendingGateway(target);
      return;
    }

    executeActivation(target);
  };

  const getGatewayDisplayName = (g: string | null) => {
    if (g === "stripe") return "Stripe";
    if (g === "phonepe") return "PhonePe PG";
    if (g === "razorpay") return "Razorpay";
    return "None";
  };

  const executeActivation = async (provider: "razorpay" | "stripe" | "phonepe" | "none") => {
    setIsSwitching(true);
    try {
      await setActiveGatewayMutation({
        organizationId: org?._id,
        provider,
      });
      showToast(
        provider === "none"
          ? "Customer online payment gateway deactivated."
          : `Active customer payment gateway switched to ${getGatewayDisplayName(provider)}.`
      );
      setPendingGateway(null);
    } catch (err: any) {
      showToast(err.message || "Failed to update payment gateway selection", "error");
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl pb-12 font-sans">
      {/* Header Description */}
      <div className="p-5 bg-white border border-[#e7e5e4] rounded-lg shadow-xs">
        <div className="flex items-center gap-2.5 mb-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#141010]" />
          <h2 className="text-base font-semibold text-[#141010] tracking-tight">
            Customer Checkout Gateway Selection
          </h2>
        </div>
        <p className="text-xs text-[#5e5e5e] leading-relaxed">
          Configure which connected payment gateway is used for online customer ordering and tableside checkout in pos-user.
          Only one primary payment gateway can be active at a time for your store. Historical transactions, refunds, and payouts remain fully accessible regardless of the active selection.
        </p>
      </div>

      {/* Neither Connected Warning */}
      {!isRazorpayConnected && !isStripeConnected && !isPhonePeConnected && (
        <div className="p-5 bg-[#fff8f5] border border-[#e0d8d5] rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-[#faebe3] text-[#9e2a2b] flex items-center justify-center shrink-0 mt-0.5">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#141010]">No Payment Gateways Connected</p>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                Connect your PhonePe, Razorpay, or Stripe merchant account through the Marketplace before selecting a primary gateway.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => router.push("/marketplace?category=Payments")}
              className="px-3 py-1.5 bg-[#141010] text-white rounded text-xs font-semibold hover:bg-black transition-colors cursor-pointer"
            >
              Open Marketplace
            </button>
          </div>
        </div>
      )}

      {/* Gateway Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* ============================================================ */}
        {/* CARD 1: RAZORPAY */}
        {/* ============================================================ */}
        <div
          className={`p-6 bg-white rounded-lg border transition-all relative flex flex-col justify-between ${
            activeGateway === "razorpay"
              ? "border-[#141010] ring-1 ring-[#141010] shadow-sm"
              : "border-[#e7e5e4] hover:border-[#a8a29e]"
          }`}
        >
          {activeGateway === "razorpay" && (
            <span className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#141010] text-white uppercase tracking-wider">
              <svg className="w-3 h-3 text-white" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Active Gateway
            </span>
          )}

          <div>
            {/* Header info */}
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-[#141010] text-white flex items-center justify-center font-bold text-base font-serif shadow-xs">
                R
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#141010]">Razorpay</h3>
                <p className="text-[11px] text-[#78716c]">UPI, Indian Credit/Debit Cards, Netbanking & Wallets</p>
              </div>
            </div>

            {/* Status pills */}
            <div className="flex items-center gap-2 mb-4">
              {isRazorpayConnected ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#ecfdf5] border border-[#a7f3d0] text-emerald-800 text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-100 border border-stone-200 text-[#78716c] text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                  Not Connected
                </span>
              )}

              {isRazorpayConnected && (
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${
                  razorpayConn?.accountMode === "live"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}>
                  {razorpayConn?.accountMode === "live" ? "Live Mode" : "Test Mode"}
                </span>
              )}
            </div>

            {/* Merchant Details */}
            <div className="space-y-1.5 py-3 border-t border-b border-[#f5f5f4] text-xs text-[#5e5e5e] mb-4">
              <div className="flex justify-between">
                <span>Account Name:</span>
                <span className="font-mono text-[#141010] font-medium">
                  {razorpayConn?.merchantName || org?.name || "Connected Merchant"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Account ID:</span>
                <span className="font-mono text-[#141010]">
                  {razorpayConn?.maskedKeyId || (org?.razorPayKeyId ? `rzp_...${org.razorPayKeyId.slice(-4)}` : "—")}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Supported Currencies:</span>
                <span className="text-[#141010]">India (INR ₹)</span>
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="pt-2">
            {activeGateway === "razorpay" ? (
              <div className="w-full py-2.5 bg-[#f5f5f4] text-[#141010] border border-[#e7e5e4] rounded text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Currently Active Checkout Gateway
              </div>
            ) : isRazorpayConnected ? (
              <button
                type="button"
                onClick={() => handleActivateClick("razorpay")}
                disabled={isSwitching}
                className="w-full py-2.5 bg-[#141010] text-white hover:bg-black rounded text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>Select as Active Gateway</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/marketplace?category=Payments")}
                className="w-full py-2.5 border border-[#e7e5e4] bg-[#fafaf9] text-[#141010] hover:bg-white rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 text-[#78716c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                <span>Connect in Marketplace</span>
              </button>
            )}
          </div>
        </div>

        {/* ============================================================ */}
        {/* CARD 2: STRIPE */}
        {/* ============================================================ */}
        <div
          className={`p-6 bg-white rounded-lg border transition-all relative flex flex-col justify-between ${
            activeGateway === "stripe"
              ? "border-[#141010] ring-1 ring-[#141010] shadow-sm"
              : "border-[#e7e5e4] hover:border-[#a8a29e]"
          }`}
        >
          {activeGateway === "stripe" && (
            <span className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#141010] text-white uppercase tracking-wider">
              <svg className="w-3 h-3 text-white" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Active Gateway
            </span>
          )}

          <div>
            {/* Header info */}
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-[#141010] text-white flex items-center justify-center font-bold text-base font-serif shadow-xs">
                S
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#141010]">Stripe</h3>
                <p className="text-[11px] text-[#78716c]">Global Credit/Debit Cards, Apple Pay, Google Pay</p>
              </div>
            </div>

            {/* Status pills */}
            <div className="flex items-center gap-2 mb-4">
              {isStripeConnected ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#ecfdf5] border border-[#a7f3d0] text-emerald-800 text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-100 border border-stone-200 text-[#78716c] text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                  Not Connected
                </span>
              )}

              {isStripeConnected && (
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${
                  stripeConn?.accountMode === "live"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}>
                  {stripeConn?.accountMode === "live" ? "Live Mode" : "Test Mode"}
                </span>
              )}
            </div>

            {/* Merchant Details */}
            <div className="space-y-1.5 py-3 border-t border-b border-[#f5f5f4] text-xs text-[#5e5e5e] mb-4">
              <div className="flex justify-between">
                <span>Account Name:</span>
                <span className="font-mono text-[#141010] font-medium">
                  {stripeConn?.merchantName || org?.name || "Connected Merchant"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Account ID:</span>
                <span className="font-mono text-[#141010]">
                  {stripeConn?.providerAccountId || (org?.stripePublishableKey ? `pk_...${org.stripePublishableKey.slice(-4)}` : "—")}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Supported Currencies:</span>
                <span className="text-[#141010]">Multi-Currency (USD, EUR, GBP, INR)</span>
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="pt-2">
            {activeGateway === "stripe" ? (
              <div className="w-full py-2.5 bg-[#f5f5f4] text-[#141010] border border-[#e7e5e4] rounded text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Currently Active Checkout Gateway
              </div>
            ) : isStripeConnected ? (
              <button
                type="button"
                onClick={() => handleActivateClick("stripe")}
                disabled={isSwitching}
                className="w-full py-2.5 bg-[#141010] text-white hover:bg-black rounded text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>Select as Active Gateway</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/marketplace/stripe")}
                className="w-full py-2.5 border border-[#e7e5e4] bg-[#fafaf9] text-[#141010] hover:bg-white rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 text-[#78716c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                <span>Connect in Marketplace</span>
              </button>
            )}
          </div>
        </div>

        {/* ============================================================ */}
        {/* CARD 3: PHONEPE */}
        {/* ============================================================ */}
        <div
          className={`p-6 bg-white rounded-lg border transition-all relative flex flex-col justify-between ${
            activeGateway === "phonepe"
              ? "border-[#141010] ring-1 ring-[#141010] shadow-sm"
              : "border-[#e7e5e4] hover:border-[#a8a29e]"
          }`}
        >
          {activeGateway === "phonepe" && (
            <span className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#141010] text-white uppercase tracking-wider">
              <svg className="w-3 h-3 text-white" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Active Gateway
            </span>
          )}

          <div>
            {/* Header info */}
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-[#5f259f] text-white flex items-center justify-center font-bold text-base shadow-xs">
                पे
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#141010]">PhonePe PG</h3>
                <p className="text-[11px] text-[#78716c]">Direct UPI Intent, Dynamic QR, NetBanking & Cards</p>
              </div>
            </div>

            {/* Status pills */}
            <div className="flex items-center gap-2 mb-4">
              {isPhonePeConnected ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#ecfdf5] border border-[#a7f3d0] text-emerald-800 text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-100 border border-stone-200 text-[#78716c] text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                  Not Connected
                </span>
              )}

              {isPhonePeConnected && (
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${
                  phonepeConn?.accountMode === "live"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}>
                  {phonepeConn?.accountMode === "live" ? "Live Mode" : "Test Mode"}
                </span>
              )}
            </div>

            {/* Merchant Details */}
            <div className="space-y-1.5 py-3 border-t border-b border-[#f5f5f4] text-xs text-[#5e5e5e] mb-4">
              <div className="flex justify-between">
                <span>Account Name:</span>
                <span className="font-mono text-[#141010] font-medium">
                  {phonepeConn?.merchantName || org?.name || "Connected Merchant"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Merchant ID (MID):</span>
                <span className="font-mono text-[#141010]">
                  {phonepeConn?.providerAccountId || phonepeConn?.maskedKeyId || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Supported Currencies:</span>
                <span className="text-[#141010]">India (INR ₹)</span>
              </div>
            </div>
          </div>

          {/* Action button */}
          <div className="pt-2">
            {activeGateway === "phonepe" ? (
              <div className="w-full py-2.5 bg-[#f5f5f4] text-[#141010] border border-[#e7e5e4] rounded text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Currently Active Checkout Gateway
              </div>
            ) : isPhonePeConnected ? (
              <button
                type="button"
                onClick={() => handleActivateClick("phonepe")}
                disabled={isSwitching}
                className="w-full py-2.5 bg-[#141010] text-white hover:bg-black rounded text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>Select as Active Gateway</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/marketplace?category=Payments")}
                className="w-full py-2.5 border border-[#e7e5e4] bg-[#fafaf9] text-[#141010] hover:bg-white rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 text-[#78716c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                <span>Connect in Marketplace</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Gateway Switch */}
      {pendingGateway && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white border border-[#e7e5e4] rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#141010]">
                  Switch Active Payment Gateway?
                </h3>
                <p className="text-xs text-[#78716c]">
                  Active checkout gateway will change to {getGatewayDisplayName(pendingGateway)}.
                </p>
              </div>
            </div>

            <p className="text-xs text-[#5e5e5e] leading-relaxed">
              Switching from <strong>{getGatewayDisplayName(activeGateway)}</strong> to{" "}
              <strong>{getGatewayDisplayName(pendingGateway)}</strong> will immediately route all customer checkouts in <code>pos-user</code> through {getGatewayDisplayName(pendingGateway)}.
              Historical payments, refunds, and reconciliation data for your previous gateway will remain fully preserved in your ledger.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingGateway(null)}
                disabled={isSwitching}
                className="px-4 py-2 border border-[#e7e5e4] text-[#141010] hover:bg-[#fafaf9] rounded text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeActivation(pendingGateway)}
                disabled={isSwitching}
                className="px-4 py-2 bg-[#141010] hover:bg-black text-white rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSwitching ? "Activating..." : `Activate ${getGatewayDisplayName(pendingGateway)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
