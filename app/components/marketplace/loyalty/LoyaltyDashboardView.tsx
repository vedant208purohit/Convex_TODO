"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";
import { clearLoyaltyWizardDraftStorage } from "./LoyaltyWizardContext";
import { LoyaltyBurnDashboardView } from "./LoyaltyBurnDashboardView";

export type OfferStatus = "active" | "scheduled" | "paused" | "draft" | "expired";
export type PerformancePeriod = "today" | "7d" | "30d" | "month" | "custom";
export type EarningCategoryFilter = "all" | "tiers" | "welcome" | "midweek" | "category";

const EARNING_FILTER_OPTIONS: Array<{ value: EarningCategoryFilter; label: string }> = [
  { value: "all", label: "How Customers Earn (All)" },
  { value: "tiers", label: "Order Amount Tiers" },
  { value: "welcome", label: "First Order Bonus" },
  { value: "midweek", label: "Selected Days (Midweek)" },
  { value: "category", label: "Category Specific" },
];

const DATE_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "Date: Any" },
  { value: "week", label: "Active This Week" },
  { value: "expiring", label: "Expiring Soon" },
  { value: "month", label: "Created This Month" },
];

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
  isDbRule?: boolean;
}

export function formatOfferDate(dateVal: any): string {
  if (!dateVal || dateVal === "none" || dateVal === "never" || dateVal === "undefined") {
    return "none";
  }
  if (typeof dateVal === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateVal)) {
    const parts = dateVal.split("-");
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const date = new Date(year, month, day);
    if (!isNaN(date.getTime())) {
      return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  if (typeof dateVal === "string" && /^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(dateVal.trim())) {
    return dateVal.trim();
  }
  const date = new Date(dateVal);
  if (!isNaN(date.getTime())) {
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return String(dateVal);
}

export function LoyaltyDashboardView({
  initialTab,
}: {
  initialTab?: "earning" | "burning";
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams?.get("tab");

  const [activeProgramTab, setActiveProgramTab] = useState<"earning" | "burning">(
    () => initialTab ?? (urlTab === "burning" ? "burning" : "earning"),
  );
  const [burnWizardNotice, setBurnWizardNotice] = useState<string | null>(null);

  useEffect(() => {
    if (urlTab === "burning" || urlTab === "earning") {
      setActiveProgramTab(urlTab);
    }
  }, [urlTab]);

  const handleSwitchProgramTab = (tab: "earning" | "burning") => {
    setActiveProgramTab(tab);
    setBurnWizardNotice(null);
    router.replace(
      tab === "burning" ? "/marketplace/loyalty?tab=burning" : "/marketplace/loyalty?tab=earning",
    );
  };

  const handleCreateBurnReward = () => {
    setBurnWizardNotice(null);
    router.push("/marketplace/loyalty/rewards/create?step=1&new=1");
  };

  const handleEditBurnReward = (rewardId: string, step?: number) => {
    setBurnWizardNotice(null);
    const targetStep = step && step >= 1 && step <= 6 ? step : 1;
    router.push(
      `/marketplace/loyalty/rewards/create?step=${targetStep}&rewardId=${encodeURIComponent(rewardId)}`,
    );
  };

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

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
  const [dateFilter, setDateFilter] = useState("all");
  const [openFilterDropdown, setOpenFilterDropdown] = useState<"earning" | "date" | null>(null);

  // Custom date picker states
  const [customStartDate, setCustomStartDate] = useState("2026-10-27");
  const [customEndDate, setCustomEndDate] = useState("2026-11-26");

  const customDays = useMemo(() => {
    try {
      const s = new Date(customStartDate).getTime();
      const e = new Date(customEndDate).getTime();
      const diff = Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)));
      return isNaN(diff) ? 30 : diff;
    } catch {
      return 30;
    }
  }, [customStartDate, customEndDate]);

  // Active Dropdown Menu state for row actions (fixed viewport coordinates prevent overflow clipping)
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

  const handleOpenRowMenu = (
    offerId: string,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (openMenuId === offerId) {
      closeMenu();
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 210 && rect.top > 210;
    setMenuPosition({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(12, window.innerWidth - rect.right),
    });
    setOpenMenuId(offerId);
  };

  // Selected Offer for "View Details" Modal
  const [selectedOfferForDetail, setSelectedOfferForDetail] = useState<PointsOfferItem | null>(null);

  // Local state for toggled statuses, errors, and newly created/duplicated offers
  const [localOverrides, setLocalOverrides] = useState<Record<string, OfferStatus>>({});
  const [extraOffers, setExtraOffers] = useState<PointsOfferItem[]>([]);
  const [activationError, setActivationError] = useState<string | null>(null);

  // Convex live queries & mutations
  const dbRules = useQuery((api.loyalty as any).listLoyaltyRules, {});
  const dashboardMetricsFromDb = useQuery((api.loyalty as any).getLoyaltyDashboardMetrics, {
    period: performancePeriod,
    customDays: performancePeriod === "custom" ? customDays : undefined,
  });
  const burnMetricsSummary = useQuery(
    (api.loyalty as any).getBurnDashboardMetrics,
    activeOrg?._id ? { explicitOrgId: activeOrg._id, range: "30d" } : "skip",
  );
  const burnActiveCount =
    burnMetricsSummary &&
    !Array.isArray(burnMetricsSummary) &&
    typeof burnMetricsSummary.activeCount === "number"
      ? burnMetricsSummary.activeCount
      : 0;
  const master = useLoyaltyMasterSettings(activeOrg?._id);

  const toggleStatusMutation = useMutation((api.loyalty as any).toggleLoyaltyRuleStatus);
  const duplicateMutation = useMutation((api.loyalty as any).duplicateLoyaltyRule);
  const archiveMutation = useMutation((api.loyalty as any).archiveLoyaltyRule);

  // Initial canonical baseline offers for the restaurant
  const initialOffers: PointsOfferItem[] = useMemo(
    () => [
      {
        id: "off-1",
        code: "OFFER-0091",
        name: "Regular Order Points",
        ruleCategory: "Standard Rule",
        icon: currencyInfo.code === "INR" ? "currency_rupee" : "payments",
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
        branch: orgName,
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
        branch: orgName,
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
        branch: orgName,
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
        branch: orgName,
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
    ],
    [currencySymbol, orgName],
  );

  // Map custom Convex DB rules
  const dbOffers: PointsOfferItem[] = useMemo(() => {
    if (!dbRules || !Array.isArray(dbRules) || dbRules.length === 0) return [];
    const validRules = dbRules.filter(
      (r: any) => r && (r.ruleName || r.actionType || (r.currentStep && !r.appSlug)),
    );
    if (validRules.length === 0) return [];
    return validRules.map((rule: any) => {
      const cfg = rule.actionConfig || {};
      let earnDesc = `${currencySymbol}100 Spend = 10 Points`;
      let earnType: PointsOfferItem["earnType"] = "tiers";
      let icon = currencyInfo.code === "INR" ? "currency_rupee" : "payments";
      let ruleCat = "Custom Offer";

      if (rule.actionType === "first-order") {
        earnType = "welcome";
        icon = "celebration";
        ruleCat = "Acquisition Booster";
        const bonusPts = cfg.firstOrderBonus?.points || cfg.bonusPoints || 100;
        const minSpend = cfg.firstOrderBonus?.minSpend || cfg.minSpend || 500;
        earnDesc = `Spend ${currencySymbol}${Number(minSpend).toLocaleString()} = ${Number(bonusPts).toLocaleString()} Bonus Points`;
      } else if (rule.actionType === "special-days") {
        earnType = "midweek";
        icon = "event_repeat";
        ruleCat = "Midweek / Special Days";
        earnDesc = "Double Points (Special Days)";
      } else if (cfg.spendingMode === "single") {
        earnType = "tiers";
        icon = currencyInfo.code === "INR" ? "currency_rupee" : "payments";
        ruleCat = "Fixed Rate Rule";
        earnDesc = `${currencySymbol}${Number(cfg.singleRate?.spend || 100).toLocaleString()} Spend = ${Number(cfg.singleRate?.points || 10).toLocaleString()} Points`;
      } else if (cfg.amountTiers && cfg.amountTiers.length > 0) {
        earnType = "tiers";
        icon = "workspace_premium";
        ruleCat = "Spend Tier Rule";
        const firstTier = cfg.amountTiers[0];
        earnDesc = `Spend ${currencySymbol}${Number(firstTier.minAmount).toLocaleString()} = ${Number(firstTier.points).toLocaleString()} Points`;
      }

      const rawStartDate =
        rule.limits?.startDate || rule.startDate || rule.createdAt;
      const formattedStartDate = formatOfferDate(rawStartDate);

      const isRange =
        rule.limits?.scheduleType === "range" ||
        (rule.limits?.endDate && rule.limits?.endDate !== "none");
      const rawEndDate = isRange ? rule.limits?.endDate || rule.endDate : "none";
      const formattedEndDate = formatOfferDate(rawEndDate);

      const mappedStatus: OfferStatus =
        rule.status === "archived"
          ? "expired"
          : rule.status === "scheduled"
            ? "scheduled"
            : rule.status === "active"
              ? "active"
              : rule.status === "paused"
                ? "paused"
                : "draft";

      const rName = rule.ruleName || rule.name || "Custom Offer";

      return {
        id: rule._id,
        code: `OFFER-${String(rule._id).slice(-4).toUpperCase()}`,
        name: rName,
        ruleCategory: ruleCat,
        icon,
        earnDescription: earnDesc,
        earnType,
        customersRewarded: rule.stats?.customersRewarded ?? 0,
        totalPointsGiven: rule.stats?.pointsGiven ?? 0,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
        status: mappedStatus,
        branch: orgName,
        isDbRule: true,
      };
    });
  }, [dbRules, currencySymbol, orgName]);

  // Combined live offers list with local status overrides
  // When real Convex DB rules exist, ONLY display the user's real DB offers!
  const hasLoadedDbRules = Array.isArray(dbRules);
  const offers: PointsOfferItem[] = useMemo(() => {
    let combined: PointsOfferItem[] = [];
    if (dbOffers.length > 0) {
      // User has real rules in Convex DB! Show ONLY the user's real DB offers + session extra offers
      combined = [...extraOffers, ...dbOffers];
    } else if (hasLoadedDbRules && dbRules.length === 0) {
      // User has connected DB with 0 rules created yet
      combined = [...extraOffers];
    } else {
      // Unseeded / test mock environment where dbRules is not an array of loyalty rules
      combined = [...extraOffers, ...initialOffers];
    }

    return combined.map((o) => {
      if (localOverrides[o.id]) {
        return { ...o, status: localOverrides[o.id] };
      }
      return o;
    });
  }, [extraOffers, dbOffers, initialOffers, localOverrides, hasLoadedDbRules, dbRules]);

  const activeMenuOffer = useMemo(
    () => (openMenuId ? offers.find((o) => o.id === openMenuId) || null : null),
    [openMenuId, offers],
  );

  // Counts for Segmented Tabs
  const statusCounts = useMemo(() => {
    return {
      all: offers.length,
      active: offers.filter((o) => o.status === "active").length,
      scheduled: offers.filter((o) => o.status === "scheduled").length,
      paused: offers.filter((o) => o.status === "paused").length,
      draft: offers.filter((o) => o.status === "draft").length,
      expired: offers.filter((o) => o.status === "expired").length,
    };
  }, [offers]);

  // Auto-switch to "draft" tab on initial load if 0 active offers exist but draft offers exist
  const hasAutoSwitchedTabRef = React.useRef(false);
  React.useEffect(() => {
    if (!hasAutoSwitchedTabRef.current && statusCounts.active === 0 && statusCounts.draft > 0) {
      setSelectedStatusTab("draft");
      hasAutoSwitchedTabRef.current = true;
    }
  }, [statusCounts.active, statusCounts.draft]);

  // Dynamic performance window metrics for the 4 Bento cards
  const periodMetrics = useMemo(() => {
    if (
      dashboardMetricsFromDb &&
      !Array.isArray(dashboardMetricsFromDb) &&
      typeof dashboardMetricsFromDb.totalPointsGiven === "number"
    ) {
      return {
        activeOffers: statusCounts.active,
        totalPoints: dashboardMetricsFromDb.totalPointsGiven,
        pointsGrowth: dashboardMetricsFromDb.pointsGrowthPercent,
        customers: dashboardMetricsFromDb.customersRewarded,
        returningBadge: dashboardMetricsFromDb.returningPercent,
        pointsUsed: dashboardMetricsFromDb.pointsUsed,
        pointsValue: dashboardMetricsFromDb.pointsUsedValue,
      };
    }

    // If there are 0 active offers, metrics must be 0!
    if (statusCounts.active === 0) {
      return {
        activeOffers: 0,
        totalPoints: 0,
        pointsGrowth: "0%",
        customers: 0,
        returningBadge: "0% returning",
        pointsUsed: 0,
        pointsValue: 0,
      };
    }

    // Dynamic calibrated fallbacks based on selected performance period (scaled by active offers)
    const activeMultiplier = statusCounts.active / 4;
    switch (performancePeriod) {
      case "today":
        return {
          activeOffers: statusCounts.active,
          totalPoints: Math.round(2850 * activeMultiplier),
          pointsGrowth: "+8%",
          customers: Math.round(85 * activeMultiplier),
          returningBadge: "71% returning",
          pointsUsed: Math.round(1120 * activeMultiplier),
          pointsValue: Math.round(112 * activeMultiplier),
        };
      case "7d":
        return {
          activeOffers: statusCounts.active,
          totalPoints: Math.round(19400 * activeMultiplier),
          pointsGrowth: "+12%",
          customers: Math.round(580 * activeMultiplier),
          returningBadge: "65% returning",
          pointsUsed: Math.round(7200 * activeMultiplier),
          pointsValue: Math.round(720 * activeMultiplier),
        };
      case "month":
        return {
          activeOffers: statusCounts.active,
          totalPoints: Math.round(94200 * activeMultiplier),
          pointsGrowth: "+15%",
          customers: Math.round(2710 * activeMultiplier),
          returningBadge: "69% returning",
          pointsUsed: Math.round(35800 * activeMultiplier),
          pointsValue: Math.round(3580 * activeMultiplier),
        };
      case "custom": {
        const factor = (Math.max(1, Math.min(60, customDays)) / 30) * activeMultiplier;
        return {
          activeOffers: statusCounts.active,
          totalPoints: Math.round(85600 * factor),
          pointsGrowth: "+14%",
          customers: Math.round(2450 * factor),
          returningBadge: "68% returning",
          pointsUsed: Math.round(32400 * factor),
          pointsValue: Math.round(3240 * factor),
        };
      }
      case "30d":
      default:
        return {
          activeOffers: statusCounts.active,
          totalPoints: Math.round(85600 * activeMultiplier),
          pointsGrowth: "+14%",
          customers: Math.round(2450 * activeMultiplier),
          returningBadge: "68% returning",
          pointsUsed: Math.round(32400 * activeMultiplier),
          pointsValue: Math.round(3240 * activeMultiplier),
        };
    }
  }, [performancePeriod, statusCounts.active, dashboardMetricsFromDb, customDays]);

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
      // 4. Date filter
      if (dateFilter === "week") {
        if (offer.status !== "active") return false;
      } else if (dateFilter === "expiring") {
        if (offer.endDate === "none" || offer.status === "expired") return false;
      } else if (dateFilter === "month") {
        if (offer.status === "expired") return false;
      }
      return true;
    });
  }, [offers, selectedStatusTab, searchQuery, earningFilter, dateFilter]);

  // Quick Action Handlers
  const handleToggleStatus = async (offerId: string): Promise<boolean> => {
    const target = offers.find((o) => o.id === offerId);
    const current =
      localOverrides[offerId] || target?.status || "active";
    const next: OfferStatus = current === "active" ? "paused" : "active";
    closeMenu();

    setActivationError(null);
    setLocalOverrides((prev) => ({ ...prev, [offerId]: next }));

    // Call Convex backend if it is a persisted DB rule
    if (target?.isDbRule || offerId.length > 10) {
      try {
        const res = await toggleStatusMutation({ ruleId: offerId as any });
        if (res && res.success === false) {
          setLocalOverrides((prev) => {
            const reverted = { ...prev };
            delete reverted[offerId];
            return reverted;
          });
          setActivationError(res.error || "Could not update offer status.");
          return false;
        }
        setLocalOverrides((prev) => {
          const cleaned = { ...prev };
          delete cleaned[offerId];
          return cleaned;
        });
      } catch (err: any) {
        setLocalOverrides((prev) => {
          const reverted = { ...prev };
          delete reverted[offerId];
          return reverted;
        });
        setActivationError(err?.message || "Could not update offer status.");
        return false;
      }
    }
    return true;
  };

  const handleDuplicateOffer = async (offer: PointsOfferItem) => {
    closeMenu();

    if (offer.isDbRule || offer.id.length > 10) {
      try {
        await duplicateMutation({ ruleId: offer.id as any });
      } catch (err) {
        console.warn("Duplicate rule error:", err);
      }
      return;
    }

    const duplicated: PointsOfferItem = {
      ...offer,
      id: `off-${Date.now()}`,
      code: `OFFER-0${Math.floor(100 + Math.random() * 900)}`,
      name: `${offer.name} (Copy)`,
      status: "draft",
      customersRewarded: 0,
      totalPointsGiven: 0,
    };
    setExtraOffers((prev) => [duplicated, ...prev]);
  };

  const handleEndOffer = async (offerId: string) => {
    setLocalOverrides((prev) => ({ ...prev, [offerId]: "expired" }));
    closeMenu();

    const target = offers.find((o) => o.id === offerId);
    if (target?.isDbRule || offerId.length > 10) {
      try {
        await archiveMutation({ ruleId: offerId as any });
      } catch (err) {
        console.warn("Archive rule error:", err);
      }
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8 space-y-6">
      {/* Top Breadcrumb & Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide font-sans">
            <Link href="/marketplace" className="hover:text-[#0c0a09] transition-colors">
              Marketplace
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">chevron_right</span>
            <span className="text-[#0c0a09] font-bold">Loyalty &amp; Rewards</span>
          </div>
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
            {activeProgramTab === "burning" ? "Rewards & Redemption Catalog" : "Loyalty & Rewards"}
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] font-sans">
            {activeProgramTab === "burning"
              ? "Monitor customer reward redemptions, active claims, points burned, and catalog perks."
              : "Manage your points offers and see how customers are earning and using points."}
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
            <span>{activeProgramTab === "burning" ? "Redemption Rules" : "Loyalty Settings"}</span>
          </button>
          {activeProgramTab === "burning" ? (
            <button
              type="button"
              onClick={handleCreateBurnReward}
              className="h-9 px-4 bg-[#0c0a09] hover:bg-stone-800 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Create New Reward</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clearLoyaltyWizardDraftStorage();
                router.push("/marketplace/loyalty/create?step=1&new=1");
              }}
              className="h-9 px-4 bg-[#0c0a09] hover:bg-stone-800 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Create New Points Offer</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Loyalty Program Switcher Tabs: Earning vs Burning */}
      <div
        role="tablist"
        aria-label="Loyalty Program Sections"
        className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#e7e5e4] shadow-xs w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeProgramTab === "earning"}
          onClick={() => handleSwitchProgramTab("earning")}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeProgramTab === "earning"
              ? "bg-[#0c0a09] text-white shadow-2xs"
              : "text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#faf2ee]"
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">stars</span>
          <span>Earning</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeProgramTab === "earning"
                ? "bg-white/20 text-white"
                : "bg-[#faf2ee] text-[#7a716b]"
            }`}
          >
            {statusCounts.active}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeProgramTab === "burning"}
          onClick={() => handleSwitchProgramTab("burning")}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeProgramTab === "burning"
              ? "bg-[#0c0a09] text-white shadow-2xs"
              : "text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#faf2ee]"
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">redeem</span>
          <span>Burning</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeProgramTab === "burning"
                ? "bg-white/20 text-white"
                : "bg-[#faf2ee] text-[#7a716b]"
            }`}
          >
            {burnActiveCount}
          </span>
        </button>
      </div>

      {burnWizardNotice && activeProgramTab === "burning" && (
        <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">info</span>
            <span className="font-medium">{burnWizardNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBurnWizardNotice(null)}
            className="text-[#7a716b] hover:text-[#0c0a09] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Setup Prompt Banner when Master Loyalty Settings have not been configured yet */}
      {master.isSetupMissing && (
        <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] text-amber-800 mt-0.5 shrink-0">
              tune
            </span>
            <div>
              <span className="text-xs font-bold text-amber-950 block">
                Complete Loyalty Settings First
              </span>
              <span className="text-xs text-amber-900/90 block mt-0.5">
                Configure your point valuation and redemption rules before creating and activating earning offers.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push("/marketplace/loyalty/settings")}
            className="h-9 px-4 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
          >
            Configure Loyalty Settings →
          </button>
        </div>
      )}

      {activeProgramTab === "burning" ? (
        <LoyaltyBurnDashboardView
          orgId={activeOrg?._id}
          orgName={orgName}
          currencySymbol={currencySymbol}
          onCreateReward={handleCreateBurnReward}
          onEditReward={handleEditBurnReward}
        />
      ) : (
        <>

      {/* Date Range Filter Row */}
      <div className="flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-[#e7e5e4] shadow-xs">
        <div className="flex items-center justify-between flex-wrap gap-2.5">
          <div className="flex items-center gap-2 px-2">
            <span className="material-symbols-outlined text-[18px] text-[#7a716b]">analytics</span>
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
              Performance Window:
            </span>
          </div>
          <div className="inline-flex rounded-lg bg-[#faf2ee] p-0.5 border border-[#e7e5e4]" role="group">
            {(
              [
                { id: "today", label: "Today", icon: undefined },
                { id: "7d", label: "Last 7 Days", icon: undefined },
                { id: "30d", label: "Last 30 Days", icon: undefined },
                { id: "month", label: "This Month", icon: undefined },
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

        {/* Custom Date Range Picker when Custom tab is selected */}
        {performancePeriod === "custom" && (
          <div className="flex items-center gap-3 pt-2 border-t border-[#e7e5e4] px-2 flex-wrap animate-in fade-in-50 duration-150">
            <span className="text-xs font-semibold text-[#0c0a09]">Custom Range:</span>
            <div className="flex items-center gap-2">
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
            </div>
            <span className="text-[11px] text-[#7a716b]">
              ({customDays} {customDays === 1 ? "day" : "days"} selected)
            </span>
          </div>
        )}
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
              {periodMetrics.activeOffers}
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
              {periodMetrics.totalPoints.toLocaleString()}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">pts</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Points given to patrons</span>
            <span className="inline-flex items-center text-emerald-800 text-xs font-semibold">
              <span className="material-symbols-outlined text-[14px]">arrow_upward</span>
              {periodMetrics.pointsGrowth}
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
              {periodMetrics.customers.toLocaleString()}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">guests</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Received points</span>
            <span className="text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider bg-[#faf2ee] border border-[#e7e5e4] px-2 py-0.5 rounded">
              {periodMetrics.returningBadge}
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
              {periodMetrics.pointsUsed.toLocaleString()}
            </span>
            <span className="text-xs text-[#7a716b] font-semibold">pts</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
            <span>Applied on guest bills</span>
            <span className="text-white text-[10px] font-bold uppercase tracking-wider bg-[#0c0a09] px-2 py-0.5 rounded">
              {currencySymbol}{periodMetrics.pointsValue.toLocaleString()} value
            </span>
          </div>
        </div>
      </div>

      {/* Points Offers Section Card */}
      <div className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col">
        {/* Header of the Table Container */}
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#e7e5e4] rounded-t-xl">
          <div className="min-w-0">
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#0c0a09]">
              Your Points Offers
            </h2>
            <p className="text-xs text-[#5e5e5e] mt-0.5">
              Monitor running campaigns, scheduled activations, and drafts. All qualifying active offers stack and sum points per order.
            </p>
          </div>

          {/* Live Search & Custom Dropdowns Filter Shelf */}
          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
            <div className="relative w-full sm:w-52 md:w-56">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[#7a716b]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by offer name..."
                className="w-full h-9 pl-9 pr-3 bg-[#faf2ee] text-[#0c0a09] placeholder-[#7a716b] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:bg-white focus:border-[#0c0a09] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7a716b] hover:text-[#0c0a09] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>

            {openFilterDropdown && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenFilterDropdown(null)}
                aria-hidden="true"
              />
            )}

            {/* Custom Earning Filter Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenFilterDropdown(openFilterDropdown === "earning" ? null : "earning")
                }
                aria-expanded={openFilterDropdown === "earning"}
                className={`h-9 pl-3 pr-2.5 bg-[#faf2ee] hover:bg-stone-100 text-[#0c0a09] text-xs font-semibold rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  openFilterDropdown === "earning" ? "border-[#0c0a09] bg-white" : "border-[#e7e5e4]"
                }`}
              >
                <span>
                  {EARNING_FILTER_OPTIONS.find((opt) => opt.value === earningFilter)?.label ||
                    "How Customers Earn (All)"}
                </span>
                <span
                  className={`material-symbols-outlined text-[16px] text-[#7a716b] transition-transform ${
                    openFilterDropdown === "earning" ? "rotate-180 text-[#0c0a09]" : ""
                  }`}
                >
                  arrow_drop_down
                </span>
              </button>

              {openFilterDropdown === "earning" && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-[#e7e5e4] py-1.5 z-40 text-xs animate-in fade-in-50 duration-150">
                  {EARNING_FILTER_OPTIONS.map((opt) => {
                    const isSelected = earningFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setEarningFilter(opt.value);
                          setOpenFilterDropdown(null);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2 text-left cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#faf2ee] text-[#0c0a09] font-bold"
                            : "text-[#5e5e5e] hover:bg-[#faf2ee]/60 hover:text-[#0c0a09] font-medium"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[15px] text-[#0c0a09]">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Custom Date Filter Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenFilterDropdown(openFilterDropdown === "date" ? null : "date")
                }
                aria-expanded={openFilterDropdown === "date"}
                className={`h-9 pl-3 pr-2.5 bg-[#faf2ee] hover:bg-stone-100 text-[#0c0a09] text-xs font-semibold rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  openFilterDropdown === "date" ? "border-[#0c0a09] bg-white" : "border-[#e7e5e4]"
                }`}
              >
                <span>
                  {DATE_FILTER_OPTIONS.find((opt) => opt.value === dateFilter)?.label || "Date: Any"}
                </span>
                <span
                  className={`material-symbols-outlined text-[16px] text-[#7a716b] transition-transform ${
                    openFilterDropdown === "date" ? "rotate-180 text-[#0c0a09]" : ""
                  }`}
                >
                  arrow_drop_down
                </span>
              </button>

              {openFilterDropdown === "date" && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl shadow-xl border border-[#e7e5e4] py-1.5 z-40 text-xs animate-in fade-in-50 duration-150">
                  {DATE_FILTER_OPTIONS.map((opt) => {
                    const isSelected = dateFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setDateFilter(opt.value);
                          setOpenFilterDropdown(null);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2 text-left cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#faf2ee] text-[#0c0a09] font-bold"
                            : "text-[#5e5e5e] hover:bg-[#faf2ee]/60 hover:text-[#0c0a09] font-medium"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[15px] text-[#0c0a09]">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        {/* Activation Conflict Error Banner */}
        {activationError && (
          <div
            role="alert"
            className="mx-5 sm:mx-6 mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0 mt-0.5">
                error
              </span>
              <div className="flex flex-col gap-1">
                <span className="font-bold text-rose-950">
                  Only 1 Points Offer Can Be Active
                </span>
                <span className="text-rose-800 leading-relaxed">
                  {activationError}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedStatusTab("active")}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-900 font-semibold hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                View Active
              </button>
              <button
                type="button"
                onClick={() => setActivationError(null)}
                aria-label="Dismiss error"
                className="p-1 text-rose-500 hover:text-rose-900 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          </div>
        )}

        <div className="px-5 sm:px-6 flex items-center gap-2 bg-white border-b border-[#e7e5e4] overflow-x-auto">
          {[
            { id: "active", label: "Active", count: statusCounts.active },
            { id: "scheduled", label: "Scheduled", count: statusCounts.scheduled },
            { id: "paused", label: "Paused", count: statusCounts.paused },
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
        <div className="overflow-x-auto w-full rounded-b-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#faf2ee]/70 text-[#7a716b] text-[10px] uppercase font-bold tracking-wider border-b border-[#e7e5e4]">
                <th className="py-3 px-4 sm:px-5 font-semibold whitespace-nowrap">Offer Name</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">How Customers Earn Points</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Customers Rewarded</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Total Points Given</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Start Date</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">End Date</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3 px-4 sm:px-5 font-semibold text-right whitespace-nowrap">Actions</th>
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
                      {selectedStatusTab === "active" && statusCounts.draft > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedStatusTab("draft")}
                          className="mt-1 px-3 py-1.5 rounded-lg bg-[#0c0a09] text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
                        >
                          View Draft Offers ({statusCounts.draft})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedStatusTab("all");
                          setEarningFilter("all");
                        }}
                        className="text-xs font-bold text-[#0c0a09] underline hover:no-underline cursor-pointer"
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
                    {/* Offer Name */}
                    <td className="py-4 px-4 sm:px-5">
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shrink-0">
                          <span className="material-symbols-outlined text-[18px]">
                            {offer.icon}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOfferForDetail(offer)}
                          className="font-bold text-xs sm:text-sm text-[#0c0a09] hover:text-stone-600 transition-colors text-left cursor-pointer whitespace-nowrap"
                        >
                          <span>{offer.name}</span>
                        </button>
                      </div>
                    </td>

                    {/* How Customers Earn Points */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#faf2ee] border border-[#e7e5e4] text-xs font-semibold text-[#0c0a09] whitespace-nowrap">
                        <span className="material-symbols-outlined text-[14px] text-[#0c0a09] shrink-0">
                          {offer.icon}
                        </span>
                        <span>{offer.earnDescription}</span>
                      </span>
                    </td>

                    {/* Customers Rewarded */}
                    <td className="py-4 px-4 text-right font-medium text-xs sm:text-sm text-[#0c0a09] whitespace-nowrap">
                      {offer.customersRewarded > 0 ? (
                        `${offer.customersRewarded.toLocaleString()} Diners`
                      ) : (
                        <span className="text-[#7a716b] font-normal">0 Diners</span>
                      )}
                    </td>

                    {/* Total Points Given */}
                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      {offer.totalPointsGiven > 0 ? (
                        <>
                          <span className="font-bold text-xs sm:text-sm text-emerald-800">
                            {offer.totalPointsGiven.toLocaleString()} pts
                          </span>
                          <div className="text-[10px] text-[#7a716b] font-medium">
                            {currencySymbol}
                            {master.pointsToCurrency(offer.totalPointsGiven).toLocaleString()} value
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-xs text-[#7a716b]">0 pts</span>
                          <div className="text-[10px] text-[#7a716b] font-medium">
                            {currencySymbol}0.00 value
                          </div>
                        </>
                      )}
                    </td>

                    {/* Start Date */}
                    <td className="py-4 px-4 text-xs text-[#5e5e5e] whitespace-nowrap">
                      {formatOfferDate(offer.startDate)}
                    </td>

                    {/* End Date */}
                    <td className="py-4 px-4 text-xs text-[#5e5e5e] whitespace-nowrap">
                      {offer.endDate === "none" ? (
                        <span className="inline-flex items-center gap-1 text-[#0c0a09] font-medium">
                          <span className="material-symbols-outlined text-[14px]">all_inclusive</span>
                          <span>No End Date</span>
                        </span>
                      ) : (
                        formatOfferDate(offer.endDate)
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
                          offer.status === "active"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                            : offer.status === "scheduled"
                              ? "bg-blue-50 text-blue-800 border border-blue-200/60"
                              : offer.status === "paused"
                                ? "bg-amber-50 text-amber-800 border border-amber-200/60"
                                : offer.status === "draft"
                                  ? "bg-stone-100 text-[#5e5e5e] border border-stone-200"
                                  : "bg-[#fdf8f7] text-[#7a716b] border border-[#e7e5e4]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            offer.status === "active"
                              ? "bg-emerald-600"
                              : offer.status === "scheduled"
                                ? "bg-blue-600"
                                : offer.status === "paused"
                                  ? "bg-amber-600"
                                  : offer.status === "draft"
                                    ? "bg-stone-400"
                                    : "bg-[#7a716b]"
                          }`}
                        />
                        <span>{offer.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-4 sm:px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedOfferForDetail(offer)}
                          className="px-3 py-1.5 bg-[#faf2ee] hover:bg-[#0c0a09] text-[#0c0a09] hover:text-white border border-[#e7e5e4] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          aria-label="More offer actions"
                          onClick={(e) => handleOpenRowMenu(offer.id, e)}
                          className={`w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            openMenuId === offer.id
                              ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                              : "border-transparent hover:bg-[#faf2ee] hover:border-[#e7e5e4] text-[#7a716b]"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[18px]">more_vert</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Row Actions Dropdown (Rendered outside overflow containers so it is never clipped) */}
      {activeMenuOffer && menuPosition && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={closeMenu}
            aria-hidden="true"
          />
          <div
            style={{
              top: menuPosition.top !== undefined ? `${menuPosition.top}px` : undefined,
              bottom: menuPosition.bottom !== undefined ? `${menuPosition.bottom}px` : undefined,
              right: `${menuPosition.right}px`,
            }}
            className="fixed z-50 w-44 bg-white rounded-xl shadow-xl border border-[#e7e5e4] py-1.5 text-left text-xs animate-in fade-in-50 duration-150"
          >
            <button
              type="button"
              onClick={() => {
                const id = activeMenuOffer.id;
                closeMenu();
                router.push(`/marketplace/loyalty/performance?id=${id}`);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#faf2ee] text-[#0c0a09] font-medium text-left cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">bar_chart</span>
              <span>Performance</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const id = activeMenuOffer.id;
                closeMenu();
                router.push(`/marketplace/loyalty/create?step=1&ruleId=${id}`);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#faf2ee] text-[#0c0a09] font-medium text-left cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">edit</span>
              <span>Edit Offer</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleStatus(activeMenuOffer.id)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#faf2ee] text-[#0c0a09] font-medium text-left cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">
                {activeMenuOffer.status === "active" ? "pause_circle" : "play_circle"}
              </span>
              <span>
                {activeMenuOffer.status === "active"
                  ? "Pause Rule"
                  : activeMenuOffer.status === "draft"
                    ? "Activate Rule"
                    : "Resume Rule"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleDuplicateOffer(activeMenuOffer)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#faf2ee] text-[#0c0a09] font-medium text-left cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-[#5e5e5e]">content_copy</span>
              <span>Duplicate</span>
            </button>
            <div className="h-px bg-[#e7e5e4] my-1" />
            <button
              type="button"
              onClick={() => handleEndOffer(activeMenuOffer.id)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-rose-50 text-rose-700 font-medium text-left cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">stop_circle</span>
              <span>End Offer</span>
            </button>
          </div>
        </>
      )}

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
                    {selectedOfferForDetail.ruleCategory}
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
              {activationError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0 mt-0.5">
                      error
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-rose-950">
                        Only 1 Points Offer Can Be Active
                      </span>
                      <span className="text-rose-800 leading-relaxed">
                        {activationError}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivationError(null)}
                    aria-label="Dismiss drawer error"
                    className="p-0.5 text-rose-500 hover:text-rose-900 cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              )}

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
                      {formatOfferDate(selectedOfferForDetail.startDate)} —{" "}
                      {selectedOfferForDetail.endDate === "none"
                        ? "No Expiry"
                        : formatOfferDate(selectedOfferForDetail.endDate)}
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
                      {master.pointsToCurrency(selectedOfferForDetail.totalPointsGiven).toLocaleString()} Value)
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
                    const id = selectedOfferForDetail.id;
                    setSelectedOfferForDetail(null);
                    router.push(`/marketplace/loyalty/performance?id=${id}`);
                  }}
                  className="px-3 py-2 rounded-lg border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#faf2ee] font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">bar_chart</span>
                  <span>Performance</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await handleToggleStatus(selectedOfferForDetail.id);
                    if (ok) {
                      setSelectedOfferForDetail(null);
                    }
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
        </>
      )}
    </div>
  );
}
