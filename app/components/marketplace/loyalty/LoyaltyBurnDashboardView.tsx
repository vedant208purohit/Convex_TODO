"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

export type BurnRangePeriod = "today" | "7d" | "30d" | "month" | "custom";
export type BurnRewardStatusFilter =
  | "all"
  | "active"
  | "scheduled"
  | "paused"
  | "draft"
  | "ended";
export type BurnCategoryFilter = "all" | "item_redemption" | "discount_reward";
export type BurnCostTierFilter = "all" | "lt500" | "500to1000" | "gt1000";

export interface BurnRewardRow {
  _id: string;
  title: string;
  description?: string;
  badgeLabel?: string;
  rewardCategory: "item_redemption" | "discount_reward";
  itemSelectionMode?: "specific_item" | "from_category" | "multi_choice_bundle";
  selectedCategoryNames?: string[];
  bundlePickCount?: number;
  customAssetUrl?: string;
  discountMode?: "percentage" | "flat";
  discountValue?: number;
  hasMaxCap?: boolean;
  maxDiscountCap?: number;
  minSpendAmount?: number;
  discountScope?: "entire_folio" | "specific_categories";
  pointsCost?: number;
  currentStep: number;
  status: "draft" | "active" | "scheduled" | "paused" | "ended" | "archived";
  unlimitedClaims?: boolean;
  maxTotalClaims?: number;
  resetCadence?: string;
  scheduledStartAt?: number;
  totalClaims: number;
  recentClaims: number;
  totalPointsBurned: number;
}

const DONUT_COLORS = ["#0c0a09", "#059669", "#d97706", "#78716c"];

export function formatCompactPoints(pts: number): string {
  const n = Number(pts) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  return n.toLocaleString();
}

