"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  BurnPassTheme,
  LoyaltyBurnWizardState,
  clearLoyaltyBurnWizardDraftStorage,
} from "./LoyaltyBurnWizardContext";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

export interface BurnMenuItemOption {
  id: string;
  name: string;
  category: string;
  price: number;
  icon: string;
  imageUrl?: string;
}

export interface BurnCategoryOption {
  name: string;
  count: number;
  icon: string;
}

export const FALLBACK_BURN_MENU_ITEMS: BurnMenuItemOption[] = [
  {
    id: "item-1",
    name: "Artisan Cold Coffee",
    category: "Beverages",
    price: 180,
    icon: "local_cafe",
  },
  {
    id: "item-2",
    name: "Belgian Chocolate Souffle",
    category: "Desserts",
    price: 260,
    icon: "cake",
  },
  {
    id: "item-3",
    name: "Truffle Mushroom Pasta",
    category: "Mains",
    price: 450,
    icon: "dinner_dining",
  },
  {
    id: "item-4",
    name: "Crispy Lotus Stem",
    category: "Starters",
    price: 290,
    icon: "tapas",
  },
  {
    id: "item-5",
    name: "Farmhouse Woodfired Pizza",
    category: "Mains",
    price: 380,
    icon: "local_pizza",
  },
  {
    id: "item-6",
    name: "Classic Butter Croissant",
    category: "Bakery",
    price: 150,
    icon: "bakery_dining",
  },
];

function getBurnCategoryIcon(catName: string): string {
  const n = catName.toLowerCase();
  if (
    n.includes("drink") ||
    n.includes("bev") ||
    n.includes("coffee") ||
    n.includes("tea")
  ) {
    return "local_cafe";
  }
  if (
    n.includes("dessert") ||
    n.includes("sweet") ||
    n.includes("cake") ||
    n.includes("bakery")
  ) {
    return "cake";
  }
  if (n.includes("pizza")) return "local_pizza";
  if (n.includes("burger") || n.includes("snack") || n.includes("starter")) {
    return "fastfood";
  }
  if (
    n.includes("wine") ||
    n.includes("bar") ||
    n.includes("alcohol") ||
    n.includes("liquor")
  ) {
    return "local_bar";
  }
  return "restaurant_menu";
}

export function isAlcoholCategoryName(catName: string): boolean {
  const n = catName.toLowerCase();
  return (
    n.includes("alcohol") ||
    n.includes("bar") ||
    n.includes("liquor") ||
    n.includes("wine") ||
    n.includes("beer") ||
    n.includes("cocktail") ||
    n.includes("spirits")
  );
}

export function useBurnMenuCatalog(organizationId: string | undefined) {
  const menuData = useQuery(
    api.menu.getOrganizationMenu,
    organizationId ? { organizationId: organizationId as any, allMenus: true } : "skip",
  );

  return useMemo(() => {
    const hasReal =
      Array.isArray(menuData) &&
      menuData.length > 0 &&
      Boolean((menuData[0] as any)?.category);

    if (hasReal) {
      const itemsMap = new Map<string, BurnMenuItemOption>();
      const categories: BurnCategoryOption[] = [];

      for (const group of menuData as any[]) {
        if (!group?.category) continue;
        const catName = group.category.name || "General";
        const catItems = Array.isArray(group.category.items)
          ? group.category.items
          : [];
        categories.push({
          name: catName,
          count: catItems.length,
          icon: getBurnCategoryIcon(catName),
        });

        for (const ci of catItems) {
          const itm = ci?.item;
          if (!itm) continue;
          const itemId = String(itm._id || itm.id);
          if (!itemsMap.has(itemId)) {
            const rawPrice =
              parseFloat(itm.display_price) ||
              (typeof itm.price === "number" ? itm.price / 100 : 0);
            itemsMap.set(itemId, {
              id: itemId,
              name: itm.name || "Menu Item",
              category: catName,
              price: rawPrice,
              icon: getBurnCategoryIcon(catName),
              imageUrl:
                typeof itm.imageUrl === "string" && itm.imageUrl.trim()
                  ? itm.imageUrl
                  : typeof itm.image_url === "string" && itm.image_url.trim()
                    ? itm.image_url
                    : undefined,
            });
          }
        }
      }

      const items = Array.from(itemsMap.values());
      return {
        isLiveMenu: true,
        items: items.length > 0 ? items : FALLBACK_BURN_MENU_ITEMS,
        categories:
          categories.length > 0
            ? categories
            : buildFallbackCategories(FALLBACK_BURN_MENU_ITEMS),
      };
    }

    return {
      isLiveMenu: false,
      items: FALLBACK_BURN_MENU_ITEMS,
      categories: buildFallbackCategories(FALLBACK_BURN_MENU_ITEMS),
    };
  }, [menuData]);
}

