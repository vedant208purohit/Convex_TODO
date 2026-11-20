"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import { useLoyaltyWizard } from "./LoyaltyWizardContext";

export type OrderType = "dine_in" | "takeaway" | "delivery";
export type OrderingChannel = "qr" | "cashier" | "online";
export type BranchScope = "all" | "selected";
export type MenuScopeMode = "all" | "categories" | "items" | "exclude_items";
export type BillCalculationMode = "food_and_drink" | "final_bill";

export interface MenuItemOption {
  id: string;
  name: string;
  category: string;
  price: number;
  icon: string;
}

const INITIAL_MENU_ITEMS: MenuItemOption[] = [
  {
    id: "item-1",
    name: "Classic Burger",
    category: "Burgers",
    price: 150,
    icon: "lunch_dining",
  },
  {
    id: "item-2",
    name: "Cheese Burger",
    category: "Burgers",
    price: 200,
    icon: "lunch_dining",
  },
  {
    id: "item-3",
    name: "Cold Coffee",
    category: "Drinks",
    price: 120,
    icon: "local_cafe",
  },
  {
    id: "item-4",
    name: "French Fries",
    category: "Snacks",
    price: 100,
    icon: "fastfood",
  },
  {
    id: "item-5",
    name: "Peri Peri Fries",
    category: "Snacks",
    price: 140,
    icon: "fastfood",
  },
  {
    id: "item-6",
    name: "Farmhouse Special Pizza",
    category: "Pizza",
    price: 320,
    icon: "local_pizza",
  },
  {
    id: "item-7",
    name: "Artisanal Truffle Pasta",
    category: "Fine Dine",
    price: 450,
    icon: "dinner_dining",
  },
  {
    id: "item-8",
    name: "Belgian Chocolate Souffle",
    category: "Desserts",
    price: 240,
    icon: "cake",
  },
];

const MENU_CATEGORIES = [
  "All",
  "Burgers",
  "Drinks",
  "Snacks",
  "Pizza",
  "Desserts",
];

