"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";
import { VouchersAnalyticsView } from "./VouchersAnalyticsView";
import { VoucherOfferDetailAnalyticsView } from "./VoucherOfferDetailAnalyticsView";
import { VouchersSettingsView } from "./VouchersSettingsView";

interface VoucherOffer {
  id: string;
  name: string;
  customerPays: number;
  voucherValue: number;
  totalSold: number;
  moneyCollected: number;
  amountUsed: number;
  remainingValue: number;
  endDate: string;
  status: "active" | "scheduled" | "draft" | "paused" | "expired";
}

const INITIAL_OFFERS: VoucherOffer[] = [
  {
    id: "vch-1",
    name: "Royal Gift Voucher",
    customerPays: 4500,
    voucherValue: 5000,
    totalSold: 120,
    moneyCollected: 540000,
    amountUsed: 200000,
    remainingValue: 400000,
    endDate: "31 Dec 2026",
    status: "active",
  },
  {
    id: "vch-2",
    name: "Family Dining Voucher",
    customerPays: 2000,
    voucherValue: 2200,
    totalSold: 85,
    moneyCollected: 170000,
    amountUsed: 110000,
    remainingValue: 77000,
    endDate: "15 Jan 2027",
    status: "active",
  },
  {
    id: "vch-3",
    name: "Weekend Special Gift",
    customerPays: 1000,
    voucherValue: 1100,
    totalSold: 64,
    moneyCollected: 64000,
    amountUsed: 45000,
    remainingValue: 25400,
    endDate: "30 Nov 2026",
    status: "active",
  },
  {
    id: "vch-4",
    name: "Birthday Gift Voucher",
    customerPays: 900,
    voucherValue: 1000,
    totalSold: 43,
    moneyCollected: 38700,
    amountUsed: 28000,
    remainingValue: 15000,
    endDate: "28 Feb 2027",
    status: "active",
  },
];

interface ActivityItem {
  id: string;
  customerName: string;
  badgeText: string;
  badgeType: "purchased" | "gifted" | "redeemed" | "sold" | "balance";
  voucherName: string;
  timeText: string;
  amountText: string;
  iconName: string;
}

const RECENT_ACTIVITIES: ActivityItem[] = [
  {
    id: "act-1",
    customerName: "Rahul Sharma",
    badgeText: "Purchased",
    badgeType: "purchased",
    voucherName: "Royal Gift Voucher",
    timeText: "Today, 2:15 PM",
    amountText: "₹4,500",
    iconName: "shopping_bag",
  },
  {
    id: "act-2",
    customerName: "Amit Patel",
    badgeText: "Gifted",
    badgeType: "gifted",
    voucherName: "Royal Gift Voucher",
    timeText: "Today, 1:40 PM",
    amountText: "₹5,000",
    iconName: "card_giftcard",
  },
  {
    id: "act-3",
    customerName: "Priya Nair",
    badgeText: "Redeemed (GTS-1024)",
    badgeType: "redeemed",
    voucherName: "Royal Gift Voucher",
    timeText: "Today, 12:30 PM",
    amountText: "₹1,500",
    iconName: "redeem",
  },
  {
    id: "act-4",
    customerName: "Neha Verma",
    badgeText: "Sold",
    badgeType: "sold",
    voucherName: "Family Dining Voucher",
    timeText: "Yesterday, 8:45 PM",
    amountText: "₹2,000",
    iconName: "sell",
  },
  {
    id: "act-5",
    customerName: "Vikram Singh",
    badgeText: "Balance Updated",
    badgeType: "balance",
    voucherName: "Weekend Special Gift",
    timeText: "Yesterday, 7:10 PM",
    amountText: "₹850",
    iconName: "sync_alt",
  },
];

