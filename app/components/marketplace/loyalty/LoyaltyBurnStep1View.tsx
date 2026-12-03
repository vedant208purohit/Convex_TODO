"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import {
  BurnDiscountMode,
  BurnDiscountScope,
  BurnItemSelectionMode,
  BurnPassTheme,
  BurnRewardCategory,
  BurnVisualAssetSource,
  clearLoyaltyBurnWizardDraftStorage,
  useLoyaltyBurnWizard,
} from "./LoyaltyBurnWizardContext";
import {
  BurnPassPreviewCard,
  LoyaltyBurnWizardFrame,
  PASS_THEME_STYLES,
  isAlcoholCategoryName,
  useBurnMenuCatalog,
} from "./LoyaltyBurnWizardChrome";

const ITEM_MODE_OPTIONS: Array<{
  id: BurnItemSelectionMode;
  title: string;
  desc: string;
  icon: string;
}> = [
  {
    id: "specific_item",
    title: "Specific Menu Item",
    desc: "Redeem for one or more exact signature dishes or drinks.",
    icon: "restaurant",
  },
  {
    id: "from_category",
    title: "From Category",
    desc: "Guest chooses any eligible item inside chosen categories.",
    icon: "category",
  },
  {
    id: "multi_choice_bundle",
    title: "Multi-Choice Bundle",
    desc: "Curated pairing where diner picks N items from a set.",
    icon: "inventory_2",
  },
];

const PASS_THEME_KEYS: BurnPassTheme[] = ["noir", "amber", "emerald", "navy"];