export function LoyaltyRuleStep3View() {
  const router = useRouter();

  // Unified Wizard State
  const {
    state: wizardState,
    updateState: updateWizardState,
    saveDraftToBackend,
  } = useLoyaltyWizard();

  // State: Section 1 (Order Types)
  const orderTypes = wizardState.orderTypes;
  const setOrderTypes = (
    val:
      | Record<OrderType, boolean>
      | ((prev: Record<OrderType, boolean>) => Record<OrderType, boolean>),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.orderTypes) : val;
    updateWizardState({ orderTypes: nextVal });
  };

  // State: Section 2 (Ordering Channels)
  const channels = wizardState.channels;
  const setChannels = (
    val:
      | Record<OrderingChannel, boolean>
      | ((
          prev: Record<OrderingChannel, boolean>,
        ) => Record<OrderingChannel, boolean>),
  ) => {
    const nextVal = typeof val === "function" ? val(wizardState.channels) : val;
    updateWizardState({ channels: nextVal });
  };

  // State: Section 3 (Branch Scope)
  const branchScope = wizardState.branchScope;
  const setBranchScope = (val: BranchScope) =>
    updateWizardState({ branchScope: val });

  const selectedBranches = wizardState.selectedBranches;
  const setSelectedBranches = (
    val: string[] | ((prev: string[]) => string[]),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.selectedBranches) : val;
    updateWizardState({ selectedBranches: nextVal });
  };

  // State: Section 4 (Menu Scope)
  const menuScopeMode = wizardState.menuScopeMode;
  const setMenuScopeMode = (val: MenuScopeMode) =>
    updateWizardState({ menuScopeMode: val });

  const selectedItemIds = wizardState.selectedItemIds;
  const setSelectedItemIds = (
    val: string[] | ((prev: string[]) => string[]),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.selectedItemIds) : val;
    updateWizardState({ selectedItemIds: nextVal });
  };

  const selectedCategories = wizardState.selectedCategories;
  const setSelectedCategories = (
    val: string[] | ((prev: string[]) => string[]),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.selectedCategories) : val;
    updateWizardState({ selectedCategories: nextVal });
  };

  const [activeCategoryFilter, setActiveCategoryFilter] =
    useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // State: Section 5 (Bill Amount Calculation)
  const billCalcMode = wizardState.billCalcMode;
  const setBillCalcMode = (val: BillCalculationMode) =>
    updateWizardState({ billCalcMode: val });

  const excludeTaxes = wizardState.excludeTaxes;
  const setExcludeTaxes = (val: boolean | ((prev: boolean) => boolean)) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.excludeTaxes) : val;
    updateWizardState({ excludeTaxes: nextVal });
  };

  const excludeServiceCharges = wizardState.excludeServiceCharges;
  const setExcludeServiceCharges = (
    val: boolean | ((prev: boolean) => boolean),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.excludeServiceCharges) : val;
    updateWizardState({ excludeServiceCharges: nextVal });
  };

  const excludePackagingFees = wizardState.excludePackagingFees;
  const setExcludePackagingFees = (
    val: boolean | ((prev: boolean) => boolean),
  ) => {
    const nextVal =
      typeof val === "function" ? val(wizardState.excludePackagingFees) : val;
    updateWizardState({ excludePackagingFees: nextVal });
  };

  const [isSaving, setIsSaving] = useState(false);

  // Store & Organization resolution
  const organizations = useQuery(api.organizations.list);
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig,
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";

  // Toggle order types
  const handleToggleOrderType = (type: OrderType) => {
    setOrderTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  // Toggle channels
  const handleToggleChannel = (channel: OrderingChannel) => {
    setChannels((prev) => ({ ...prev, [channel]: !prev[channel] }));
  };

  // Toggle food item selection
  const handleToggleItem = (id: string) => {
    if (selectedItemIds.includes(id)) {
      setSelectedItemIds(selectedItemIds.filter((itemId) => itemId !== id));
    } else {
      setSelectedItemIds([...selectedItemIds, id]);
    }
  };

  const handleClearSelectedItems = () => setSelectedItemIds([]);

  // Filtered menu items
  const filteredMenuItems = useMemo(() => {
    return INITIAL_MENU_ITEMS.filter((item) => {
      const matchesCategory =
        activeCategoryFilter === "All" ||
        item.category === activeCategoryFilter;
      const matchesSearch =
        !searchQuery ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activeCategoryFilter, searchQuery]);

  // Selected item objects
  const selectedItems = useMemo(() => {
    return INITIAL_MENU_ITEMS.filter((item) =>
      selectedItemIds.includes(item.id),
    );
  }, [selectedItemIds]);

  // Save Draft
  const handleSaveDraft = async () => {
    try {
      setIsSaving(true);
      await saveDraftToBackend(3);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "installed",
        statusText: "Draft Rule Saved (Step 3)",
        configuration: {
          draftRule: {
            step: 3,
            orderTypes,
            channels,
            branchScope,
            selectedBranches,
            menuScopeMode,
            selectedItemIds,
            selectedCategories,
            billCalcMode,
            exclusions: {
              excludeTaxes,
              excludeServiceCharges,
              excludePackagingFees,
            },
          },
        },
      });
      router.push("/marketplace");
    } catch (err) {
      console.warn("Draft save notice:", err);
      router.push("/marketplace");
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = async () => {
    await saveDraftToBackend(3);
    router.push("/marketplace/loyalty/create?step=4");
  };

  // Summary labels
  const orderTypesSummary = useMemo(() => {
    const active: string[] = [];
    if (orderTypes.dine_in) active.push("Dine-in");
    if (orderTypes.takeaway) active.push("Takeaway");
    if (orderTypes.delivery) active.push("Delivery");
    return active.length > 0 ? active.join(", ") : "None Selected";
  }, [orderTypes]);

  const channelsSummary = useMemo(() => {
    const active: string[] = [];
    if (channels.qr) active.push("Scan Table QR");
    if (channels.cashier) active.push("Cashier");
    if (channels.online) active.push("Online");
    return active.length > 0 ? active.join(", ") : "None Selected";
  }, [channels]);

  const menuScopeSummary = useMemo(() => {
    if (menuScopeMode === "all") return "All Menu Items";
    if (menuScopeMode === "categories") {
      return `Selected Categories (${selectedCategories.join(", ")})`;
    }
    if (menuScopeMode === "items") {
      const count = selectedItems.length;
      if (count === 0) return "No Food Items Selected";
      const names = selectedItems
        .map((i) => i.name)
        .slice(0, 3)
        .join(", ");
      return `${count} Selected Items (${names}${count > 3 ? "..." : ""})`;
    }
    return "All Items Except Selected";
  }, [menuScopeMode, selectedCategories, selectedItems]);

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-4 sm:px-6 md:px-8 lg:px-10 max-w-7xl mx-auto">
      {/* Top Breadcrumb & Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pt-2">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[10px] font-bold uppercase tracking-wider mb-1 font-sans">
            <Link
              href="/marketplace"
              className="hover:text-[#0c0a09] transition-colors"
            >
              Marketplace
            </Link>
            <span>/</span>
            <span className="hover:text-[#0c0a09] transition-colors">
              Loyalty &amp; Rewards
            </span>
            <span>/</span>
            <span className="text-[#0c0a09] font-bold">
              Create New Points Rule
            </span>
            <span>/</span>
            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200/60 font-medium">
              Step 3 of 6
            </span>
          </div>
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            Create New Points Rule
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
            Choose which orders qualify to earn points for your customers.
          </p>
        </div>

        <div className="hidden md:flex items-center gap-2 bg-[#faf2ee] px-3.5 py-1.5 rounded-lg border border-[#e7e5e4]">
          <span className="w-2 h-2 rounded-full bg-[#fe932c]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5e5e5e]">
            Step 3 of 6 Active
          </span>
        </div>
      </div>

      {/* 6-Step Progress Stepper */}
      <div className="w-full bg-white rounded-xl shadow-xs border border-[#e7e5e4] p-3 sm:p-4 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-3 items-center">
          {/* Step 1 (Completed) */}
          <Link
            href="/marketplace/loyalty/create?step=1"
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 01
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                Customer Base
              </span>
            </div>
          </Link>

          {/* Step 2 (Completed) */}
          <Link
            href="/marketplace/loyalty/create?step=2"
            className="flex items-center gap-2 bg-[#ecfdf5] border border-emerald-200/70 px-3 py-2 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition-colors"
          >
            <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              <span className="material-symbols-outlined text-[14px]">
                check
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                Step 02
              </span>
              <span className="block text-xs truncate font-semibold text-emerald-900">
                How Customers Earn
              </span>
            </div>
          </Link>

          {/* Step 3 (Active) */}
          <div className="flex items-center gap-2 bg-[#0c0a09] text-white px-3 py-2 rounded-lg transition-all shadow-xs">
            <div className="w-5 h-5 rounded-full bg-white text-[#0c0a09] flex items-center justify-center text-xs font-bold shrink-0">
              3
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-70 font-bold">
                Step 03
              </span>
              <span className="block text-xs truncate font-semibold">
                Which Orders Count?
              </span>
            </div>
          </div>

          {/* Step 4 (Pending) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60">
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              4
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 04
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Conditions
              </span>
            </div>
          </div>

          {/* Step 5 (Pending) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60">
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              5
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 05
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Dates &amp; Limits
              </span>
            </div>
          </div>

          {/* Step 6 (Pending) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#7a716b] bg-[#faf2ee]/70 border border-[#e7e5e4]/60">
            <div className="w-5 h-5 rounded-full bg-[#e7e5e4] text-[#5e5e5e] flex items-center justify-center text-xs font-semibold shrink-0">
              6
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] uppercase tracking-wider opacity-60">
                Step 06
              </span>
              <span className="block text-xs truncate text-[#5e5e5e] font-medium">
                Review &amp; Publish
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Dual-Column Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CONFIGURATION FORM (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Section 1: Which Order Types? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c]">
                    Section 01
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Order Types
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  1. Which Order Types?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Select which types of restaurant orders earn points.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                table_bar
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
              {/* Dine-in Card */}
              <label
                onClick={() => handleToggleOrderType("dine_in")}
                className={`relative flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  orderTypes.dine_in
                    ? "bg-[#faf2ee]/60 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-white border border-[#e7e5e4] hover:bg-[#faf2ee]/40"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] shadow-2xs border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[20px]">
                      restaurant
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={orderTypes.dine_in}
                    onChange={() => {}}
                    className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer mt-1 focus:ring-0"
                  />
                </div>
                <div className="mt-4">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block">
                    Dine-in
                  </span>
                  <span className="text-[11px] sm:text-xs text-[#5e5e5e] mt-0.5 block leading-relaxed">
                    Customers eating in the restaurant (Table orders, QR
                    ordering)
                  </span>
                </div>
                <div className="mt-3 pt-1 flex items-center gap-1 text-emerald-700">
                  <span className="material-symbols-outlined text-[14px]">
                    check_circle
                  </span>
                  <span className="text-[9.5px] uppercase font-bold tracking-wider">
                    {orderTypes.dine_in ? "Points Enabled" : "Excluded"}
                  </span>
                </div>
              </label>

              {/* Takeaway Card */}
              <label
                onClick={() => handleToggleOrderType("takeaway")}
                className={`relative flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  orderTypes.takeaway
                    ? "bg-[#faf2ee]/60 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-white border border-[#e7e5e4] hover:bg-[#faf2ee]/40"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] shadow-2xs border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[20px]">
                      shopping_bag
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={orderTypes.takeaway}
                    onChange={() => {}}
                    className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer mt-1 focus:ring-0"
                  />
                </div>
                <div className="mt-4">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block">
                    Takeaway
                  </span>
                  <span className="text-[11px] sm:text-xs text-[#5e5e5e] mt-0.5 block leading-relaxed">
                    Counter pickup and express takeaway orders
                  </span>
                </div>
                <div className="mt-3 pt-1 flex items-center gap-1 text-emerald-700">
                  <span className="material-symbols-outlined text-[14px]">
                    check_circle
                  </span>
                  <span className="text-[9.5px] uppercase font-bold tracking-wider">
                    {orderTypes.takeaway ? "Points Enabled" : "Excluded"}
                  </span>
                </div>
              </label>

              {/* Delivery Card */}
              <label
                onClick={() => handleToggleOrderType("delivery")}
                className={`relative flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  orderTypes.delivery
                    ? "bg-[#faf2ee]/60 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-white border border-[#e7e5e4] hover:bg-[#faf2ee]/40"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-[#7a716b] shadow-2xs border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[20px]">
                      moped
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={orderTypes.delivery}
                    onChange={() => {}}
                    className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer mt-1 focus:ring-0"
                  />
                </div>
                <div className="mt-4">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block">
                    Delivery
                  </span>
                  <span className="text-[11px] sm:text-xs text-[#5e5e5e] mt-0.5 block leading-relaxed">
                    Direct restaurant delivery and doorstep orders
                  </span>
                </div>
                <div className="mt-3 pt-1 flex items-center gap-1 text-[#7a716b]">
                  <span className="material-symbols-outlined text-[14px]">
                    {orderTypes.delivery ? "check_circle" : "info"}
                  </span>
                  <span className="text-[9.5px] uppercase font-bold tracking-wider">
                    {orderTypes.delivery
                      ? "Points Enabled"
                      : "Currently Excluded"}
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Section 2: Ordering Channels */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c]">
                    Section 02
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Ordering Channels
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  2. How Do Customers Place Orders?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Choose which ordering methods qualify for points.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                devices
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {/* Channel 1: Scan Table QR */}
              <label
                onClick={() => handleToggleChannel("qr")}
                className="flex items-center justify-between p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[18px]">
                      qr_code_scanner
                    </span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block leading-tight">
                      Scan Table QR
                    </span>
                    <span className="text-[11px] text-[#5e5e5e]">
                      Customers scan QR on their table to order
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={channels.qr}
                  onChange={() => {}}
                  className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer"
                />
              </label>

              {/* Channel 2: Order at Cashier */}
              <label
                onClick={() => handleToggleChannel("cashier")}
                className="flex items-center justify-between p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[18px]">
                      point_of_sale
                    </span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block leading-tight">
                      Order at Cashier
                    </span>
                    <span className="text-[11px] text-[#5e5e5e]">
                      Orders entered at the cashier or POS counter
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={channels.cashier}
                  onChange={() => {}}
                  className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer"
                />
              </label>

              {/* Channel 3: Order Online */}
              <label
                onClick={() => handleToggleChannel("online")}
                className="flex items-center justify-between p-3.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4] transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#0c0a09] border border-[#e7e5e4]">
                    <span className="material-symbols-outlined text-[18px]">
                      language
                    </span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09] block leading-tight">
                      Order Online
                    </span>
                    <span className="text-[11px] text-[#5e5e5e]">
                      Direct orders placed on your restaurant website or app
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={channels.online}
                  onChange={() => {}}
                  className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Section 3: Which Restaurant Branches? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c]">
                    Section 03
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Branches
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  3. Which Restaurant Branches?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Choose if this offer runs at all locations or only selected
                  branches.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                storefront
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <label
                onClick={() => setBranchScope("all")}
                className={`flex items-start gap-3 p-4 rounded-xl cursor-pointer transition-colors select-none ${
                  branchScope === "all"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="branch_scope"
                  checked={branchScope === "all"}
                  onChange={() => setBranchScope("all")}
                  className="mt-1 text-[#0c0a09] focus:ring-0"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      All Branches
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-[#0c0a09] text-[9.5px] uppercase font-bold tracking-wider border border-[#e7e5e4]">
                      3 Active Locations
                    </span>
                  </div>
                  <p className="text-xs text-[#5e5e5e] mt-1">
                    Active across all locations ({orgName} Flagship, City Center
                    Mall, and Express Hub).
                  </p>
                </div>
              </label>

              <label
                onClick={() => setBranchScope("selected")}
                className={`flex items-start gap-3 p-4 rounded-xl cursor-pointer transition-colors select-none ${
                  branchScope === "selected"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="branch_scope"
                  checked={branchScope === "selected"}
                  onChange={() => setBranchScope("selected")}
                  className="mt-1 text-[#0c0a09] focus:ring-0"
                />
                <div className="flex-1">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Selected Branches
                  </span>
                  <p className="text-xs text-[#5e5e5e] mt-1">
                    Run this points offer only at specific branches.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Section 4: Which Menu Items Count? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c]">
                    Section 04
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Menu Items
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  4. Which Menu Items Count?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Choose whether customers earn points on everything they order
                  or only selected food items.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                restaurant_menu
              </span>
            </div>

            {/* 4 Scope Mode Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
              {/* Option A: All Menu Items */}
              <label
                onClick={() => setMenuScopeMode("all")}
                className={`flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  menuScopeMode === "all"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      All Menu Items
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white text-[#7a716b] text-[9px] uppercase font-bold tracking-wider border border-[#e7e5e4]">
                      Full Catalog (73 Items)
                    </span>
                  </div>
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScopeMode === "all"}
                    onChange={() => setMenuScopeMode("all")}
                    className="text-[#0c0a09] focus:ring-0"
                  />
                </div>
                <p className="text-xs text-[#5e5e5e] mt-2 leading-relaxed">
                  Customers earn points on every food and beverage item.
                </p>
              </label>

              {/* Option B: Selected Categories */}
              <label
                onClick={() => setMenuScopeMode("categories")}
                className={`flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  menuScopeMode === "categories"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Selected Categories
                  </span>
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScopeMode === "categories"}
                    onChange={() => setMenuScopeMode("categories")}
                    className="text-[#0c0a09] focus:ring-0"
                  />
                </div>
                <p className="text-xs text-[#5e5e5e] mt-1 mb-2 leading-relaxed">
                  Give points only on chosen menu categories (like Burgers,
                  Drinks).
                </p>
                <div className="flex flex-wrap gap-1">
                  {[
                    "Burgers (12)",
                    "Pizza (18)",
                    "Drinks (15)",
                    "Desserts (8)",
                  ].map((cat) => (
                    <span
                      key={cat}
                      className="px-1.5 py-0.5 rounded bg-white text-[#7a716b] text-[10px] font-medium border border-[#e7e5e4]"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </label>

              {/* Option C: Selected Food Items (Active) */}
              <label
                onClick={() => setMenuScopeMode("items")}
                className={`flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  menuScopeMode === "items"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Selected Food Items
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0c0a09] text-white text-[9px] uppercase font-bold tracking-wider">
                      Active Selection
                    </span>
                  </div>
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScopeMode === "items"}
                    onChange={() => setMenuScopeMode("items")}
                    className="text-[#0c0a09] focus:ring-0"
                  />
                </div>
                <p className="text-xs text-[#5e5e5e] mt-2 leading-relaxed">
                  Choose specific food and drink items from your menu.
                </p>
                <div className="mt-2 flex items-center gap-1 text-emerald-800">
                  <span className="material-symbols-outlined text-[14px]">
                    check_circle
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider">
                    {selectedItems.length} Specific Items Selected
                  </span>
                </div>
              </label>

              {/* Option D: All Items Except Selected */}
              <label
                onClick={() => setMenuScopeMode("exclude_items")}
                className={`flex flex-col justify-between p-4 rounded-xl cursor-pointer transition-all select-none ${
                  menuScopeMode === "exclude_items"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    All Items Except Selected
                  </span>
                  <input
                    type="radio"
                    name="menu_scope"
                    checked={menuScopeMode === "exclude_items"}
                    onChange={() => setMenuScopeMode("exclude_items")}
                    className="text-[#0c0a09] focus:ring-0"
                  />
                </div>
                <p className="text-xs text-[#5e5e5e] mt-2 leading-relaxed">
                  Give points on the entire menu except items you specifically
                  exclude.
                </p>
              </label>
            </div>

            {/* Food Items Selector Sub-Panel (when items mode is active) */}
            {(menuScopeMode === "items" ||
              menuScopeMode === "exclude_items") && (
              <div className="p-4 rounded-xl bg-[#faf2ee]/50 border border-[#e7e5e4] flex flex-col gap-3.5">
                {/* Search & Category Filter Pills */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 bg-white px-3 py-1.5 rounded-lg border border-[#e7e5e4] shadow-2xs">
                    <span className="material-symbols-outlined text-[18px] text-[#7a716b]">
                      search
                    </span>
                    <input
                      type="text"
                      placeholder="Search food and drink items..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-transparent text-xs text-[#0c0a09] focus:outline-none placeholder:text-[#7a716b]"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {MENU_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategoryFilter(cat)}
                        className={`px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider transition-colors cursor-pointer ${
                          activeCategoryFilter === cat
                            ? "bg-[#0c0a09] text-white shadow-xs"
                            : "bg-white text-[#7a716b] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Food Items Chips Bar */}
                <div className="p-2.5 rounded-lg bg-white border border-[#e7e5e4] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      Selected Food Items ({selectedItems.length} items):
                    </span>
                    {selectedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold border border-[#e7e5e4]"
                      >
                        <span>
                          {item.name} ({currencySymbol}
                          {item.price})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleItem(item.id)}
                          className="text-[#7a716b] hover:text-rose-600 cursor-pointer ml-0.5"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            close
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSelectedItems}
                    className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c] hover:underline self-end md:self-auto cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto rounded-lg bg-white border border-[#e7e5e4] shadow-2xs">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#fdf8f7] border-b border-[#e7e5e4] text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                      <tr>
                        <th className="py-2.5 px-3 w-8"></th>
                        <th className="py-2.5 px-3">Food Item</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3 text-right">
                          Points Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e7e5e4]">
                      {filteredMenuItems.map((item) => {
                        const isSelected = selectedItemIds.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            onClick={() => handleToggleItem(item.id)}
                            className="hover:bg-[#fdf8f7] transition-colors cursor-pointer"
                          >
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-4 h-4 text-[#0c0a09] rounded cursor-pointer mt-0.5"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#0c0a09] flex items-center gap-2">
                              <div className="w-7 h-7 rounded bg-[#faf2ee] flex items-center justify-center text-[#0c0a09] shrink-0 border border-[#e7e5e4]">
                                <span className="material-symbols-outlined text-[16px]">
                                  {item.icon}
                                </span>
                              </div>
                              <span>{item.name}</span>
                            </td>
                            <td className="py-2.5 px-3 text-[#5e5e5e]">
                              {item.category}
                            </td>
                            <td className="py-2.5 px-3 text-right font-medium text-[#0c0a09]">
                              {currencySymbol}
                              {item.price.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {isSelected ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] uppercase font-bold tracking-wider">
                                  Eligible
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-500 text-[9.5px] uppercase font-bold tracking-wider">
                                  Not Eligible
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#faf2ee] text-[#5e5e5e] text-xs border border-[#e7e5e4]/60">
                  <span className="material-symbols-outlined text-[18px] text-[#fe932c] shrink-0">
                    sync
                  </span>
                  <span>
                    Menu items synced in real time from{" "}
                    <strong className="text-[#0c0a09]">
                      PREST Menu Management Suite
                    </strong>
                    .
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Section 5: Which Bill Amount Counts? */}
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#fe932c]">
                    Section 05
                  </span>
                  <span className="w-1 h-1 rounded-full bg-stone-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Bill Calculation
                  </span>
                </div>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0c0a09]">
                  5. Which Bill Amount Counts?
                </h2>
                <p className="text-xs sm:text-sm text-[#5e5e5e] mt-0.5">
                  Choose how the bill total is calculated before awarding
                  points.
                </p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[22px]">
                calculate
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <label
                onClick={() => setBillCalcMode("food_and_drink")}
                className={`flex items-start gap-3 p-4 rounded-xl cursor-pointer select-none transition-all ${
                  billCalcMode === "food_and_drink"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="bill_calc"
                  checked={billCalcMode === "food_and_drink"}
                  onChange={() => setBillCalcMode("food_and_drink")}
                  className="mt-1 text-[#0c0a09] focus:ring-0"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                      Food and Drink Total (Recommended)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#0c0a09] text-white text-[9.5px] uppercase font-bold tracking-wider">
                      Recommended
                    </span>
                  </div>
                  <p className="text-xs text-[#5e5e5e] mt-1">
                    Points are earned only on food and drinks. Taxes, service
                    charges, and packaging fees are excluded.
                  </p>
                </div>
              </label>

              <label
                onClick={() => setBillCalcMode("final_bill")}
                className={`flex items-start gap-3 p-4 rounded-xl cursor-pointer select-none transition-all ${
                  billCalcMode === "final_bill"
                    ? "bg-[#faf2ee]/70 border-2 border-[#0c0a09] shadow-sm"
                    : "bg-[#fdf8f7] hover:bg-[#faf2ee] border border-[#e7e5e4]"
                }`}
              >
                <input
                  type="radio"
                  name="bill_calc"
                  checked={billCalcMode === "final_bill"}
                  onChange={() => setBillCalcMode("final_bill")}
                  className="mt-1 text-[#0c0a09] focus:ring-0"
                />
                <div className="flex-1">
                  <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                    Final Bill Amount
                  </span>
                  <p className="text-xs text-[#5e5e5e] mt-1">
                    Points are earned on the full bill after all taxes and
                    charges are added.
                  </p>
                </div>
              </label>
            </div>

            {/* Exclusions Sub-Panel */}
            <div className="p-4 rounded-xl bg-[#faf2ee]/50 border border-[#e7e5e4]">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b] block mb-2">
                Exclusions:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={excludeTaxes}
                    onChange={(e) => setExcludeTaxes(e.target.checked)}
                    className="w-4 h-4 text-[#0c0a09] rounded"
                  />
                  <span>Exclude Taxes (GST/VAT)</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={excludeServiceCharges}
                    onChange={(e) => setExcludeServiceCharges(e.target.checked)}
                    className="w-4 h-4 text-[#0c0a09] rounded"
                  />
                  <span>Exclude Service Charges</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={excludePackagingFees}
                    onChange={(e) => setExcludePackagingFees(e.target.checked)}
                    className="w-4 h-4 text-[#0c0a09] rounded"
                  />
                  <span>Exclude Packaging Fees</span>
                </label>
              </div>
            </div>
          </div>

          {/* Action Navigation Footer */}
          <div className="flex items-center justify-between pt-2">
            <Link
              href="/marketplace/loyalty/create?step=2"
              onClick={() => {
                saveDraftToBackend(3);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">
                arrow_back
              </span>
              <span>Go Back</span>
            </Link>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-lg bg-white border border-[#e7e5e4] text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#faf2ee] text-xs sm:text-sm font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save for Later"}
              </button>
              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#0c0a09] text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold shadow-xs transition-opacity cursor-pointer active:scale-[0.98]"
              >
                <span>Continue to Conditions</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT STICKY LIVE SUMMARY (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4 sticky top-20">
          <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#0c0a09]">
                  verified
                </span>
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#0c0a09]">
                  Live Summary
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4]">
                Draft
              </span>
            </div>

            {/* Offer Meta */}
            <div className="p-3.5 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4] flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Offer Name
              </span>
              <p className="font-serif text-base font-semibold text-[#0c0a09] leading-tight">
                {wizardState.ruleName || "High Value Order Bonus"}
              </p>
              <span className="text-xs text-[#5e5e5e]">
                Tier:{" "}
                {wizardState.customerSegment === "first_time"
                  ? "First-Time Customers"
                  : wizardState.customerSegment === "returning"
                    ? "Returning Customers"
                    : wizardState.customerSegment === "loyalty_members"
                      ? "Loyalty Members"
                      : wizardState.customerSegment === "selected_custom"
                        ? "Selected Customers"
                        : "All Customers"}
              </span>
            </div>

            {/* Orders Included Breakdown */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Orders Included
              </span>

              <div className="p-3 rounded-xl bg-[#faf2ee]/60 border border-[#e7e5e4] flex flex-col gap-2.5 text-xs">
                <div className="flex items-start justify-between">
                  <span className="text-[#5e5e5e] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">
                      checklist
                    </span>{" "}
                    Order Types
                  </span>
                  <span className="font-semibold text-[#0c0a09] text-right">
                    {orderTypesSummary}
                  </span>
                </div>

                <div className="flex items-start justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">
                      touch_app
                    </span>{" "}
                    Ordering Methods
                  </span>
                  <span className="font-semibold text-[#0c0a09] text-right">
                    {channelsSummary}
                  </span>
                </div>

                <div className="flex items-start justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">
                      store
                    </span>{" "}
                    Active Branches
                  </span>
                  <span className="font-semibold text-[#0c0a09] text-right">
                    {branchScope === "all"
                      ? "All Locations"
                      : "Selected Branches"}
                  </span>
                </div>

                <div className="flex items-start justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">
                      menu_book
                    </span>{" "}
                    Menu Scope
                  </span>
                  <span className="font-semibold text-[#0c0a09] text-right max-w-[170px] truncate">
                    {menuScopeSummary}
                  </span>
                </div>

                <div className="flex items-start justify-between pt-1 border-t border-[#e7e5e4]">
                  <span className="text-[#5e5e5e] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">
                      receipt
                    </span>{" "}
                    Bill Calculation
                  </span>
                  <span className="font-semibold text-[#0c0a09] text-right">
                    {billCalcMode === "food_and_drink"
                      ? "Food & Drinks (Taxes Excluded)"
                      : "Final Gross Bill"}
                  </span>
                </div>
              </div>
            </div>

            {/* Setup Progress */}
            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-[#5e5e5e] font-medium">
                  Setup Progress
                </span>
                <span className="font-bold text-[#0c0a09]">
                  Step 3 of 6 (50%)
                </span>
              </div>
              <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0c0a09] rounded-full"
                  style={{ width: "50%" }}
                />
              </div>
            </div>

            {/* Margins Protection Card */}
            <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[#fe932c] text-[20px] shrink-0 mt-0.5">
                shield
              </span>
              <div>
                <span className="text-xs font-bold text-[#0c0a09] block">
                  Safe Margins Protected
                </span>
                <p className="text-[11px] text-[#5e5e5e] mt-0.5 leading-normal">
                  Packaging fees and government taxes are automatically excluded
                  from earning points.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Guidance Visual Card */}
          <div className="rounded-xl overflow-hidden relative shadow-xs h-36 bg-[#0c0a09] flex flex-col justify-end p-4 border border-[#e7e5e4]">
            <div className="relative z-10 text-white">
              <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#ffdcc3] block mb-0.5">
                Hospitality Tip
              </span>
              <p className="font-serif text-sm font-medium leading-snug text-white">
                Rewarding Dine-in Guests
              </p>
              <span className="text-[11px] text-stone-300 block mt-0.5">
                Table loyalty members record 34% higher average bottle spend.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
