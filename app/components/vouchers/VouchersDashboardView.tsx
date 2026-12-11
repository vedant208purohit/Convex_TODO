"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { formatCurrencyAmount } from "../../../lib/constants/countries";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";
import { VouchersAnalyticsView } from "./VouchersAnalyticsView";
import { VoucherOfferDetailAnalyticsView } from "./VoucherOfferDetailAnalyticsView";
import { VouchersSettingsView } from "./VouchersSettingsView";

interface SelectedOfferAnalytics {
  offerId: string;
  offerName: string;
  startDate: string;
  endDate: string;
  customerPays: number;
  voucherValue: number;
  status: string;
}

const formatDate = (ts?: number | null): string => {
  if (!ts) return "No End Date";
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (ts: number): string => {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

const formatActivityAction = (action: string): { label: string; icon: string } => {
  const normalized = action.toLowerCase();
  if (normalized.includes("purchase")) return { label: "Purchased", icon: "shopping_bag" };
  if (normalized.includes("gift")) return { label: "Gifted", icon: "card_giftcard" };
  if (normalized.includes("redeem")) return { label: "Redeemed", icon: "redeem" };
  if (normalized.includes("block") && !normalized.includes("unblock")) return { label: "Blocked", icon: "block" };
  if (normalized.includes("unblock")) return { label: "Unblocked", icon: "check_circle" };
  if (normalized.includes("pause")) return { label: "Paused", icon: "pause_circle" };
  if (normalized.includes("resume")) return { label: "Resumed", icon: "play_circle" };
  if (normalized.includes("duplicate")) return { label: "Duplicated", icon: "content_copy" };
  if (normalized.includes("create")) return { label: "Created", icon: "add_circle" };
  return {
    label: action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    icon: "sync_alt",
  };
};

// Safe browser storage helper
const getStorageItem = (key: string): string | null => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return null;
};

const setStorageItem = (key: string, value: string) => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
};

