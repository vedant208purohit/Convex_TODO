"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAction, useMutation, useQuery } from "convex/react";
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

function resolveMenuCatalogImageUrl(ci: any, itm: any): string | undefined {
  const candidates = [
    ci?.item_image_url,
    ci?.item_image_url?.original,
    itm?.item_image_url,
    itm?.imageUrl,
    itm?.image_url,
  ];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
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
              imageUrl: resolveMenuCatalogImageUrl(ci, itm),
            });
          }
        }
      }

      const items = Array.from(itemsMap.values());
      return {
        isLiveMenu: items.length > 0,
        items,
        categories,
      };
    }

    return {
      isLiveMenu: false,
      items: [] as BurnMenuItemOption[],
      categories: [] as BurnCategoryOption[],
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
  { step: 2, code: "Step 02", label: "Reward Details" },
  { step: 3, code: "Step 03", label: "Points Required" },
  { step: 4, code: "Step 04", label: "Availability" },
  { step: 5, code: "Step 05", label: "Redemption" },
  { step: 6, code: "Step 06", label: "Publish" },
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

export function computeCoveredMenuValue(
  state: Pick<
    LoyaltyBurnWizardState,
    | "rewardCategory"
    | "itemSelectionMode"
    | "bundlePickCount"
    | "selectedCategoryNames"
    | "discountMode"
    | "discountValue"
    | "hasMaxCap"
    | "maxDiscountCap"
    | "minSpendAmount"
  >,
  catalogItems: BurnMenuItemOption[],
  selectedItems: BurnMenuItemOption[],
): { amount: number; isRange: boolean } {
  if (state.rewardCategory === "discount_reward") {
    if (state.discountMode === "flat") {
      return { amount: Number(state.discountValue) || 0, isRange: false };
    }
    if (state.hasMaxCap && Number(state.maxDiscountCap) > 0) {
      return { amount: Number(state.maxDiscountCap), isRange: true };
    }
    const minSpend = Number(state.minSpendAmount) || 500;
    return {
      amount: Math.round((minSpend * (Number(state.discountValue) || 0)) / 100),
      isRange: true,
    };
  }

  if (state.itemSelectionMode === "from_category") {
    const pool = catalogItems.filter((i) =>
      state.selectedCategoryNames.includes(i.category),
    );
    if (pool.length === 0) return { amount: 0, isRange: true };
    return {
      amount: Math.max(...pool.map((i) => i.price || 0)),
      isRange: pool.length > 1,
    };
  }

  if (state.itemSelectionMode === "multi_choice_bundle") {
    if (selectedItems.length === 0) return { amount: 0, isRange: true };
    const pickCount = Math.max(1, Number(state.bundlePickCount) || 1);
    const sorted = [...selectedItems]
      .map((i) => i.price || 0)
      .sort((a, b) => b - a);
    const sumTop = sorted
      .slice(0, pickCount)
      .reduce((sum, p) => sum + p, 0);
    return {
      amount: Math.round(sumTop * 100) / 100,
      isRange: selectedItems.length > pickCount,
    };
  }

  // specific_item: sum all checked items together (1 item = exact price, 2+ items = combined total)
  if (selectedItems.length === 0) return { amount: 0, isRange: false };
  const total = selectedItems.reduce((sum, i) => sum + (i.price || 0), 0);
  return {
    amount: Math.round(total * 100) / 100,
    isRange: false,
  };
}

interface BurnPassPreviewCardProps {
  state: LoyaltyBurnWizardState;
  currencySymbol: string;
  catalogItems: BurnMenuItemOption[];
  orgId?: string;
  currentStep?: number;
}

export function BurnPassPreviewCard({
  state,
  currencySymbol,
  catalogItems,
  orgId,
  currentStep = 2,
}: BurnPassPreviewCardProps) {
  const master = useLoyaltyMasterSettings(orgId);
  const theme = PASS_THEME_STYLES[state.passTheme] || PASS_THEME_STYLES.noir;
  const isDiscount = state.rewardCategory === "discount_reward";
  const isStep1 = currentStep === 1;
  const isPointsConfiguredStep = currentStep >= 3;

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
      return `Pick Any ${state.bundlePickCount || 1} Free`;
    }
    if (state.itemSelectionMode === "from_category") {
      if (state.selectedCategoryNames.length === 1) {
        return `Any Item · ${state.selectedCategoryNames[0]}`;
      }
      if (state.selectedCategoryNames.length > 1) {
        return `${state.selectedCategoryNames.slice(0, 2).join(" + ")}${state.selectedCategoryNames.length > 2 ? ` +${state.selectedCategoryNames.length - 2}` : ""}`;
      }
      return "Select Category";
    }
    if (selectedItems.length === 1) {
      return selectedItems[0].name;
    }
    if (selectedItems.length === 2) {
      return `${selectedItems[0].name} or ${selectedItems[1].name}`;
    }
    if (selectedItems.length > 2) {
      return `${selectedItems[0].name}, ${selectedItems[1].name} +${selectedItems.length - 2} more`;
    }
    return "Select Signature Item";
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

  const coveredMenuValue = useMemo(
    () => computeCoveredMenuValue(state, catalogItems, selectedItems),
    [state, catalogItems, selectedItems],
  );
  const maxCoveredItemPrice = coveredMenuValue.amount;

  const mediaSlides = useMemo<Array<{ url: string; label: string }>>(() => {
    if (isDiscount) return [];
    if (state.visualAssetSource === "custom_banner") {
      return state.customAssetUrl.trim()
        ? [
            {
              url: state.customAssetUrl.trim(),
              label: state.title.trim() || "Custom Banner",
            },
          ]
        : [];
    }
    const sourceItems =
      state.itemSelectionMode === "from_category"
        ? catalogItems.filter((i) =>
            state.selectedCategoryNames.includes(i.category),
          )
        : selectedItems;
    return sourceItems
      .filter((i) => Boolean(i.imageUrl))
      .map((i) => ({ url: i.imageUrl!, label: i.name }));
  }, [
    isDiscount,
    state.visualAssetSource,
    state.customAssetUrl,
    state.title,
    state.itemSelectionMode,
    state.selectedCategoryNames,
    catalogItems,
    selectedItems,
  ]);

  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    setSlideIdx(0);
  }, [mediaSlides.length]);

  useEffect(() => {
    if (mediaSlides.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % mediaSlides.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [mediaSlides.length]);

  const activeSlide =
    mediaSlides.length > 0
      ? mediaSlides[slideIdx % mediaSlides.length]
      : undefined;

  const pointsValueCurrency = master.pointsToCurrency(state.pointsCost || 0);

  const discountValNum = Math.max(0, Number(state.discountValue) || 0);
  const discountCapNum =
    state.discountMode === "percentage" &&
    state.hasMaxCap &&
    Number(state.maxDiscountCap) > 0
      ? Number(state.maxDiscountCap)
      : 0;
  const discountMinSpendNum = Math.max(0, Number(state.minSpendAmount) || 0);

  const discountScopeLabel =
    state.discountScope === "specific_categories" &&
    state.eligibleCategories.length > 0
      ? `${state.eligibleCategories.slice(0, 2).join(", ").toUpperCase()} SAVINGS`
      : "DINE-IN FOLIO SAVINGS";

  const autoDiscountTitle =
    state.discountMode === "percentage"
      ? `${discountValNum}% Off Dining Bill${discountCapNum > 0 ? ` (Up to ${currencySymbol}${discountCapNum.toLocaleString()})` : ""}`
      : `${currencySymbol}${discountValNum.toLocaleString()} Off Dining Bill`;

  const autoDiscountDesc = (() => {
    const offStr =
      state.discountMode === "percentage"
        ? `${discountValNum}% off`
        : `${currencySymbol}${discountValNum.toLocaleString()} off`;
    const scopeStr =
      state.discountScope === "specific_categories" &&
      state.eligibleCategories.length > 0
        ? `eligible ${state.eligibleCategories.join(", ")} items`
        : "your total food and beverage bill";
    const minStr =
      discountMinSpendNum > 0
        ? ` on bills above ${currencySymbol}${discountMinSpendNum.toLocaleString()}`
        : "";
    return `Redeem your ${master.currencyName} to enjoy ${offStr} ${scopeStr}${minStr}.`;
  })();

  const isDefaultItemTitle =
    !state.title.trim() ||
    state.title.trim() === "Free Cold Coffee" ||
    state.title.trim() === "Artisan Signature Reward";
  const isDefaultDescription =
    !state.description.trim() ||
    state.description.trim().startsWith(
      "Redeem your loyalty points for a curated dining privilege",
    );

  const discountPreviewTitle =
    isStep1 || isDefaultItemTitle ? autoDiscountTitle : state.title.trim();
  const discountPreviewDesc =
    isStep1 || isDefaultDescription ? autoDiscountDesc : state.description.trim();

  const cardHeadline = useMemo(() => {
    if (isDiscount) return heroValueText;
    if (!isStep1 && state.title.trim()) return state.title.trim();
    if (state.itemSelectionMode === "multi_choice_bundle") {
      return `Pick Any ${state.bundlePickCount || 1} Signature Treat`;
    }
    if (state.itemSelectionMode === "from_category") {
      if (state.selectedCategoryNames.length === 1) {
        return `Free ${state.selectedCategoryNames[0]} Dish`;
      }
      if (state.selectedCategoryNames.length > 1) {
        return `Free Choice Across ${state.selectedCategoryNames.length} Categories`;
      }
      return "Select Menu Category";
    }
    if (selectedItems.length === 1) return selectedItems[0].name;
    if (selectedItems.length > 1) {
      return `${selectedItems.length} Eligible Menu Dishes`;
    }
    return "Select Signature Item";
  }, [
    isDiscount,
    isStep1,
    heroValueText,
    state.title,
    state.itemSelectionMode,
    state.bundlePickCount,
    state.selectedCategoryNames,
    selectedItems,
  ]);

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
        <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-stone-100 px-2 py-0.5 rounded whitespace-nowrap">
          {isDiscount ? "DISCOUNT" : "ITEM"}
        </span>
      </div>

      <div
        className={`relative rounded-xl p-4 sm:p-5 shadow-md overflow-hidden border ${theme.cardBg} ${theme.border}`}
      >
        {/* Top Row: Clean single-line pills */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full whitespace-nowrap ${theme.accentPill}`}
          >
            {state.badgeLabel.trim() ||
              (isDiscount ? "VIP PRIVILEGE" : "MEMBER REWARD")}
          </span>
          {!isPointsConfiguredStep ? (
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/12 text-white/90 border border-white/15 whitespace-nowrap">
              Points in Step 3
            </span>
          ) : (
            <div className="flex items-center gap-1 bg-white text-[#0c0a09] px-2.5 py-0.5 rounded-full shadow-xs whitespace-nowrap">
              <span className="material-symbols-outlined text-[13px] text-amber-600">
                stars
              </span>
              <span className="text-xs font-bold tabular-nums">
                {(state.pointsCost || 0).toLocaleString()} pts
              </span>
            </div>
          )}
        </div>

        {/* Main Card Body */}
        {!isDiscount ? (
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 space-y-3">
            <div className="flex items-start gap-3.5">
              {/* Crisp Dish Thumbnail or Icon (auto-advances smoothly when >1 photo) */}
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-black/25 border border-white/20 flex items-center justify-center shrink-0">
                {activeSlide ? (
                  <img
                    src={activeSlide.url}
                    alt={activeSlide.label}
                    className="w-full h-full object-cover transition-opacity duration-300"
                  />
                ) : (
                  <span className="material-symbols-outlined text-[24px] text-white/75">
                    restaurant
                  </span>
                )}
              </div>

              {/* Clean Non-Truncated Title + Choice Summary + Covered Value */}
              <div className="min-w-0 flex-1">
                <p className="font-serif text-base sm:text-lg font-normal tracking-tight text-white leading-snug">
                  {cardHeadline}
                </p>
                <p className={`mt-1 text-[11px] leading-snug ${theme.mutedText}`}>
                  {state.itemSelectionMode === "multi_choice_bundle"
                    ? selectedItems.length > 0
                      ? `Choose any ${state.bundlePickCount || 1} item${(state.bundlePickCount || 1) === 1 ? "" : "s"} from ${selectedItems.length} eligible choice${selectedItems.length === 1 ? "" : "s"} (${selectedItems.slice(0, 3).map((i) => i.name).join(", ")}${selectedItems.length > 3 ? ", ..." : ""})`
                      : `Choose any ${state.bundlePickCount || 1} complimentary item${(state.bundlePickCount || 1) === 1 ? "" : "s"} from your selected bundle`
                    : state.itemSelectionMode === "from_category"
                      ? state.selectedCategoryNames.length > 0
                        ? `Valid on any 1 item from ${state.selectedCategoryNames.join(", ")}`
                        : "Pick eligible POS categories to unlock"
                      : selectedItems.length > 0
                        ? `Complimentary ${selectedItems.slice(0, 2).map((i) => i.name).join(" or ")}${selectedItems.length > 2 ? ` +${selectedItems.length - 2} more` : ""}`
                        : "Select a POS menu dish to gift for free"}
                </p>
                {maxCoveredItemPrice > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-white/65">
                      COVERED VALUE
                    </span>
                    <span className="text-[11px] font-bold text-amber-200 tabular-nums">
                      {coveredMenuValue.isRange ? "Up to " : ""}
                      {currencySymbol}
                      {maxCoveredItemPrice.toLocaleString()} Menu Free
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Full readable list of selected items or categories (no awkward ... cut-offs) */}
            {state.itemSelectionMode === "from_category" ? (
              state.selectedCategoryNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                  {state.selectedCategoryNames.map((cat) => (
                    <span
                      key={cat}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/12 text-white border border-white/15"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )
            ) : (
              selectedItems.length > 1 && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                  {selectedItems.map((itm) => {
                    const isActivePhoto = activeSlide?.label === itm.name;
                    return (
                      <span
                        key={itm.id}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                          isActivePhoto
                            ? "bg-white text-[#0c0a09] border-white"
                            : "bg-white/10 text-white/90 border-white/15"
                        }`}
                      >
                        {itm.name} ({currencySymbol}
                        {itm.price.toLocaleString()})
                      </span>
                    );
                  })}
                </div>
              )
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white/10 border border-white/15 py-4 px-3.5 text-center">
            <p className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white leading-tight">
              {heroValueText}
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-white/75">
              {discountScopeLabel}
            </p>
            <p className="mt-2 text-xs font-bold text-white/95">
              {discountPreviewTitle}
            </p>
            <p className={`mt-1 text-[11px] leading-relaxed ${theme.mutedText}`}>
              {discountPreviewDesc}
            </p>
          </div>
        )}

        {/* Guest Copy Preview for Item mode */}
        {!isDiscount && (
          <p className={`mt-2.5 text-[11px] leading-relaxed line-clamp-2 ${theme.mutedText}`}>
            {state.description.trim() ||
              "Guests burn points at POS counter checkout or Table QR to redeem."}
          </p>
        )}

        {/* Perforated Footer */}
        <div className="mt-3.5 pt-2.5 border-t border-dashed border-white/20 flex items-center justify-between gap-2 text-[11px]">
          <span className={`flex items-center gap-1.5 ${theme.mutedText}`}>
            <span className="material-symbols-outlined text-[13px]">
              qr_code_2
            </span>
            <span>POS &amp; Table QR</span>
          </span>
          <span className="font-semibold text-white/90 tabular-nums whitespace-nowrap">
            {!isPointsConfiguredStep
              ? isDiscount
                ? `Min: ${Number(state.minSpendAmount) > 0 ? `${currencySymbol}${Number(state.minSpendAmount).toLocaleString()}` : "None"}`
                : state.itemSelectionMode === "from_category"
                  ? `${state.selectedCategoryNames.length} categories`
                  : `${selectedItems.length} item${selectedItems.length === 1 ? "" : "s"} linked`
              : `~${currencySymbol}${pointsValueCurrency.toFixed(0)} value`}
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
            <span>{isSaving ? "Saving..." : "Save as Draft"}</span>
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
                {isSaving ? "Saving..." : "Save as Draft"}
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