function buildFallbackCategories(
  items: BurnMenuItemOption[],
): BurnCategoryOption[] {
  const counts: Record<string, number> = {};
  for (const itm of items) {
    counts[itm.category] = (counts[itm.category] || 0) + 1;
  }
  return Object.entries(counts).map(([name, count]) => ({
    name,
    count,
    icon: getBurnCategoryIcon(name),
  }));
}

export const BURN_WIZARD_STEPS = [
  { step: 1, code: "Step 01", label: "Reward Type" },
  { step: 2, code: "Step 02", label: "Points Cost" },
  { step: 3, code: "Step 03", label: "Tier Access" },
  { step: 4, code: "Step 04", label: "Limits & Rules" },
  { step: 5, code: "Step 05", label: "Dates & Validity" },
  { step: 6, code: "Step 06", label: "Check & Launch" },
] as const;

export const PASS_THEME_STYLES: Record<
  BurnPassTheme,
  {
    name: string;
    swatch: string;
    cardBg: string;
    accentPill: string;
    border: string;
    mutedText: string;
  }
> = {
  noir: {
    name: "Noir Signature",
    swatch: "#0c0a09",
    cardBg: "bg-gradient-to-br from-[#0c0a09] via-[#1c1917] to-[#292524] text-white",
    accentPill: "bg-white/15 text-amber-200 border border-white/15",
    border: "border-stone-800",
    mutedText: "text-stone-300",
  },
  amber: {
    name: "Amber Gold",
    swatch: "#904d00",
    cardBg: "bg-gradient-to-br from-[#451a03] via-[#78350f] to-[#904d00] text-white",
    accentPill: "bg-amber-200/20 text-amber-100 border border-amber-200/30",
    border: "border-amber-900/50",
    mutedText: "text-amber-100/80",
  },
  emerald: {
    name: "Emerald Reserve",
    swatch: "#064e3b",
    cardBg: "bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#065f46] text-white",
    accentPill: "bg-emerald-200/15 text-emerald-100 border border-emerald-200/25",
    border: "border-emerald-900/50",
    mutedText: "text-emerald-100/80",
  },
  navy: {
    name: "Royal Navy",
    swatch: "#1e293b",
    cardBg: "bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] text-white",
    accentPill: "bg-sky-200/15 text-sky-100 border border-sky-200/25",
    border: "border-slate-700",
    mutedText: "text-slate-300",
  },
};

interface BurnPassPreviewCardProps {
  state: LoyaltyBurnWizardState;
  currencySymbol: string;
  catalogItems: BurnMenuItemOption[];
  orgId?: string;
}