export function LoyaltyBurnStep1View() {
  const router = useRouter();
  const {
    state,
    updateState,
    saveDraftToBackend,
    getStepUrl,
  } = useLoyaltyBurnWizard();

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const currencySymbol = useMemo(
    () => resolveOrganizationCurrency(activeOrg).symbol || "₹",
    [activeOrg],
  );

  const { items: catalogItems, categories, isLiveMenu } = useBurnMenuCatalog(
    activeOrg?._id,
  );

  const [itemSearch, setItemSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isDiscount = state.rewardCategory === "discount_reward";

  const filteredCatalogItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return catalogItems.filter((item) => {
      const matchesCat =
        categoryFilter === "All" || item.category === categoryFilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [catalogItems, categoryFilter, itemSearch]);

  const selectedItems = useMemo(
    () => catalogItems.filter((i) => state.selectedItemIds.includes(i.id)),
    [catalogItems, state.selectedItemIds],
  );

  const handleCategorySwitch = (category: BurnRewardCategory) => {
    setValidationError(null);
    updateState({
      rewardCategory: category,
      badgeLabel:
        state.badgeLabel === "VIP PRIVILEGE" ||
        state.badgeLabel === "MEMBER REWARD" ||
        !state.badgeLabel.trim()
          ? category === "discount_reward"
            ? "VIP PRIVILEGE"
            : "MEMBER REWARD"
          : state.badgeLabel,
    });
  };

  const toggleItemSelection = (itemId: string) => {
    const exists = state.selectedItemIds.includes(itemId);
    const next = exists
      ? state.selectedItemIds.filter((id) => id !== itemId)
      : [...state.selectedItemIds, itemId];
    updateState({ selectedItemIds: next });
  };

  const toggleCategoryName = (catName: string) => {
    const exists = state.selectedCategoryNames.includes(catName);
    const next = exists
      ? state.selectedCategoryNames.filter((c) => c !== catName)
      : [...state.selectedCategoryNames, catName];
    updateState({ selectedCategoryNames: next });
  };

  const toggleDiscountEligibleCategory = (catName: string) => {
    const exists = state.eligibleCategories.includes(catName);
    const next = exists
      ? state.eligibleCategories.filter((c) => c !== catName)
      : [...state.eligibleCategories, catName];
    updateState({ eligibleCategories: next });
  };

  const handleSaveDraft = async () => {
    setStatusNotice(null);
    const savedId = await saveDraftToBackend(1);
    setStatusNotice(
      savedId
        ? "Draft saved to Burning Catalog."
        : "Saved locally (connect Convex session to persist remotely).",
    );
  };

  const handleStepNavigate = async (targetStep: number) => {
    if (targetStep === 1) return;
    const savedId = await saveDraftToBackend(Math.max(1, targetStep));
    router.push(getStepUrl(targetStep, savedId));
  };

  const handleContinue = async () => {
    setValidationError(null);
    if (!state.title.trim()) {
      setValidationError("Please enter a reward title before continuing.");
      return;
    }

    if (isDiscount) {
      const val = Number(state.discountValue);
      if (!Number.isFinite(val) || val <= 0) {
        setValidationError("Enter a discount rate greater than 0.");
        return;
      }
      if (state.discountMode === "percentage" && val > 100) {
        setValidationError("Percentage discount cannot exceed 100%.");
        return;
      }
      if (
        state.discountScope === "specific_categories" &&
        state.eligibleCategories.length === 0
      ) {
        setValidationError(
          "Select at least one eligible menu category for bill deduction.",
        );
        return;
      }
    } else {
      if (
        state.itemSelectionMode === "from_category" &&
        state.selectedCategoryNames.length === 0
      ) {
        setValidationError(
          "Select at least one POS category for Category Item Redemption.",
        );
        return;
      }
      if (
        state.itemSelectionMode !== "from_category" &&
        state.selectedItemIds.length === 0
      ) {
        setValidationError("Select at least one POS menu item to redeem.");
        return;
      }
    }

    const savedId = await saveDraftToBackend(2);
    router.push(getStepUrl(2, savedId));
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

      {/* Section 1: Select Reward Category */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
              Section 01
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
              Choose Burn Reward Category
            </h2>
          </div>
          <span className="text-xs text-stone-500">
            Determines POS checkout fulfillment
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Card 1: Item Redemption (never Free Food or Drink) */}
          <button
            type="button"
            onClick={() => handleCategorySwitch("item_redemption")}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              !isDiscount
                ? "border-[#0c0a09] bg-[#faf2ee] shadow-xs"
                : "border-stone-200/80 bg-white hover:border-stone-300"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  !isDiscount
                    ? "bg-[#0c0a09] text-white"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  redeem
                </span>
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  !isDiscount
                    ? "bg-[#0c0a09] text-white"
                    : "bg-stone-100 text-stone-500"
                }`}
              >
                {!isDiscount ? "Selected" : "Complimentary"}
              </span>
            </div>
            <h3 className="font-serif text-base font-bold text-stone-950">
              Item Redemption
            </h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              Guests burn points for a complimentary menu dish, beverage,
              category pick, or multi-choice bundle.
            </p>
          </button>

          {/* Card 2: Discount Reward */}
          <button
            type="button"
            onClick={() => handleCategorySwitch("discount_reward")}
            className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer ${
              isDiscount
                ? "border-[#0c0a09] bg-[#faf2ee] shadow-xs"
                : "border-stone-200/80 bg-white hover:border-stone-300"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  isDiscount
                    ? "bg-[#0c0a09] text-white"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  percent
                </span>
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isDiscount
                    ? "bg-[#0c0a09] text-white"
                    : "bg-stone-100 text-stone-500"
                }`}
              >
                {isDiscount ? "Selected" : "Folio Off"}
              </span>
            </div>
            <h3 className="font-serif text-base font-bold text-stone-950">
              Discount Reward
            </h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              Deduct a percentage rate or flat {currencySymbol} amount directly
              on the guest&apos;s POS or QR folio.
            </p>
          </button>
        </div>
      </section>

      {/* SCREEN 2 VARIANT: ITEM REDEMPTION */}
      {!isDiscount ? (
        <>
          {/* Section 2: Selection Mode */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                  Section 02
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                  1. Item Selection Mode
                </h2>
              </div>
              <span className="text-xs text-stone-500">
                POS fulfillment behavior
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {ITEM_MODE_OPTIONS.map((opt) => {
                const active = state.itemSelectionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateState({ itemSelectionMode: opt.id })}
                    className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                      active
                        ? "border-[#0c0a09] bg-[#faf2ee] shadow-xs"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className={`material-symbols-outlined text-[18px] ${
                          active ? "text-[#0c0a09]" : "text-stone-500"
                        }`}
                      >
                        {opt.icon}
                      </span>
                      <span className="text-xs font-bold text-stone-950">
                        {opt.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {state.itemSelectionMode === "multi_choice_bundle" && (
              <div className="mt-4 rounded-xl bg-[#faf2ee] border border-stone-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-stone-900">
                    Bundle Pick Count
                  </p>
                  <p className="text-[11px] text-stone-600">
                    Number of dishes/drinks the diner can pick from the checked
                    items below.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateState({
                        bundlePickCount: Math.max(1, (state.bundlePickCount || 2) - 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg border border-stone-300 bg-white font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-10 text-center text-sm font-bold tabular-nums">
                    {state.bundlePickCount || 2}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateState({
                        bundlePickCount: Math.min(10, (state.bundlePickCount || 2) + 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg border border-stone-300 bg-white font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Catalog Picker */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                  Section 03
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                  {state.itemSelectionMode === "from_category"
                    ? "2. Select Eligible Menu Categories"
                    : "2. Link POS Catalog Items"}
                </h2>
              </div>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                  isLiveMenu
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-stone-100 text-stone-600"
                }`}
              >
                {isLiveMenu ? "Live POS Menu Synced" : "Sample Catalog Preview"}
              </span>
            </div>

            {state.itemSelectionMode === "from_category" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {categories.map((cat) => {
                  const selected = state.selectedCategoryNames.includes(cat.name);
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => toggleCategoryName(cat.name)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-3 border text-left transition-all cursor-pointer ${
                        selected
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-stone-200 hover:border-stone-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="material-symbols-outlined text-[18px] text-stone-700">
                          {cat.icon}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-stone-900">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {cat.count} POS items
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          selected
                            ? "bg-[#0c0a09] border-[#0c0a09] text-white"
                            : "border-stone-300 bg-white"
                        }`}
                      >
                        {selected && (
                          <span className="material-symbols-outlined text-[14px]">
                            check
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <span className="material-symbols-outlined text-[18px] text-stone-400 absolute left-3 top-1/2 -translate-y-1/2">
                      search
                    </span>
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Search menu dishes or beverages..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {["All", ...categories.map((c) => c.name)].map((catName) => (
                      <button
                        key={catName}
                        type="button"
                        onClick={() => setCategoryFilter(catName)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          categoryFilter === catName
                            ? "bg-[#0c0a09] text-white"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {catName}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {filteredCatalogItems.map((item) => {
                    const checked = state.selectedItemIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleItemSelection(item.id)}
                        className={`flex items-center justify-between gap-2.5 rounded-xl p-3 border text-left transition-all cursor-pointer ${
                          checked
                            ? "border-[#0c0a09] bg-[#faf2ee]"
                            : "border-stone-200 hover:border-stone-300 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-stone-100 flex items-center justify-center shrink-0 overflow-hidden">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="material-symbols-outlined text-[18px] text-stone-600">
                                {item.icon}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate">
                              {item.category} · {currencySymbol}
                              {item.price.toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                            checked
                              ? "bg-[#0c0a09] border-[#0c0a09] text-white"
                              : "border-stone-300 bg-white"
                          }`}
                        >
                          {checked && (
                            <span className="material-symbols-outlined text-[14px]">
                              check
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Section 4: Visual Pass Asset & Identity */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                  Section 04
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                  3. Visual Pass Asset &amp; Wallet Copy
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {(
                [
                  {
                    id: "pos_item_photo",
                    label: "Live POS Item Photo",
                    desc: "Auto-syncs dish photography from menu catalog.",
                    icon: "photo_library",
                  },
                  {
                    id: "custom_banner",
                    label: "Custom Promo Banner",
                    desc: "Use a seasonal hero image URL for wallet pass.",
                    icon: "wallpaper",
                  },
                ] as Array<{
                  id: BurnVisualAssetSource;
                  label: string;
                  desc: string;
                  icon: string;
                }>
              ).map((src) => {
                const active = state.visualAssetSource === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => updateState({ visualAssetSource: src.id })}
                    className={`rounded-xl p-3.5 border text-left transition-all cursor-pointer ${
                      active
                        ? "border-[#0c0a09] bg-[#faf2ee]"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="material-symbols-outlined text-[18px] text-stone-800">
                        {src.icon}
                      </span>
                      <span className="text-xs font-bold text-stone-950">
                        {src.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600">{src.desc}</p>
                  </button>
                );
              })}
            </div>

            {state.visualAssetSource === "custom_banner" && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Custom Banner Image URL
                </label>
                <input
                  type="url"
                  value={state.customAssetUrl}
                  onChange={(e) => updateState({ customAssetUrl: e.target.value })}
                  placeholder="https://cdn.example.com/promo-pass.jpg"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Reward Title *
                </label>
                <input
                  type="text"
                  value={state.title}
                  onChange={(e) => updateState({ title: e.target.value })}
                  placeholder="e.g. Complimentary Cold Coffee"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Voucher Badge Label
                </label>
                <input
                  type="text"
                  value={state.badgeLabel}
                  onChange={(e) => updateState({ badgeLabel: e.target.value })}
                  placeholder="MEMBER REWARD"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-800 mb-1">
                Guest Description
              </label>
              <textarea
                rows={2}
                value={state.description}
                onChange={(e) => updateState({ description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none resize-none"
              />
            </div>

            <div className="mt-4 pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-700">
                Wallet Pass Theme
              </span>
              <div className="flex items-center gap-2">
                {PASS_THEME_KEYS.map((themeKey) => {
                  const t = PASS_THEME_STYLES[themeKey];
                  const active = state.passTheme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => updateState({ passTheme: themeKey })}
                      title={t.name}
                      aria-label={t.name}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? "border-amber-600 scale-110 ring-2 ring-amber-200"
                          : "border-stone-200"
                      }`}
                      style={{ backgroundColor: t.swatch }}
                    />
                  );
                })}
              </div>
            </div>
          </section>
        </>
      ) : (
        /* SCREEN 3 / SCREEN 4 VARIANT: DISCOUNT REWARD */
        <>
          {/* Section 2: Discount Calculation Mode & Rate */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                  Section 02
                </span>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                  1. Discount Calculation &amp; Guardrails
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {(
                [
                  {
                    id: "percentage",
                    title: "Percentage (%)",
                    desc: "Proportional deduction capped cleanly per order.",
                    icon: "percent",
                  },
                  {
                    id: "flat",
                    title: `Flat Amount (${currencySymbol})`,
                    desc: "Fixed currency credit subtracted from subtotal.",
                    icon: "payments",
                  },
                ] as Array<{
                  id: BurnDiscountMode;
                  title: string;
                  desc: string;
                  icon: string;
                }>
              ).map((m) => {
                const active = state.discountMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateState({ discountMode: m.id })}
                    className={`rounded-xl p-3.5 border text-left transition-all cursor-pointer ${
                      active
                        ? "border-[#0c0a09] bg-[#faf2ee]"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="material-symbols-outlined text-[18px] text-stone-800">
                        {m.icon}
                      </span>
                      <span className="text-xs font-bold text-stone-950">
                        {m.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600">{m.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Discount Rate ({state.discountMode === "percentage" ? "%" : currencySymbol})
                </label>
                <input
                  type="number"
                  min={1}
                  max={state.discountMode === "percentage" ? 100 : undefined}
                  value={state.discountValue}
                  onChange={(e) =>
                    updateState({
                      discountValue:
                        e.target.value === "" ? "" : Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-bold tabular-nums focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>

              {state.discountMode === "percentage" && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-stone-800">
                      Max Cap ({currencySymbol})
                    </label>
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.hasMaxCap}
                        onChange={(e) =>
                          updateState({ hasMaxCap: e.target.checked })
                        }
                        className="accent-[#0c0a09]"
                      />
                      <span>Enable Cap</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min={0}
                    disabled={!state.hasMaxCap}
                    value={state.maxDiscountCap}
                    onChange={(e) =>
                      updateState({
                        maxDiscountCap:
                          e.target.value === "" ? "" : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-bold tabular-nums focus:bg-white focus:border-[#0c0a09] outline-none disabled:opacity-45"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Min F&amp;B Spend ({currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  value={state.minSpendAmount}
                  onChange={(e) =>
                    updateState({
                      minSpendAmount:
                        e.target.value === "" ? "" : Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-sm font-bold tabular-nums focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Identity & Wallet Theme */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="pb-3 mb-4 border-b border-stone-100">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                Section 03
              </span>
              <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                2. Campaign Title, Voucher Badge &amp; Theme
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Campaign Title *
                </label>
                <input
                  type="text"
                  value={state.title}
                  onChange={(e) => updateState({ title: e.target.value })}
                  placeholder="e.g. Executive Folio Privilege"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-1">
                  Voucher Badge
                </label>
                <input
                  type="text"
                  value={state.badgeLabel}
                  onChange={(e) => updateState({ badgeLabel: e.target.value })}
                  placeholder="VIP PRIVILEGE"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-800 mb-1">
                Discount Terms &amp; Description
              </label>
              <textarea
                rows={2}
                value={state.description}
                onChange={(e) => updateState({ description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#fcf8f6] text-xs sm:text-sm focus:bg-white focus:border-[#0c0a09] outline-none resize-none"
              />
            </div>

            <div className="mt-4 pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-700">
                VIP Pass Palette
              </span>
              <div className="flex items-center gap-2">
                {PASS_THEME_KEYS.map((themeKey) => {
                  const t = PASS_THEME_STYLES[themeKey];
                  const active = state.passTheme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => updateState({ passTheme: themeKey })}
                      title={t.name}
                      aria-label={t.name}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? "border-amber-600 scale-110 ring-2 ring-amber-200"
                          : "border-stone-200"
                      }`}
                      style={{ backgroundColor: t.swatch }}
                    />
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 4: Bill Deduction Scope */}
          <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 sm:p-6">
            <div className="pb-3 mb-4 border-b border-stone-100">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-800">
                Section 04
              </span>
              <h2 className="font-serif text-lg sm:text-xl font-bold text-stone-950">
                3. Bill Deduction Scope
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {(
                [
                  {
                    id: "entire_folio",
                    title: "Entire Order Folio",
                    desc: "Applies across all eligible food & non-alcoholic items.",
                  },
                  {
                    id: "specific_categories",
                    title: "Specific Categories",
                    desc: "Restrict discount strictly to checked POS categories.",
                  },
                ] as Array<{
                  id: BurnDiscountScope;
                  title: string;
                  desc: string;
                }>
              ).map((scope) => {
                const active = state.discountScope === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => updateState({ discountScope: scope.id })}
                    className={`rounded-xl p-3.5 border text-left transition-all cursor-pointer ${
                      active
                        ? "border-[#0c0a09] bg-[#faf2ee]"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <p className="text-xs font-bold text-stone-950">
                      {scope.title}
                    </p>
                    <p className="text-[11px] text-stone-600 mt-1">
                      {scope.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {state.discountScope === "specific_categories" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                {categories.map((cat) => {
                  const checked = state.eligibleCategories.includes(cat.name);
                  const isAlcohol = isAlcoholCategoryName(cat.name);
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => toggleDiscountEligibleCategory(cat.name)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 border text-left cursor-pointer ${
                        checked
                          ? "border-[#0c0a09] bg-[#faf2ee]"
                          : "border-stone-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-stone-600">
                          {cat.icon}
                        </span>
                        <span className="text-xs font-semibold text-stone-900">
                          {cat.name}
                        </span>
                        {isAlcohol && (
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Excise
                          </span>
                        )}
                      </div>
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          checked
                            ? "bg-[#0c0a09] border-[#0c0a09] text-white"
                            : "border-stone-300"
                        }`}
                      >
                        {checked && (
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

            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-amber-700 mt-0.5">
                gavel
              </span>
              <div className="flex-1 text-xs text-amber-950">
                <p className="font-bold">Alcohol State Excise Exclusion</p>
                <p className="text-[11px] text-amber-900/80 mt-0.5 leading-relaxed">
                  Hospitality excise compliance typically prohibits loyalty point
                  discounts on spirits, beer, and wine folios.
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-amber-950 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={state.excludeAlcohol}
                  onChange={(e) =>
                    updateState({ excludeAlcohol: e.target.checked })
                  }
                  className="accent-[#0c0a09]"
                />
                <span>Enforce</span>
              </label>
            </div>
          </section>
        </>
      )}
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

      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
          {isDiscount ? "Policy Parameters" : "Configuration Summary"}
        </h3>
        <dl className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between py-1 border-b border-stone-100">
            <dt className="text-stone-500">Reward Type</dt>
            <dd className="font-bold text-stone-900">
              {isDiscount ? "Discount Reward" : "Item Redemption"}
            </dd>
          </div>
          {!isDiscount ? (
            <>
              <div className="flex items-center justify-between py-1 border-b border-stone-100">
                <dt className="text-stone-500">Selection Mode</dt>
                <dd className="font-semibold text-stone-900">
                  {state.itemSelectionMode === "specific_item"
                    ? "Specific Menu Item"
                    : state.itemSelectionMode === "from_category"
                      ? "From Category"
                      : `Bundle (Pick ${state.bundlePickCount})`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-stone-100">
                <dt className="text-stone-500">Catalog Links</dt>
                <dd className="font-semibold text-stone-900">
                  {state.itemSelectionMode === "from_category"
                    ? `${state.selectedCategoryNames.length} categories`
                    : `${selectedItems.length} POS items`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-stone-500">Visual Pass Asset</dt>
                <dd className="font-semibold text-stone-900">
                  {state.visualAssetSource === "pos_item_photo"
                    ? "Live POS Photo"
                    : "Custom Banner"}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between py-1 border-b border-stone-100">
                <dt className="text-stone-500">Calculation Mode</dt>
                <dd className="font-semibold text-stone-900">
                  {state.discountMode === "percentage"
                    ? "Percentage (%)"
                    : `Flat Amount (${currencySymbol})`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-stone-100">
                <dt className="text-stone-500">Discount Rate</dt>
                <dd className="font-bold text-stone-900 tabular-nums">
                  {state.discountMode === "percentage"
                    ? `${Number(state.discountValue) || 0}%`
                    : `${currencySymbol}${(Number(state.discountValue) || 0).toLocaleString()}`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-stone-100">
                <dt className="text-stone-500">Max Cap</dt>
                <dd className="font-semibold text-stone-900 tabular-nums">
                  {state.discountMode === "percentage" && state.hasMaxCap
                    ? `${currencySymbol}${(Number(state.maxDiscountCap) || 0).toLocaleString()}`
                    : "Uncapped"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-stone-500">Deduction Scope</dt>
                <dd className="font-semibold text-stone-900">
                  {state.discountScope === "entire_folio"
                    ? "Entire Order Folio"
                    : `${state.eligibleCategories.length} categories`}
                </dd>
              </div>
            </>
          )}
        </dl>
      </div>
    </>
  );

  return (
    <LoyaltyBurnWizardFrame
      currentStep={1}
      heading="Create Redemption Reward"
      subheading="Step 1: Choose Item Redemption or Discount Reward and link live POS catalog rules."
      stepSubtitle="Step 1: Reward Type"
      orgId={activeOrg?._id}
      currencySymbol={currencySymbol}
      insightText="Signature beverage or dessert redemptions carry the highest perceived guest value relative to kitchen cost."
      isSaving={state.isSaving}
      onSaveDraft={handleSaveDraft}
      onCancel={() => {
        clearLoyaltyBurnWizardDraftStorage();
        router.push("/marketplace/loyalty?tab=burning");
      }}
      onContinue={handleContinue}
      primaryButtonLabel="Continue to Step 2: Points Cost"
      onStepNavigate={handleStepNavigate}
      leftColumn={leftColumn}
      rightColumn={rightColumn}
    />
  );
}