export function formatRelativeTime(ts: number, nowMs = Date.now()): string {
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export interface LoyaltyBurnDashboardViewProps {
  orgId?: Id<"organizations">;
  orgName?: string;
  currencySymbol?: string;
  onCreateReward?: () => void;
  onEditReward?: (rewardId: string, step?: number) => void;
}

export function LoyaltyBurnDashboardView({
  orgId,
  orgName = "Spice Garden",
  currencySymbol = "₹",
  onCreateReward,
  onEditReward,
}: LoyaltyBurnDashboardViewProps) {
  const router = useRouter();
  const master = useLoyaltyMasterSettings(orgId);

  const [rangePeriod, setRangePeriod] = useState<BurnRangePeriod>("30d");
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const customDays = useMemo(() => {
    const s = new Date(customStartDate).getTime();
    const e = new Date(customEndDate).getTime();
    if (!isNaN(s) && !isNaN(e) && e >= s) {
      return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)));
    }
    return 7;
  }, [customStartDate, customEndDate]);
  const [statusTab, setStatusTab] = useState<BurnRewardStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<BurnCategoryFilter>("all");
  const [costTierFilter, setCostTierFilter] = useState<BurnCostTierFilter>("all");
  const [sortBy, setSortBy] = useState<"claims" | "points_cost" | "recent">("claims");
  const [currentPage, setCurrentPage] = useState(1);
  const [insightDismissed, setInsightDismissed] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);

  const closeMenu = () => {
    setOpenMenuId(null);
    setMenuPosition(null);
  };

  useEffect(() => {
    if (!openMenuId) return;
    const handleDismiss = () => closeMenu();
    window.addEventListener("scroll", handleDismiss, true);
    window.addEventListener("resize", handleDismiss);
    return () => {
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("resize", handleDismiss);
    };
  }, [openMenuId]);

  const rewardsRaw = useQuery(
    (api.loyalty as any).listLoyaltyBurnRewards,
    orgId ? { explicitOrgId: orgId } : {},
  );
  const metricsRaw = useQuery(
    (api.loyalty as any).getBurnDashboardMetrics,
    orgId
      ? {
          explicitOrgId: orgId,
          range: rangePeriod,
          ...(rangePeriod === "custom"
            ? { customStartDate, customEndDate }
            : {}),
        }
      : {
          range: rangePeriod,
          ...(rangePeriod === "custom"
            ? { customStartDate, customEndDate }
            : {}),
        },
  );

  const toggleBurnStatusMutation = useMutation((api.loyalty as any).toggleBurnRewardStatus);
  const duplicateBurnMutation = useMutation((api.loyalty as any).duplicateBurnReward);
  const archiveBurnMutation = useMutation((api.loyalty as any).archiveBurnReward);

  // Guard against SSR test mocks returning organization arrays for all queries
  const rewards: BurnRewardRow[] = useMemo(() => {
    if (
      Array.isArray(rewardsRaw) &&
      (rewardsRaw.length === 0 || "rewardCategory" in rewardsRaw[0])
    ) {
      return rewardsRaw as BurnRewardRow[];
    }
    return [];
  }, [rewardsRaw]);

  const metrics = useMemo(() => {
    if (
      metricsRaw &&
      !Array.isArray(metricsRaw) &&
      typeof metricsRaw.activeCount === "number"
    ) {
      return metricsRaw as {
        activeCount: number;
        scheduledCount: number;
        draftCount: number;
        pausedCount: number;
        endedCount: number;
        totalRewardsCount: number;
        totalClaimed: number;
        previousPeriodClaimed: number;
        claimGrowthPercent: number;
        avgDailyClaims: number;
        totalPointsBurned: number;
        totalReliefCurrencyValue: number;
        categoryBreakdown: Array<{
          key: string;
          label: string;
          pointsBurned: number;
          claims: number;
          percentage: number;
        }>;
        recentRedemptions: Array<{
          id: string;
          rewardId?: string;
          rewardTitle: string;
          categoryLabel: string;
          pointsBurned: number;
          currencyValue: number;
          customerLabel: string;
          sourceLabel: string;
          createdAt: number;
        }>;
        dominantCategory: { label: string; sharePercent: number } | null;
      };
    }

    return {
      activeCount: 0,
      scheduledCount: 0,
      draftCount: 0,
      pausedCount: 0,
      endedCount: 0,
      totalRewardsCount: 0,
      totalClaimed: 0,
      previousPeriodClaimed: 0,
      claimGrowthPercent: 0,
      avgDailyClaims: 0,
      totalPointsBurned: 0,
      totalReliefCurrencyValue: 0,
      categoryBreakdown: [],
      recentRedemptions: [],
      dominantCategory: null,
    };
  }, [metricsRaw]);

  // Filtered + Sorted Catalog
  const filteredRewards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rewards.filter((r) => {
      if (statusTab !== "all" && r.status !== statusTab) return false;
      if (categoryFilter !== "all" && r.rewardCategory !== categoryFilter) return false;
      const cost = r.pointsCost ?? 0;
      if (costTierFilter === "lt500" && cost >= 500) return false;
      if (costTierFilter === "500to1000" && (cost < 500 || cost > 1000)) return false;
      if (costTierFilter === "gt1000" && cost <= 1000) return false;
      if (q) {
        const hay = `${r.title} ${r.description || ""} ${r.badgeLabel || ""} ${r._id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "claims") {
        return b.totalClaims - a.totalClaims || b.totalPointsBurned - a.totalPointsBurned;
      }
      if (sortBy === "points_cost") {
        return (b.pointsCost ?? 0) - (a.pointsCost ?? 0);
      }
      return String(b._id).localeCompare(String(a._id));
    });
  }, [rewards, statusTab, categoryFilter, costTierFilter, searchQuery, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusTab, categoryFilter, costTierFilter, searchQuery, sortBy]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredRewards.length / pageSize));
  const pagedRewards = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRewards.slice(start, start + pageSize);
  }, [filteredRewards, currentPage]);

  const activeMenuReward = useMemo(
    () => (openMenuId ? rewards.find((r) => r._id === openMenuId) || null : null),
    [openMenuId, rewards],
  );

  const handleOpenMenu = (rewardId: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (openMenuId === rewardId) {
      closeMenu();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 220 && rect.top > 220;
    setMenuPosition({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(12, window.innerWidth - rect.right),
    });
    setOpenMenuId(rewardId);
  };

  const handleToggleStatus = async (
    reward: BurnRewardRow,
    nextStatus: "active" | "paused" | "ended",
  ) => {
    closeMenu();
    setActionError(null);
    setActionNotice(null);
    try {
      await toggleBurnStatusMutation({
        ...(orgId ? { explicitOrgId: orgId } : {}),
        rewardId: reward._id as any,
        status: nextStatus,
      });
      setActionNotice(
        `Reward "${reward.title}" marked as ${nextStatus}.`,
      );
    } catch (err: any) {
      setActionError(err?.message || "Could not update reward status.");
    }
  };

  const handleDuplicate = async (reward: BurnRewardRow) => {
    closeMenu();
    setActionError(null);
    setActionNotice(null);
    try {
      await duplicateBurnMutation({
        ...(orgId ? { explicitOrgId: orgId } : {}),
        rewardId: reward._id as any,
      });
      setActionNotice(`Duplicated "${reward.title}" into Drafts.`);
    } catch (err: any) {
      setActionError(err?.message || "Could not duplicate reward.");
    }
  };

  const handleArchive = async (reward: BurnRewardRow) => {
    closeMenu();
    setActionError(null);
    setActionNotice(null);
    try {
      await archiveBurnMutation({
        ...(orgId ? { explicitOrgId: orgId } : {}),
        rewardId: reward._id as any,
      });
      setActionNotice(`Archived "${reward.title}".`);
    } catch (err: any) {
      setActionError(err?.message || "Could not archive reward.");
    }
  };

  const describeRewardSubline = (r: BurnRewardRow): string => {
    if (r.rewardCategory === "item_redemption") {
      const modeLabel =
        r.itemSelectionMode === "multi_choice_bundle"
          ? `Pick ${r.bundlePickCount || 1} Bundle`
          : r.itemSelectionMode === "from_category"
            ? (r.selectedCategoryNames || []).join(", ") || "Category Item"
            : "Specific Menu Item";
      return `${modeLabel}${r.minSpendAmount ? ` • Min Bill ${currencySymbol}${r.minSpendAmount}` : ""}`;
    }
    const valStr =
      r.discountMode === "flat"
        ? `${currencySymbol}${r.discountValue ?? 0} Off`
        : `${r.discountValue ?? 0}% Off${
            r.hasMaxCap && r.maxDiscountCap ? ` (Max ${currencySymbol}${r.maxDiscountCap})` : ""
          }`;
    const scopeStr =
      r.discountScope === "specific_categories" ? "Category Bill" : "Entire Dining Folio";
    return `${valStr} • ${scopeStr}${
      r.minSpendAmount ? ` • Min ${currencySymbol}${r.minSpendAmount}` : ""
    }`;
  };

  const describeCategoryPill = (r: BurnRewardRow) => {
    if (r.rewardCategory === "item_redemption") {
      if (r.itemSelectionMode === "multi_choice_bundle") {
        return { label: "Multi-Choice", icon: "auto_awesome_motion", tone: "text-stone-700" };
      }
      return { label: "Item Reward", icon: "restaurant", tone: "text-amber-800" };
    }
    return { label: "Folio Discount", icon: "percent", tone: "text-emerald-800" };
  };

  // Build SVG Donut arcs from real categoryBreakdown percentages
  const donutSegments = useMemo(() => {
    const r = 48;
    const circumference = 2 * Math.PI * r;
    let cumulativeAngle = 0;
    return metrics.categoryBreakdown.map((cat, idx) => {
      const pct = Math.max(0, Math.min(100, cat.percentage));
      const dashLen = (pct / 100) * circumference;
      const offset = circumference - dashLen;
      const rotateDeg = cumulativeAngle;
      cumulativeAngle += (pct / 100) * 360;
      return {
        ...cat,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        circumference,
        dashOffset: offset,
        rotateDeg,
      };
    });
  }, [metrics.categoryBreakdown]);

  return (
    <div className="flex flex-col w-full space-y-6 font-sans">
      {/* Feedback Alerts */}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-rose-600">error</span>
            <span className="font-semibold">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-500 hover:text-rose-900 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-emerald-700">check_circle</span>
            <span className="font-semibold">{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Performance Range Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-[#e7e5e4] shadow-xs">
        <div className="flex items-center gap-2 px-2">
          <span className="material-symbols-outlined text-[18px] text-[#7a716b]">
            local_fire_department
          </span>
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
            Catalog Performance Window:
          </span>
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#faf2ee] text-[#5e5e5e] border border-[#e7e5e4] text-[10px] font-semibold">
            {orgName}
          </span>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="inline-flex rounded-lg bg-[#faf2ee] p-0.5 border border-[#e7e5e4]" role="group">
            {(
              [
                { id: "today", label: "Today" },
                { id: "7d", label: "Last 7 Days" },
                { id: "30d", label: "Last 30 Days" },
                { id: "month", label: "This Month" },
                { id: "custom", label: "Custom" },
              ] as const
            ).map((tab) => {
              const isActive = rangePeriod === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRangePeriod(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    isActive
                      ? "bg-white text-[#0c0a09] shadow-2xs border border-[#e7e5e4]"
                      : "text-[#7a716b] hover:text-[#0c0a09]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {rangePeriod === "custom" && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#0c0a09]">Custom Range:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-[#faf2ee] border border-[#e7e5e4] rounded px-2.5 py-1 text-xs font-medium text-[#0c0a09] outline-none"
              />
              <span className="text-xs text-[#7a716b]">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-[#faf2ee] border border-[#e7e5e4] rounded px-2.5 py-1 text-xs font-medium text-[#0c0a09] outline-none"
              />
              <span className="text-[11px] text-[#7a716b]">
                ({customDays} {customDays === 1 ? "day" : "days"} selected)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Metrics Strip (4 Balanced Architectural Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Active Circulation */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Active Circulation
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/60 text-[10px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              Live In POS
            </span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              {metrics.activeCount}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">Active Rewards</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>
              <strong className="text-[#0c0a09]">+{metrics.scheduledCount}</strong> scheduled upcoming
            </span>
            <span className="text-[10px] uppercase font-bold text-[#7a716b]">
              {metrics.pausedCount} paused
            </span>
          </div>
        </div>

        {/* KPI 2: Total Rewards Claimed */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Total Rewards Claimed
            </span>
            <span className="material-symbols-outlined text-[#7a716b] text-[20px]">
              confirmation_number
            </span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              {metrics.totalClaimed.toLocaleString()}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">claims</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Avg {metrics.avgDailyClaims} redemptions/day</span>
            <span
              className={`inline-flex items-center text-xs font-semibold ${
                metrics.claimGrowthPercent >= 0 ? "text-emerald-800" : "text-rose-700"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {metrics.claimGrowthPercent >= 0 ? "trending_up" : "trending_down"}
              </span>
              {metrics.claimGrowthPercent >= 0 ? `+${metrics.claimGrowthPercent}%` : `${metrics.claimGrowthPercent}%`}
            </span>
          </div>
        </div>

        {/* KPI 3: Points Burned */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Points Burned
            </span>
            <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">toll</span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              {metrics.totalPointsBurned.toLocaleString()}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">pts</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Guest subsidy relief</span>
            <span className="text-white text-[10px] font-bold uppercase tracking-wider bg-[#0c0a09] px-2 py-0.5 rounded">
              {currencySymbol}
              {metrics.totalReliefCurrencyValue.toLocaleString()} value
            </span>
          </div>
        </div>

        {/* KPI 4: Catalog Coverage & Burn Rate */}
        <div className="bg-white p-5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#7a716b]">
              Catalog &amp; Valuation
            </span>
            <span className="material-symbols-outlined text-[#7a716b] text-[20px]">
              currency_exchange
            </span>
          </div>
          <div className="my-3 flex items-baseline gap-1.5">
            <span className="font-serif text-[32px] font-bold text-[#0c0a09] leading-tight">
              {metrics.totalRewardsCount}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">catalog perks</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Master rate</span>
            <span className="text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] border border-[#e7e5e4] px-2 py-0.5 rounded">
              {master.pointsAmount} pts = {currencySymbol}
              {master.currencyValue}
            </span>
          </div>
        </div>
      </div>

      {/* Category Velocity Insight Banner */}
      {!insightDismissed && (
        <div className="bg-[#faf2ee] rounded-xl p-4 sm:p-5 border border-[#e7e5e4] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#0c0a09] flex items-center justify-center shrink-0 text-white">
              <span className="material-symbols-outlined text-[20px]">insights</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                  Category Velocity Insight
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60 text-[9.5px] font-bold uppercase tracking-wider">
                  Auto Generated
                </span>
              </div>
              <p className="text-xs text-[#5e5e5e] mt-0.5">
                {metrics.dominantCategory ? (
                  <>
                    <strong className="text-[#0c0a09]">{metrics.dominantCategory.label}</strong>{" "}
                    account for{" "}
                    <strong className="text-emerald-800">
                      {metrics.dominantCategory.sharePercent}%
                    </strong>{" "}
                    of all point redemptions across {metrics.totalClaimed.toLocaleString()} claimed rewards.
                  </>
                ) : (
                  <>
                    Your catalog is ready. Create item perks or bill discounts so diners can burn points cleanly at Cashier POS and QR tables.
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end md:self-center shrink-0">
            <button
              type="button"
              onClick={() => setInsightDismissed(true)}
              className="text-xs font-semibold text-[#7a716b] hover:text-[#0c0a09] px-3 py-1.5 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => router.push("/marketplace/loyalty/settings")}
              className="bg-white text-[#0c0a09] border border-[#e7e5e4] text-xs font-semibold px-3.5 py-1.5 rounded-lg shadow-2xs hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Adjust Burn Rules →
            </button>
          </div>
        </div>
      )}

      {/* Split Workspace: Catalog Table (8 Cols) + Right Analytics & Live Feed Rail (4 Cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT 8 COLS: Rewards & Redemption Catalog */}
        <div className="xl:col-span-8 bg-white rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col">
          {/* Card Header + Filters */}
          <div className="p-5 sm:p-6 border-b border-[#e7e5e4] flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
                  Rewards &amp; Redemption Catalog
                </h2>
                <p className="text-xs text-[#5e5e5e] mt-0.5">
                  Configure items, bundles, and bill discounts customers can unlock by burning loyalty points.
                </p>
              </div>
              <button
                type="button"
                onClick={onCreateReward}
                className="h-9 px-4 bg-[#0c0a09] hover:bg-stone-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]">add</span>
                <span>Create New Reward</span>
              </button>
            </div>

            {/* Search + Category & Burn Tier Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[#7a716b]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reward title, badge or ID..."
                  className="w-full h-9 pl-9 pr-3 bg-[#faf2ee] text-[#0c0a09] placeholder-[#7a716b] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:bg-white focus:border-[#0c0a09]"
                />
              </div>

              <select
                aria-label="Filter by reward category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as BurnCategoryFilter)}
                className="h-9 px-3 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg border border-[#e7e5e4] focus:outline-none cursor-pointer"
              >
                <option value="all">Category: All Types</option>
                <option value="item_redemption">Item Redemption</option>
                <option value="discount_reward">Folio Bill Discount</option>
              </select>

              <select
                aria-label="Filter by points cost tier"
                value={costTierFilter}
                onChange={(e) => setCostTierFilter(e.target.value as BurnCostTierFilter)}
                className="h-9 px-3 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg border border-[#e7e5e4] focus:outline-none cursor-pointer"
              >
                <option value="all">Burn Tier: Any</option>
                <option value="lt500">&lt; 500 PTS</option>
                <option value="500to1000">500 – 1,000 PTS</option>
                <option value="gt1000">&gt; 1,000 PTS</option>
              </select>

              <select
                aria-label="Sort rewards"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-9 px-3 bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold rounded-lg border border-[#e7e5e4] focus:outline-none cursor-pointer"
              >
                <option value="claims">Sort: Most Claimed</option>
                <option value="points_cost">Sort: Highest Cost</option>
                <option value="recent">Sort: Newest</option>
              </select>
            </div>
          </div>

          {/* Segment Status Tabs */}
          <div className="px-5 sm:px-6 flex items-center gap-2 bg-white border-b border-[#e7e5e4] overflow-x-auto">
            {(
              [
                { id: "all", label: "All Rewards", count: rewards.length },
                { id: "active", label: "Active", count: metrics.activeCount },
                { id: "scheduled", label: "Scheduled", count: metrics.scheduledCount },
                { id: "paused", label: "Paused", count: metrics.pausedCount },
                { id: "draft", label: "Draft", count: metrics.draftCount },
                { id: "ended", label: "Ended", count: metrics.endedCount },
              ] as const
            ).map((tab) => {
              const isSelected = statusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id)}
                  className={`py-3 px-2.5 flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? "text-[#0c0a09] border-b-2 border-[#0c0a09]"
                      : "text-[#7a716b] hover:text-[#0c0a09]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isSelected ? "bg-[#0c0a09] text-white" : "bg-[#faf2ee] text-[#7a716b]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Data Grid Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#faf2ee]/60 border-b border-[#e7e5e4] text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  <th className="py-3 px-4 sm:px-5 whitespace-nowrap">Reward Item &amp; Details</th>
                  <th className="py-3 px-3 whitespace-nowrap">Category</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Points Cost</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Claims</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Burn Vol.</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cap &amp; Status</th>
                  <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4] text-xs">
                {pagedRewards.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center">
                      <div className="max-w-sm mx-auto flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#7a716b]">
                          <span className="material-symbols-outlined text-[24px]">redeem</span>
                        </div>
                        <div>
                          <p className="font-serif text-base font-semibold text-[#0c0a09]">
                            {rewards.length === 0
                              ? "No Burning Rewards Created Yet"
                              : "No Rewards Match Current Filters"}
                          </p>
                          <p className="text-xs text-[#5e5e5e] mt-1">
                            {rewards.length === 0
                              ? "Create your first item redemption or dining folio discount reward for guests to burn points."
                              : "Try clearing search text or switching back to All Rewards."}
                          </p>
                        </div>
                        {rewards.length === 0 && (
                          <button
                            type="button"
                            onClick={onCreateReward}
                            className="mt-1 px-4 py-2 rounded-lg bg-[#0c0a09] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer"
                          >
                            + Create First Reward
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  pagedRewards.map((reward, idx) => {
                    const catPill = describeCategoryPill(reward);
                    const hasCap =
                      reward.unlimitedClaims === false &&
                      typeof reward.maxTotalClaims === "number" &&
                      reward.maxTotalClaims > 0;
                    const capPct = hasCap
                      ? Math.min(100, Math.round((reward.totalClaims / reward.maxTotalClaims!) * 100))
                      : 0;

                    return (
                      <tr key={reward._id} className="hover:bg-[#faf2ee]/40 transition-colors">
                        <td className="py-3.5 px-4 sm:px-5">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="w-10 h-10 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center shrink-0 overflow-hidden relative">
                              {reward.customAssetUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={reward.customAssetUrl}
                                  alt={reward.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className={`material-symbols-outlined text-[20px] ${catPill.tone}`}>
                                  {catPill.icon}
                                </span>
                              )}
                              {sortBy === "claims" && currentPage === 1 && idx < 3 && (
                                <span className="absolute top-0 left-0 bg-[#0c0a09] text-white text-[8px] font-bold px-1 rounded-br">
                                  #{idx + 1}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/marketplace/loyalty/rewards/performance/${reward._id}`,
                                    )
                                  }
                                  className="font-bold text-[#0c0a09] hover:underline truncate max-w-[210px] text-left cursor-pointer"
                                >
                                  {reward.title}
                                </button>
                                {reward.badgeLabel && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60 text-[9.5px] font-bold">
                                    {reward.badgeLabel}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#7a716b] truncate max-w-[260px]">
                                {describeRewardSubline(reward)}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0c0a09]">
                            <span className={`material-symbols-outlined text-[14px] ${catPill.tone}`}>
                              {catPill.icon}
                            </span>
                            {catPill.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-[#0c0a09]">
                          {typeof reward.pointsCost === "number" && reward.pointsCost > 0 ? (
                            <>
                              {reward.pointsCost.toLocaleString()}{" "}
                              <span className="text-[10px] font-semibold text-[#7a716b]">PTS</span>
                            </>
                          ) : (
                            <span className="text-[#7a716b] font-medium">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="font-bold text-[#0c0a09]">
                            {reward.totalClaims.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-emerald-700 font-semibold">
                            +{reward.recentClaims} this wk
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap font-bold text-[#0c0a09]">
                          {formatCompactPoints(reward.totalPointsBurned)}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5 min-w-[105px]">
                            <span
                              className={`inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider ${
                                reward.status === "active"
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                                  : reward.status === "scheduled"
                                    ? "bg-blue-50 text-blue-800 border border-blue-200/60"
                                    : reward.status === "paused"
                                      ? "bg-amber-50 text-amber-800 border border-amber-200/60"
                                      : reward.status === "ended"
                                        ? "bg-[#fdf8f7] text-[#7a716b] border border-[#e7e5e4]"
                                        : "bg-stone-100 text-[#5e5e5e] border border-stone-200"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  reward.status === "active"
                                    ? "bg-emerald-600"
                                    : reward.status === "scheduled"
                                      ? "bg-blue-600"
                                      : reward.status === "paused"
                                        ? "bg-amber-600"
                                        : "bg-stone-400"
                                }`}
                              />
                              {reward.status}
                            </span>

                            {hasCap ? (
                              <div className="w-24">
                                <div className="flex justify-between text-[9.5px] text-[#7a716b] font-semibold mb-0.5">
                                  <span>
                                    {reward.totalClaims}/{reward.maxTotalClaims}
                                  </span>
                                  <span>{capPct}%</span>
                                </div>
                                <div className="w-full bg-[#faf2ee] h-1 rounded-full overflow-hidden border border-[#e7e5e4]">
                                  <div
                                    className="bg-[#0c0a09] h-full rounded-full"
                                    style={{ width: `${capPct}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                                <span className="material-symbols-outlined text-[12px]">
                                  all_inclusive
                                </span>
                                {reward.resetCadence === "monthly" ? "Monthly Reset" : "Unlimited"}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {reward.status === "draft" ? (
                              <button
                                type="button"
                                onClick={() => onEditReward?.(reward._id, reward.currentStep)}
                                className="px-2.5 py-1 rounded-md bg-[#faf2ee] hover:bg-[#0c0a09] text-[#0c0a09] hover:text-white border border-[#e7e5e4] text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                Resume
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleStatus(
                                    reward,
                                    reward.status === "active" ? "paused" : "active",
                                  )
                                }
                                className="px-2.5 py-1 rounded-md bg-[#faf2ee] hover:bg-[#0c0a09] text-[#0c0a09] hover:text-white border border-[#e7e5e4] text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                {reward.status === "active" ? "Pause" : "Activate"}
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`More actions for ${reward.title}`}
                              onClick={(e) => handleOpenMenu(reward._id, e)}
                              className="p-1 rounded-md text-[#7a716b] hover:text-[#0c0a09] hover:bg-[#faf2ee] cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                more_vert
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredRewards.length > 0 && (
            <div className="px-5 py-3 border-t border-[#e7e5e4] flex items-center justify-between text-xs text-[#7a716b]">
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filteredRewards.length)} of{" "}
                {filteredRewards.length} rewards
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-[#e7e5e4] bg-white text-[#0c0a09] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 font-semibold text-[#0c0a09]">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-[#e7e5e4] bg-white text-[#0c0a09] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT 4 COLS: Analytics Breakdown & Live Feed */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          {/* Card 1: Redemption Share by Category (SVG Donut Chart) */}
          <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0c0a09]">
                  Redemption Share by Category
                </h3>
                <p className="text-[11px] text-[#7a716b]">Points distribution volume</p>
              </div>
              <span className="material-symbols-outlined text-[#7a716b] text-[18px]">
                pie_chart
              </span>
            </div>

            <div className="flex items-center justify-center py-2 relative">
              <svg className="w-36 h-36 transform -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  fill="transparent"
                  r="48"
                  stroke="#faf2ee"
                  strokeWidth="14"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="60"
                    cy="60"
                    fill="transparent"
                    r="48"
                    stroke={seg.color}
                    strokeDasharray={seg.circumference}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="round"
                    strokeWidth="14"
                    style={{
                      transformOrigin: "60px 60px",
                      transform: `rotate(${seg.rotateDeg}deg)`,
                    }}
                  />
                ))}
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="font-serif text-xl font-bold text-[#0c0a09]">
                  {formatCompactPoints(metrics.totalPointsBurned)}
                </span>
                <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Burned
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 text-xs">
              {metrics.categoryBreakdown.length === 0 ? (
                <p className="text-center text-[11px] text-[#7a716b] py-1">
                  No category burn data in selected period yet.
                </p>
              ) : (
                metrics.categoryBreakdown.map((cat, idx) => (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#faf2ee]/60 border border-[#e7e5e4]/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="font-medium text-[#0c0a09] truncate">{cat.label}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-bold text-[#0c0a09]">{cat.percentage}%</span>
                      <span className="text-[10px] uppercase font-semibold text-[#7a716b]">
                        {formatCompactPoints(cat.pointsBurned)} PTS
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Card 2: Recent Redemptions Live POS Feed */}
          <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                <h3 className="text-sm font-bold text-[#0c0a09]">Recent Redemptions</h3>
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                Live POS Feed
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {metrics.recentRedemptions.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#faf2ee]/60 border border-[#e7e5e4] text-center text-xs text-[#7a716b]">
                  No redemptions recorded in this period yet.
                </div>
              ) : (
                metrics.recentRedemptions.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-[#faf2ee]/70 border border-[#e7e5e4]/70 flex items-start gap-2.5"
                  >
                    <div className="w-8 h-8 rounded-full bg-white border border-[#e7e5e4] flex items-center justify-center shrink-0 text-[#0c0a09]">
                      <span className="material-symbols-outlined text-[16px]">
                        point_of_sale
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0c0a09] truncate">
                          {item.sourceLabel}
                        </span>
                        <span className="text-[10px] text-[#7a716b] shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#5e5e5e] truncate">
                        {item.rewardTitle}
                      </p>
                      <div className="flex items-center justify-between mt-1 text-[10px]">
                        <span className="text-[#7a716b] truncate">
                          Guest: {item.customerLabel}
                        </span>
                        <span className="font-bold text-[#0c0a09] shrink-0">
                          -{item.pointsBurned.toLocaleString()} PTS
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Card 3: Quick Rule Setting Teaser */}
          <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                <span className="material-symbols-outlined text-[20px]">currency_exchange</span>
              </div>
              <div>
                <span className="text-xs font-bold text-[#0c0a09] block">Burn Rate Ratio</span>
                <span className="text-[11px] text-[#5e5e5e]">
                  {master.pointsAmount} Points = {currencySymbol}
                  {master.currencyValue.toFixed(2)} Bill Offset
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push("/marketplace/loyalty/settings")}
              className="text-xs font-bold text-[#0c0a09] hover:underline cursor-pointer shrink-0"
            >
              Adjust
            </button>
          </div>
        </div>
      </div>

      {/* Fixed Portal Dropdown Menu for Row Actions */}
      {openMenuId && activeMenuReward && menuPosition && (
        <>
          <div className="fixed inset-0 z-40" onClick={closeMenu} aria-hidden="true" />
          <div
            className="fixed z-50 w-44 bg-white rounded-xl shadow-xl border border-[#e7e5e4] py-1.5 text-xs"
            style={{
              top: menuPosition.top,
              bottom: menuPosition.bottom,
              right: menuPosition.right,
            }}
          >
            <button
              type="button"
              onClick={() => {
                const targetId = activeMenuReward._id;
                closeMenu();
                router.push(`/marketplace/loyalty/rewards/performance/${targetId}`);
              }}
              className="w-full px-3.5 py-2 text-left text-[#0c0a09] hover:bg-[#faf2ee] font-medium flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                query_stats
              </span>
              <span>View Analytics</span>
            </button>
            {activeMenuReward.status !== "draft" && (
              <button
                type="button"
                onClick={() =>
                  handleToggleStatus(
                    activeMenuReward,
                    activeMenuReward.status === "active" ? "paused" : "active",
                  )
                }
                className="w-full px-3.5 py-2 text-left text-[#0c0a09] hover:bg-[#faf2ee] font-medium flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                  {activeMenuReward.status === "active" ? "pause_circle" : "play_circle"}
                </span>
                <span>{activeMenuReward.status === "active" ? "Pause Reward" : "Activate"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDuplicate(activeMenuReward)}
              className="w-full px-3.5 py-2 text-left text-[#0c0a09] hover:bg-[#faf2ee] font-medium flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                content_copy
              </span>
              <span>Duplicate</span>
            </button>
            {activeMenuReward.status !== "draft" && activeMenuReward.status !== "ended" && (
              <button
                type="button"
                onClick={() => handleToggleStatus(activeMenuReward, "ended")}
                className="w-full px-3.5 py-2 text-left text-[#0c0a09] hover:bg-[#faf2ee] font-medium flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                  stop_circle
                </span>
                <span>End Reward</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleArchive(activeMenuReward)}
              className="w-full px-3.5 py-2 text-left text-rose-700 hover:bg-rose-50 font-medium flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">delete</span>
              <span>Archive</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