export function VouchersDashboardView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Determine initial tab from URL query param, falling back to localStorage or "dashboard"
  const getInitialTab = (): "dashboard" | "analytics" | "settings" => {
    const rawTab = searchParams?.get("tab");
    if (rawTab === "analytics" || rawTab === "settings" || rawTab === "dashboard") {
      return rawTab;
    }
    const savedTab = getStorageItem("vouchers_active_tab");
    if (savedTab === "analytics" || savedTab === "settings" || savedTab === "dashboard") {
      return savedTab as "dashboard" | "analytics" | "settings";
    }
    return "dashboard";
  };

  const [activeNavTab, setActiveNavTabState] = useState<"dashboard" | "analytics" | "settings">(getInitialTab);

  // Tab change handler that updates state, localStorage, and URL query params without layout jump
  const setActiveNavTab = useCallback(
    (tab: "dashboard" | "analytics" | "settings") => {
      setActiveNavTabState(tab);
      setStorageItem("vouchers_active_tab", tab);
      const params = new URLSearchParams(searchParams?.toString() || "");
      if (tab === "dashboard") {
        params.delete("tab");
      } else {
        params.set("tab", tab);
      }
      const queryString = params.toString();
      const targetUrl = queryString ? `/vouchers-gift-cards?${queryString}` : "/vouchers-gift-cards";
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", targetUrl);
      } else {
        router.replace(targetUrl, { scroll: false });
      }
    },
    [router, searchParams]
  );

  // Synchronize state when browser back/forward buttons or direct URL change occurs
  useEffect(() => {
    const rawTab = searchParams?.get("tab");
    if (rawTab === "analytics" || rawTab === "settings") {
      setActiveNavTabState(rawTab);
      setStorageItem("vouchers_active_tab", rawTab);
    } else if (rawTab === "dashboard") {
      setActiveNavTabState("dashboard");
      setStorageItem("vouchers_active_tab", "dashboard");
    } else {
      const savedTab = getStorageItem("vouchers_active_tab");
      if (savedTab === "analytics" || savedTab === "settings") {
        setActiveNavTabState(savedTab);
        return;
      }
      setActiveNavTabState("dashboard");
    }
  }, [searchParams]);

  const [selectedOfferForAnalytics, setSelectedOfferForAnalytics] = useState<SelectedOfferAnalytics | null>(null);
  const [chartRange, setChartRange] = useState<"7d" | "30d" | "month" | "custom">("30d");
  const [customFromStr, setCustomFromStr] = useState<string>("");
  const [customToStr, setCustomToStr] = useState<string>("");
  const [offerStatusFilter, setOfferStatusFilter] = useState<"all" | "active" | "scheduled" | "draft" | "paused" | "expired">("all");
  const [offersPage, setOffersPage] = useState<number>(1);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Modal state for Quick Management & View All Activity
  const [activeModal, setActiveModal] = useState<null | "issued" | "redemptions" | "activity">(null);
  const [issuedStatusFilter, setIssuedStatusFilter] = useState<
    "all" | "active" | "unused" | "partially_redeemed" | "fully_redeemed" | "expired" | "blocked"
  >("all");
  const [issuedOfferFilter, setIssuedOfferFilter] = useState<string>("all");
  const [issuedSearch, setIssuedSearch] = useState<string>("");
  const [issuedPage, setIssuedPage] = useState<number>(1);
  const [redemptionsStatusFilter, setRedemptionsStatusFilter] = useState<
    "all" | "completed" | "pending" | "failed" | "reversed"
  >("all");
  const [redemptionsChannelFilter, setRedemptionsChannelFilter] = useState<string>("all");
  const [redemptionsPage, setRedemptionsPage] = useState<number>(1);

  const showToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "success",
    subtext?: string
  ) => {
    setToast({ type, message: msg, subtext });
  };

  // 1. Org resolution
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const currencySymbol = activeOrg?.defaultCurrencySymbol || "₹";

  const formatMoney = useCallback(
    (paise: number | undefined | null) =>
      `${currencySymbol}${formatCurrencyAmount((paise ?? 0) / 100, activeOrg?.country)}`,
    [currencySymbol, activeOrg?.country]
  );

  // 2. Dashboard KPIs
  const analytics = useQuery(
    api.voucherAdminAnalytics.getOverallVoucherAnalytics,
    activeOrg ? { explicitOrgId: activeOrg._id, timePreset: "all" } : "skip"
  );

  // 3. Chart trends
  const [nowTs] = useState(() => Date.now());
  const startOfMonthTs = useMemo(() => {
    const d = new Date(nowTs);
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  }, [nowTs]);

  const customFrom = customFromStr ? new Date(`${customFromStr}T00:00:00`).getTime() : undefined;
  const customTo = customToStr ? new Date(`${customToStr}T23:59:59.999`).getTime() : undefined;

  const chartDateRange = useMemo(
    () =>
      chartRange === "month"
        ? { from: startOfMonthTs, to: nowTs }
        : chartRange === "custom" && customFrom && customTo
          ? { from: customFrom, to: customTo }
          : undefined,
    [chartRange, startOfMonthTs, nowTs, customFrom, customTo]
  );

  const trends = useQuery(
    api.voucherAdminAnalytics.getVoucherAnalyticsTrends,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          granularity: "daily",
          days: chartRange === "7d" ? 7 : 30,
          dateRange: chartDateRange,
        }
      : "skip"
  );

  // 4. Voucher Offers Table & Comparison
  const offersResult = useQuery(
    api.voucherOffers.listVoucherOffers,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          status: offerStatusFilter,
          page: offersPage,
          pageSize: 10,
        }
      : "skip"
  );
  const offerComparison = useQuery(
    api.voucherAdminAnalytics.getVoucherOfferComparison,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );

  const comparisonByOfferId = useMemo(() => {
    const map = new Map<
      string,
      {
        totalSold: number;
        purchaseRevenue: number;
        redeemedValue: number;
        remainingBalance: number;
      }
    >();
    if (offerComparison) {
      for (const item of offerComparison) {
        map.set(item.offerId, item);
      }
    }
    return map;
  }, [offerComparison]);

  const offers = offersResult?.offers ?? [];

  // 5. Recent Voucher Activity (filtered by chartRange when bounded)
  const recentActivityLogs = useQuery(
    api.voucherAdminExports.listVoucherActivityLogs,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          dateRange: chartDateRange,
          limit: 10,
        }
      : "skip"
  );

  // 6. Branch Analytics (filtered by chartRange when bounded)
  const branchAnalytics = useQuery(
    api.voucherAdminAnalytics.getVoucherBranchAnalytics,
    activeOrg
      ? {
          explicitOrgId: activeOrg._id,
          timePreset: chartRange === "month" ? "this_month" : chartRange === "custom" ? undefined : chartRange,
          dateRange: chartDateRange,
        }
      : "skip"
  );

  // 7. Export & Modal Queries
  const exportOfferPerformance = useQuery(
    api.voucherAdminExports.exportVoucherOfferPerformance,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );

  const allOffersForIssuedModal = useQuery(
    api.voucherOffers.listVoucherOffers,
    activeOrg && activeModal === "issued"
      ? {
          explicitOrgId: activeOrg._id,
          status: "all",
          page: 1,
          pageSize: 100,
        }
      : "skip"
  );

  const issuedVouchersResult = useQuery(
    api.voucherAdminIssued.listIssuedVouchers,
    activeOrg && activeModal === "issued"
      ? {
          explicitOrgId: activeOrg._id,
          status: issuedStatusFilter,
          offerId: issuedOfferFilter === "all" ? undefined : issuedOfferFilter,
          searchQuery: issuedSearch.trim() || undefined,
          page: issuedPage,
          pageSize: 10,
        }
      : "skip"
  );

  const redemptionsResult = useQuery(
    api.voucherAdminTransactions.listVoucherRedemptions,
    activeOrg && activeModal === "redemptions"
      ? {
          explicitOrgId: activeOrg._id,
          status: redemptionsStatusFilter,
          channel: redemptionsChannelFilter === "all" ? undefined : redemptionsChannelFilter,
          page: redemptionsPage,
          pageSize: 10,
        }
      : "skip"
  );

  const allActivityLogs = useQuery(
    api.voucherAdminExports.listVoucherActivityLogs,
    activeOrg && activeModal === "activity"
      ? { explicitOrgId: activeOrg._id, limit: 50 }
      : "skip"
  );

  // Mutations
  const pauseVoucherOffer = useMutation(api.voucherOffers.pauseVoucherOffer);
  const resumeVoucherOffer = useMutation(api.voucherOffers.resumeVoucherOffer);
  const duplicateVoucherOffer = useMutation(api.voucherOffers.duplicateVoucherOffer);
  const blockIssuedVoucher = useMutation(api.voucherAdminIssued.blockIssuedVoucher);
  const unblockIssuedVoucher = useMutation(api.voucherAdminIssued.unblockIssuedVoucher);

  const handleTogglePause = async (offerId: string, currentStatus: string, offerName: string) => {
    if (!activeOrg) return;
    try {
      if (currentStatus === "paused") {
        await resumeVoucherOffer({ offerIdOrDocId: offerId, explicitOrgId: activeOrg._id });
        showToast(`Offer ${offerName} resumed`);
      } else {
        await pauseVoucherOffer({ offerIdOrDocId: offerId, explicitOrgId: activeOrg._id });
        showToast(`Offer ${offerName} paused`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update offer status", "error");
    }
  };

  const handleDuplicateOffer = async (offerId: string, offerName: string) => {
    if (!activeOrg) return;
    try {
      await duplicateVoucherOffer({ offerIdOrDocId: offerId, explicitOrgId: activeOrg._id });
      showToast(`Duplicated ${offerName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to duplicate offer", "error");
    }
  };

  const handleToggleBlockVoucher = async (voucherCode: string, isBlocked: boolean) => {
    if (!activeOrg) return;
    try {
      if (isBlocked) {
        await unblockIssuedVoucher({
          voucherCodeOrId: voucherCode,
          explicitOrgId: activeOrg._id,
        });
        showToast(`Voucher ${voucherCode} unblocked`);
      } else {
        await blockIssuedVoucher({
          voucherCodeOrId: voucherCode,
          reason: "Blocked by admin from dashboard",
          explicitOrgId: activeOrg._id,
        });
        showToast(`Voucher ${voucherCode} blocked`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update voucher status", "error");
    }
  };

  const handleExportCsv = () => {
    if (!exportOfferPerformance) {
      showToast("Export data is still loading, please try again", "info");
      return;
    }
    const escapeCell = (val: string) => {
      if (val.includes(",") || val.includes('"') || val.includes("\n")) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };
    const csvLines = [
      exportOfferPerformance.headers.map(escapeCell).join(","),
      ...exportOfferPerformance.rows.map((row) => row.map((c) => escapeCell(String(c))).join(",")),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "voucher-offers-performance.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${exportOfferPerformance.count} offer records`);
  };

  const renderNavTabs = () => (
    <div className="border-b border-[#e7e5e4] flex items-center gap-6 overflow-x-auto scrollbar-none w-full">
      <button
        type="button"
        onClick={() => setActiveNavTab("dashboard")}
        className={`pb-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border-b-2 cursor-pointer flex items-center gap-2 -mb-[1px] ${
          activeNavTab === "dashboard"
            ? "border-[#0c0a09] text-[#0c0a09]"
            : "border-transparent text-[#78716c] hover:text-[#0c0a09]"
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">space_dashboard</span>
        <span>Dashboard</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveNavTab("analytics")}
        className={`pb-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border-b-2 cursor-pointer flex items-center gap-2 -mb-[1px] ${
          activeNavTab === "analytics"
            ? "border-[#0c0a09] text-[#0c0a09]"
            : "border-transparent text-[#78716c] hover:text-[#0c0a09]"
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">insights</span>
        <span>Overall Analytics</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveNavTab("settings")}
        className={`pb-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border-b-2 cursor-pointer flex items-center gap-2 -mb-[1px] ${
          activeNavTab === "settings"
            ? "border-[#0c0a09] text-[#0c0a09]"
            : "border-transparent text-[#78716c] hover:text-[#0c0a09]"
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">settings</span>
        <span>Settings</span>
      </button>
    </div>
  );

  const chartSummary = useMemo(() => {
    const items = trends ?? [];
    const totalSales = items.reduce((s, t) => s + t.purchaseRevenue, 0);
    const totalRedeemed = items.reduce((s, t) => s + t.redemptionValue, 0);
    const totalIssued = items.reduce((s, t) => s + t.voucherValueIssued, 0);
    const remainingFloating = Math.max(0, totalIssued - totalRedeemed);

    if (items.length === 0) {
      return {
        hasData: false,
        totalSales,
        totalRedeemed,
        remainingFloating,
        salesPoints: "",
        remainingPoints: "",
        redeemedPoints: "",
        circles: [] as { cx: number; cy: number; date: string; value: number }[],
        yLabels: [0, 0, 0, 0, 0],
        xLabels: [] as { x: number; label: string }[],
      };
    }

    const maxPaise = Math.max(
      100,
      ...items.map((t) => Math.max(t.purchaseRevenue, t.voucherValueIssued, t.redemptionValue))
    );
    const chartLeft = 70;
    const chartRight = 870;
    const chartTop = 25;
    const chartBottom = 215;
    const chartHeight = chartBottom - chartTop;
    const count = items.length;

    const getX = (idx: number) =>
      count === 1
        ? (chartLeft + chartRight) / 2
        : chartLeft + (idx / (count - 1)) * (chartRight - chartLeft);
    const getY = (val: number) => chartBottom - (val / maxPaise) * chartHeight;

    const salesPts: string[] = [];
    const remainingPts: string[] = [];
    const redeemedPts: string[] = [];
    const circles: { cx: number; cy: number; date: string; value: number }[] = [];

    items.forEach((item, idx) => {
      const x = Math.round(getX(idx) * 10) / 10;
      const ySales = Math.round(getY(item.purchaseRevenue) * 10) / 10;
      const remVal = Math.max(0, item.voucherValueIssued - item.redemptionValue);
      const yRem = Math.round(getY(remVal) * 10) / 10;
      const yRed = Math.round(getY(item.redemptionValue) * 10) / 10;

      salesPts.push(`${x},${ySales}`);
      remainingPts.push(`${x},${yRem}`);
      redeemedPts.push(`${x},${yRed}`);
      circles.push({ cx: x, cy: ySales, date: item.date, value: item.purchaseRevenue });
    });

    const step = Math.max(1, Math.ceil(count / 8));
    const xLabels = items
      .map((item, idx) => ({ idx, x: getX(idx), label: item.date }))
      .filter((entry) => entry.idx % step === 0 || entry.idx === count - 1);

    const yLabels = [1, 0.75, 0.5, 0.25, 0].map((ratio) => Math.round(maxPaise * ratio));

    return {
      hasData: true,
      totalSales,
      totalRedeemed,
      remainingFloating,
      salesPoints: salesPts.join(" "),
      remainingPoints: remainingPts.join(" "),
      redeemedPoints: redeemedPts.join(" "),
      circles,
      yLabels,
      xLabels,
    };
  }, [trends]);

  return (
    <PosShell title="Vouchers & Gift Cards" subtitle="Customer Engagement & Prepaid Revenue Architecture">
      <div className="flex flex-col w-full px-4 sm:px-6 md:px-8 py-5 sm:py-6 gap-6 sm:gap-8 pb-16 font-sans max-w-[1920px] mx-auto">
        {/* Project Standard Toast Notification */}
        <Toast toast={toast} onClose={() => setToast(null)} />

        {/* Top Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center text-xs text-[#5e5e5e] gap-1.5 font-sans font-medium flex-wrap"
        >
          <Link
            href="/marketplace"
            className="hover:text-[#0c0a09] transition-colors cursor-pointer"
          >
            Marketplace
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#928c8a]">chevron_right</span>
          <Link
            href="/marketplace"
            className="hover:text-[#0c0a09] transition-colors cursor-pointer"
          >
            Explore Products
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#928c8a]">chevron_right</span>
          {selectedOfferForAnalytics ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedOfferForAnalytics(null)}
                className="hover:text-[#0c0a09] transition-colors cursor-pointer"
              >
                Vouchers &amp; Gift Cards
              </button>
              <span className="material-symbols-outlined text-[13px] text-[#928c8a]">chevron_right</span>
              <span className="text-[#0c0a09] font-semibold">
                {selectedOfferForAnalytics.offerName} – Analytics
              </span>
            </>
          ) : (
            <span className="text-[#0c0a09] font-semibold">
              Vouchers &amp; Gift Cards
            </span>
          )}
        </nav>

        {selectedOfferForAnalytics ? (
          <VoucherOfferDetailAnalyticsView
            {...({ offerId: selectedOfferForAnalytics.offerId } as Record<string, unknown>)}
            offerName={selectedOfferForAnalytics.offerName}
            startDate={selectedOfferForAnalytics.startDate}
            endDate={selectedOfferForAnalytics.endDate}
            customerPays={formatMoney(selectedOfferForAnalytics.customerPays)}
            voucherValue={formatMoney(selectedOfferForAnalytics.voucherValue)}
            status={selectedOfferForAnalytics.status}
            onBackToDashboard={() => setSelectedOfferForAnalytics(null)}
            onExportReport={handleExportCsv}
            onTogglePause={() =>
              handleTogglePause(
                selectedOfferForAnalytics.offerId,
                selectedOfferForAnalytics.status,
                selectedOfferForAnalytics.offerName
              )
            }
            onEditOffer={() =>
              router.push(`/vouchers-gift-cards/create?edit=${selectedOfferForAnalytics.offerId}`)
            }
            onShowToast={showToast}
            onNavigateTab={(tab) => {
              setSelectedOfferForAnalytics(null);
              setActiveNavTab(tab);
            }}
          />
        ) : (
          <>
            {activeNavTab === "dashboard" && (
              <>
                {/* Page Top Header */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                      Vouchers &amp; Gift Cards Module
                    </span>
                    <h1 className="font-garamond text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0c0a09] tracking-tight">
                      Vouchers &amp; Gift Cards
                    </h1>
                    <p className="text-xs sm:text-sm text-[#5e5e5e] leading-relaxed">
                      Manage your gift voucher offers, customer purchases, and voucher usage in one place.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0c0a09] font-medium text-xs sm:text-sm shadow-xs border border-[#e7e5e4] hover:bg-[#faf8f5] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">download</span>
                      <span>Export</span>
                    </button>
                    <Link
                      href="/vouchers-gift-cards/create"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white font-medium text-xs sm:text-sm shadow-xs transition-colors cursor-pointer border border-[#0c0a09]"
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      <span>Create Voucher Offer</span>
                    </Link>
                  </div>
                </div>

                {renderNavTabs()}

                {/* SECTION 1: SUMMARY METRIC CARDS (6 Cards) */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4.5">
                  {/* Card 1: Active Vouchers */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Active Vouchers</span>
                      <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">local_offer</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">
                        {analytics?.activeOffers ?? 0}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Currently running campaigns</span>
                    </div>
                  </div>

                  {/* Card 2: Total Vouchers Sold */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Total Vouchers Sold</span>
                      <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">confirmation_number</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">
                        {analytics?.totalVouchersPurchased ?? 0}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Across all live offers</span>
                    </div>
                  </div>

                  {/* Card 3: Total Money Collected */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Total Money Collected</span>
                      <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">payments</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">
                        {formatMoney(analytics?.totalPurchaseRevenue ?? 0)}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Actual customer receipts</span>
                    </div>
                  </div>

                  {/* Card 4: Total Voucher Value Issued */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Total Value Issued</span>
                      <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">card_giftcard</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">
                        {formatMoney(analytics?.totalVoucherValueIssued ?? 0)}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Total customer spending value</span>
                    </div>
                  </div>

                  {/* Card 5: Total Voucher Value Used */}
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Total Value Redeemed</span>
                      <div className="w-8 h-8 rounded-lg bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">redeem</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">
                        {formatMoney(analytics?.totalRedeemedValue ?? 0)}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Redeemed on dining tables</span>
                    </div>
                  </div>

                  {/* Card 6: Remaining Voucher Balance */}
                  <div className="bg-[#faf8f5] rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#0c0a09] font-bold">Remaining Balance</span>
                      <div className="w-8 h-8 rounded-lg bg-[#0c0a09] text-white flex items-center justify-center shadow-xs">
                        <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">
                        {formatMoney(analytics?.outstandingActiveBalance ?? 0)}
                      </span>
                      <span className="text-xs text-[#5e5e5e] mt-0.5">Active unused wallet float</span>
                    </div>
                  </div>
                </section>

                {/* SECTION 2: VOUCHER SALES & USAGE CHART */}
                <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-2">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                        Voucher Sales &amp; Usage Overview
                      </h2>
                      <span className="text-xs text-[#5e5e5e]">
                        Daily tracking of voucher sales, redemptions, and remaining balance in {activeOrg?.defaultCurrency || "INR"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {chartRange === "custom" && (
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="date"
                            aria-label="Custom start date"
                            value={customFromStr}
                            onChange={(e) => setCustomFromStr(e.target.value)}
                            className="px-2 py-1 rounded-lg border border-[#e7e5e4] bg-[#fdf8f7] text-[#0c0a09] text-xs"
                          />
                          <span className="text-[#5e5e5e]">to</span>
                          <input
                            type="date"
                            aria-label="Custom end date"
                            value={customToStr}
                            onChange={(e) => setCustomToStr(e.target.value)}
                            className="px-2 py-1 rounded-lg border border-[#e7e5e4] bg-[#fdf8f7] text-[#0c0a09] text-xs"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1 bg-[#fdf8f7] p-1 rounded-xl border border-[#e7e5e4]">
                        {(["7d", "30d", "month", "custom"] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setChartRange(r)}
                            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${chartRange === r
                              ? "bg-[#0c0a09] text-white shadow-xs"
                              : "text-[#5e5e5e] hover:text-[#0c0a09]"
                              }`}
                          >
                            {r === "7d" ? "Last 7 Days" : r === "30d" ? "Last 30 Days" : r === "month" ? "This Month" : "Custom"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Chart Legend */}
                  <div className="flex flex-wrap items-center gap-4 text-xs pt-1 pb-2 border-b border-[#e7e5e4]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#0c0a09]" />
                      <span className="text-[#0c0a09] font-medium">
                        Sales Amount ({formatMoney(chartSummary.totalSales)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#8C827A]" />
                      <span className="text-[#5e5e5e]">
                        Redeemed Value ({formatMoney(chartSummary.totalRedeemed)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#a8a29e] border border-dashed border-[#5e5e5e]" />
                      <span className="text-[#5e5e5e]">
                        Remaining Floating Value ({formatMoney(chartSummary.remainingFloating)})
                      </span>
                    </div>
                  </div>

                  {/* Multi-Line SVG Chart */}
                  {!chartSummary.hasData ? (
                    <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-[#5e5e5e] bg-[#fdf8f7]/60 rounded-xl border border-dashed border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[28px] text-[#928c8a] mb-1">show_chart</span>
                      <span>No voucher sales or redemption data recorded for this period yet.</span>
                    </div>
                  ) : (
                    <div className="w-full overflow-x-auto pt-2">
                      <div className="min-w-[640px] w-full">
                        <svg aria-label="Voucher Sales Trend" className="w-full h-56 overflow-visible" role="img" viewBox="0 0 900 240">
                          {/* Horizontal Grid */}
                          <g stroke="#e7e5e4" strokeDasharray="3 3" strokeWidth="1">
                            <line x1="60" x2="880" y1="25" y2="25" />
                            <line x1="60" x2="880" y1="75" y2="75" />
                            <line x1="60" x2="880" y1="125" y2="125" />
                            <line x1="60" x2="880" y1="175" y2="175" />
                            <line x1="60" x2="880" y1="215" y2="215" />
                          </g>

                          {/* Y-Axis Labels */}
                          <g className="text-[11px] fill-[#5e5e5e]" textAnchor="end">
                            <text x="55" y="29">{formatMoney(chartSummary.yLabels[0])}</text>
                            <text x="55" y="79">{formatMoney(chartSummary.yLabels[1])}</text>
                            <text x="55" y="129">{formatMoney(chartSummary.yLabels[2])}</text>
                            <text x="55" y="179">{formatMoney(chartSummary.yLabels[3])}</text>
                            <text x="55" y="219">{formatMoney(chartSummary.yLabels[4])}</text>
                          </g>

                          {/* Line 1: Sales Amount */}
                          <polyline
                            fill="none"
                            points={chartSummary.salesPoints}
                            stroke="#0c0a09"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2.5"
                          />

                          {/* Line 3: Remaining Value */}
                          <polyline
                            fill="none"
                            points={chartSummary.remainingPoints}
                            stroke="#8C827A"
                            strokeDasharray="5 4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          />

                          {/* Line 2: Redeemed Value */}
                          <polyline
                            fill="none"
                            points={chartSummary.redeemedPoints}
                            stroke="#a8a29e"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          />

                          {/* Data Points */}
                          <g fill="#0c0a09">
                            {chartSummary.circles.map((pt, i) => (
                              <circle
                                key={pt.date}
                                cx={pt.cx}
                                cy={pt.cy}
                                r={i === chartSummary.circles.length - 1 ? 4.5 : 3.5}
                              >
                                <title>{`${pt.date}: ${formatMoney(pt.value)}`}</title>
                              </circle>
                            ))}
                          </g>

                          {/* X-Axis */}
                          <g className="text-[11px] fill-[#5e5e5e]" textAnchor="middle">
                            {chartSummary.xLabels.map((lbl) => (
                              <text key={lbl.label} x={lbl.x} y="234">
                                {lbl.label}
                              </text>
                            ))}
                          </g>
                        </svg>
                      </div>
                    </div>
                  )}
                </section>

                {/* SECTION 3: YOUR VOUCHER OFFERS */}
                <section className="bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">Your Voucher Offers</h2>
                      <span className="text-xs text-[#5e5e5e]">
                        Track performance, balances, and lifecycle status across all voucher campaigns
                      </span>
                    </div>

                    {/* Status Tabs */}
                    <div className="flex flex-wrap items-center gap-1 bg-[#fdf8f7] p-1 rounded-xl border border-[#e7e5e4] shrink-0">
                      {(["all", "active", "scheduled", "draft", "paused", "expired"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setOfferStatusFilter(st);
                            setOffersPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${offerStatusFilter === st
                            ? "bg-[#0c0a09] text-white shadow-xs"
                            : "text-[#5e5e5e] hover:text-[#0c0a09]"
                            }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[980px] text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#fdf8f7] text-[#5e5e5e] text-[10px] uppercase tracking-wider border-y border-[#e7e5e4]">
                          <th className="py-3 px-3 rounded-l-lg">Voucher Name</th>
                          <th className="py-3 px-2.5">Customer Pays</th>
                          <th className="py-3 px-2.5">Voucher Value</th>
                          <th className="py-3 px-2.5">Total Sold</th>
                          <th className="py-3 px-2.5">Money Collected</th>
                          <th className="py-3 px-2.5">Amount Used</th>
                          <th className="py-3 px-2.5">Remaining Value</th>
                          <th className="py-3 px-2.5">End Date</th>
                          <th className="py-3 px-2.5">Status</th>
                          <th className="py-3 px-3 rounded-r-lg text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e7e5e4] text-[#0c0a09]">
                        {offers.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="py-8 text-center text-xs text-[#5e5e5e]">
                              No voucher offers found for this filter.
                            </td>
                          </tr>
                        ) : (
                          offers.map((offer) => {
                            const comp = comparisonByOfferId.get(offer.offerId);
                            const displayName = offer.customerDisplayName || offer.internalName;
                            const effectiveStatus = offer.effectiveStatus || offer.status;
                            const startDateFormatted = offer.validityConfig?.offerStartDate
                              ? formatDate(offer.validityConfig.offerStartDate)
                              : "—";
                            const endDateFormatted = formatDate(offer.validityConfig?.offerEndDate);
                            const openAnalytics = () =>
                              setSelectedOfferForAnalytics({
                                offerId: offer.offerId,
                                offerName: displayName,
                                startDate: startDateFormatted,
                                endDate: endDateFormatted,
                                customerPays: offer.purchasePrice,
                                voucherValue: offer.totalVoucherValue,
                                status: effectiveStatus,
                              });

                            return (
                              <tr key={offer._id} className="hover:bg-[#faf8f5] transition-colors">
                                <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">
                                  <button
                                    type="button"
                                    onClick={openAnalytics}
                                    className="hover:underline text-left cursor-pointer font-semibold text-[#0c0a09]"
                                  >
                                    {displayName}
                                  </button>
                                </td>
                                <td className="py-3.5 px-2.5 font-mono">{formatMoney(offer.purchasePrice)}</td>
                                <td className="py-3.5 px-2.5 font-mono">{formatMoney(offer.totalVoucherValue)}</td>
                                <td className="py-3.5 px-2.5">{comp?.totalSold ?? 0}</td>
                                <td className="py-3.5 px-2.5 font-mono font-medium">{formatMoney(comp?.purchaseRevenue ?? 0)}</td>
                                <td className="py-3.5 px-2.5 font-mono">{formatMoney(comp?.redeemedValue ?? 0)}</td>
                                <td className="py-3.5 px-2.5 font-mono font-bold">{formatMoney(comp?.remainingBalance ?? 0)}</td>
                                <td className="py-3.5 px-2.5 text-[#5e5e5e] text-xs">{endDateFormatted}</td>
                                <td className="py-3.5 px-2.5">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${effectiveStatus === "active"
                                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                      : "bg-[#fdf8f7] text-[#5e5e5e] border border-[#e7e5e4]"
                                      }`}
                                  >
                                    {effectiveStatus}
                                  </span>
                                </td>
                                <td className="py-3.5 px-3 text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={openAnalytics}
                                      className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                      title="View Analytics"
                                    >
                                      <span className="material-symbols-outlined text-[17px]">analytics</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={openAnalytics}
                                      className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                      title="View Details"
                                    >
                                      <span className="material-symbols-outlined text-[17px]">visibility</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => router.push(`/vouchers-gift-cards/create?edit=${offer.offerId}`)}
                                      className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                      title="Edit"
                                    >
                                      <span className="material-symbols-outlined text-[17px]">edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePause(offer.offerId, effectiveStatus, displayName)}
                                      className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                      title={effectiveStatus === "paused" ? "Resume" : "Pause"}
                                    >
                                      <span className="material-symbols-outlined text-[17px]">
                                        {effectiveStatus === "paused" ? "play_circle" : "pause_circle"}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicateOffer(offer.offerId, displayName)}
                                      className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                      title="Duplicate"
                                    >
                                      <span className="material-symbols-outlined text-[17px]">content_copy</span>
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

                  {offersResult && offersResult.totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 border-t border-[#e7e5e4] text-xs text-[#5e5e5e]">
                      <span>
                        Page {offersResult.page} of {offersResult.totalPages} ({offersResult.total} offers)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={offersPage <= 1}
                          onClick={() => setOffersPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] bg-white text-[#0c0a09] disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={offersPage >= offersResult.totalPages}
                          onClick={() => setOffersPage((p) => p + 1)}
                          className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] bg-white text-[#0c0a09] disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* SECTION 4 & 5: RECENT ACTIVITY & BRANCH BREAKDOWN */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                  {/* Left: Recent Activity */}
                  <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-3.5">
                    <div className="flex items-center justify-between pb-1 border-b border-[#e7e5e4]">
                      <div className="flex flex-col">
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">Recent Voucher Activity</h2>
                        <span className="text-xs text-[#5e5e5e]">Live feed of purchases, gifting, and redemptions</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveModal("activity")}
                        className="text-xs font-semibold text-[#0c0a09] hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>

                    <div className="space-y-2">
                      {!recentActivityLogs || recentActivityLogs.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#5e5e5e]">
                          No voucher activity recorded yet.
                        </div>
                      ) : (
                        recentActivityLogs.map((log: any) => {
                          const { label, icon } = formatActivityAction(log.action);
                          const actor =
                            log.resolvedActorName ||
                            (!log.actorName?.startsWith("user_") ? log.actorName : null) ||
                            "Store Staff";
                          const txType = log.resolvedTransactionType || label;
                          const offerName = log.resolvedOfferName || log.metadata?.offerName || log.entityId;
                          const txStatus = log.resolvedStatus || "Completed";
                          const refId = log.resolvedReferenceId || log.entityId;
                          const channelOrBranch = log.resolvedChannelOrBranch;
                          const metaAmount =
                            typeof log.resolvedAmount === "number"
                              ? log.resolvedAmount
                              : typeof log.metadata?.purchaseAmount === "number"
                                ? log.metadata.purchaseAmount
                                : typeof log.metadata?.redeemedAmount === "number"
                                  ? log.metadata.redeemedAmount
                                  : typeof log.metadata?.amount === "number"
                                    ? log.metadata.amount
                                    : null;
                          const statusBadgeClass =
                            txStatus === "Reversed"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : txStatus === "Failed"
                                ? "bg-rose-50 text-rose-800 border-rose-200"
                                : txStatus === "Pending"
                                  ? "bg-stone-100 text-stone-700 border-stone-200"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200";
                          return (
                            <div
                              key={log._id}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf8f5] transition-colors border border-[#e7e5e4]/60"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-white text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                                  <span className="material-symbols-outlined text-[16px]">{icon}</span>
                                </div>
                                <div className="flex flex-col min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-semibold text-[#0c0a09] truncate">{offerName}</span>
                                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-white border border-[#e7e5e4] text-[#5e5e5e] font-medium">
                                      {txType}
                                    </span>
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] border font-semibold ${statusBadgeClass}`}>
                                      {txStatus}
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-[#5e5e5e] truncate">
                                    {actor} • Ref: <span className="font-mono">{refId}</span>
                                    {channelOrBranch ? ` • ${channelOrBranch}` : ""} • {formatDateTime(log.timestamp)}
                                  </span>
                                </div>
                              </div>
                              {metaAmount !== null && (
                                <span className="font-mono text-xs font-bold text-[#0c0a09] shrink-0">
                                  {formatMoney(metaAmount)}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right: Branch Usage */}
                  <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-3.5">
                    <div className="flex flex-col pb-1 border-b border-[#e7e5e4]">
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">Voucher Usage by Branch</h2>
                      <span className="text-xs text-[#5e5e5e]">Redemption breakdown across dining locations</span>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#fdf8f7] text-[#5e5e5e] text-[10px] uppercase tracking-wider border-y border-[#e7e5e4]">
                            <th className="py-2.5 px-2.5 rounded-l-lg">Branch</th>
                            <th className="py-2.5 px-2">Redeemed</th>
                            <th className="py-2.5 px-2">Amount</th>
                            <th className="py-2.5 px-2.5 rounded-r-lg text-right">Diners</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e7e5e4]">
                          {!branchAnalytics || branchAnalytics.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-8 text-center text-xs text-[#5e5e5e]">
                                No branch redemptions recorded yet.
                              </td>
                            </tr>
                          ) : (
                            branchAnalytics.map((br) => (
                              <tr key={br.branch} className="hover:bg-[#faf8f5] transition-colors">
                                <td className="py-3 px-2.5 font-medium text-[#0c0a09]">{br.branch}</td>
                                <td className="py-3 px-2">{br.redemptionCount}</td>
                                <td className="py-3 px-2 font-mono font-semibold">{formatMoney(br.totalRedeemedAmount)}</td>
                                <td className="py-3 px-2.5 text-right text-[#5e5e5e]">{br.uniqueCustomersCount}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>

            {/* SECTION 6: QUICK MANAGEMENT ACTIONS */}
            <section className="space-y-3">
              <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-bold">
                Quick Management
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <Link
                  href="/vouchers-gift-cards/create"
                  className="p-3.5 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#0c0a09]"
                >
                  <span className="material-symbols-outlined text-[20px] text-white">add_circle</span>
                  <span className="text-xs font-semibold leading-tight">Create New Voucher</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveModal("issued")}
                  className="p-3.5 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#e7e5e4]"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">confirmation_number</span>
                  <span className="text-xs font-medium leading-tight">View All Issued</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal("redemptions")}
                  className="p-3.5 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#e7e5e4]"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">receipt_long</span>
                  <span className="text-xs font-medium leading-tight">View Redemptions</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNavTab("analytics")}
                  className="p-3.5 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#e7e5e4]"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">insights</span>
                  <span className="text-xs font-medium leading-tight">Overall Analytics</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNavTab("settings")}
                  className="p-3.5 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#e7e5e4]"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">tune</span>
                  <span className="text-xs font-medium leading-tight">Voucher Settings</span>
                </button>
              </div>
            </section>
          </>
        )}

        {activeNavTab === "analytics" && (
          <VouchersAnalyticsView
            onShowToast={showToast}
            onNavigateTab={setActiveNavTab}
            onSelectOffer={(offerName, offerId) => {
              const found =
                offers.find(
                  (o) =>
                    (offerId && o.offerId === offerId) ||
                    o.customerDisplayName === offerName ||
                    o.internalName === offerName
                ) || offers[0];
              if (found) {
                setSelectedOfferForAnalytics({
                  offerId: found.offerId,
                  offerName: found.customerDisplayName || found.internalName,
                  startDate: found.validityConfig?.offerStartDate
                    ? formatDate(found.validityConfig.offerStartDate)
                    : "—",
                  endDate: formatDate(found.validityConfig?.offerEndDate),
                  customerPays: found.purchasePrice,
                  voucherValue: found.totalVoucherValue,
                  status: found.effectiveStatus || found.status,
                });
              }
            }}
            tabs={renderNavTabs()}
          />
        )}

        {activeNavTab === "settings" && (
          <VouchersSettingsView
            onShowToast={showToast}
            tabs={renderNavTabs()}
          />
        )}
      </>
    )}

        {/* Quick Management & Activity Modals */}
        {activeModal && (
          <div
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#e7e5e4] bg-[#fdf8f7]">
                <div>
                  <h3 className="font-garamond text-xl font-bold text-[#0c0a09]">
                    {activeModal === "issued"
                      ? "All Issued Vouchers"
                      : activeModal === "redemptions"
                        ? "Voucher Redemptions"
                        : "Full Voucher Activity Log"}
                  </h3>
                  <p className="text-xs text-[#5e5e5e]">
                    {activeModal === "issued"
                      ? "Search, filter, and manage active or blocked customer vouchers"
                      : activeModal === "redemptions"
                        ? "Track table and online voucher redemptions across branches"
                        : "Recent audit trail of voucher offer and wallet events"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="p-1.5 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-[#e7e5e4]/50 cursor-pointer"
                  aria-label="Close modal"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {activeModal === "issued" && (
                  <>
                    {/* Synchronized Configured Voucher Offers Summary Strip */}
                    {allOffersForIssuedModal && allOffersForIssuedModal.offers.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#5e5e5e]">
                          <span className="font-semibold text-[#0c0a09]">
                            Configured Voucher Offers ({allOffersForIssuedModal.offers.length})
                          </span>
                          {issuedOfferFilter !== "all" && (
                            <button
                              type="button"
                              onClick={() => {
                                setIssuedOfferFilter("all");
                                setIssuedPage(1);
                              }}
                              className="text-[11px] font-medium text-[#0c0a09] underline cursor-pointer"
                            >
                              Show all offers
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {allOffersForIssuedModal.offers.map((o: any) => {
                            const isSelected = issuedOfferFilter === o.offerId;
                            const oStatus = o.effectiveStatus || o.status || "active";
                            return (
                              <button
                                key={o._id}
                                type="button"
                                onClick={() => {
                                  setIssuedOfferFilter(isSelected ? "all" : o.offerId);
                                  setIssuedPage(1);
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#0c0a09] text-white border-[#0c0a09]"
                                    : "bg-[#fdf8f7] text-[#0c0a09] border-[#e7e5e4] hover:bg-[#f5efed]"
                                }`}
                              >
                                <span className="font-semibold truncate max-w-[160px]">
                                  {o.customerDisplayName || o.internalName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : oStatus === "active"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : oStatus === "paused"
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-stone-200 text-stone-700"
                                  }`}
                                >
                                  {oStatus}
                                </span>
                                <span className="opacity-75 font-mono text-[10px]">
                                  {o.stats?.totalIssued ?? 0} issued
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1 bg-[#fdf8f7] p-1 rounded-xl border border-[#e7e5e4]">
                        {(["all", "active", "unused", "partially_redeemed", "fully_redeemed", "expired", "blocked"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setIssuedStatusFilter(st);
                              setIssuedPage(1);
                            }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                              issuedStatusFilter === st
                                ? "bg-[#0c0a09] text-white"
                                : "text-[#5e5e5e] hover:text-[#0c0a09]"
                            }`}
                          >
                            {st.replace(/_/g, " ")}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Filter by voucher offer"
                          value={issuedOfferFilter}
                          onChange={(e) => {
                            setIssuedOfferFilter(e.target.value);
                            setIssuedPage(1);
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-[#e7e5e4] text-xs text-[#0c0a09] bg-white"
                        >
                          <option value="all">All Offers</option>
                          {(allOffersForIssuedModal?.offers || []).map((o: any) => (
                            <option key={o._id} value={o.offerId}>
                              {o.customerDisplayName || o.internalName} ({o.effectiveStatus || o.status})
                            </option>
                          ))}
                        </select>
                        <input
                          type="search"
                          value={issuedSearch}
                          onChange={(e) => {
                            setIssuedSearch(e.target.value);
                            setIssuedPage(1);
                          }}
                          placeholder="Search code, buyer, phone..."
                          className="px-3 py-1.5 rounded-xl border border-[#e7e5e4] text-xs text-[#0c0a09] bg-white w-full sm:w-52"
                        />
                      </div>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#fdf8f7] text-[#5e5e5e] text-[10px] uppercase tracking-wider border-y border-[#e7e5e4]">
                            <th className="py-2.5 px-2.5">Code</th>
                            <th className="py-2.5 px-2.5">Offer &amp; Status</th>
                            <th className="py-2.5 px-2.5">Issued Qty</th>
                            <th className="py-2.5 px-2.5">Customer</th>
                            <th className="py-2.5 px-2.5">Original / Remaining</th>
                            <th className="py-2.5 px-2.5">Expires</th>
                            <th className="py-2.5 px-2.5">Redemption</th>
                            <th className="py-2.5 px-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e7e5e4]">
                          {!issuedVouchersResult || issuedVouchersResult.items.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-8 text-center text-[#5e5e5e]">
                                {issuedOfferFilter !== "all" || issuedStatusFilter !== "all" || issuedSearch.trim()
                                  ? "No issued vouchers match the selected filters."
                                  : "No issued vouchers have been purchased or issued yet."}
                              </td>
                            </tr>
                          ) : (
                            issuedVouchersResult.items.map((v: any) => {
                              const effStatus = v.effectiveStatus || v.status;
                              const offerStatus = v.offerStatus || "active";
                              return (
                                <tr key={v._id} className="hover:bg-[#faf8f5]">
                                  <td className="py-2.5 px-2.5 font-mono font-semibold text-[#0c0a09]">
                                    {v.voucherCode}
                                  </td>
                                  <td className="py-2.5 px-2.5">
                                    <div className="flex flex-col gap-0.5">
                                      <span className="font-medium text-[#0c0a09]">{v.offerName}</span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-mono text-[#5e5e5e]">
                                          {v.offerId}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                            offerStatus === "active"
                                              ? "bg-emerald-100 text-emerald-800"
                                              : offerStatus === "paused"
                                                ? "bg-amber-100 text-amber-800"
                                                : "bg-stone-200 text-stone-700"
                                          }`}
                                        >
                                          {offerStatus}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#5e5e5e]">
                                    {v.offerTotalIssued ?? 1}
                                    {v.offerTotalIssueLimit ? ` / ${v.offerTotalIssueLimit}` : ""}
                                  </td>
                                  <td className="py-2.5 px-2.5">
                                    <div className="flex flex-col">
                                      <span className="font-medium text-[#0c0a09]">
                                        {v.currentOwnerName || v.buyerName || "Guest"}
                                      </span>
                                      <span className="text-[11px] text-[#5e5e5e]">
                                        {v.currentOwnerPhone || v.buyerPhone || "—"}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2.5 font-mono">
                                    <div className="flex flex-col">
                                      <span className="text-[11px] text-[#5e5e5e]">
                                        {formatMoney(v.originalValue)}
                                      </span>
                                      <span className="font-semibold text-[#0c0a09]">
                                        {formatMoney(v.remainingBalance)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[11px] text-[#5e5e5e]">
                                    {v.expiresAt
                                      ? new Date(v.expiresAt).toLocaleDateString("en-IN", {
                                          day: "numeric",
                                          month: "short",
                                          year: "numeric",
                                        })
                                      : "Never"}
                                  </td>
                                  <td className="py-2.5 px-2.5">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-[#fdf8f7] border border-[#e7e5e4] text-[#5e5e5e]">
                                      {effStatus.replace(/_/g, " ")}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleBlockVoucher(v.voucherCode, v.isBlocked)}
                                      className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] text-[11px] font-medium hover:bg-[#faf8f5] cursor-pointer"
                                    >
                                      {v.isBlocked ? "Unblock" : "Block"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {issuedVouchersResult && issuedVouchersResult.totalPages > 1 && (
                      <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
                        <span>
                          Page {issuedVouchersResult.page} of {issuedVouchersResult.totalPages}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={issuedPage <= 1}
                            onClick={() => setIssuedPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] disabled:opacity-40 cursor-pointer"
                          >
                            Previous
                          </button>
                          <button
                            type="button"
                            disabled={issuedPage >= issuedVouchersResult.totalPages}
                            onClick={() => setIssuedPage((p) => p + 1)}
                            className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] disabled:opacity-40 cursor-pointer"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeModal === "redemptions" && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1 bg-[#fdf8f7] p-1 rounded-xl border border-[#e7e5e4]">
                        {(["all", "completed", "pending", "failed", "reversed"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setRedemptionsStatusFilter(st);
                              setRedemptionsPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                              redemptionsStatusFilter === st
                                ? "bg-[#0c0a09] text-white"
                                : "text-[#5e5e5e] hover:text-[#0c0a09]"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <select
                        aria-label="Filter by channel"
                        value={redemptionsChannelFilter}
                        onChange={(e) => {
                          setRedemptionsChannelFilter(e.target.value);
                          setRedemptionsPage(1);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[#e7e5e4] text-xs bg-white text-[#0c0a09]"
                      >
                        <option value="all">All Channels</option>
                        <option value="POS">POS</option>
                        <option value="QR">QR</option>
                      </select>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#fdf8f7] text-[#5e5e5e] text-[10px] uppercase tracking-wider border-y border-[#e7e5e4]">
                            <th className="py-2.5 px-2.5">Code</th>
                            <th className="py-2.5 px-2.5">Customer</th>
                            <th className="py-2.5 px-2.5">Branch</th>
                            <th className="py-2.5 px-2.5">Channel</th>
                            <th className="py-2.5 px-2.5">Redeemed</th>
                            <th className="py-2.5 px-2.5">Status</th>
                            <th className="py-2.5 px-2.5 text-right">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e7e5e4]">
                          {!redemptionsResult || redemptionsResult.items.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-[#5e5e5e]">
                                No redemptions found.
                              </td>
                            </tr>
                          ) : (
                            redemptionsResult.items.map((r) => (
                              <tr key={r._id} className="hover:bg-[#faf8f5]">
                                <td className="py-2.5 px-2.5 font-mono font-semibold text-[#0c0a09]">{r.voucherCode}</td>
                                <td className="py-2.5 px-2.5">
                                  <div className="flex flex-col">
                                    <span className="font-medium text-[#0c0a09]">{r.redeemedByName}</span>
                                    <span className="text-[11px] text-[#5e5e5e]">{r.redeemedByPhone}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2.5">{r.branch || "Default"}</td>
                                <td className="py-2.5 px-2.5 uppercase">{r.channel || "POS"}</td>
                                <td className="py-2.5 px-2.5 font-mono font-semibold">{formatMoney(r.redeemedAmount)}</td>
                                <td className="py-2.5 px-2.5">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-[#fdf8f7] border border-[#e7e5e4] text-[#5e5e5e]">
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2.5 text-right text-[#5e5e5e]">{formatDateTime(r.redeemedAt)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {redemptionsResult && redemptionsResult.totalPages > 1 && (
                      <div className="flex items-center justify-between text-xs text-[#5e5e5e]">
                        <span>
                          Page {redemptionsResult.page} of {redemptionsResult.totalPages}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={redemptionsPage <= 1}
                            onClick={() => setRedemptionsPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] disabled:opacity-40 cursor-pointer"
                          >
                            Previous
                          </button>
                          <button
                            type="button"
                            disabled={redemptionsPage >= redemptionsResult.totalPages}
                            onClick={() => setRedemptionsPage((p) => p + 1)}
                            className="px-2.5 py-1 rounded-lg border border-[#e7e5e4] disabled:opacity-40 cursor-pointer"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeModal === "activity" && (
                  <div className="space-y-2">
                    {!allActivityLogs || allActivityLogs.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#5e5e5e]">
                        No activity logs found.
                      </div>
                    ) : (
                      allActivityLogs.map((log: any) => {
                        const { label, icon } = formatActivityAction(log.action);
                        const actor = log.resolvedActorName || "Store Staff";
                        const txType = log.resolvedTransactionType || label;
                        const offerName = log.resolvedOfferName || log.metadata?.offerName || log.entityId;
                        const txStatus = log.resolvedStatus || "Completed";
                        const refId = log.resolvedReferenceId || log.entityId;
                        const channelOrBranch = log.resolvedChannelOrBranch;
                        const metaAmount = typeof log.resolvedAmount === "number" ? log.resolvedAmount : null;
                        return (
                          <div
                            key={log._id}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#fdf8f7] border border-[#e7e5e4]/60"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-white text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-[16px]">{icon}</span>
                              </div>
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold text-[#0c0a09]">{offerName}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-white border border-[#e7e5e4] text-[#5e5e5e] font-medium">
                                    {txType}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                                    {txStatus}
                                  </span>
                                </div>
                                <span className="text-[11px] text-[#5e5e5e] truncate">
                                  {actor} • Ref: <span className="font-mono">{refId}</span>
                                  {channelOrBranch ? ` • ${channelOrBranch}` : ""} • {formatDateTime(log.timestamp)}
                                </span>
                              </div>
                            </div>
                            {metaAmount !== null && (
                              <span className="font-mono text-xs font-bold text-[#0c0a09] shrink-0">
                                {formatMoney(metaAmount)}
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
  </div>
</PosShell>
);
}