const BRANCH_BREAKDOWNS = [
  {
    branchName: "GTS Main Branch",
    redeemed: 142,
    amountUsed: "₹2,15,000",
    customers: 118,
  },
  {
    branchName: "GTS Satellite Branch",
    redeemed: 86,
    amountUsed: "₹1,28,000",
    customers: 74,
  },
  {
    branchName: "GTS Central Branch",
    redeemed: 54,
    amountUsed: "₹82,000",
    customers: 49,
  },
];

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

  const [selectedOfferForAnalytics, setSelectedOfferForAnalytics] = useState<VoucherOffer | null>(null);
  const [chartRange, setChartRange] = useState<"7d" | "30d" | "month" | "custom">("30d");
  const [offerStatusFilter, setOfferStatusFilter] = useState<"all" | "active" | "scheduled" | "draft" | "paused" | "expired">("all");
  const [offers, setOffers] = useState<VoucherOffer[]>(INITIAL_OFFERS);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "success",
    subtext?: string
  ) => {
    setToast({ type, message: msg, subtext });
  };

  const filteredOffers = offers.filter((o) => {
    if (offerStatusFilter !== "all" && o.status !== offerStatusFilter) return false;
    return true;
  });

  const handleTogglePause = (id: string) => {
    setOffers((prev) =>
      prev.map((o) => {
        if (o.id === id) {
          const newStatus = o.status === "paused" ? "active" : "paused";
          showToast(`Offer ${o.name} is now ${newStatus}`);
          return { ...o, status: newStatus };
        }
        return o;
      })
    );
  };

  const handleDuplicateOffer = (offer: VoucherOffer) => {
    const copy: VoucherOffer = {
      ...offer,
      id: `vch-${Date.now()}`,
      name: `${offer.name} (Copy)`,
      totalSold: 0,
      moneyCollected: 0,
      amountUsed: 0,
      remainingValue: 0,
    };
    setOffers((prev) => [copy, ...prev]);
    showToast(`Duplicated ${offer.name}`);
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
                {selectedOfferForAnalytics.name} – Analytics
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
            offerName={selectedOfferForAnalytics.name}
            startDate="1 Dec 2026"
            endDate={selectedOfferForAnalytics.endDate}
            customerPays={`₹${selectedOfferForAnalytics.customerPays.toLocaleString("en-IN")}`}
            voucherValue={`₹${selectedOfferForAnalytics.voucherValue.toLocaleString("en-IN")}`}
            status={selectedOfferForAnalytics.status}
            onBackToDashboard={() => setSelectedOfferForAnalytics(null)}
            onExportReport={() => showToast(`Exporting analytics for ${selectedOfferForAnalytics.name}...`)}
            onTogglePause={() => handleTogglePause(selectedOfferForAnalytics.id)}
            onEditOffer={() => showToast(`Editing ${selectedOfferForAnalytics.name}...`)}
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
                      onClick={() => showToast("Exporting voucher ledger reports...")}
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">4</span>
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">312</span>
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">₹9,48,000</span>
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">₹10,56,000</span>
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">₹4,25,000</span>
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
                      <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight font-mono">₹6,31,000</span>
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
                        Daily tracking of voucher sales, redemptions, and remaining balance in INR
                      </span>
                    </div>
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

                  {/* Chart Legend */}
                  <div className="flex flex-wrap items-center gap-4 text-xs pt-1 pb-2 border-b border-[#e7e5e4]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#0c0a09]" />
                      <span className="text-[#0c0a09] font-medium">Sales Amount (₹9,48,000)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#8C827A]" />
                      <span className="text-[#5e5e5e]">Redeemed Value (₹4,25,000)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-1 rounded-full bg-[#a8a29e] border border-dashed border-[#5e5e5e]" />
                      <span className="text-[#5e5e5e]">Remaining Floating Value (₹6,31,000)</span>
                    </div>
                  </div>

                  {/* Multi-Line SVG Chart */}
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
                          <text x="50" y="29">₹10L</text>
                          <text x="50" y="79">₹7.5L</text>
                          <text x="50" y="129">₹5L</text>
                          <text x="50" y="179">₹2.5L</text>
                          <text x="50" y="219">₹0</text>
                        </g>

                        {/* Line 1: Sales Amount */}
                        <polyline
                          fill="none"
                          points="70,190 185,168 300,150 415,124 530,100 645,74 760,52 870,35"
                          stroke="#0c0a09"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2.5"
                        />

                        {/* Line 3: Remaining Value */}
                        <polyline
                          fill="none"
                          points="70,198 185,184 300,170 415,154 530,138 645,122 760,108 870,95"
                          stroke="#8C827A"
                          strokeDasharray="5 4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />

                        {/* Line 2: Redeemed Value */}
                        <polyline
                          fill="none"
                          points="70,210 185,200 300,192 415,180 530,165 645,152 760,140 870,128"
                          stroke="#a8a29e"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />

                        {/* Data Points */}
                        <g fill="#0c0a09">
                          <circle cx="70" cy="190" r="3.5" />
                          <circle cx="185" cy="168" r="3.5" />
                          <circle cx="300" cy="150" r="3.5" />
                          <circle cx="415" cy="124" r="3.5" />
                          <circle cx="530" cy="100" r="3.5" />
                          <circle cx="645" cy="74" r="3.5" />
                          <circle cx="760" cy="52" r="3.5" />
                          <circle cx="870" cy="35" r="4.5" />
                        </g>

                        {/* X-Axis */}
                        <g className="text-[11px] fill-[#5e5e5e]" textAnchor="middle">
                          <text x="70" y="234">Day 1</text>
                          <text x="185" y="234">Day 5</text>
                          <text x="300" y="234">Day 10</text>
                          <text x="415" y="234">Day 15</text>
                          <text x="530" y="234">Day 20</text>
                          <text x="645" y="234">Day 25</text>
                          <text x="760" y="234">Day 28</text>
                          <text x="870" y="234">Day 30</text>
                        </g>
                      </svg>
                    </div>
                  </div>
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
                          onClick={() => setOfferStatusFilter(st)}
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
                        {filteredOffers.map((offer) => (
                          <tr key={offer.id} className="hover:bg-[#faf8f5] transition-colors">
                            <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">
                              <button
                                type="button"
                                onClick={() => setSelectedOfferForAnalytics(offer)}
                                className="hover:underline text-left cursor-pointer font-semibold text-[#0c0a09]"
                              >
                                {offer.name}
                              </button>
                            </td>
                            <td className="py-3.5 px-2.5 font-mono">₹{offer.customerPays.toLocaleString("en-IN")}</td>
                            <td className="py-3.5 px-2.5 font-mono">₹{offer.voucherValue.toLocaleString("en-IN")}</td>
                            <td className="py-3.5 px-2.5">{offer.totalSold}</td>
                            <td className="py-3.5 px-2.5 font-mono font-medium">₹{offer.moneyCollected.toLocaleString("en-IN")}</td>
                            <td className="py-3.5 px-2.5 font-mono">₹{offer.amountUsed.toLocaleString("en-IN")}</td>
                            <td className="py-3.5 px-2.5 font-mono font-bold">₹{offer.remainingValue.toLocaleString("en-IN")}</td>
                            <td className="py-3.5 px-2.5 text-[#5e5e5e] text-xs">{offer.endDate}</td>
                            <td className="py-3.5 px-2.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${offer.status === "active"
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "bg-[#fdf8f7] text-[#5e5e5e] border border-[#e7e5e4]"
                                  }`}
                              >
                                {offer.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOfferForAnalytics(offer)}
                                  className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="View Analytics"
                                >
                                  <span className="material-symbols-outlined text-[17px]">analytics</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => showToast(`Opening details for ${offer.name}`)}
                                  className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="View Details"
                                >
                                  <span className="material-symbols-outlined text-[17px]">visibility</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => showToast(`Editing ${offer.name}`)}
                                  className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="Edit"
                                >
                                  <span className="material-symbols-outlined text-[17px]">edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePause(offer.id)}
                                  className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                  title={offer.status === "paused" ? "Resume" : "Pause"}
                                >
                                  <span className="material-symbols-outlined text-[17px]">
                                    {offer.status === "paused" ? "play_circle" : "pause_circle"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateOffer(offer)}
                                  className="p-1 rounded-lg text-[#5e5e5e] hover:text-[#0c0a09] hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="Duplicate"
                                >
                                  <span className="material-symbols-outlined text-[17px]">content_copy</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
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
                        onClick={() => showToast("Opening full activity history...")}
                        className="text-xs font-semibold text-[#0c0a09] hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>

                    <div className="space-y-2">
                      {RECENT_ACTIVITIES.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#fdf8f7] hover:bg-[#faf8f5] transition-colors border border-[#e7e5e4]/60"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-white text-[#0c0a09] border border-[#e7e5e4] flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[16px]">{act.iconName}</span>
                            </div>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-[#0c0a09] truncate">{act.customerName}</span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-white border border-[#e7e5e4] text-[#5e5e5e] font-medium">
                                  {act.badgeText}
                                </span>
                              </div>
                              <span className="text-[11px] text-[#5e5e5e] truncate">
                                {act.voucherName} • {act.timeText}
                              </span>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#0c0a09] shrink-0">{act.amountText}</span>
                        </div>
                      ))}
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
                          {BRANCH_BREAKDOWNS.map((br, idx) => (
                            <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                              <td className="py-3 px-2.5 font-medium text-[#0c0a09]">{br.branchName}</td>
                              <td className="py-3 px-2">{br.redeemed}</td>
                              <td className="py-3 px-2 font-mono font-semibold">{br.amountUsed}</td>
                              <td className="py-3 px-2.5 text-right text-[#5e5e5e]">{br.customers}</td>
                            </tr>
                          ))}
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
                  onClick={() => showToast("Viewing All Issued Vouchers...")}
                  className="p-3.5 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] shadow-xs transition-all flex items-center gap-2.5 text-left cursor-pointer border border-[#e7e5e4]"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">confirmation_number</span>
                  <span className="text-xs font-medium leading-tight">View All Issued</span>
                </button>
                <button
                  type="button"
                  onClick={() => showToast("Viewing All Table Redemptions...")}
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
            onExportReport={() => showToast("Exporting voucher ledger reports...")}
            onShowToast={showToast}
            onNavigateTab={setActiveNavTab}
            onSelectOffer={(offerName) => {
              const found = offers.find((o) => o.name === offerName) || offers[0];
              setSelectedOfferForAnalytics(found);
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
  </div>
</PosShell>
);
}
