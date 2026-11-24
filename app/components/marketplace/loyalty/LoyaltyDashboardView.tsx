"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";

export type OfferStatus = "active" | "scheduled" | "draft" | "expired";
export type PerformancePeriod = "today" | "7d" | "30d" | "month" | "custom";
export type EarningCategoryFilter = "all" | "tiers" | "welcome" | "midweek" | "category";

export interface PointsOfferItem {
  id: string;
  code: string;
  name: string;
  ruleCategory: string;
  icon: string;
  earnDescription: string;
  earnType: "tiers" | "welcome" | "midweek" | "category";
  customersRewarded: number;
  totalPointsGiven: number;
  startDate: string;
  endDate: string | "none";
  status: OfferStatus;
  branch: string;
}

export function LoyaltyDashboardView() {
  const router = useRouter();

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "GTS Fine Dine";

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";

  // Filter & Search states
  const [performancePeriod, setPerformancePeriod] = useState<PerformancePeriod>("30d");
  const [selectedStatusTab, setSelectedStatusTab] = useState<"all" | OfferStatus>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [earningFilter, setEarningFilter] = useState<EarningCategoryFilter>("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");

  // Active Dropdown Menu state for row actions
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Selected Offer for "View Details" Modal
  const [selectedOfferForDetail, setSelectedOfferForDetail] = useState<PointsOfferItem | null>(null);

  // Comprehensive points offers state
  const [offers, setOffers] = useState<PointsOfferItem[]>([
    {
      id: "off-1",
      code: "OFFER-0091",
      name: "Regular Order Points",
      ruleCategory: "Standard Rule",
      icon: "currency_rupee",
      earnDescription: `${currencySymbol}100 Spend = 10 Points`,
      earnType: "tiers",
      customersRewarded: 1250,
      totalPointsGiven: 45000,
      startDate: "01 Nov 2026",
      endDate: "none",
      status: "active",
      branch: "all",
    },
    {
      id: "off-2",
      code: "OFFER-0092",
      name: "First Order Bonus",
      ruleCategory: "Acquisition Booster",
      icon: "celebration",
      earnDescription: `Spend ${currencySymbol}500 = 100 Bonus Points`,
      earnType: "welcome",
      customersRewarded: 320,
      totalPointsGiven: 32000,
      startDate: "01 Nov 2026",
      endDate: "30 Nov 2026",
      status: "active",
      branch: "all",
    },
    {
      id: "off-3",
      code: "OFFER-0094",
      name: "Wednesday Special",
      ruleCategory: "Midweek Drive",
      icon: "event_repeat",
      earnDescription: "Double Points (Wednesdays)",
      earnType: "midweek",
      customersRewarded: 180,
      totalPointsGiven: 8600,
      startDate: "01 Nov 2026",
      endDate: "31 Dec 2026",
      status: "active",
      branch: "GTS Flagship",
    },
    {
      id: "off-4",
      code: "OFFER-0098",
      name: "Festival Tier Bonus",
      ruleCategory: "High Value AOV",
      icon: "workspace_premium",
      earnDescription: `Spend ${currencySymbol}2,000 = 200 Points`,
      earnType: "tiers",
      customersRewarded: 700,
      totalPointsGiven: 28000,
      startDate: "10 Nov 2026",
      endDate: "30 Nov 2026",
      status: "active",
      branch: "GTS Pavilion Lounge",
    },
    {
      id: "off-5",
      code: "OFFER-0102",
      name: "Weekend Dinner Multiplier",
      ruleCategory: "Peak Capacity Booster",
      icon: "bolt",
      earnDescription: "1.5x Multiplier (Fri–Sun after 7 PM)",
      earnType: "midweek",
      customersRewarded: 410,
      totalPointsGiven: 14500,
      startDate: "01 Dec 2026",
      endDate: "31 Dec 2026",
      status: "scheduled",
      branch: "GTS Terrace Rooftop",
    },
    {
      id: "off-6",
      code: "OFFER-0105",
      name: "Signature Wine Pairing Treat",
      ruleCategory: "Beverage Premium",
      icon: "wine_bar",
      earnDescription: `Buy Reserve Wine = 300 Bonus Points`,
      earnType: "category",
      customersRewarded: 0,
      totalPointsGiven: 0,
      startDate: "15 Dec 2026",
      endDate: "31 Dec 2026",
      status: "draft",
      branch: "GTS Flagship",
    },
    {
      id: "off-7",
      code: "OFFER-0085",
      name: "Diwali Celebration Points",
      ruleCategory: "Seasonal Special",
      icon: "sparkles",
      earnDescription: `Spend ${currencySymbol}3,000 = 500 Bonus Points`,
      earnType: "tiers",
      customersRewarded: 890,
      totalPointsGiven: 44500,
      startDate: "20 Oct 2026",
      endDate: "05 Nov 2026",
      status: "expired",
      branch: "all",
    },
  ]);

  // Counts for Segmented Tabs
  const statusCounts = useMemo(() => {
    return {
      all: offers.length,
      active: offers.filter((o) => o.status === "active").length,
      scheduled: offers.filter((o) => o.status === "scheduled").length,
      draft: offers.filter((o) => o.status === "draft").length,
      expired: offers.filter((o) => o.status === "expired").length,
    };
  }, [offers]);

  // Filtered Offers List
  const filteredOffers = useMemo(() => {
    return offers.filter((offer) => {
      // 1. Status Tab filter
      if (selectedStatusTab !== "all" && offer.status !== selectedStatusTab) {
        return false;
      }
      // 2. Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = offer.name.toLowerCase().includes(q);
        const matchesCode = offer.code.toLowerCase().includes(q);
        const matchesCat = offer.ruleCategory.toLowerCase().includes(q);
        if (!matchesName && !matchesCode && !matchesCat) return false;
      }
      // 3. Earning Type dropdown
      if (earningFilter !== "all" && offer.earnType !== earningFilter) {
        return false;
      }
      // 4. Branch dropdown
      if (branchFilter !== "all" && offer.branch !== "all" && offer.branch !== branchFilter) {
        return false;
      }
      return true;
    });
  }, [offers, selectedStatusTab, searchQuery, earningFilter, branchFilter]);

  // Quick Action Handlers
  const handleToggleStatus = (offerId: string) => {
    setOffers((prev) =>
      prev.map((o) => {
        if (o.id === offerId) {
          const nextStatus: OfferStatus = o.status === "active" ? "draft" : "active";
          return { ...o, status: nextStatus };
        }
        return o;
      }),
    );
    setOpenMenuId(null);
  };

  const handleDuplicateOffer = (offer: PointsOfferItem) => {
    const duplicated: PointsOfferItem = {
      ...offer,
      id: `off-${Date.now()}`,
      code: `OFFER-0${Math.floor(100 + Math.random() * 900)}`,
      name: `${offer.name} (Copy)`,
      status: "draft",
      customersRewarded: 0,
      totalPointsGiven: 0,
    };
    setOffers((prev) => [duplicated, ...prev]);
    setOpenMenuId(null);
  };

  const handleEndOffer = (offerId: string) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, status: "expired" } : o)),
    );
    setOpenMenuId(null);
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-4 sm:px-6 md:px-8 lg:px-10 max-w-7xl mx-auto space-y-6">
      {/* Top Breadcrumb & Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[10px] font-bold uppercase tracking-wider font-sans">
            <Link href="/marketplace" className="hover:text-[#0c0a09] transition-colors">
              Engagement
            </Link>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-[#0c0a09] font-semibold">Loyalty Engine</span>
          </div>
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            Loyalty &amp; Rewards
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] font-sans">
            Manage your points offers and see how customers are earning and using points.
          </p>
        </div>

        {/* Top Action Cluster */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => router.push("/marketplace/loyalty/settings")}
            className="h-9 px-4 bg-white text-[#0c0a09] border border-[#e7e5e4] rounded-lg text-xs sm:text-sm font-semibold shadow-2xs hover:bg-[#faf2ee] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-[#7a716b]">tune</span>
            <span>Loyalty Settings</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/marketplace/loyalty/create?step=1")}
            className="h-9 px-4 bg-[#0c0a09] hover:bg-stone-800 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Create New Points Offer</span>
          </button>
        </div>
      </div>

      {/* Date Range Filter Row */}
      <div className="flex items-center justify-between flex-wrap gap-2.5 bg-white p-2 sm:p-2.5 rounded-xl border border-[#e7e5e4] shadow-xs">
        <div className="flex items-center gap-2 px-2">
          <span className="material-symbols-outlined text-[18px] text-[#7a716b]">analytics</span>
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
            Performance Window:
          </span>
        </div>
        <div className="inline-flex rounded-lg bg-[#faf2ee] p-0.5 border border-[#e7e5e4]" role="group">
          {(
            [
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "30d", label: "Last 30 Days" },
              { id: "month", label: "This Month" },
              { id: "custom", label: "Custom", icon: "calendar_today" },
            ] as const
          ).map((tab) => {
            const isActive = performancePeriod === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPerformancePeriod(tab.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                  isActive
                    ? "bg-white text-[#0c0a09] shadow-2xs border border-[#e7e5e4]"
                    : "text-[#7a716b] hover:text-[#0c0a09]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.icon && (
                  <span className="material-symbols-outlined text-[13px]">{tab.icon}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Summary Metric Cards (Bento architectural style with high contrast, 0 orange) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Offers */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Active Offers
            </span>
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
            </span>
          </div>
          <div className="my-3">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              {statusCounts.active}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Offers running right now</span>
            <span className="inline-flex items-center text-emerald-800 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded">
              Live POS
            </span>
          </div>
        </div>

        {/* Card 2: Total Points Given */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between group hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Total Points Given
            </span>
            <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">stars</span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              85,600
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">pts</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Points given to patrons</span>
            <span className="inline-flex items-center text-emerald-800 text-xs font-semibold">
              <span className="material-symbols-outlined text-[14px]">arrow_upward</span>
              +14%
            </span>
          </div>
        </div>

        {/* Card 3: Customers Rewarded */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between group hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Customers Rewarded
            </span>
            <span className="material-symbols-outlined text-[#7a716b] text-[20px]">group</span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              2,450
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">guests</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Received points</span>
            <span className="text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] border border-[#e7e5e4] px-2 py-0.5 rounded">
              68% returning
            </span>
          </div>
        </div>

        {/* Card 4: Points Used (Burn) */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between group hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Points Used (Burn)
            </span>
            <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">receipt</span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              32,400
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">pts</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Applied on guest bills</span>
            <span className="text-white text-[10px] font-bold uppercase tracking-wider bg-[#0c0a09] px-2 py-0.5 rounded">
              {currencySymbol}3,240 value
            </span>
          </div>
        </div>
      </div>

      {/* Points Offers Section Card */}
      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs overflow-hidden flex flex-col">
        {/* Header of the Table Container */}
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e7e5e4]">
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
              Your Points Offers
            </h2>
            <p className="text-xs text-[#5e5e5e] mt-0.5">
              Monitor running campaigns, scheduled activations, and drafts.
            </p>
          </div>

          {/* Live Search & Dropdowns Filter Shelf */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative min-w-[220px]">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[#7a716b]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by offer name or ID..."
                className="w-full h-9 pl-9 pr-3 bg-[#faf2ee] text-[#0c0a09] placeholder-[#7a716b] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:bg-white focus:border-[#0c0a09]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a716b] hover:text-[#0c0a09]"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>

            <div className="relative">
              <select
                value={earningFilter}
                onChange={(e) => setEarningFilter(e.target.value as EarningCategoryFilter)}
                className="h-9 pl-3 pr-8 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg appearance-none cursor-pointer border border-[#e7e5e4] focus:outline-none"
              >
                <option value="all">How Customers Earn (All)</option>
                <option value="tiers">Order Amount Tiers</option>
                <option value="welcome">First Order Bonus</option>
                <option value="midweek">Selected Days (Midweek)</option>
                <option value="category">Category Specific</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#7a716b] pointer-events-none">
                arrow_drop_down
              </span>
            </div>

            <div className="relative">
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="h-9 pl-3 pr-8 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg appearance-none cursor-pointer border border-[#e7e5e4] focus:outline-none"
              >
                <option value="all">Branch: All Branches</option>
                <option value="GTS Flagship">{orgName} Flagship</option>
                <option value="GTS Pavilion Lounge">{orgName} Pavilion Lounge</option>
                <option value="GTS Terrace Rooftop">{orgName} Terrace Rooftop</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#7a716b] pointer-events-none">
                arrow_drop_down
              </span>
            </div>

            <div className="relative">
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-9 pl-3 pr-8 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg appearance-none cursor-pointer border border-[#e7e5e4] focus:outline-none"
              >
                <option value="all">Date: Any</option>
                <option value="week">Active This Week</option>
                <option value="expiring">Expiring Soon</option>
                <option value="month">Created This Month</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#7a716b] pointer-events-none">
                arrow_drop_down
              </span>
            </div>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="px-5 sm:px-6 flex items-center gap-2 bg-white border-b border-[#e7e5e4] overflow-x-auto">
          {[
            { id: "active", label: "Active", count: statusCounts.active },
            { id: "scheduled", label: "Scheduled", count: statusCounts.scheduled },
            { id: "draft", label: "Draft", count: statusCounts.draft },
            { id: "expired", label: "Expired", count: statusCounts.expired },
            { id: "all", label: "All", count: statusCounts.all },
          ].map((tab) => {
            const isSelected = selectedStatusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedStatusTab(tab.id as any)}
                className={`py-3 px-3 flex items-center gap-2 text-xs font-bold transition-all relative cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? "text-[#0c0a09] border-b-2 border-[#0c0a09]"
                    : "text-[#7a716b] hover:text-[#0c0a09]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] leading-tight ${
                    isSelected
                      ? "bg-[#0c0a09] text-white"
                      : "bg-[#faf2ee] text-[#7a716b] border border-[#e7e5e4]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#faf2ee]/70 text-[#7a716b] text-[10px] uppercase font-bold tracking-wider border-b border-[#e7e5e4]">
                <th className="py-2.5 px-5 sm:px-6 font-semibold">Offer Name &amp; ID</th>
                <th className="py-2.5 px-4 font-semibold">How Customers Earn Points</th>
                <th className="py-2.5 px-4 font-semibold text-right">Customers Rewarded</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Points Given</th>
                <th className="py-2.5 px-4 font-semibold">Start Date</th>
                <th className="py-2.5 px-4 font-semibold">End Date</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-5 sm:px-6 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4] text-[#0c0a09] text-xs">
              {filteredOffers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#5e5e5e]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span className="material-symbols-outlined text-[28px] text-[#7a716b]">
                        search_off
                      </span>
                      <p className="text-xs font-medium">No offers match the selected filters.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedStatusTab("all");
                          setEarningFilter("all");
                          setBranchFilter("all");
                        }}
                        className="text-xs font-bold text-[#0c0a09] underline hover:no-underline"
                      >
                        Reset Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOffers.map((offer) => (
                  <tr
                    key={offer.id}
                    className="hover:bg-[#faf2ee]/40 transition-colors group"
                  >
                    {/* Offer Name & ID */}
                    <td className="py-3.5 px-5 sm:px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shrink-0">
                          <span className="material-symbols-outlined text-[18px]">
                            {offer.icon}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => setSelectedOfferForDetail(offer)}
                            className="font-bold text-xs sm:text-sm text-[#0c0a09] hover:underline flex items-center gap-1 text-left cursor-pointer"
                          >
                            <span>{offer.name}</span>
                            <span className="material-symbols-outlined text-[13px] text-[#7a716b]">
                              open_in_new
                            </span>
                          </button>
                          <span className="text-[10px] text-[#7a716b] font-medium">
                            {offer.code} • {offer.ruleCategory}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* How Customers Earn Points */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#faf2ee] border border-[#e7e5e4] text-xs font-semibold text-[#0c0a09]">
                        <span className="material-symbols-outlined text-[14px] text-[#0c0a09]">
                          {offer.icon}
                        </span>
                        <span>{offer.earnDescription}</span>
                      </span>
                    </td>

                    {/* Customers Rewarded */}
                    <td className="py-3.5 px-4 text-right font-medium text-xs sm:text-sm text-[#0c0a09]">
                      {offer.customersRewarded > 0
                        ? `${offer.customersRewarded.toLocaleString()} Diners`
                        : "—"}
                    </td>

                    {/* Total Points Given */}
                    <td className="py-3.5 px-4 text-right">
                      {offer.totalPointsGiven > 0 ? (
                        <>
                          <span className="font-bold text-xs sm:text-sm text-emerald-800">
                            {offer.totalPointsGiven.toLocaleString()} pts
                          </span>
                          <div className="text-[10px] text-[#7a716b] font-medium">
                            {currencySymbol}
                            {(offer.totalPointsGiven / 10).toLocaleString()} value
                          </div>
                        </>
                      ) : (
                        <span className="text-[#7a716b]">—</span>
                      )}
                    </td>

                    {/* Start Date */}
                    <td className="py-3.5 px-4 text-xs text-[#5e5e5e] whitespace-nowrap">
                      {offer.startDate}
                    </td>

                    {/* End Date */}
                    <td className="py-3.5 px-4 text-xs text-[#5e5e5e] whitespace-nowrap">
                      {offer.endDate === "none" ? (
                        <span className="inline-flex items-center gap-1 text-[#0c0a09] font-medium">
                          <span className="material-symbols-outlined text-[14px]">all_inclusive</span>
                          <span>No End Date</span>
                        </span>
                      ) : (
                        offer.endDate
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          offer.status === "active"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                            : offer.status === "scheduled"
                              ? "bg-blue-50 text-blue-800 border border-blue-200/60"
                              : offer.status === "draft"
                                ? "bg-stone-100 text-[#5e5e5e] border border-stone-200"
                                : "bg-[#fdf8f7] text-[#7a716b] border border-[#e7e5e4]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            offer.status === "active"
                              ? "bg-emerald-600"
                              : offer.status === "scheduled"
                                ? "bg-blue-600"
                                : offer.status === "draft"
                                  ? "bg-stone-400"
                                  : "bg-[#7a716b]"
                          }`}
                        />
                        <span>{offer.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-5 sm:px-6 text-right relative">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedOfferForDetail(offer)}
                          className="px-2.5 py-1 bg-[#faf2ee] hover:bg-[#0c0a09] text-[#0c0a09] hover:text-white border border-[#e7e5e4] text-xs font-semibold rounded transition-colors cursor-pointer"
                        >
                          View Details
                        </button>
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(openMenuId === offer.id ? null : offer.id)
                            }
                            className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#faf2ee] text-[#7a716b] cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">more_vert</span>
                          </button>

                          {openMenuId === offer.id && (
                            <div className="absolute right-0 mt-1 w-40 bg-white rounded-lg shadow-xl border border-[#e7e5e4] z-30 py-1 text-left text-xs animate-in fade-in-50 duration-150">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOfferForDetail(offer);
                                  setOpenMenuId(null);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[#faf2ee] text-[#0c0a09] text-left cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">bar_chart</span>
                                <span>Performance</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  router.push(`/marketplace/loyalty/create?step=1&ruleId=${offer.id}`);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[#faf2ee] text-[#0c0a09] text-left cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">edit</span>
                                <span>Edit Offer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(offer.id)}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[#faf2ee] text-[#0c0a09] text-left cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">
                                  {offer.status === "active" ? "pause_circle" : "play_circle"}
                                </span>
                                <span>{offer.status === "active" ? "Pause Rule" : "Resume Rule"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateOffer(offer)}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[#faf2ee] text-[#0c0a09] text-left cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                                <span>Duplicate</span>
                              </button>
                              <div className="h-px bg-[#e7e5e4] my-1" />
                              <button
                                type="button"
                                onClick={() => handleEndOffer(offer.id)}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 text-rose-700 text-left cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">stop_circle</span>
                                <span>End Offer</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer / Context Banner */}
        <div className="p-4 bg-[#faf2ee]/70 border-t border-[#e7e5e4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5e5e5e]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-[#0c0a09]">info</span>
            <span>
              When an active offer is paused, points stop awarding instantly. Customers keep all previously earned points.
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] uppercase font-bold tracking-wider text-[#0c0a09]">
            <span>
              Showing {filteredOffers.length} of {offers.length} Offers
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedStatusTab("active");
                setSearchQuery("");
                setEarningFilter("all");
              }}
              className="text-[#0c0a09] hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <span>View All Active</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-time Synchronization & Readiness Insights Bar */}
      <div className="bg-[#0c0a09] text-white rounded-xl p-4 sm:p-5 shadow-sm border border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-emerald-400">
            <span className="material-symbols-outlined text-[22px]">sync_saved_locally</span>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-white">
                Branch Readiness: POS Real-time Sync Active
              </span>
              <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-emerald-500/30">
                Operational
              </span>
            </div>
            <p className="text-xs text-[#7a716b] mt-0.5 leading-relaxed">
              All 4 physical cashiers, handheld captain devices, and digital table QR codes are actively synced to rule changes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 self-end md:self-auto shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-[#7a716b]">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-white font-medium">Redemption Rate: 10 Pts = {currencySymbol}1.00</span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/marketplace/loyalty/settings")}
            className="h-8 px-4 bg-white hover:bg-[#faf2ee] text-[#0c0a09] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Test Rule Simulator
          </button>
        </div>
      </div>

      {/* Slide-Over Drawer for "View Details" */}
      {selectedOfferForDetail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs transition-opacity">
          <div
            className="absolute inset-0"
            onClick={() => setSelectedOfferForDetail(null)}
          />
          <div className="relative z-10 w-full max-w-lg bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="p-6 bg-white border-b border-[#e7e5e4] flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">
                    {selectedOfferForDetail.icon}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    {selectedOfferForDetail.code} • {selectedOfferForDetail.ruleCategory}
                  </span>
                  <h3 className="font-serif text-lg font-bold text-[#0c0a09]">
                    {selectedOfferForDetail.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOfferForDetail(null)}
                className="w-8 h-8 rounded-lg bg-[#faf2ee] text-[#0c0a09] flex items-center justify-center cursor-pointer hover:bg-stone-200"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5 text-xs text-[#0c0a09]">
              {/* Status and Summary */}
              <div className="p-4 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Current Status
                  </span>
                  <span className="text-sm font-bold capitalize mt-0.5">
                    {selectedOfferForDetail.status}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    selectedOfferForDetail.status === "active"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                      : "bg-stone-100 text-[#7a716b] border border-[#e7e5e4]"
                  }`}
                >
                  {selectedOfferForDetail.status === "active" ? "Running on POS" : "Not Live"}
                </span>
              </div>

              {/* Offer Parameters */}
              <div className="flex flex-col gap-3">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Configuration Details
                </span>
                <div className="divide-y divide-[#e7e5e4] border border-[#e7e5e4] rounded-xl bg-white p-3">
                  <div className="py-2 flex justify-between">
                    <span className="text-[#5e5e5e]">Earning Rule</span>
                    <span className="font-bold text-[#0c0a09]">
                      {selectedOfferForDetail.earnDescription}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-[#5e5e5e]">Target Store Branch</span>
                    <span className="font-semibold text-[#0c0a09]">
                      {selectedOfferForDetail.branch === "all"
                        ? "All Restaurant Branches"
                        : selectedOfferForDetail.branch}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-[#5e5e5e]">Active Schedule</span>
                    <span className="font-semibold text-[#0c0a09]">
                      {selectedOfferForDetail.startDate} —{" "}
                      {selectedOfferForDetail.endDate === "none"
                        ? "No Expiry"
                        : selectedOfferForDetail.endDate}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-[#5e5e5e]">Patrons Rewarded</span>
                    <span className="font-semibold text-[#0c0a09]">
                      {selectedOfferForDetail.customersRewarded.toLocaleString()} Diners
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-[#5e5e5e]">Cumulative Points Given</span>
                    <span className="font-bold text-emerald-800">
                      {selectedOfferForDetail.totalPointsGiven.toLocaleString()} Pts (
                      {currencySymbol}
                      {(selectedOfferForDetail.totalPointsGiven / 10).toLocaleString()} Value)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-white border-t border-[#e7e5e4] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedOfferForDetail(null)}
                className="px-4 py-2 rounded-lg bg-[#faf2ee] hover:bg-stone-200 text-[#0c0a09] font-semibold text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleToggleStatus(selectedOfferForDetail.id);
                    setSelectedOfferForDetail(null);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] font-semibold text-xs transition-colors cursor-pointer"
                >
                  {selectedOfferForDetail.status === "active" ? "Pause Offer" : "Resume Offer"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    router.push(`/marketplace/loyalty/create?step=1&ruleId=${selectedOfferForDetail.id}`);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white font-semibold text-xs transition-all shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">edit</span>
                  <span>Edit in Wizard</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
