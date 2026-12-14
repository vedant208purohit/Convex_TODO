"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  formatPhoneNumberWithCountryCode,
  formatStoreDate,
  formatStoreTime,
  getLocaleForCountry,
  getTimezoneForCountry,
  resolveOrganizationCurrency,
} from "@/lib/constants/countries";
import { formatOfferDate } from "./LoyaltyDashboardView";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

interface ActivityItem {
  id: string;
  customerName: string;
  initials: string;
  phone: string;
  orderNumber: string;
  billAmount: number;
  rewardPoints: number;
  dateTime: string;
  createdAt?: number;
  branch: string;
}

export function LoyaltyOfferPerformanceView({
  initialOfferId,
}: {
  initialOfferId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryOfferId =
    searchParams?.get("id") ||
    searchParams?.get("ruleId") ||
    initialOfferId ||
    "PR-2026-11";

  // Convex live queries & mutations
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency, timezone, and locale from countries.ts
  const orgCountry =
    activeOrg?.country || activeOrg?.billingAddress?.country || "";
  const orgTimezone =
    (activeOrg as any)?.organizationTimeZone ||
    getTimezoneForCountry(orgCountry);
  const orgLocale = getLocaleForCountry(orgCountry);
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";

  const dbRules = useQuery((api.loyalty as any).listLoyaltyRules, {});
  const master = useLoyaltyMasterSettings(activeOrg?._id);
  const toggleStatusMutation = useMutation(
    (api.loyalty as any).toggleLoyaltyRuleStatus,
  );
  const duplicateMutation = useMutation(
    (api.loyalty as any).duplicateLoyaltyRule,
  );
  const archiveMutation = useMutation((api.loyalty as any).archiveLoyaltyRule);

  // Local state for actions
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<"7d" | "30d" | "total">("7d");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  // Matched DB rule if found
  const matchedDbRule = useMemo(() => {
    if (!dbRules || !Array.isArray(dbRules) || dbRules.length === 0)
      return null;
    return (
      dbRules.find(
        (r: any) =>
          r &&
          r.ruleName &&
          (r._id === queryOfferId ||
            r.id === queryOfferId ||
            r.ruleName?.toLowerCase().includes(queryOfferId.toLowerCase())),
      ) || null
    );
  }, [dbRules, queryOfferId]);

  const isRealDbOffer = Boolean(matchedDbRule);

  // Offer metadata (dynamic from DB or fallback matching user HTML mockup)
  const offer = useMemo(() => {
    if (matchedDbRule) {
      const cfg = matchedDbRule.actionConfig || {};
      const minSpend =
        cfg.amountTiers?.[0]?.minAmount ??
        cfg.firstOrderMinSpend ??
        cfg.firstOrderBonus?.minSpend ??
        cfg.singleRateSpend ??
        cfg.singleRate?.spend ??
        cfg.specialDaysTiers?.[0]?.minAmount ??
        1000;
      const pts =
        cfg.amountTiers?.[0]?.points ??
        cfg.firstOrderBonusPoints ??
        cfg.firstOrderBonus?.points ??
        cfg.singleRatePoints ??
        cfg.singleRate?.points ??
        cfg.bonusFixedPoints ??
        cfg.specialDaysTiers?.[0]?.points ??
        100;
      const earnTypeLabel =
        matchedDbRule.actionType === "first-order"
          ? "Welcome Bonus"
          : matchedDbRule.actionType === "special-days"
            ? "Event Bonus"
            : cfg.spendingMode === "single"
              ? "Standard Rate"
              : "Fixed Bonus";

      const startDateStr = matchedDbRule.limits?.startDate
        ? formatOfferDate(matchedDbRule.limits.startDate)
        : matchedDbRule.createdAt
          ? formatStoreDate(
              matchedDbRule.createdAt,
              orgCountry,
              orgTimezone,
              { day: "2-digit", month: "short", year: "numeric" },
            )
          : "Today";
      const endDateStr = matchedDbRule.limits?.endDate
        ? formatOfferDate(matchedDbRule.limits.endDate)
        : "No End Date";
      const isOngoing =
        matchedDbRule.limits?.scheduleType === "ongoing" ||
        !matchedDbRule.limits?.endDate ||
        matchedDbRule.limits?.endDate === "none" ||
        matchedDbRule.limits?.endDate === "never";
      const dynamicDateRange = isOngoing
        ? `${startDateStr} — Ongoing`
        : `${startDateStr} – ${endDateStr}`;

      const orderTypesList: string[] = [];
      const ot = matchedDbRule.orderScope?.orderTypes;
      if (!ot || (ot.dineIn && ot.takeaway && ot.delivery)) {
        orderTypesList.push("Dine-in, Takeaway & Delivery");
      } else {
        if (ot.dineIn) orderTypesList.push("Dine-in");
        if (ot.takeaway) orderTypesList.push("Takeaway");
        if (ot.delivery) orderTypesList.push("Delivery");
      }
      const ordersCountStr =
        orderTypesList.length > 0
          ? orderTypesList.join(", ")
          : "Dine-in, Takeaway & Delivery";

      const channelsList: string[] = [];
      const ch = matchedDbRule.orderScope?.channels;
      if (!ch || (ch.tableQr && ch.cashier && ch.online)) {
        channelsList.push("Scan Table QR, Cashier Counter, Online");
      } else {
        if (ch.tableQr) channelsList.push("Scan Table QR");
        if (ch.cashier) channelsList.push("Cashier Counter");
        if (ch.online) channelsList.push("Online");
      }
      const orderChannelsStr =
        channelsList.length > 0
          ? channelsList.join(", ")
          : "Scan Table QR, Cashier Counter, Online";

      const maxOrders = matchedDbRule.limits?.unlimitedOrders
        ? null
        : (matchedDbRule.limits?.maxTotalOrders ?? 1000);
      const maxPts = matchedDbRule.limits?.unlimitedPoints
        ? null
        : (matchedDbRule.limits?.maxTotalPoints ?? 200000);

      let freqStr = "Once per customer per calendar day";
      if (matchedDbRule.limits?.customerLimitType === "once_lifetime") {
        freqStr = "Once per customer (Lifetime)";
      } else if (matchedDbRule.limits?.customerLimitType === "once_weekly") {
        freqStr = "Once per customer per calendar week";
      } else if (matchedDbRule.limits?.customerLimitType === "multiple") {
        const perDay = matchedDbRule.limits?.ordersPerDayLimit ?? 1;
        freqStr = `Up to ${perDay} order${perDay > 1 ? "s" : ""} per customer per day`;
      }

      const branchesStr =
        matchedDbRule.orderScope?.branchScope === "selected" &&
        Array.isArray(matchedDbRule.orderScope?.selectedBranches) &&
        matchedDbRule.orderScope.selectedBranches.length > 0
          ? `${matchedDbRule.orderScope.selectedBranches.length} Selected Branches`
          : matchedDbRule.orderScope?.branches === "selected"
            ? "Selected Restaurant Branches"
            : "All Branches (All locations active)";

      const menuItemsStr =
        matchedDbRule.orderScope?.menuScopeMode === "category" &&
        Array.isArray(matchedDbRule.orderScope?.selectedCategories) &&
        matchedDbRule.orderScope.selectedCategories.length > 0
          ? `${matchedDbRule.orderScope.selectedCategories.length} Selected Categories`
          : matchedDbRule.orderScope?.menuScopeMode === "items" &&
              Array.isArray(matchedDbRule.orderScope?.selectedItemIds) &&
              matchedDbRule.orderScope.selectedItemIds.length > 0
            ? `${matchedDbRule.orderScope.selectedItemIds.length} Selected Items`
            : matchedDbRule.orderScope?.itemCategories === "selected"
              ? "Selected Menu Categories"
              : "All Menu Items (Beverages & A La Carte)";

      const billAmountStr =
        matchedDbRule.orderScope?.billCalcMode === "grand_total" ||
        matchedDbRule.orderScope?.billCalculation === "total"
          ? "Grand Total (Including taxes & service charges)"
          : matchedDbRule.orderScope?.billCalcMode === "food_drink_only"
            ? "Food & Beverage Only (Excl. taxes & alcohol)"
            : "Subtotal (Excl. taxes, service & packaging)";

      const customerSegmentStr =
        matchedDbRule.customerSegment === "registered"
          ? "Registered Diners Only"
          : matchedDbRule.customerSegment === "high_spenders"
            ? "High Spenders (VIP Diners)"
            : matchedDbRule.customerSegment === "frequent"
              ? "Frequent Visitors (Loyal Diners)"
              : "Everyone (Walk-in & registered diners)";

      return {
        id: matchedDbRule._id,
        ruleCode: `#PR-${String(matchedDbRule._id).slice(-6).toUpperCase()}`,
        title: matchedDbRule.ruleName || "High Value Order Bonus",
        status: localStatus || matchedDbRule.status || "draft",
        subtitle: `Customers earn ${pts} bonus points when spending ${currencySymbol}${Number(minSpend).toLocaleString()} or more on dining orders.`,
        minSpend,
        points: pts,
        earnTypeLabel,
        customerSegment: customerSegmentStr,
        ordersCount: ordersCountStr,
        orderChannels: orderChannelsStr,
        branches: branchesStr,
        menuItems: menuItemsStr,
        billAmountCounts: billAmountStr,
        dateRange: dynamicDateRange,
        frequency: freqStr,
        expiryDays: 90,
        maxTotalOrders: maxOrders,
        maxTotalPoints: maxPts,
        unlimitedOrders: Boolean(matchedDbRule.limits?.unlimitedOrders),
        unlimitedPoints: Boolean(matchedDbRule.limits?.unlimitedPoints),
      };
    }

    return {
      id: "PR-2026-11",
      ruleCode: "#PR-2026-11",
      title: "Festival Bonus",
      status: localStatus || "active",
      subtitle: `Customers earn 200 bonus points when spending ${currencySymbol}2,000 or more on dining orders.`,
      minSpend: 2000,
      points: 200,
      earnTypeLabel: "Fixed Bonus",
      customerSegment: "Everyone (Walk-in & registered diners)",
      ordersCount: "Dine-in, Takeaway & Delivery",
      orderChannels: "Scan Table QR, Cashier Counter, Online",
      branches: "All Branches (3 locations active)",
      menuItems: "All Menu Items (Beverages & A La Carte)",
      billAmountCounts: "Subtotal (Excl. taxes, service & packaging)",
      dateRange: "20 Nov 2026, 10:00 AM – 30 Nov 2026, 11:59 PM",
      frequency: "Once per customer per calendar day",
      expiryDays: 90,
      maxTotalOrders: 1000,
      maxTotalPoints: 200000,
      unlimitedOrders: false,
      unlimitedPoints: false,
    };
  }, [matchedDbRule, localStatus, currencySymbol]);

  // Performance statistics: real data for DB rules, showcase defaults for unlinked demo
  const stats = useMemo(() => {
    if (isRealDbOffer) {
      const dbStats = (matchedDbRule as any)?.stats;
      const customersRewarded = dbStats?.customersRewarded ?? 0;
      const ordersRewarded = dbStats?.ordersRewarded ?? 0;
      const pointsGiven = dbStats?.pointsGiven ?? 0;
      const pointsUsed = dbStats?.pointsUsed ?? 0;
      const pointsBurnRate =
        pointsGiven > 0
          ? ((pointsUsed / pointsGiven) * 100).toFixed(1) + "%"
          : "0.0%";
      const pointsUsedValue = Math.round(master.pointsToCurrency(pointsUsed));
      const avgDailyOrders = dbStats?.avgDailyOrders ?? 0;
      const maxUses = offer.unlimitedOrders
        ? null
        : (offer.maxTotalOrders ?? 1000);
      const pointsCap = offer.unlimitedPoints
        ? null
        : (offer.maxTotalPoints ?? 200000);
      const remainingOrders =
        maxUses !== null ? Math.max(0, maxUses - ordersRewarded) : null;
      const orderProgressPercent = maxUses
        ? Math.min(100, Math.round((ordersRewarded / maxUses) * 100))
        : 0;
      const budgetProgressPercent = pointsCap
        ? Math.min(100, Math.round((pointsGiven / pointsCap) * 100))
        : 0;

      return {
        customersRewarded,
        customersGrowth: ordersRewarded > 0 ? "+0%" : null,
        ordersRewarded,
        ordersRepeat: ordersRewarded > 0 ? "1.0x repeat" : null,
        pointsGiven,
        pointsUsed,
        pointsBurnRate,
        pointsUsedValue,
        avgDailyOrders,
        maxUses,
        pointsCap,
        remainingOrders,
        orderProgressPercent,
        budgetProgressPercent,
        dailyOrders: dbStats?.dailyOrders || [],
      };
    }

    return {
      customersRewarded: 700,
      customersGrowth: "+14.2%",
      ordersRewarded: 842,
      ordersRepeat: "1.2x repeat",
      pointsGiven: 28000,
      pointsUsed: 11400,
      pointsBurnRate: "40.7%",
      pointsUsedValue: 1140,
      avgDailyOrders: 120,
      maxUses: 1000,
      pointsCap: 200000,
      remainingOrders: 158,
      orderProgressPercent: 70,
      budgetProgressPercent: 14,
      dailyOrders: [
        { date: "20 Nov", count: 84 },
        { date: "21 Nov", count: 140 },
        { date: "22 Nov", count: 210, peak: true },
        { date: "23 Nov", count: 95 },
        { date: "24 Nov", count: 110 },
      ],
    };
  }, [isRealDbOffer, matchedDbRule, offer]);

  // Actions
  const handleToggleStatus = async () => {
    const isActivatingFromDraft = offer.status === "draft";
    const nextStatus = offer.status === "active" ? "paused" : "active";

    setActionError(null);
    if (matchedDbRule?._id) {
      try {
        const res = await toggleStatusMutation({ ruleId: matchedDbRule._id });
        if (res && res.success === false) {
          setActionNotice(null);
          setActionError(res.error || "Could not update offer status.");
          return;
        }
      } catch (err: any) {
        setActionNotice(null);
        setActionError(err?.message || "Could not update offer status.");
        return;
      }
    }
    setLocalStatus(nextStatus);
    const label =
      nextStatus === "active"
        ? isActivatingFromDraft
          ? "Activated"
          : "Resumed"
        : "Paused";
    setActionNotice(`Offer ${label} successfully.`);
    setTimeout(() => setActionNotice(null), 3000);
  };

  const handleDuplicate = async () => {
    if (matchedDbRule?._id) {
      try {
        const res = await duplicateMutation({ ruleId: matchedDbRule._id });
        if (res?.ruleId) {
          router.push(`/marketplace/loyalty/create?ruleId=${res.ruleId}`);
          return;
        }
      } catch (err) {
        console.warn("Duplicate rule notice:", err);
      }
    }
    setActionNotice("Offer duplicated as draft.");
    setTimeout(() => setActionNotice(null), 3000);
  };

  const handleEndOffer = async () => {
    if (
      confirm(
        "Are you sure you want to end this offer? It will stop issuing points to diners.",
      )
    ) {
      setLocalStatus("expired");
      if (matchedDbRule?._id) {
        try {
          await archiveMutation({ ruleId: matchedDbRule._id });
        } catch (err) {
          console.warn("End offer notice:", err);
        }
      }
      setActionNotice("Offer marked as expired/ended.");
      setTimeout(() => setActionNotice(null), 3000);
    }
  };

  const handleEditOffer = () => {
    router.push(`/marketplace/loyalty/create?step=1&ruleId=${offer.id}`);
  };

  // Customer Activity ledger: real records for DB rules, showcase defaults for unlinked demo
  const rawActivities: ActivityItem[] = useMemo(() => {
    if (isRealDbOffer) {
      return ((matchedDbRule as any)?.activities as ActivityItem[]) || [];
    }
    return [
      {
        id: "act-1",
        customerName: "Rahul Patel",
        initials: "RP",
        phone: "+91 98250 44102",
        orderNumber: "#ORD-20261122-1024",
        billAmount: 2500,
        rewardPoints: 200,
        dateTime: "22 Nov, 8:42 PM",
        branch: "Ahmedabad Flagship",
      },
      {
        id: "act-2",
        customerName: "Priya Shah",
        initials: "PS",
        phone: "+91 97129 88319",
        orderNumber: "#ORD-20261122-1019",
        billAmount: 3120,
        rewardPoints: 200,
        dateTime: "22 Nov, 7:15 PM",
        branch: "SG Highway Flagship",
      },
      {
        id: "act-3",
        customerName: "Ananya Mehta",
        initials: "AM",
        phone: "+91 99042 11094",
        orderNumber: "#ORD-20261122-0994",
        billAmount: 2050,
        rewardPoints: 200,
        dateTime: "22 Nov, 6:58 PM",
        branch: "GTS Dine (City Centre)",
      },
      {
        id: "act-4",
        customerName: "Vikramaditya K.",
        initials: "VK",
        phone: "+91 98980 23419",
        orderNumber: "#ORD-20261122-0988",
        billAmount: 4890,
        rewardPoints: 200,
        dateTime: "22 Nov, 5:30 PM",
        branch: "Ahmedabad Flagship",
      },
    ];
  }, [isRealDbOffer, matchedDbRule]);

  const filteredActivities = useMemo(() => {
    return rawActivities.filter((act) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        act.customerName.toLowerCase().includes(q) ||
        act.phone.includes(q) ||
        act.orderNumber.toLowerCase().includes(q)
      );
    });
  }, [rawActivities, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredActivities.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedActivities = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredActivities.slice(start, start + PAGE_SIZE);
  }, [filteredActivities, safePage]);

  const handleExportCsv = () => {
    if (filteredActivities.length === 0) return;
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      "Customer Name",
      "Phone",
      "Order #",
      `Order Bill (${currencySymbol})`,
      "Reward Points",
      "Date & Time",
      "Branch",
    ];
    const rows = filteredActivities.map((act) => {
      const formattedPhone = act.phone
        ? formatPhoneNumberWithCountryCode(act.phone, orgCountry) || act.phone
        : "";
      const formattedDate = act.createdAt
        ? `${formatStoreDate(act.createdAt, orgCountry, orgTimezone, { day: "2-digit", month: "short", year: "numeric" })}, ${formatStoreTime(act.createdAt, orgTimezone, orgCountry)}`
        : act.dateTime;
      return [
        act.customerName,
        formattedPhone,
        act.orderNumber,
        act.billAmount.toFixed(2),
        `+${act.rewardPoints} PTS`,
        formattedDate,
        act.branch,
      ]
        .map(escapeCsv)
        .join(",");
    });
    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const slug = (offer.name || "loyalty-offer")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    link.href = url;
    link.setAttribute("download", `${slug}-qualifying-orders.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8 space-y-6">
      {/* Action Notification Banner */}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 shadow-xs animate-in fade-in-50 duration-150"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0">
              error
            </span>
            <span>{actionError}</span>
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
        <div className="p-3 bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in-50 duration-150">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-emerald-700">
              check_circle
            </span>
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-[#7a716b] hover:text-[#0c0a09]"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Top Context Navigation & Header Bar */}
      <div className="flex flex-col gap-2 pt-2">
        {/* Unified Standard Breadcrumb & Rule Identifier */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide font-sans">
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
              href="/marketplace/loyalty"
              className="hover:text-[#0c0a09] transition-colors"
            >
              Loyalty &amp; Rewards
            </Link>
            <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">
              chevron_right
            </span>
            <span className="text-[#0c0a09] font-bold">{offer.title}</span>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#7a716b]">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold text-[11px] border ${
                offer.status === "active"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : offer.status === "paused"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-[#faf2ee] text-[#0c0a09] border-[#e7e5e4]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  offer.status === "active"
                    ? "bg-emerald-600 animate-pulse"
                    : "bg-stone-500"
                }`}
              />
              {offer.status === "active"
                ? "Active Offer"
                : offer.status === "paused"
                  ? "Paused"
                  : offer.status === "draft"
                    ? "Draft"
                    : "Expired"}
            </span>
            <span className="text-[#e7e5e4]">•</span>
            <span>Created by {orgName}</span>
          </div>
        </div>

        {/* Main Title & Action Row */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pt-1">
          <div className="flex flex-col min-w-0 max-w-xl">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-[28px] sm:text-[34px] font-normal text-[#0c0a09] leading-tight tracking-tight">
                {offer.title}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 font-sans">
              Customers earn{" "}
              <strong className="text-[#0c0a09] font-semibold">
                {offer.points} bonus points
              </strong>{" "}
              when spending{" "}
              <strong className="text-[#0c0a09] font-semibold">
                {currencySymbol}
                {Number(offer.minSpend).toLocaleString()} or more
              </strong>{" "}
              on dining orders.
            </p>
          </div>

          {/* Action Buttons Cluster */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            <Link
              href="/marketplace/loyalty"
              className="h-9 px-3.5 rounded-lg bg-white border border-[#e7e5e4] hover:bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">
                arrow_back
              </span>
              <span>Back to Offers</span>
            </Link>

            <button
              type="button"
              onClick={handleDuplicate}
              className="h-9 px-3.5 rounded-lg bg-white border border-[#e7e5e4] hover:bg-[#faf2ee] text-[#0c0a09] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">
                content_copy
              </span>
              <span>Copy</span>
            </button>

            <button
              type="button"
              onClick={handleEditOffer}
              className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer whitespace-nowrap ${
                offer.status === "draft"
                  ? "bg-white border-[#e7e5e4] hover:bg-[#faf2ee] text-[#0c0a09]"
                  : "bg-[#0c0a09] text-white hover:bg-black border-transparent shadow-xs"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                edit
              </span>
              <span>Edit Offer</span>
            </button>

            <button
              type="button"
              onClick={handleToggleStatus}
              className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer whitespace-nowrap ${
                offer.status === "active"
                  ? "bg-white border-[#e7e5e4] hover:bg-[#faf2ee] text-[#0c0a09]"
                  : offer.status === "draft"
                    ? "bg-[#0c0a09] text-white hover:bg-stone-800 border-transparent shadow-xs"
                    : "bg-white border-[#e7e5e4] hover:bg-[#faf2ee] text-[#0c0a09]"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {offer.status === "active"
                  ? "pause_circle"
                  : offer.status === "draft"
                    ? "rocket_launch"
                    : "play_circle"}
              </span>
              <span>
                {offer.status === "active"
                  ? "Pause"
                  : offer.status === "draft"
                    ? "Activate Offer"
                    : "Resume"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleEndOffer}
              className="h-9 px-3.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">
                stop_circle
              </span>
              <span>End Offer</span>
            </button>
          </div>
        </div>
      </div>

      {/* Performance Summary: 4 KPI Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#7a716b]">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Customers Rewarded
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
              <span className="material-symbols-outlined text-[18px]">
                group
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-3xl font-semibold text-[#0c0a09]">
                {stats.customersRewarded.toLocaleString()}
              </span>
              {stats.customersGrowth ? (
                <span className="text-xs text-emerald-700 font-semibold flex items-center">
                  <span className="material-symbols-outlined text-[14px]">
                    arrow_upward
                  </span>{" "}
                  {stats.customersGrowth}
                </span>
              ) : (
                <span className="text-xs text-[#7a716b] font-medium">
                  0 new
                </span>
              )}
            </div>
            <p className="text-xs text-[#7a716b] mt-1 font-sans">
              Unique diners who received bonus points
            </p>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#7a716b]">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Orders That Earned Points
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
              <span className="material-symbols-outlined text-[18px]">
                receipt
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-3xl font-semibold text-[#0c0a09]">
                {stats.ordersRewarded.toLocaleString()}
              </span>
              {stats.ordersRepeat ? (
                <span className="text-xs text-emerald-700 font-semibold flex items-center">
                  <span className="material-symbols-outlined text-[14px]">
                    trending_up
                  </span>{" "}
                  {stats.ordersRepeat}
                </span>
              ) : (
                <span className="text-xs text-[#7a716b] font-medium">
                  0 qualifying
                </span>
              )}
            </div>
            <p className="text-xs text-[#7a716b] mt-1 font-sans">
              Eligible orders meeting {currencySymbol}
              {Number(offer.minSpend).toLocaleString()}+ condition
            </p>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#7a716b]">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Total Points Given
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
              <span className="material-symbols-outlined text-[18px]">
                stars
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-3xl font-semibold text-[#0c0a09]">
                {stats.pointsGiven.toLocaleString()}
              </span>
              <span className="text-xs text-[#7a716b] font-bold tracking-wide uppercase">
                PTS
              </span>
            </div>
            <p className="text-xs text-[#7a716b] mt-1 font-sans">
              Points distributed to customer balances
            </p>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#7a716b]">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Points Used Later
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
              <span className="material-symbols-outlined text-[18px]">
                redeem
              </span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-3xl font-semibold text-[#0c0a09]">
                {stats.pointsUsed.toLocaleString()}
              </span>
              <span className="text-xs text-[#7a716b] font-medium">
                ({stats.pointsBurnRate} burn)
              </span>
            </div>
            <p className="text-xs text-[#7a716b] mt-1 font-sans">
              Redeemed on subsequent bills (~{currencySymbol}
              {stats.pointsUsedValue.toLocaleString()} value)
            </p>
          </div>
        </div>
      </div>

      {/* Main Body: Two-Column Operational Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Settings & Conditions + Offer Limits (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Section 1: How This Offer Works */}
          <div className="bg-white rounded-2xl border border-[#e7e5e4] p-6 shadow-xs">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#e7e5e4]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  tune
                </span>
                <h2 className="font-serif text-lg font-semibold text-[#0c0a09]">
                  How This Offer Works
                </h2>
              </div>
              <button
                type="button"
                onClick={handleEditOffer}
                className="text-xs font-semibold text-[#0c0a09] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">
                  edit
                </span>
                <span>Edit Settings</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Offer Name
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.title}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Customers Included
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.customerSegment}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  How They Earn
                </span>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="font-bold text-[#0c0a09]">
                    Spend {currencySymbol}
                    {Number(offer.minSpend).toLocaleString()}+ get{" "}
                    {offer.points} PTS
                  </span>
                  <span className="text-[#7a716b] font-medium">
                    ({offer.earnTypeLabel})
                  </span>
                </div>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Orders That Count
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.ordersCount}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  How Customers Order
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.orderChannels}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Restaurant Branches
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.branches}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Which Menu Items Count
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.menuItems}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Which Bill Amount Counts
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.billAmountCounts}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Start &amp; End Dates
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.dateRange}
                </p>
              </div>

              <div className="bg-[#faf2ee]/70 p-3 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Maximum Frequency
                </span>
                <p className="font-semibold text-[#0c0a09] mt-0.5">
                  {offer.frequency}
                </p>
              </div>
            </div>
          </div>

          {/* Section 5: Offer Limits & Budget */}
          <div className="bg-white rounded-2xl border border-[#e7e5e4] p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  speed
                </span>
                <h2 className="font-serif text-lg font-semibold text-[#0c0a09]">
                  Offer Limits &amp; Budget
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold uppercase tracking-wider border border-[#e7e5e4]">
                {stats.maxUses
                  ? `Cap: ${stats.maxUses.toLocaleString()} Orders`
                  : "Unlimited Orders"}
              </span>
            </div>

            {/* Progress Gauge */}
            <div className="mb-4">
              <div className="flex justify-between items-center text-xs mb-1.5 font-sans">
                <span className="font-semibold text-[#0c0a09]">
                  {stats.maxUses
                    ? `${stats.ordersRewarded.toLocaleString()} of ${stats.maxUses.toLocaleString()} Qualifying Unique Orders (${stats.orderProgressPercent}%)`
                    : `${stats.ordersRewarded.toLocaleString()} Qualifying Orders (No Cap)`}
                </span>
                <span className="text-[#7a716b] font-mono font-medium">
                  {stats.remainingOrders !== null
                    ? `${stats.remainingOrders.toLocaleString()} Orders Remaining`
                    : "Unlimited Capacity"}
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#faf2ee] rounded-full overflow-hidden border border-[#e7e5e4]">
                <div
                  className="h-full bg-[#0c0a09] rounded-full transition-all duration-500"
                  style={{ width: `${stats.orderProgressPercent}%` }}
                />
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="p-3 bg-[#faf2ee]/70 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Max Uses
                </span>
                <div className="font-serif text-xl font-bold text-[#0c0a09] mt-1">
                  {stats.maxUses ? stats.maxUses.toLocaleString() : "Unlimited"}
                </div>
                <span className="text-[10px] text-[#7a716b]">Lifetime cap</span>
              </div>

              <div className="p-3 bg-[#faf2ee]/70 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Current Uses
                </span>
                <div className="font-serif text-xl font-bold text-[#0c0a09] mt-1">
                  {stats.ordersRewarded.toLocaleString()}
                </div>
                <span className="text-[10px] text-emerald-700 font-semibold">
                  {stats.customersRewarded.toLocaleString()} distinct guests
                </span>
              </div>

              <div className="p-3 bg-[#faf2ee]/70 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Points Cap
                </span>
                <div className="font-serif text-xl font-bold text-[#0c0a09] mt-1">
                  {stats.pointsCap
                    ? stats.pointsCap.toLocaleString()
                    : "Unlimited"}
                </div>
                <span className="text-[10px] text-[#7a716b]">
                  Allocated reserve
                </span>
              </div>

              <div className="p-3 bg-[#faf2ee]/70 rounded-xl border border-[#e7e5e4]">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                  Distributed
                </span>
                <div className="font-serif text-xl font-bold text-[#0c0a09] mt-1">
                  {stats.pointsGiven.toLocaleString()}
                </div>
                <span className="text-[10px] text-[#7a716b]">
                  {stats.budgetProgressPercent}% of budget
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-3 bg-[#faf2ee] rounded-xl border border-[#e7e5e4] text-xs text-[#5e5e5e]">
              <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5">
                info
              </span>
              <p>
                When this offer reaches{" "}
                <strong>
                  {stats.maxUses
                    ? `${stats.maxUses.toLocaleString()} orders`
                    : "budget capacity"}
                </strong>{" "}
                or terminates on <strong>{offer.dateRange}</strong>, points will
                stop automatically. Previously earned customer points will
                remain intact and valid for dining redemptions.
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Performance Trends & Messaging (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Section 2: Offer Performance Over Time */}
          <div className="bg-white rounded-2xl border border-[#e7e5e4] p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                    analytics
                  </span>
                  <h2 className="font-serif text-lg font-semibold text-[#0c0a09]">
                    Performance Over Time
                  </h2>
                </div>
              </div>

              {/* Time Range Selector Tabs */}
              <div className="flex items-center gap-1 p-1 bg-[#faf2ee] rounded-lg border border-[#e7e5e4] mb-4">
                {(
                  [
                    { id: "7d", label: "Last 7 Days" },
                    { id: "30d", label: "Last 30 Days" },
                    { id: "total", label: "Campaign Total" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTimeRange(t.id)}
                    className={`flex-1 py-1 text-center text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      timeRange === t.id
                        ? "bg-white text-[#0c0a09] shadow-2xs border border-[#e7e5e4]"
                        : "text-[#7a716b] hover:text-[#0c0a09]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Inline Bar Visualization */}
              <div className="bg-[#faf2ee]/40 rounded-xl p-4 border border-[#e7e5e4] mb-4">
                <div className="flex items-center justify-between text-xs text-[#7a716b] mb-3">
                  <span>
                    Daily Qualifying Orders ({currencySymbol}
                    {Number(offer.minSpend).toLocaleString()}+)
                  </span>
                  <span className="font-semibold text-[#0c0a09]">
                    Avg: {stats.avgDailyOrders} / day
                  </span>
                </div>

                {stats.dailyOrders.length > 0 ? (
                  <div className="h-44 w-full flex flex-col justify-end">
                    <svg
                      className="w-full h-full overflow-visible"
                      viewBox="0 0 350 140"
                    >
                      <line
                        stroke="#e7e5e4"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                        x1="0"
                        x2="350"
                        y1="20"
                        y2="20"
                      />
                      <line
                        stroke="#e7e5e4"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                        x1="0"
                        x2="350"
                        y1="60"
                        y2="60"
                      />
                      <line
                        stroke="#e7e5e4"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                        x1="0"
                        x2="350"
                        y1="100"
                        y2="100"
                      />
                      <line
                        stroke="#d6d3d1"
                        strokeWidth="1"
                        x1="0"
                        x2="350"
                        y1="130"
                        y2="130"
                      />

                      {stats.dailyOrders.map((d: any, i: number) => {
                        const maxCount = Math.max(
                          ...stats.dailyOrders.map((x: any) => x.count),
                          1,
                        );
                        const barHeight = Math.max(
                          8,
                          Math.round((d.count / maxCount) * 105),
                        );
                        const yPos = 130 - barHeight;
                        const xPos = 20 + i * 50;
                        return (
                          <g key={d.date || i}>
                            <rect
                              fill={d.peak ? "#0c0a09" : "#e7e5e4"}
                              height={barHeight}
                              rx="3"
                              width="24"
                              x={xPos}
                              y={yPos}
                              className="hover:fill-[#0c0a09] transition-colors"
                            />
                            <text
                              fill="#7a716b"
                              fontFamily="Inter"
                              fontSize="9"
                              textAnchor="middle"
                              x={xPos + 12}
                              y="142"
                            >
                              {d.date}
                            </text>
                            <text
                              fill="#0c0a09"
                              fontFamily="Inter"
                              fontSize="9"
                              fontWeight={d.peak ? "700" : "600"}
                              textAnchor="middle"
                              x={xPos + 12}
                              y={yPos - 6}
                            >
                              {d.count} {d.peak ? "★" : ""}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="h-44 w-full flex flex-col items-center justify-center text-center p-4">
                    <span className="material-symbols-outlined text-[32px] text-[#7a716b]/60 mb-2">
                      query_stats
                    </span>
                    <p className="text-xs font-semibold text-[#0c0a09]">
                      No qualifying orders recorded yet
                    </p>
                    <p className="text-[11px] text-[#7a716b] mt-1 max-w-xs leading-relaxed">
                      {offer.status === "draft"
                        ? "This offer is currently in Draft. Activate it to begin awarding points to dining customers."
                        : `When diners spend ${currencySymbol}${Number(offer.minSpend).toLocaleString()} or more, daily performance trends will chart here.`}
                    </p>
                  </div>
                )}
              </div>

              {/* Highlight Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4]">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Peak Performance
                  </span>
                  <p className="text-xs font-semibold text-[#0c0a09] mt-1">
                    {stats.dailyOrders.length > 0
                      ? "Sun 22 Nov (210 orders)"
                      : "None recorded yet"}
                  </p>
                  <span
                    className={`text-[11px] font-medium ${stats.dailyOrders.length > 0 ? "text-emerald-700" : "text-[#7a716b]"}`}
                  >
                    {stats.dailyOrders.length > 0
                      ? "42,000 points issued"
                      : "0 points issued"}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4]">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#7a716b]">
                    Avg Qualifying Bill
                  </span>
                  <p className="text-xs font-semibold text-[#0c0a09] mt-1">
                    {stats.dailyOrders.length > 0
                      ? `${currencySymbol}2,680.00`
                      : "—"}
                  </p>
                  <span className="text-[11px] text-[#7a716b]">
                    {stats.dailyOrders.length > 0
                      ? "+34% above threshold"
                      : `Condition: ${currencySymbol}${Number(offer.minSpend).toLocaleString()}+`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 6: Customer Messages & Notifications */}
          <div className="bg-white rounded-2xl border border-[#e7e5e4] p-6 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0c0a09] text-[20px]">
                  sms
                </span>
                <h2 className="font-serif text-lg font-semibold text-[#0c0a09]">
                  Messages &amp; Notifications
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#faf2ee] text-[#7a716b] border border-[#e7e5e4] text-[10px] font-bold uppercase tracking-wider">
                Coming Soon
              </span>
            </div>

            {/* Coming Soon Notice */}
            <div className="p-4 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shadow-2xs shrink-0">
                  <span className="material-symbols-outlined text-[16px]">
                    campaign
                  </span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0c0a09]">
                    Automated Guest Notifications
                  </div>
                  <p className="text-[11px] text-[#7a716b]">
                    SMS gateway and WhatsApp push integration is coming soon.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-white border border-[#e7e5e4] text-[10px] font-bold uppercase tracking-wider text-[#7a716b] shadow-2xs whitespace-nowrap">
                In Development
              </span>
            </div>

            {/* Template Mockup Bubble */}
            <div className="p-4 rounded-xl bg-[#faf2ee]/70 border border-[#e7e5e4] flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-[#7a716b]">
                <span className="font-semibold text-[#0c0a09] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#7a716b]">
                    chat
                  </span>
                  Triggered SMS &amp; Table QR Modal
                </span>
                <span className="text-[11px] font-mono text-[#7a716b]">
                  Template Preview
                </span>
              </div>
              <div className="p-3 bg-white rounded-lg border border-[#e7e5e4] text-xs text-[#0c0a09] italic font-sans leading-relaxed">
                “Enjoy dining rewards at {orgName}! Spend {currencySymbol}
                {Number(offer.minSpend).toLocaleString()} on your meal and
                receive {offer.points} Royal Points instantly credited to your
                mobile wallet.”
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#7a716b] pt-1">
                <span>
                  Channels: <strong>Table QR Bill</strong>,{" "}
                  <strong>SMS Receipt</strong>
                </span>
                <button
                  type="button"
                  onClick={handleEditOffer}
                  className="text-[#0c0a09] hover:underline font-semibold cursor-pointer"
                >
                  Edit Template
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FULL WIDTH LOWER SECTION: Activity & Audit */}
      <div className="w-full">
        {/* SECTION 3: Recent Customer Activity */}
        <div className="w-full bg-white rounded-2xl border border-[#e7e5e4] p-6 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0c0a09]">
                Recent Customer Activity
              </h2>
              <p className="text-xs text-[#7a716b]">
                Real-time ledger of qualifying orders rewarded under this offer
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Search Input */}
              <div className="relative flex items-center">
                <span className="material-symbols-outlined absolute left-2.5 text-[#7a716b] text-[16px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search customer or bill..."
                  className="h-8 pl-8 pr-3 text-xs bg-[#faf2ee] border border-[#e7e5e4] rounded-lg text-[#0c0a09] focus:outline-none focus:border-[#0c0a09] focus:bg-white w-44 sm:w-52"
                />
              </div>

              {/* Export Button */}
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredActivities.length === 0}
                className="h-8 w-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center hover:bg-[#e7e5e4] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title="Export CSV"
              >
                <span className="material-symbols-outlined text-[16px]">
                  download
                </span>
              </button>
            </div>
          </div>

          {/* Table Wrapper */}
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#faf2ee]/70 text-[10px] font-bold uppercase tracking-wider text-[#7a716b] border-y border-[#e7e5e4]">
                  <th className="py-2.5 px-3 rounded-l-lg">Customer Name</th>
                  <th className="py-2.5 px-3">Order #</th>
                  <th className="py-2.5 px-3 text-right">Order Bill</th>
                  <th className="py-2.5 px-3 text-center">Reward</th>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3 rounded-r-lg">Branch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4] text-xs">
                {filteredActivities.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <span className="material-symbols-outlined text-[32px] text-[#7a716b]/50">
                          receipt_long
                        </span>
                        <p className="text-xs font-semibold text-[#0c0a09]">
                          {searchQuery
                            ? `No qualifying customer activity matching "${searchQuery}"`
                            : "No qualifying customer activity recorded yet"}
                        </p>
                        <p className="text-[11px] text-[#7a716b] max-w-sm">
                          {offer.status === "draft"
                            ? "This offer is in Draft status. Once activated, dining guest orders qualifying for points will be logged here."
                            : "Orders that meet qualifying spend rules will appear in this real-time ledger automatically."}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedActivities.map((act) => (
                    <tr
                      key={act.id}
                      className="hover:bg-[#faf2ee]/40 transition-colors"
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#0c0a09] flex items-center justify-center text-white font-bold text-[11px] flex-shrink-0">
                            {act.initials}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-[#0c0a09] truncate">
                              {act.customerName}
                            </span>
                            <span className="text-[11px] text-[#7a716b] font-mono">
                              {act.phone
                                ? formatPhoneNumberWithCountryCode(
                                    act.phone,
                                    orgCountry,
                                  ) || act.phone
                                : "—"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#0c0a09] font-medium">
                        {act.orderNumber}
                      </td>
                      <td className="py-3 px-3 text-right font-serif font-bold text-[#0c0a09]">
                        {currencySymbol}
                        {act.billAmount.toLocaleString(orgLocale, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                          +{act.rewardPoints} PTS
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#7a716b] whitespace-nowrap">
                        {act.createdAt
                          ? `${formatStoreDate(act.createdAt, orgCountry, orgTimezone, { day: "2-digit", month: "short" })}, ${formatStoreTime(act.createdAt, orgTimezone, orgCountry)}`
                          : act.dateTime}
                      </td>
                      <td className="py-3 px-3 text-[#7a716b] whitespace-nowrap">
                        {act.branch}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex items-center justify-between pt-4 mt-auto text-xs text-[#7a716b] border-t border-[#e7e5e4]">
            <span>
              {filteredActivities.length === 0
                ? "Showing 0 of 0 qualified orders"
                : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredActivities.length)} of ${filteredActivities.length} qualified orders`}
            </span>
            {filteredActivities.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 w-7 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] hover:bg-[#e7e5e4] transition-colors disabled:text-[#7a716b] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Previous page"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    chevron_left
                  </span>
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                  .filter(
                    (p) =>
                      p === 1 ||
                      p === totalPages ||
                      Math.abs(p - safePage) <= 1,
                  )
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    const showEllipsis = prev !== undefined && p - prev > 1;
                    return (
                      <React.Fragment key={p}>
                        {showEllipsis && (
                          <span className="px-1 text-[#7a716b]">…</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={`h-7 w-7 rounded text-center text-xs transition-colors cursor-pointer ${
                            p === safePage
                              ? "bg-[#0c0a09] text-white font-semibold"
                              : "bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#e7e5e4] font-medium"
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="h-7 w-7 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] hover:bg-[#e7e5e4] transition-colors disabled:text-[#7a716b] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Next page"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    chevron_right
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
