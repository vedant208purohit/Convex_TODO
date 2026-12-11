"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { formatCurrencyAmount } from "../../../lib/constants/countries";
import { Toast, type ToastMessage } from "../Toast";

interface VouchersAnalyticsViewProps {
  onExportReport?: () => void;
  onShowToast?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  onNavigateTab?: (tab: "dashboard" | "analytics" | "settings") => void;
  onSelectOffer?: (offerName: string, offerId?: string) => void;
  tabs?: React.ReactNode;
}

type DatePresetKey =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "last_month"
  | "custom";

const DATE_PRESETS: { key: DatePresetKey; label: string; days: number }[] = [
  { key: "today", label: "Today", days: 1 },
  { key: "yesterday", label: "Yesterday", days: 2 },
  { key: "last_7_days", label: "Last 7 Days", days: 7 },
  { key: "last_30_days", label: "Last 30 Days", days: 30 },
  { key: "this_month", label: "This Month", days: 31 },
  { key: "last_month", label: "Last Month", days: 60 },
  { key: "custom", label: "Custom Date Range", days: 30 },
];

function computeGrowthBadge(current?: number, previous?: number): string {
  if (current === undefined || previous === undefined) return "—";
  if (previous === 0) return current === 0 ? "0%" : "N/A";
  const pct = ((current - previous) / previous) * 100;
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function formatCompactAxisValue(amount: number, symbol: string): string {
  if (amount <= 0) return `${symbol}0`;
  if (amount >= 100000) {
    const lakhs = amount / 100000;
    return `${symbol}${lakhs % 1 === 0 ? lakhs.toFixed(0) : lakhs.toFixed(1)}L`;
  }
  if (amount >= 1000) {
    const k = amount / 1000;
    return `${symbol}${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return `${symbol}${Math.round(amount)}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function VouchersAnalyticsView({
  onExportReport,
  onShowToast,
  onNavigateTab,
  onSelectOffer,
  tabs,
}: VouchersAnalyticsViewProps) {
  const [localToast, setLocalToast] = useState<ToastMessage | null>(null);

  const triggerToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    if (onShowToast) {
      onShowToast(msg, type);
    } else {
      setLocalToast({ message: msg, type, subtext });
    }
  };

  const [selectedPreset, setSelectedPreset] = useState<DatePresetKey>("last_30_days");
  const [customFromDate, setCustomFromDate] = useState("");
  const [customToDate, setCustomToDate] = useState("");
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [selectedOffer, setSelectedOffer] = useState("all");
  const [selectedOrderType, setSelectedOrderType] = useState("all");
  const [selectedChannel, setSelectedChannel] = useState("all");
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);

  // 1. Org resolution
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const currencySymbol = activeOrg?.defaultCurrencySymbol || "₹";

  const fmtCurrency = (paise: number) =>
    `${currencySymbol}${formatCurrencyAmount(paise / 100, activeOrg?.country)}`;

  const customDateRange = useMemo(() => {
    if (selectedPreset !== "custom") return undefined;
    const from = customFromDate ? new Date(`${customFromDate}T00:00:00`).getTime() : undefined;
    const to = customToDate ? new Date(`${customToDate}T23:59:59.999`).getTime() : undefined;
    if (from === undefined && to === undefined) return undefined;
    return { from, to };
  }, [selectedPreset, customFromDate, customToDate]);

  const activePresetMeta =
    DATE_PRESETS.find((p) => p.key === selectedPreset) ?? DATE_PRESETS[3];

  const selectedDateLabel = useMemo(() => {
    if (selectedPreset === "custom") {
      if (customFromDate && customToDate) {
        return `${customFromDate} – ${customToDate}`;
      }
      if (customFromDate) return `From ${customFromDate}`;
      if (customToDate) return `Until ${customToDate}`;
      return "Custom Date Range";
    }
    return activePresetMeta.label;
  }, [selectedPreset, customFromDate, customToDate, activePresetMeta]);

  // 2. Convex queries (all gated with activeOrg)
  const offersListData = useQuery(
    api.voucherOffers.listVoucherOffers,
    activeOrg ? { explicitOrgId: activeOrg._id, pageSize: 100 } : "skip"
  );

  const overallAnalytics = useQuery(
    api.voucherAdminAnalytics.getOverallVoucherAnalytics,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          timePreset: selectedPreset === "custom" ? undefined : selectedPreset,
          dateRange: customDateRange,
          offerId: selectedOffer !== "all" ? selectedOffer : undefined,
          branch: selectedBranch !== "all" ? selectedBranch : undefined,
          orderType: selectedOrderType !== "all" ? selectedOrderType : undefined,
          channel: selectedChannel !== "all" ? selectedChannel : undefined,
        }
      : "skip"
  );

  const trendDateRange = useMemo(() => {
    if (customDateRange) return customDateRange;
    if (overallAnalytics?.timeWindow && overallAnalytics.timeWindow.from > 0) {
      return {
        from: overallAnalytics.timeWindow.from,
        to: overallAnalytics.timeWindow.to,
      };
    }
    return undefined;
  }, [customDateRange, overallAnalytics?.timeWindow]);

  const trendsData = useQuery(
    api.voucherAdminAnalytics.getVoucherAnalyticsTrends,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          granularity,
          days: activePresetMeta.days,
          dateRange: trendDateRange,
          offerId: selectedOffer !== "all" ? selectedOffer : undefined,
          branch: selectedBranch !== "all" ? selectedBranch : undefined,
          channel: selectedChannel !== "all" ? selectedChannel : undefined,
        }
      : "skip"
  );

  const offerComparison = useQuery(
    api.voucherAdminAnalytics.getVoucherOfferComparison,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );

  const topCustomersData = useQuery(
    api.voucherAdminCustomers.listVoucherCustomers,
    activeOrg ? { explicitOrgId: activeOrg._id, sortBy: "purchased_desc", pageSize: 5 } : "skip"
  );

  const branchAnalytics = useQuery(
    api.voucherAdminAnalytics.getVoucherBranchAnalytics,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          timePreset: selectedPreset === "custom" ? undefined : selectedPreset,
          dateRange: customDateRange,
          offerId: selectedOffer !== "all" ? selectedOffer : undefined,
        }
      : "skip"
  );

  const customerAnalytics = useQuery(
    api.voucherAdminAnalytics.getVoucherCustomerAnalytics,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          timePreset: selectedPreset === "custom" ? undefined : selectedPreset,
          dateRange: customDateRange,
          offerId: selectedOffer !== "all" ? selectedOffer : undefined,
        }
      : "skip"
  );

  const expiryAnalytics = useQuery(
    api.voucherAdminAnalytics.getVoucherExpiryAnalytics,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );

  const recentActivityLogs = useQuery(
    api.voucherAdminExports.listVoucherActivityLogs,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          dateRange: customDateRange,
          limit: 10,
        }
      : "skip"
  );

  // Derived filter options
  const branchOptions = useMemo(() => {
    const names = (branchAnalytics || []).map((b) => b.branch).filter(Boolean);
    return Array.from(new Set(names));
  }, [branchAnalytics]);

  const offerOptions = useMemo(() => {
    return offersListData?.offers || [];
  }, [offersListData]);

  const offerPriceMap = useMemo(() => {
    const map = new Map<string, { purchasePrice: number; totalVoucherValue: number }>();
    for (const o of offerOptions) {
      map.set(o.offerId, {
        purchasePrice: o.purchasePrice,
        totalVoucherValue: o.totalVoucherValue,
      });
    }
    return map;
  }, [offerOptions]);

  const filteredOffers = useMemo(() => {
    const list = offerComparison || [];
    if (selectedOffer === "all") return list;
    return list.filter((o) => o.offerId === selectedOffer);
  }, [offerComparison, selectedOffer]);

  const filteredBranches = useMemo(() => {
    const list = branchAnalytics || [];
    if (selectedBranch === "all") return list;
    return list.filter((b) => b.branch === selectedBranch);
  }, [branchAnalytics, selectedBranch]);

  const topCustomers = topCustomersData?.items || [];

  // KPI cards derived from overallAnalytics
  const kpiCards = useMemo(() => {
    const isLoading = !overallAnalytics;
    const activeOffersVal = isLoading ? "—" : String(overallAnalytics.activeOffers);
    const activeOffersBadge = isLoading ? "—" : `${overallAnalytics.totalOffers} total`;

    const soldVal = isLoading ? "—" : String(overallAnalytics.totalVouchersPurchased);
    const soldBadge = isLoading
      ? "—"
      : computeGrowthBadge(
          overallAnalytics.totalVouchersPurchased,
          overallAnalytics.previousPeriod?.totalVouchersPurchased
        );

    const collectedVal = isLoading ? "—" : fmtCurrency(overallAnalytics.totalPurchaseRevenue);
    const collectedBadge = isLoading
      ? "—"
      : computeGrowthBadge(
          overallAnalytics.totalPurchaseRevenue,
          overallAnalytics.previousPeriod?.totalPurchaseRevenue
        );

    const issuedVal = isLoading ? "—" : fmtCurrency(overallAnalytics.totalVoucherValueIssued);
    const issuedBadge = isLoading
      ? "—"
      : overallAnalytics.totalBonusValueGiven > 0
        ? `+${fmtCurrency(overallAnalytics.totalBonusValueGiven)} bonus`
        : "0% bonus";

    const redeemedVal = isLoading ? "—" : fmtCurrency(overallAnalytics.totalRedeemedValue);
    const redeemedBadge = isLoading
      ? "—"
      : computeGrowthBadge(
          overallAnalytics.totalRedeemedValue,
          overallAnalytics.previousPeriod?.totalRedeemedValue
        );

    const remainingVal = isLoading ? "—" : fmtCurrency(overallAnalytics.outstandingActiveBalance);
    const remainingBadge = isLoading
      ? "—"
      : overallAnalytics.totalVoucherValueIssued > 0
        ? `${((overallAnalytics.outstandingActiveBalance / overallAnalytics.totalVoucherValueIssued) * 100).toFixed(1)}% left`
        : "0%";

    const buyersVal = isLoading ? "—" : String(overallAnalytics.uniqueBuyers);
    const buyersBadge = customerAnalytics
      ? `${customerAnalytics.repeatPurchasers} repeat`
      : "—";

    const avgVal = isLoading ? "—" : fmtCurrency(overallAnalytics.averagePurchaseValue);
    const avgBadge = isLoading
      ? "—"
      : `${overallAnalytics.totalVouchersPurchased} orders`;

    return [
      {
        title: "Total Active Offers",
        icon: "local_offer",
        value: activeOffersVal,
        badge: activeOffersBadge,
      },
      {
        title: "Total Vouchers Sold",
        icon: "confirmation_number",
        value: soldVal,
        badge: soldBadge,
      },
      {
        title: "Total Money Collected",
        icon: "payments",
        value: collectedVal,
        badge: collectedBadge,
      },
      {
        title: "Total Voucher Value Issued",
        icon: "redeem",
        value: issuedVal,
        badge: issuedBadge,
      },
      {
        title: "Total Voucher Value Redeemed",
        icon: "receipt_long",
        value: redeemedVal,
        badge: redeemedBadge,
      },
      {
        title: "Remaining Voucher Balance",
        icon: "account_balance_wallet",
        value: remainingVal,
        badge: remainingBadge,
      },
      {
        title: "Total Unique Buyers",
        icon: "group",
        value: buyersVal,
        badge: buyersBadge,
      },
      {
        title: "Average Voucher Purchase Value",
        icon: "trending_up",
        value: avgVal,
        badge: avgBadge,
      },
    ];
  }, [overallAnalytics, customerAnalytics, currencySymbol, activeOrg?.country]);

  // Dynamic SVG Trend Chart computation
  const chartGeometry = useMemo(() => {
    const series = trendsData || [];
    if (series.length === 0) {
      return {
        hasData: false,
        maxValRupees: 0,
        collectedPath: "",
        redeemedPath: "",
        remainingPath: "",
        points: [] as {
          x: number;
          collectedY: number;
          redeemedY: number;
          remainingY: number;
          label: string;
        }[],
        xLabels: [] as { x: number; label: string }[],
      };
    }

    const enriched = series.map((pt) => {
      const remaining = Math.max(0, pt.voucherValueIssued - pt.redemptionValue);
      return {
        ...pt,
        remainingValue: remaining,
      };
    });

    const maxPaise = Math.max(
      100,
      ...enriched.flatMap((d) => [d.purchaseRevenue, d.redemptionValue, d.remainingValue])
    );

    const chartLeft = 60;
    const chartRight = 770;
    const chartTop = 20;
    const chartBottom = 230;
    const chartHeight = chartBottom - chartTop;

    const toY = (val: number) => chartBottom - (val / maxPaise) * chartHeight;
    const toX = (idx: number) =>
      enriched.length === 1
        ? (chartLeft + chartRight) / 2
        : chartLeft + idx * ((chartRight - chartLeft) / (enriched.length - 1));

    const points = enriched.map((d, idx) => ({
      x: toX(idx),
      collectedY: toY(d.purchaseRevenue),
      redeemedY: toY(d.redemptionValue),
      remainingY: toY(d.remainingValue),
      label: d.date,
    }));

    const buildPath = (coords: { x: number; y: number }[]) =>
      coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");

    // Sample up to 7 X-axis labels cleanly
    const maxLabels = 7;
    const xLabels: { x: number; label: string }[] = [];
    if (points.length <= maxLabels) {
      for (const p of points) xLabels.push({ x: p.x, label: p.label });
    } else {
      const step = (points.length - 1) / (maxLabels - 1);
      for (let i = 0; i < maxLabels; i++) {
        const idx = Math.round(i * step);
        xLabels.push({ x: points[idx].x, label: points[idx].label });
      }
    }

    return {
      hasData: true,
      maxValRupees: maxPaise / 100,
      collectedPath: buildPath(points.map((p) => ({ x: p.x, y: p.collectedY }))),
      redeemedPath: buildPath(points.map((p) => ({ x: p.x, y: p.redeemedY }))),
      remainingPath: buildPath(points.map((p) => ({ x: p.x, y: p.remainingY }))),
      points,
      xLabels,
    };
  }, [trendsData]);

  // Voucher Status Breakdown donut segments
  const statusBreakdown = useMemo(() => {
    const unused = overallAnalytics?.unusedVouchers ?? 0;
    const partially = overallAnalytics?.partiallyRedeemedVouchers ?? 0;
    const fully = overallAnalytics?.fullyRedeemedVouchers ?? 0;
    const expired = overallAnalytics?.expiredVouchers ?? 0;
    const blocked = overallAnalytics?.blockedVouchers ?? 0;
    const total = unused + partially + fully + expired + blocked;

    const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);

    const items = [
      { label: "Available", count: unused, pct: pct(unused), stroke: "#0c0a09", textClass: "text-[#0c0a09]" },
      { label: "Partially Used", count: partially, pct: pct(partially), stroke: "#5e5e5e", textClass: "text-[#0c0a09]" },
      { label: "Fully Used", count: fully, pct: pct(fully), stroke: "#928c8a", textClass: "text-[#0c0a09]" },
      { label: "Expired", count: expired, pct: pct(expired), stroke: "#ba1a1a", textClass: "text-[#ba1a1a]" },
      { label: "Blocked", count: blocked, pct: pct(blocked), stroke: "#e7e5e4", textClass: "text-[#5e5e5e]" },
    ];

    let offset = 0;
    const segments = items.map((item) => {
      const seg = {
        ...item,
        dashArray: `${item.pct.toFixed(1)} ${(100 - item.pct).toFixed(1)}`,
        dashOffset: `${(-offset).toFixed(1)}`,
      };
      offset += item.pct;
      return seg;
    });

    return { total, segments };
  }, [overallAnalytics]);

  // Order Type & Channel breakdown
  const redemptionBreakdown = useMemo(() => {
    const ot = overallAnalytics?.orderTypeBreakdown;
    const dineIn = ot?.dineIn?.count ?? 0;
    const takeaway = ot?.takeaway?.count ?? 0;
    const delivery = ot?.delivery?.count ?? 0;
    const totalOt = dineIn + takeaway + delivery;

    const dineInPct = totalOt > 0 ? Math.round((dineIn / totalOt) * 100) : 0;
    const takeawayPct = totalOt > 0 ? Math.round((takeaway / totalOt) * 100) : 0;
    const deliveryPct = totalOt > 0 ? Math.max(0, 100 - dineInPct - takeawayPct) : 0;

    const ch = overallAnalytics?.channelBreakdown;
    const pos = ch?.pos?.count ?? 0;
    const qr = ch?.qr?.count ?? 0;
    const totalCh = pos + qr;

    const posPct = totalCh > 0 ? Math.round((pos / totalCh) * 100) : 0;
    const qrPct = totalCh > 0 ? Math.max(0, 100 - posPct) : 0;

    return {
      totalOt,
      dineInPct,
      takeawayPct,
      deliveryPct,
      totalCh,
      posPct,
      qrPct,
    };
  }, [overallAnalytics]);

  // Data-driven Performance Insights
  const performanceInsights = useMemo(() => {
    const topOffer = [...filteredOffers].sort((a, b) => b.totalSold - a.totalSold)[0];
    const offerInsight =
      topOffer && topOffer.totalSold > 0
        ? `${topOffer.customerDisplayName || topOffer.offerName} is your best-selling offer (${topOffer.totalSold} sold)`
        : "No voucher sales recorded yet for the selected filters";

    const otCandidates = [
      { label: "Dine-in", pct: redemptionBreakdown.dineInPct },
      { label: "Takeaway", pct: redemptionBreakdown.takeawayPct },
      { label: "Delivery", pct: redemptionBreakdown.deliveryPct },
    ].sort((a, b) => b.pct - a.pct);
    const orderTypeInsight =
      redemptionBreakdown.totalOt > 0
        ? `${otCandidates[0].label} is the most common voucher redemption type (${otCandidates[0].pct}%)`
        : "No order-type redemption data recorded yet";

    const topBranch = [...filteredBranches].sort(
      (a, b) => b.totalRedeemedAmount - a.totalRedeemedAmount
    )[0];
    const branchInsight =
      topBranch && topBranch.totalRedeemedAmount > 0
        ? `${topBranch.branch} has the highest voucher usage (${fmtCurrency(topBranch.totalRedeemedAmount)})`
        : "No branch redemption activity recorded yet";

    const exp7Count = expiryAnalytics?.vouchersExpiringIn7Days ?? 0;
    const exp7Val = expiryAnalytics?.valueExpiringIn7Days ?? 0;
    const expiryInsight = `${exp7Count} vouchers will expire within the next 7 days (${fmtCurrency(exp7Val)} at risk)`;

    return {
      offerInsight,
      orderTypeInsight,
      branchInsight,
      expiryInsight,
    };
  }, [filteredOffers, redemptionBreakdown, filteredBranches, expiryAnalytics, currencySymbol, activeOrg?.country]);

  // CSV Export
  const handleExport = () => {
    const rows: string[][] = [
      ["Voucher Analytics Report"],
      ["Date Range", selectedDateLabel],
      ["Branch Filter", selectedBranch === "all" ? "All Branches" : selectedBranch],
      [
        "Offer Filter",
        selectedOffer === "all"
          ? "All Offers"
          : offerOptions.find((o) => o.offerId === selectedOffer)?.customerDisplayName ||
            selectedOffer,
      ],
      ["Order Type Filter", selectedOrderType],
      ["Channel Filter", selectedChannel],
      [],
      ["Key Performance Indicators"],
      ["Metric", "Value", "Comparison"],
      ...kpiCards.map((k) => [k.title, k.value, k.badge]),
      [],
      ["Offer Performance"],
      [
        "Voucher Name",
        "Customer Pays",
        "Voucher Value",
        "Quantity Sold",
        "Money Collected",
        "Value Redeemed",
        "Remaining Balance",
        "Redemption Rate",
        "Status",
      ],
      ...filteredOffers.map((offer) => {
        const prices = offerPriceMap.get(offer.offerId);
        return [
          offer.customerDisplayName || offer.offerName,
          prices ? fmtCurrency(prices.purchasePrice) : "—",
          prices ? fmtCurrency(prices.totalVoucherValue) : "—",
          String(offer.totalSold),
          fmtCurrency(offer.purchaseRevenue),
          fmtCurrency(offer.redeemedValue),
          fmtCurrency(offer.remainingBalance),
          `${offer.redemptionRate.toFixed(1)}%`,
          offer.status,
        ];
      }),
      [],
      ["Branch Performance"],
      [
        "Branch",
        "Vouchers Redeemed",
        "Total Amount Used",
        "Number of Customers",
        "Average Redemption Amount",
      ],
      ...filteredBranches.map((br) => [
        br.branch,
        String(br.redemptionCount),
        fmtCurrency(br.totalRedeemedAmount),
        String(br.uniqueCustomersCount),
        fmtCurrency(br.averageRedemptionAmount),
      ]),
    ];

    const csvContent = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");

    if (typeof window !== "undefined" && typeof document !== "undefined") {
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `voucher-analytics-${selectedPreset}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    if (onExportReport) {
      onExportReport();
    } else {
      triggerToast("Voucher analytics report exported", "success");
    }
  };

  const handlePresetSelect = (preset: DatePresetKey, label: string) => {
    setSelectedPreset(preset);
    triggerToast(`Filtered by ${label}`, "info");
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8 w-full">
      {/* Fallback Toast (Menu module standard) when rendered standalone */}
      {!onShowToast && <Toast toast={localToast} onClose={() => setLocalToast(null)} />}

      {/* PAGE HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
            Vouchers &amp; Gift Cards • Analytics
          </span>
          <h1 className="font-garamond text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0c0a09] tracking-tight">
            Overall Voucher Analytics
          </h1>
          <p className="text-xs sm:text-sm text-[#5e5e5e] leading-relaxed">
            Understand voucher sales, customer usage and restaurant performance across all your offers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              id="dateRangeSelectorBtn"
              onClick={() => setIsDateMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 px-3.5 py-2 bg-white text-[#0c0a09] rounded-xl border border-[#e7e5e4] shadow-xs hover:bg-[#faf8f5] transition-colors text-xs sm:text-sm font-medium cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">calendar_today</span>
              <span>{selectedDateLabel}</span>
              <span
                className={`material-symbols-outlined text-[18px] text-[#5e5e5e] transition-transform duration-200 ${
                  isDateMenuOpen ? "rotate-180" : ""
                }`}
              >
                expand_more
              </span>
            </button>

            {isDateMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-[#e7e5e4] rounded-xl shadow-lg p-1.5 z-50 flex flex-col gap-0.5">
                {DATE_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset.key);
                      setIsDateMenuOpen(false);
                      triggerToast(`Selected range: ${preset.label}`, "info");
                    }}
                    className={`px-3 py-2 text-left text-xs rounded-lg transition-colors cursor-pointer ${
                      selectedPreset === preset.key
                        ? "bg-[#0c0a09] text-white font-semibold"
                        : "hover:bg-[#faf8f5] text-[#0c0a09]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            id="exportReportBtn"
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 bg-[#0c0a09] hover:bg-[#262626] text-white rounded-xl shadow-xs transition-colors text-xs sm:text-sm font-medium cursor-pointer border border-[#0c0a09]"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Internal Navigation Tabs (If passed) */}
      {tabs}

      {/* SECTION 1: GLOBAL FILTERS */}
      <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
        {/* Preset Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2" id="datePresetGroup">
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => handlePresetSelect(preset.key, preset.label)}
              className={`preset-btn px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedPreset === preset.key
                  ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                  : "text-[#5e5e5e] hover:bg-[#faf8f5] hover:text-[#0c0a09] border border-[#e7e5e4]/60"
              }`}
            >
              {preset.key === "custom" && (
                <span className="material-symbols-outlined text-[15px]">date_range</span>
              )}
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Custom From / To Inputs */}
        {selectedPreset === "custom" && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#e7e5e4]/60">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                From
              </label>
              <input
                type="date"
                aria-label="Custom start date"
                value={customFromDate}
                onChange={(e) => setCustomFromDate(e.target.value)}
                className="h-9 px-3 bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm rounded-xl focus:outline-none focus:border-[#0c0a09]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                To
              </label>
              <input
                type="date"
                aria-label="Custom end date"
                value={customToDate}
                onChange={(e) => setCustomToDate(e.target.value)}
                className="h-9 px-3 bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm rounded-xl focus:outline-none focus:border-[#0c0a09]"
              />
            </div>
          </div>
        )}

        {/* Filter Dropdowns Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-1 border-t border-[#e7e5e4]/60">
          {/* Dropdown 1: Branch */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              Restaurant Branch
            </label>
            <div className="relative">
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full appearance-none h-10 px-3.5 pr-9 bg-[#faf8f5] hover:bg-white focus:bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-medium rounded-xl focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer shadow-2xs"
              >
                <option value="all">All Branches</option>
                {branchOptions.map((branchName) => (
                  <option key={branchName} value={branchName}>
                    {branchName}
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5e5e5e] text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          {/* Dropdown 2: Voucher Offer */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              Voucher Offer
            </label>
            <div className="relative">
              <select
                value={selectedOffer}
                onChange={(e) => setSelectedOffer(e.target.value)}
                className="w-full appearance-none h-10 px-3.5 pr-9 bg-[#faf8f5] hover:bg-white focus:bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-medium rounded-xl focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer shadow-2xs"
              >
                <option value="all">All Offers</option>
                {offerOptions.map((offer) => (
                  <option key={offer.offerId} value={offer.offerId}>
                    {offer.customerDisplayName || offer.internalName}
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5e5e5e] text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          {/* Dropdown 3: Order Type */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              Order Type
            </label>
            <div className="relative">
              <select
                value={selectedOrderType}
                onChange={(e) => setSelectedOrderType(e.target.value)}
                className="w-full appearance-none h-10 px-3.5 pr-9 bg-[#faf8f5] hover:bg-white focus:bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-medium rounded-xl focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer shadow-2xs"
              >
                <option value="all">All</option>
                <option value="dine_in">Dine-in</option>
                <option value="takeaway">Takeaway</option>
                <option value="delivery">Delivery</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5e5e5e] text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          {/* Dropdown 4: Redemption Channel */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              Redemption Channel
            </label>
            <div className="relative">
              <select
                value={selectedChannel}
                onChange={(e) => setSelectedChannel(e.target.value)}
                className="w-full appearance-none h-10 px-3.5 pr-9 bg-[#faf8f5] hover:bg-white focus:bg-white border border-[#e7e5e4] text-[#0c0a09] text-xs sm:text-sm font-medium rounded-xl focus:outline-none focus:border-[#0c0a09] transition-all cursor-pointer shadow-2xs"
              >
                <option value="all">All</option>
                <option value="POS">Cashier POS</option>
                <option value="QR">Customer QR Ordering</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5e5e5e] text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: KEY PERFORMANCE INDICATORS (4x2 GRID) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4.5">
        {kpiCards.map((kpi, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#5e5e5e] font-medium leading-tight">
                {kpi.title}
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">{kpi.icon}</span>
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">
                {kpi.value}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#faf8f5] border border-[#e7e5e4] text-[#5e5e5e] text-[11px] font-medium">
                {kpi.badge}
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* SECTION 3: VOUCHER SALES & REDEMPTION TREND */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Voucher Sales &amp; Redemption Trend
            </h2>
            <p className="text-xs text-[#5e5e5e]">
              Track money collected, redeemed value, and outstanding balance over time.
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#faf8f5] p-1 rounded-xl border border-[#e7e5e4] self-start sm:self-auto">
            {(["daily", "weekly", "monthly"] as const).map((gran) => (
              <button
                key={gran}
                type="button"
                onClick={() => setGranularity(gran)}
                className={`trend-btn px-3 py-1 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${
                  granularity === gran
                    ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                    : "text-[#5e5e5e] hover:text-[#0c0a09]"
                }`}
              >
                {gran}
              </button>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-1 text-xs text-[#0c0a09]">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#0c0a09] inline-block"></span>
            <span>Money Collected from Voucher Sales</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#5e5e5e] inline-block"></span>
            <span>Voucher Value Redeemed</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#928c8a] inline-block"></span>
            <span>Remaining Voucher Value</span>
          </div>
        </div>

        {/* Inline SVG Line Chart */}
        <div className="w-full overflow-x-auto">
          <div className="min-w-[640px]">
            <svg
              className="w-full h-64 overflow-visible"
              id="trendChartSvg"
              viewBox="0 0 800 260"
            >
              {/* Horizontal Grid Lines */}
              <line stroke="#e7e5e4" strokeWidth="1" strokeDasharray="3 3" x1="50" x2="780" y1="20" y2="20" />
              <line stroke="#e7e5e4" strokeWidth="1" strokeDasharray="3 3" x1="50" x2="780" y1="75" y2="75" />
              <line stroke="#e7e5e4" strokeWidth="1" strokeDasharray="3 3" x1="50" x2="780" y1="130" y2="130" />
              <line stroke="#e7e5e4" strokeWidth="1" strokeDasharray="3 3" x1="50" x2="780" y1="185" y2="185" />
              <line stroke="#e7e5e4" strokeWidth="1" x1="50" x2="780" y1="230" y2="230" />

              {/* Y-Axis Labels */}
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="24">
                {formatCompactAxisValue(chartGeometry.maxValRupees, currencySymbol)}
              </text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="79">
                {formatCompactAxisValue(chartGeometry.maxValRupees * 0.75, currencySymbol)}
              </text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="134">
                {formatCompactAxisValue(chartGeometry.maxValRupees * 0.5, currencySymbol)}
              </text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="189">
                {formatCompactAxisValue(chartGeometry.maxValRupees * 0.25, currencySymbol)}
              </text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="234">
                {`${currencySymbol}0`}
              </text>

              {chartGeometry.hasData ? (
                <>
                  {/* Data Lines */}
                  <path
                    id="lineCollected"
                    d={chartGeometry.collectedPath}
                    fill="none"
                    stroke="#0c0a09"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="transition-all duration-300"
                  />
                  <path
                    id="lineRedeemed"
                    d={chartGeometry.redeemedPath}
                    fill="none"
                    stroke="#5e5e5e"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="transition-all duration-300"
                  />
                  <path
                    id="lineRemaining"
                    d={chartGeometry.remainingPath}
                    fill="none"
                    stroke="#928c8a"
                    strokeWidth="1.75"
                    strokeDasharray="2 2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="transition-all duration-300"
                  />

                  {/* Data Points */}
                  {chartGeometry.points.map((pt, idx) => (
                    <g key={idx}>
                      <circle cx={pt.x} cy={pt.collectedY} r="3" fill="#0c0a09" />
                      <circle cx={pt.x} cy={pt.redeemedY} r="2.5" fill="#5e5e5e" />
                      <circle cx={pt.x} cy={pt.remainingY} r="2.5" fill="#928c8a" />
                    </g>
                  ))}

                  {/* X-Axis Labels */}
                  <g id="xAxisLabels">
                    {chartGeometry.xLabels.map((lbl, idx) => (
                      <text
                        key={idx}
                        fill="#5e5e5e"
                        fontSize="11"
                        textAnchor="middle"
                        x={lbl.x}
                        y="250"
                      >
                        {lbl.label}
                      </text>
                    ))}
                  </g>
                </>
              ) : (
                <text fill="#5e5e5e" fontSize="12" textAnchor="middle" x="415" y="130">
                  No trend data available for the selected filters
                </text>
              )}
            </svg>
          </div>
        </div>
      </section>

      {/* SECTION 4: VOUCHER PERFORMANCE BY OFFER */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
            Voucher Performance by Offer
          </h2>
          <span className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
            {filteredOffers.filter((o) => o.status === "active").length} Active Offers
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[11px] uppercase font-bold border-y border-[#e7e5e4]">
                <th className="py-3 px-3 rounded-l-lg">Voucher Name</th>
                <th className="py-3 px-3">Customer Pays</th>
                <th className="py-3 px-3">Voucher Value</th>
                <th className="py-3 px-3">Quantity Sold</th>
                <th className="py-3 px-3">Money Collected</th>
                <th className="py-3 px-3">Value Redeemed</th>
                <th className="py-3 px-3">Remaining Balance</th>
                <th className="py-3 px-3">Redemption Rate</th>
                <th className="py-3 px-3 rounded-r-lg">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60 font-sans">
              {filteredOffers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 px-3 text-center text-xs text-[#5e5e5e]">
                    No voucher offer performance data found.
                  </td>
                </tr>
              ) : (
                filteredOffers.map((offer, idx) => {
                  const displayName = offer.customerDisplayName || offer.offerName;
                  const prices = offerPriceMap.get(offer.offerId);
                  return (
                    <tr
                      key={offer.offerId}
                      className={`hover:bg-[#faf8f5]/60 transition-colors ${
                        idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                      }`}
                    >
                      <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">
                        <button
                          type="button"
                          onClick={() => onSelectOffer?.(displayName, offer.offerId)}
                          className="hover:underline text-left cursor-pointer font-semibold text-[#0c0a09]"
                        >
                          {displayName}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 font-mono">
                        {prices ? fmtCurrency(prices.purchasePrice) : "—"}
                      </td>
                      <td className="py-3.5 px-3 font-mono">
                        {prices ? fmtCurrency(prices.totalVoucherValue) : "—"}
                      </td>
                      <td className="py-3.5 px-3">{offer.totalSold}</td>
                      <td className="py-3.5 px-3 font-mono font-semibold text-[#0c0a09]">
                        {fmtCurrency(offer.purchaseRevenue)}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[#5e5e5e]">
                        {fmtCurrency(offer.redeemedValue)}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[#5e5e5e]">
                        {fmtCurrency(offer.remainingBalance)}
                      </td>
                      <td className="py-3.5 px-3 font-medium text-[#0c0a09]">
                        {offer.redemptionRate.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="px-2.5 py-1 rounded-md bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold capitalize">
                          {offer.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 5 (STATUS BREAKDOWN) & SECTION 8 (ORDER TYPE & REDEMPTION CHANNEL) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* SECTION 5: VOUCHER STATUS BREAKDOWN */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Voucher Status Breakdown
            </h2>
            <p className="text-xs text-[#5e5e5e]">
              Distribution of all {statusBreakdown.total} issued vouchers
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* SVG Donut Chart */}
            <div className="relative w-36 h-36 sm:w-40 sm:h-40 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                {statusBreakdown.total === 0 ? (
                  <circle
                    cx="18"
                    cy="18"
                    fill="none"
                    r="15.915"
                    stroke="#e7e5e4"
                    strokeDasharray="100 0"
                    strokeDashoffset="0"
                    strokeWidth="4"
                  />
                ) : (
                  statusBreakdown.segments.map((seg) => (
                    <circle
                      key={seg.label}
                      cx="18"
                      cy="18"
                      fill="none"
                      r="15.915"
                      stroke={seg.stroke}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      strokeWidth="4"
                    />
                  ))
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                  {statusBreakdown.total}
                </span>
                <span className="text-[11px] text-[#5e5e5e]">Total</span>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-col gap-2.5 w-full text-xs sm:text-sm">
              {statusBreakdown.segments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: seg.stroke }}
                    ></span>
                    <span className="text-[#0c0a09]">{seg.label}</span>
                  </div>
                  <span className={`font-semibold ${seg.textClass}`}>
                    {seg.count} ({seg.pct.toFixed(1)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SECTION 8: ORDER TYPE & REDEMPTION CHANNEL */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Order Type &amp; Redemption Channel
            </h2>
            <p className="text-xs text-[#5e5e5e]">
              How guests redeem vouchers across dining modes and touchpoints
            </p>
          </div>

          {/* Order Type Breakdown */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-[#0c0a09]">Order Type</span>
              <span className="text-[#5e5e5e] text-xs">
                {redemptionBreakdown.totalOt} Redemptions
              </span>
            </div>
            <div className="w-full h-3.5 rounded-full bg-[#faf8f5] border border-[#e7e5e4] overflow-hidden flex">
              <div
                className="h-full bg-[#0c0a09]"
                style={{ width: `${redemptionBreakdown.dineInPct}%` }}
              ></div>
              <div
                className="h-full bg-[#5e5e5e]"
                style={{ width: `${redemptionBreakdown.takeawayPct}%` }}
              ></div>
              <div
                className="h-full bg-[#928c8a]"
                style={{ width: `${redemptionBreakdown.deliveryPct}%` }}
              ></div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center sm:text-left">
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Dine-in</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                  {redemptionBreakdown.dineInPct}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Takeaway</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                  {redemptionBreakdown.takeawayPct}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Delivery</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                  {redemptionBreakdown.deliveryPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Redemption Channel Breakdown */}
          <div className="flex flex-col gap-2 pt-2 border-t border-[#e7e5e4]/60">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-[#0c0a09]">Redemption Channel</span>
              <span className="text-[#5e5e5e] text-xs">POS vs QR</span>
            </div>
            <div className="w-full h-3.5 rounded-full bg-[#faf8f5] border border-[#e7e5e4] overflow-hidden flex">
              <div
                className="h-full bg-[#0c0a09]"
                style={{ width: `${redemptionBreakdown.posPct}%` }}
              ></div>
              <div
                className="h-full bg-[#5e5e5e]"
                style={{ width: `${redemptionBreakdown.qrPct}%` }}
              ></div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Cashier POS</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                  {redemptionBreakdown.posPct}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Customer QR Ordering</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                  {redemptionBreakdown.qrPct}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: CUSTOMER PURCHASE & GIFTING INSIGHTS */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
            Customer Purchase &amp; Gifting Insights
          </h2>
          <p className="text-xs text-[#5e5e5e]">Buyer behavior, gifting frequency, and top voucher patrons</p>
        </div>

        {/* 5 Insight Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Total Voucher Buyers</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
              {customerAnalytics?.uniqueBuyers ?? 0}
            </span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Purchased as Gifts</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
              {customerAnalytics?.giftedVouchers ?? 0}
            </span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Kept by Buyers</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
              {customerAnalytics?.selfPurchasedVouchers ?? 0}
            </span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Total Recipients</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
              {customerAnalytics?.uniqueRecipients ?? 0}
            </span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-[#5e5e5e]">Repeat Voucher Buyers</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
              {customerAnalytics?.repeatPurchasers ?? 0}
            </span>
          </div>
        </div>

        {/* Compact Customer Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[11px] uppercase font-bold border-y border-[#e7e5e4]">
                <th className="py-2.5 px-3 rounded-l-lg">Customer Name</th>
                <th className="py-2.5 px-3">Mobile Number</th>
                <th className="py-2.5 px-3">Vouchers Purchased</th>
                <th className="py-2.5 px-3">Total Amount Paid</th>
                <th className="py-2.5 px-3">Gifted Vouchers</th>
                <th className="py-2.5 px-3 rounded-r-lg">Last Purchase Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60 font-sans">
              {topCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-3 text-center text-xs text-[#5e5e5e]">
                    No customer voucher purchases found yet.
                  </td>
                </tr>
              ) : (
                topCustomers.map((cust, idx) => (
                  <tr
                    key={`${cust.mobileNumber}-${idx}`}
                    className={`hover:bg-[#faf8f5]/60 transition-colors ${
                      idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                    }`}
                  >
                    <td className="py-3 px-3 font-semibold text-[#0c0a09]">{cust.customerName}</td>
                    <td className="py-3 px-3 font-mono text-[#5e5e5e]">{cust.mobileNumber}</td>
                    <td className="py-3 px-3">{cust.vouchersPurchased}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-[#0c0a09]">
                      {fmtCurrency(cust.totalPurchaseAmount)}
                    </td>
                    <td className="py-3 px-3">{cust.vouchersGifted}</td>
                    <td className="py-3 px-3 text-[#5e5e5e]">
                      {cust.lastActivity
                        ? new Date(cust.lastActivity).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 7: BRANCH-WISE VOUCHER PERFORMANCE */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
            Branch-Wise Voucher Performance
          </h2>
          <span className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
            {filteredBranches.length} {filteredBranches.length === 1 ? "Branch" : "Branches"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[11px] uppercase font-bold border-y border-[#e7e5e4]">
                <th className="py-3 px-3 rounded-l-lg">Branch</th>
                <th className="py-3 px-3">Vouchers Redeemed</th>
                <th className="py-3 px-3">Total Amount Used</th>
                <th className="py-3 px-3">Number of Customers</th>
                <th className="py-3 px-3 rounded-r-lg">Average Redemption Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60 font-sans">
              {filteredBranches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-3 text-center text-xs text-[#5e5e5e]">
                    No branch redemption records found.
                  </td>
                </tr>
              ) : (
                filteredBranches.map((br, idx) => (
                  <tr
                    key={br.branch}
                    className={`hover:bg-[#faf8f5]/60 transition-colors ${
                      idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                    }`}
                  >
                    <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">{br.branch}</td>
                    <td className="py-3.5 px-3">{br.redemptionCount}</td>
                    <td className="py-3.5 px-3 font-mono font-semibold text-[#0c0a09]">
                      {fmtCurrency(br.totalRedeemedAmount)}
                    </td>
                    <td className="py-3.5 px-3 text-[#5e5e5e]">{br.uniqueCustomersCount}</td>
                    <td className="py-3.5 px-3 font-mono">
                      {fmtCurrency(br.averageRedemptionAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 8: RECENT VOUCHER ACTIVITY */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Recent Voucher Activity
            </h2>
            <p className="text-xs text-[#5e5e5e]">
              Authoritative ledger of purchases, issuances, redemptions, and reversals
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
            {(recentActivityLogs || []).length} Entries
          </span>
        </div>
        <div className="space-y-2">
          {!recentActivityLogs || recentActivityLogs.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5e5e5e]">
              No voucher activity recorded for the selected range.
            </div>
          ) : (
            recentActivityLogs.map((log: any) => (
              <div
                key={log._id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]/80"
              >
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#0c0a09] truncate">
                      {log.resolvedOfferName || log.metadata?.offerName || log.entityId}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-white border border-[#e7e5e4] text-[#5e5e5e] font-medium">
                      {log.resolvedTransactionType || log.action}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                      {log.resolvedStatus || "Completed"}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e] truncate mt-0.5">
                    {log.resolvedActorName || "Store Staff"} • Ref:{" "}
                    <span className="font-mono">{log.resolvedReferenceId || log.entityId}</span>
                    {log.resolvedChannelOrBranch ? ` • ${log.resolvedChannelOrBranch}` : ""} •{" "}
                    {new Date(log.timestamp).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: activeOrg?.timezone || "Asia/Kolkata",
                    })}
                  </span>
                </div>
                {typeof log.resolvedAmount === "number" && (
                  <span className="font-mono text-xs font-bold text-[#0c0a09] shrink-0">
                    {fmtCurrency(log.resolvedAmount)}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* SECTION 9 (EXPIRY & UNUSED VALUE) & SECTION 10 (PERFORMANCE INSIGHTS) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* SECTION 9: EXPIRY & UNUSED VALUE */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Expiry &amp; Unused Value
            </h2>
            <p className="text-xs text-[#5e5e5e]">
              Monitor upcoming expirations and outstanding liability
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Expiring in 7 Days</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {expiryAnalytics?.vouchersExpiringIn7Days ?? 0} vouchers
              </span>
              <span className="text-xs font-semibold text-[#ba1a1a]">
                {fmtCurrency(expiryAnalytics?.valueExpiringIn7Days ?? 0)} at risk
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Expiring in 30 Days</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {expiryAnalytics?.vouchersExpiringIn30Days ?? 0} vouchers
              </span>
              <span className="text-xs text-[#5e5e5e]">
                {fmtCurrency(expiryAnalytics?.valueExpiringIn30Days ?? 0)} value
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Expired Vouchers</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {expiryAnalytics?.expiredVouchersCount ?? 0} vouchers
              </span>
              <span className="text-xs text-[#5e5e5e]">
                {fmtCurrency(expiryAnalytics?.expiredValue ?? 0)} unused
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Active w/ Remaining Balance</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {(overallAnalytics?.unusedVouchers ?? 0) +
                  (overallAnalytics?.partiallyRedeemedVouchers ?? 0)}{" "}
                vouchers
              </span>
              <span className="font-mono text-xs font-bold text-[#0c0a09]">
                {fmtCurrency(overallAnalytics?.outstandingActiveBalance ?? 0)}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 10: PERFORMANCE INSIGHTS */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Performance Insights
            </h2>
            <p className="text-xs text-[#5e5e5e]">Key takeaways from your voucher program</p>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0c0a09] text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">star</span>
              </div>
              <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                {performanceInsights.offerInsight}
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">restaurant</span>
              </div>
              <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                {performanceInsights.orderTypeInsight}
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">storefront</span>
              </div>
              <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                {performanceInsights.branchInsight}
              </span>
            </div>
            <div className="bg-[#ffdad6]/40 border border-[#ffdad6] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#ba1a1a] text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">schedule</span>
              </div>
              <span className="text-xs sm:text-sm text-[#93000a] font-medium">
                {performanceInsights.expiryInsight}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