export function BurnPassPreviewCard({
  state,
  currencySymbol,
  catalogItems,
  orgId,
}: BurnPassPreviewCardProps) {
  const master = useLoyaltyMasterSettings(orgId);
  const theme = PASS_THEME_STYLES[state.passTheme] || PASS_THEME_STYLES.noir;
  const isDiscount = state.rewardCategory === "discount_reward";

  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );

  const heroValueText = useMemo(() => {
    if (isDiscount) {
      const val = Number(state.discountValue) || 0;
      return state.discountMode === "percentage"
        ? `${val}% OFF`
        : `${currencySymbol}${val.toLocaleString()} OFF`;
    }
    if (state.itemSelectionMode === "multi_choice_bundle") {
      return `Pick Any ${state.bundlePickCount || 2} Free`;
    }
    if (state.itemSelectionMode === "from_category") {
      return state.selectedCategoryNames.length > 0
        ? `Complimentary ${state.selectedCategoryNames[0]}`
        : "Complimentary Category Pick";
    }
    return selectedItems.length > 0
      ? selectedItems[0].name
      : "Complimentary Signature Item";
  }, [
    isDiscount,
    state.discountValue,
    state.discountMode,
    state.itemSelectionMode,
    state.bundlePickCount,
    state.selectedCategoryNames,
    selectedItems,
    currencySymbol,
  ]);

  const pointsValueCurrency = master.pointsToCurrency(state.pointsCost || 0);
  const firstItemWithImage = selectedItems.find((i) => i.imageUrl);
  const previewBannerUrl =
    !isDiscount && state.visualAssetSource === "custom_banner" && state.customAssetUrl.trim()
      ? state.customAssetUrl.trim()
      : !isDiscount && firstItemWithImage?.imageUrl
        ? firstItemWithImage.imageUrl
        : undefined;

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#e7e5e4] p-5">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-stone-100">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#0c0a09] text-[19px]">
            fact_check
          </span>
          <h3 className="font-serif text-base sm:text-lg font-bold text-[#0c0a09]">
            Live Diner Wallet Pass
          </h3>
        </div>
        <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-stone-100 px-2 py-0.5 rounded">
          {isDiscount ? "DISCOUNT" : "ITEM"}
        </span>
      </div>

      <div
        className={`relative rounded-xl p-4 sm:p-5 shadow-sm overflow-hidden border ${theme.cardBg} ${theme.border}`}
      >
        {previewBannerUrl && (
          <div className="mb-3 h-28 w-full rounded-lg overflow-hidden border border-white/15 bg-black/20">
            <img
              src={previewBannerUrl}
              alt={state.title || "Reward Preview"}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mb-3">
          <span
            className={`text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full ${theme.accentPill}`}
          >
            {state.badgeLabel.trim() ||
              (isDiscount ? "VIP PRIVILEGE" : "MEMBER REWARD")}
          </span>
          <div className="flex items-center gap-1 bg-white text-[#0c0a09] px-2.5 py-0.5 rounded-full shadow-xs">
            <span className="material-symbols-outlined text-[13px] text-amber-600">
              stars
            </span>
            <span className="text-xs font-bold tabular-nums">
              {(state.pointsCost || 0).toLocaleString()} pts
            </span>
          </div>
        </div>

        <p className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-white leading-snug">
          {heroValueText}
        </p>
        <p className="mt-1 text-xs sm:text-sm font-semibold text-white/95 truncate">
          {state.title.trim() || "Untitled Burn Reward"}
        </p>
        <p
          className={`mt-1 text-[11px] leading-relaxed line-clamp-2 ${theme.mutedText}`}
        >
          {state.description.trim() ||
            "Guest presents this pass at POS checkout or QR dining to burn points."}
        </p>

        <div className="mt-3.5 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className={theme.mutedText}>
            {isDiscount
              ? `Min Spend: ${Number(state.minSpendAmount) > 0 ? `${currencySymbol}${Number(state.minSpendAmount).toLocaleString()}` : "None"}`
              : state.itemSelectionMode === "from_category"
                ? `${state.selectedCategoryNames.length} categories`
                : `${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"} linked`}
          </span>
          <span className="font-semibold text-white/90 tabular-nums">
            {`~${currencySymbol}${pointsValueCurrency.toFixed(0)} value`}
          </span>
        </div>
      </div>
    </div>
  );
}

interface LoyaltyBurnWizardFrameProps {
  currentStep: number;
  heading: string;
  subheading: string;
  stepSubtitle: string;
  backHref?: string;
  backLabel?: string;
  isSaving: boolean;
  isPrimaryBusy?: boolean;
  onSaveDraft: () => Promise<void> | void;
  onCancel: () => void;
  onContinue?: () => Promise<void> | void;
  primaryButtonLabel?: string;
  primaryButtonDisabled?: boolean;
  onStepNavigate?: (step: number) => void;
  leftColumn: React.ReactNode;
  rightColumn: React.ReactNode;
  orgId?: string;
  currencySymbol?: string;
  insightText?: string;
}

const STEP_PROGRESS_PCT = [16, 33, 50, 67, 83, 100];