interface BurnBannerUploadBoxProps {
  orgId?: string;
  imageUrl: string;
  onUploaded: (url: string) => void;
  onRemove?: () => void;
  compact?: boolean;
}

/**
 * Shared image uploader for Burning Reward promo banners using Convex file storage.
 */
export function BurnBannerUploadBox({
  orgId,
  imageUrl,
  onUploaded,
  onRemove,
  compact = false,
}: BurnBannerUploadBoxProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const createAssetUpload = useAction(api.r2.createAssetUpload);
  const confirmAssetUpload = useAction(api.r2.confirmAssetUpload);
  const getAssetDownloadUrl = useAction(api.r2.getAssetDownloadUrl);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("Please select a PNG, JPG, or WebP image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Banner file size must be 5 MB or smaller.");
      return;
    }
    if (!orgId) {
      setUploadError("Organization not ready yet.");
      return;
    }

    try {
      setIsUploading(true);
      const uploadResult = await createAssetUpload({
        assetType: "general",
        fileName: file.name,
        contentType: file.type || "image/png",
        fileSize: file.size,
        organizationId: orgId as any,
      });

      const resp = await fetch(uploadResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/png" },
        body: file,
      });
      if (!resp.ok) {
        throw new Error(`Upload failed (${resp.status})`);
      }

      await confirmAssetUpload({ assetId: uploadResult.assetId });
      const dl = await getAssetDownloadUrl({ assetId: uploadResult.assetId });
      const publicUrl = dl?.downloadUrl;
      if (!publicUrl) {
        throw new Error("Could not resolve R2 banner URL.");
      }
      onUploaded(publicUrl);
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload banner image.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        aria-label="Upload Reward Banner"
        className="hidden"
      />

      {imageUrl ? (
        <div className="rounded-xl border border-[#e7e5e4] bg-[#faf2ee]/60 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={imageUrl}
              alt="Uploaded Reward Banner"
              className="w-12 h-12 rounded-lg object-cover border border-stone-200 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0c0a09] truncate">
                Custom Banner Uploaded
              </p>
              <p className="text-[11px] text-stone-500">
                Synced to guest wallet pass
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 cursor-pointer disabled:opacity-50"
            >
              {isUploading ? "Uploading..." : "Replace"}
            </button>
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="px-2 py-1.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full rounded-xl border-2 border-dashed border-[#e7e5e4] bg-[#faf2ee]/50 hover:bg-[#faf2ee] hover:border-stone-400 transition-colors flex flex-col items-center justify-center text-center cursor-pointer disabled:opacity-50 ${
            compact ? "px-3 py-3" : "px-4 py-5"
          }`}
        >
          <span className="material-symbols-outlined text-[22px] text-[#0c0a09] mb-1">
            cloud_upload
          </span>
          <span className="text-xs font-bold text-[#0c0a09]">
            {isUploading ? "Uploading Banner..." : "Upload Banner"}
          </span>
          <span className="text-[11px] text-stone-500 mt-0.5">
            PNG, JPG, or WebP up to 5 MB (16:9 or 1:1)
          </span>
        </button>
      )}

      {uploadError && (
        <p role="alert" className="text-[11px] text-rose-700 font-medium">
          {uploadError}
        </p>
      )}
    </div>
  );
}