export function LoyaltyBurnWizardFrame({
  currentStep,
  heading,
  subheading,
  stepSubtitle,
  backHref,
  backLabel = "Back",
  isSaving,
  isPrimaryBusy = false,
  onSaveDraft,
  onCancel,
  onContinue,
  primaryButtonLabel = "Continue",
  primaryButtonDisabled = false,
  onStepNavigate,
  leftColumn,
  rightColumn,
  orgId,
  currencySymbol = "₹",
  insightText = "High-perception rewards (200-500 pts) drive repeat dining visits while protecting kitchen food cost.",
}: LoyaltyBurnWizardFrameProps) {
  const master = useLoyaltyMasterSettings(orgId);
  const pct = STEP_PROGRESS_PCT[Math.min(5, Math.max(0, currentStep - 1))];
  const stepsRemaining = Math.max(0, 6 - currentStep);

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Top Breadcrumb & Action Header (matches Earning Rule Setup) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pt-2">
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide mb-1 font-sans">
            <Link
              href="/marketplace"
              className="hover:text-[#0c0a09] transition-colors"
            >
              Marketplace
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">
              chevron_right
            </span>
            <Link
              href="/marketplace/loyalty?tab=burning"
              onClick={() => clearLoyaltyBurnWizardDraftStorage()}
              className="hover:text-[#0c0a09] transition-colors"
            >
              Loyalty &amp; Rewards
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">
              chevron_right
            </span>
            <span className="text-[#0c0a09] font-bold">{stepSubtitle}</span>
            <span className="ml-1 px-2 py-0.5 rounded-full bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4] text-[10px] font-semibold">
              Step {currentStep} of 6
            </span>
          </div>

          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            {heading}
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
            {subheading}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={isSaving || isPrimaryBusy}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-stone-200/80 text-stone-800 shadow-xs hover:bg-stone-50 transition-colors text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">
              bookmark_border
            </span>
            <span>{isSaving ? "Saving..." : "Save for Later"}</span>
          </button>
        </div>
      </div>

      {/* 6-Step Progress Bar (exact Earning Stepper tokens) */}
      <div className="w-full bg-white rounded-xl shadow-xs border border-[#e7e5e4] p-3 sm:p-4 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-3 items-center">
          {BURN_WIZARD_STEPS.map((item) => {
            const isCurrent = item.step === currentStep;
            const isDone = item.step < currentStep;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => onStepNavigate?.(item.step)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-all ${
                  isCurrent
                    ? "bg-[#0c0a09] text-white shadow-xs"
                    : isDone
                      ? "bg-[#ecfdf5] border border-emerald-200/70 text-emerald-800 hover:bg-emerald-100/60 cursor-pointer"
                      : "text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60 hover:bg-[#faf2ee] cursor-pointer"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    isCurrent
                      ? "bg-white text-[#0c0a09]"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-[#e7e5e4] text-[#5e5e5e] font-semibold"
                  }`}
                >
                  {isDone ? (
                    <span className="material-symbols-outlined text-[14px]">
                      check
                    </span>
                  ) : (
                    item.step
                  )}
                </div>
                <div className="min-w-0">
                  <span
                    className={`block text-[9px] uppercase tracking-wider font-bold ${
                      isCurrent
                        ? "opacity-70"
                        : isDone
                          ? "text-emerald-700"
                          : "opacity-60"
                    }`}
                  >
                    {item.code}
                  </span>
                  <span
                    className={`block text-xs truncate ${
                      isCurrent
                        ? "font-semibold"
                        : isDone
                          ? "font-semibold text-emerald-900"
                          : "text-[#5e5e5e] font-medium"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 12-Col Layout (8/4 Split matching Earning Rule Setup) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          {leftColumn}

          {/* Bottom Inline Navigation Bar (matches Earning Rule Setup) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {backHref ? (
              <Link
                href={backHref}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">
                  arrow_back
                </span>
                <span>{backLabel}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onSaveDraft}
                disabled={isSaving || isPrimaryBusy}
                className="px-4 py-2 rounded-lg bg-white border border-stone-200/80 text-stone-800 shadow-xs hover:bg-stone-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save for Later"}
              </button>
              {onContinue && (
                <button
                  type="button"
                  onClick={onContinue}
                  disabled={isPrimaryBusy || primaryButtonDisabled}
                  className="flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-stone-800 text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                >
                  <span>{primaryButtonLabel}</span>
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Sticky Summary & Progress Column (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4 lg:sticky lg:top-6">
          {rightColumn}

          {/* Setup Progress Ring Card */}
          <div className="bg-white rounded-xl p-4 shadow-xs border border-[#e7e5e4] flex items-center gap-3">
            <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
              <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-stone-200"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className="text-[#0c0a09]"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray={`${pct}, 100`}
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <span className="absolute text-[11px] font-bold text-[#0c0a09]">
                {pct}%
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0c0a09]">
                {pct}% Completed
              </p>
              <p className="text-[11px] text-stone-500">
                {stepsRemaining === 0
                  ? "Ready to publish live"
                  : `${stepsRemaining} quick step${stepsRemaining === 1 ? "" : "s"} remaining`}
              </p>
            </div>
          </div>

          {/* Hospitality Insight Card */}
          <div className="bg-[#eff4ff]/60 rounded-xl p-4 border border-blue-100 shadow-xs">
            <div className="flex items-center gap-1.5 text-stone-900 mb-1">
              <span className="material-symbols-outlined text-[18px]">
                lightbulb
              </span>
              <span className="text-[10px] uppercase font-bold tracking-wider">
                Hospitality Insight
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">{insightText}</p>
          </div>

          {/* Master Conversion Tag */}
          <div className="bg-white rounded-xl p-3.5 shadow-xs border border-[#e7e5e4] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center text-stone-900">
                <span className="material-symbols-outlined text-[18px]">
                  payments
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase font-bold tracking-wider text-stone-400">
                  Value of Points
                </span>
                <span className="block text-xs font-semibold text-stone-900">
                  {master.formatRatioLabel(currencySymbol, {
                    unit: "Points",
                    decimals: 2,
                  })}
                </span>
              </div>
            </div>
            <span className="text-[9px] uppercase font-bold tracking-wider bg-stone-100 text-stone-600 px-2 py-0.5 rounded">
              {master.isConfigured ? "Locked Setting" : "Fixed Rate"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
