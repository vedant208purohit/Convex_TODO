"use client";

import { useState } from "react";
import { Toast, type ToastMessage } from "../Toast";

interface VouchersAnalyticsViewProps {
  onExportReport?: () => void;
  onShowToast?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  onNavigateTab?: (tab: "dashboard" | "analytics" | "settings") => void;
  onSelectOffer?: (offerName: string) => void;
  tabs?: React.ReactNode;
}

const CHART_DATA = {
  daily: {
    collected: "M 60 190 L 180 165 L 300 140 L 420 115 L 540 85 L 660 60 L 770 35",
    redeemed: "M 60 215 L 180 200 L 300 185 L 420 170 L 540 150 L 660 135 L 770 118",
    remaining: "M 60 200 L 180 185 L 300 160 L 420 145 L 540 120 L 660 105 L 770 88",
    labels: ["Oct 1", "Oct 6", "Oct 11", "Oct 16", "Oct 21", "Oct 26", "Oct 30"],
  },
  weekly: {
    collected: "M 60 175 L 180 150 L 300 120 L 420 95 L 540 70 L 660 50 L 770 30",
    redeemed: "M 60 210 L 180 195 L 300 175 L 420 155 L 540 140 L 660 125 L 770 110",
    remaining: "M 60 195 L 180 178 L 300 155 L 420 138 L 540 118 L 660 100 L 770 82",
    labels: ["Wk 1", "Wk 2", "Wk 3", "Wk 4", "Wk 5", "Wk 6", "Wk 7"],
  },
  monthly: {
    collected: "M 60 200 L 180 170 L 300 145 L 420 110 L 540 80 L 660 55 L 770 28",
    redeemed: "M 60 220 L 180 205 L 300 188 L 420 165 L 540 148 L 660 130 L 770 112",
    remaining: "M 60 208 L 180 190 L 300 168 L 420 148 L 540 128 L 660 108 L 770 90",
    labels: ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"],
  },
};

const KPI_DATA = [
  {
    title: "Total Active Offers",
    icon: "local_offer",
    value: "4",
    badge: "+1 vs last period",
  },
  {
    title: "Total Vouchers Sold",
    icon: "confirmation_number",
    value: "312",
    badge: "+18.4%",
  },
  {
    title: "Total Money Collected",
    icon: "payments",
    value: "₹9,48,000",
    badge: "+22.1%",
  },
  {
    title: "Total Voucher Value Issued",
    icon: "redeem",
    value: "₹10,56,000",
    badge: "+21.5%",
  },
  {
    title: "Total Voucher Value Redeemed",
    icon: "receipt_long",
    value: "₹4,25,000",
    badge: "+14.2%",
  },
  {
    title: "Remaining Voucher Balance",
    icon: "account_balance_wallet",
    value: "₹6,31,000",
    badge: "+8.7%",
  },
  {
    title: "Total Unique Buyers",
    icon: "group",
    value: "268",
    badge: "+16.0%",
  },
  {
    title: "Average Voucher Purchase Value",
    icon: "trending_up",
    value: "₹3,038",
    badge: "+3.2%",
  },
];

const OFFER_PERFORMANCE = [
  {
    name: "Royal Gift Voucher",
    customerPays: "₹4,500",
    voucherValue: "₹5,000",
    sold: 112,
    moneyCollected: "₹5,04,000",
    valueRedeemed: "₹2,40,000",
    remainingBalance: "₹3,20,000",
    redemptionRate: "42.9%",
    status: "Active",
  },
  {
    name: "Family Dining Voucher",
    customerPays: "₹2,700",
    voucherValue: "₹3,000",
    sold: 86,
    moneyCollected: "₹2,32,200",
    valueRedeemed: "₹1,05,000",
    remainingBalance: "₹1,53,000",
    redemptionRate: "40.7%",
    status: "Active",
  },
  {
    name: "Weekend Special Gift",
    customerPays: "₹1,800",
    voucherValue: "₹2,000",
    sold: 64,
    moneyCollected: "₹1,15,200",
    valueRedeemed: "₹48,000",
    remainingBalance: "₹80,000",
    redemptionRate: "37.5%",
    status: "Active",
  },
  {
    name: "Birthday Gift Voucher",
    customerPays: "₹900",
    voucherValue: "₹1,000",
    sold: 50,
    moneyCollected: "₹45,000",
    valueRedeemed: "₹32,000",
    remainingBalance: "₹18,000",
    redemptionRate: "64.0%",
    status: "Active",
  },
];

const TOP_CUSTOMERS = [
  {
    name: "Aarav Mehta",
    mobile: "+91 98204 51230",
    purchased: 5,
    paid: "₹22,500",
    gifted: 4,
    lastPurchase: "28 Oct 2024",
  },
  {
    name: "Priya Nair",
    mobile: "+91 98450 77812",
    purchased: 4,
    paid: "₹14,400",
    gifted: 2,
    lastPurchase: "25 Oct 2024",
  },
  {
    name: "Rohan Deshmukh",
    mobile: "+91 97654 33219",
    purchased: 3,
    paid: "₹11,700",
    gifted: 3,
    lastPurchase: "22 Oct 2024",
  },
];

const BRANCH_PERFORMANCE = [
  {
    branch: "GTS Main Branch",
    redeemed: 88,
    amountUsed: "₹2,18,000",
    customers: 79,
    avgRedemption: "₹2,477",
  },
  {
    branch: "GTS Satellite Branch",
    redeemed: 44,
    amountUsed: "₹1,24,000",
    customers: 41,
    avgRedemption: "₹2,818",
  },
  {
    branch: "GTS Central Branch",
    redeemed: 28,
    amountUsed: "₹83,000",
    customers: 26,
    avgRedemption: "₹2,964",
  },
];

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

  const [selectedPreset, setSelectedPreset] = useState("Last 30 Days");
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedBranch, setSelectedBranch] = useState("All Branches");
  const [selectedOffer, setSelectedOffer] = useState("All Offers");
  const [selectedOrderType, setSelectedOrderType] = useState("All");
  const [selectedChannel, setSelectedChannel] = useState("All");
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [selectedDateLabel, setSelectedDateLabel] = useState("Oct 1 – Oct 30, 2024");

  const currentChart = CHART_DATA[granularity];

  const handleExport = () => {
    if (onExportReport) {
      onExportReport();
    } else {
      triggerToast("Exporting voucher analytics report...", "info");
    }
  };

  const handlePresetSelect = (preset: string) => {
    setSelectedPreset(preset);
    triggerToast(`Filtered by ${preset}`, "info");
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
                className={`material-symbols-outlined text-[18px] text-[#5e5e5e] transition-transform duration-200 ${isDateMenuOpen ? "rotate-180" : ""
                  }`}
              >
                expand_more
              </span>
            </button>

            {isDateMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-[#e7e5e4] rounded-xl shadow-lg p-1.5 z-50 flex flex-col gap-0.5">
                {[
                  "Oct 1 – Oct 30, 2024",
                  "Sep 1 – Sep 30, 2024",
                  "Last 30 Days",
                  "Last 90 Days",
                  "This Financial Year",
                  "Custom Date Range",
                ].map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => {
                      setSelectedDateLabel(range);
                      setIsDateMenuOpen(false);
                      onShowToast?.(`Selected range: ${range}`, "info");
                    }}
                    className={`px-3 py-2 text-left text-xs rounded-lg transition-colors cursor-pointer ${selectedDateLabel === range
                      ? "bg-[#0c0a09] text-white font-semibold"
                      : "hover:bg-[#faf8f5] text-[#0c0a09]"
                      }`}
                  >
                    {range}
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
          {[
            "Today",
            "Yesterday",
            "Last 7 Days",
            "Last 30 Days",
            "This Month",
            "Last Month",
            "Custom Date Range",
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handlePresetSelect(preset)}
              className={`preset-btn px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${selectedPreset === preset
                ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                : "text-[#5e5e5e] hover:bg-[#faf8f5] hover:text-[#0c0a09] border border-[#e7e5e4]/60"
                }`}
            >
              {preset === "Custom Date Range" && (
                <span className="material-symbols-outlined text-[15px]">date_range</span>
              )}
              <span>{preset}</span>
            </button>
          ))}
        </div>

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
                <option>All Branches</option>
                <option>GTS Main Branch</option>
                <option>GTS Satellite Branch</option>
                <option>GTS Central Branch</option>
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
                <option>All Offers</option>
                <option>Royal Gift Voucher</option>
                <option>Family Dining Voucher</option>
                <option>Weekend Special Gift</option>
                <option>Birthday Gift Voucher</option>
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
                <option>All</option>
                <option>Dine-in</option>
                <option>Takeaway</option>
                <option>Delivery</option>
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
                <option>All</option>
                <option>Cashier POS</option>
                <option>Customer QR Ordering</option>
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
        {KPI_DATA.map((kpi, idx) => (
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
                className={`trend-btn px-3 py-1 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${granularity === gran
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
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="24">₹10L</text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="79">₹7.5L</text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="134">₹5L</text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="189">₹2.5L</text>
              <text fill="#5e5e5e" fontSize="11" textAnchor="end" x="42" y="234">₹0</text>

              {/* Data Lines */}
              <path
                id="lineCollected"
                d={currentChart.collected}
                fill="none"
                stroke="#0c0a09"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transition-all duration-300"
              />
              <path
                id="lineRedeemed"
                d={currentChart.redeemed}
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
                d={currentChart.remaining}
                fill="none"
                stroke="#928c8a"
                strokeWidth="1.75"
                strokeDasharray="2 2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transition-all duration-300"
              />

              {/* X-Axis Labels */}
              <g id="xAxisLabels">
                {currentChart.labels.map((lbl, idx) => {
                  const xPos = 60 + idx * ((770 - 60) / (currentChart.labels.length - 1));
                  return (
                    <text
                      key={idx}
                      fill="#5e5e5e"
                      fontSize="11"
                      textAnchor="middle"
                      x={xPos}
                      y="250"
                    >
                      {lbl}
                    </text>
                  );
                })}
              </g>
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
            4 Active Offers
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
              {OFFER_PERFORMANCE.map((offer, idx) => (
                <tr
                  key={idx}
                  className={`hover:bg-[#faf8f5]/60 transition-colors ${idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                    }`}
                >
                  <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">
                    <button
                      type="button"
                      onClick={() => onSelectOffer?.(offer.name)}
                      className="hover:underline text-left cursor-pointer font-semibold text-[#0c0a09]"
                    >
                      {offer.name}
                    </button>
                  </td>
                  <td className="py-3.5 px-3 font-mono">{offer.customerPays}</td>
                  <td className="py-3.5 px-3 font-mono">{offer.voucherValue}</td>
                  <td className="py-3.5 px-3">{offer.sold}</td>
                  <td className="py-3.5 px-3 font-mono font-semibold text-[#0c0a09]">{offer.moneyCollected}</td>
                  <td className="py-3.5 px-3 font-mono text-[#5e5e5e]">{offer.valueRedeemed}</td>
                  <td className="py-3.5 px-3 font-mono text-[#5e5e5e]">{offer.remainingBalance}</td>
                  <td className="py-3.5 px-3 font-medium text-[#0c0a09]">{offer.redemptionRate}</td>
                  <td className="py-3.5 px-3">
                    <span className="px-2.5 py-1 rounded-md bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                      {offer.status}
                    </span>
                  </td>
                </tr>
              ))}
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
            <p className="text-xs text-[#5e5e5e]">Distribution of all 312 issued vouchers</p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* SVG Donut Chart */}
            <div className="relative w-36 h-36 sm:w-40 sm:h-40 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15.915"
                  stroke="#0c0a09"
                  strokeDasharray="39.7 60.3"
                  strokeDashoffset="0"
                  strokeWidth="4"
                />
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15.915"
                  stroke="#5e5e5e"
                  strokeDasharray="28.2 71.8"
                  strokeDashoffset="-39.7"
                  strokeWidth="4"
                />
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15.915"
                  stroke="#928c8a"
                  strokeDasharray="23.1 76.9"
                  strokeDashoffset="-67.9"
                  strokeWidth="4"
                />
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15.915"
                  stroke="#ba1a1a"
                  strokeDasharray="5.8 94.2"
                  strokeDashoffset="-91.0"
                  strokeWidth="4"
                />
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15.915"
                  stroke="#e7e5e4"
                  strokeDasharray="3.2 96.8"
                  strokeDashoffset="-96.8"
                  strokeWidth="4"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">312</span>
                <span className="text-[11px] text-[#5e5e5e]">Total</span>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-col gap-2.5 w-full text-xs sm:text-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09]"></span>
                  <span className="text-[#0c0a09]">Available</span>
                </div>
                <span className="font-semibold text-[#0c0a09]">124 (39.7%)</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5e5e5e]"></span>
                  <span className="text-[#0c0a09]">Partially Used</span>
                </div>
                <span className="font-semibold text-[#0c0a09]">88 (28.2%)</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#928c8a]"></span>
                  <span className="text-[#0c0a09]">Fully Used</span>
                </div>
                <span className="font-semibold text-[#0c0a09]">72 (23.1%)</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a]"></span>
                  <span className="text-[#0c0a09]">Expired</span>
                </div>
                <span className="font-semibold text-[#ba1a1a]">18 (5.8%)</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#e7e5e4]"></span>
                  <span className="text-[#0c0a09]">Cancelled</span>
                </div>
                <span className="font-semibold text-[#5e5e5e]">10 (3.2%)</span>
              </div>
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
              <span className="text-[#5e5e5e] text-xs">100% of Redemptions</span>
            </div>
            <div className="w-full h-3.5 rounded-full bg-[#faf8f5] border border-[#e7e5e4] overflow-hidden flex">
              <div className="h-full bg-[#0c0a09]" style={{ width: "68%" }}></div>
              <div className="h-full bg-[#5e5e5e]" style={{ width: "22%" }}></div>
              <div className="h-full bg-[#928c8a]" style={{ width: "10%" }}></div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center sm:text-left">
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Dine-in</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">68%</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Takeaway</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">22%</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Delivery</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">10%</span>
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
              <div className="h-full bg-[#0c0a09]" style={{ width: "62%" }}></div>
              <div className="h-full bg-[#5e5e5e]" style={{ width: "38%" }}></div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Cashier POS</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">62%</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] text-[#5e5e5e]">Customer QR Ordering</span>
                <span className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">38%</span>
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
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">268</span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Purchased as Gifts</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">114</span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Kept by Buyers</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">198</span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-[11px] text-[#5e5e5e]">Total Recipients</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">109</span>
          </div>
          <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-[#5e5e5e]">Repeat Voucher Buyers</span>
            <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">36</span>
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
              {TOP_CUSTOMERS.map((cust, idx) => (
                <tr
                  key={idx}
                  className={`hover:bg-[#faf8f5]/60 transition-colors ${idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                    }`}
                >
                  <td className="py-3 px-3 font-semibold text-[#0c0a09]">{cust.name}</td>
                  <td className="py-3 px-3 font-mono text-[#5e5e5e]">{cust.mobile}</td>
                  <td className="py-3 px-3">{cust.purchased}</td>
                  <td className="py-3 px-3 font-mono font-semibold text-[#0c0a09]">{cust.paid}</td>
                  <td className="py-3 px-3">{cust.gifted}</td>
                  <td className="py-3 px-3 text-[#5e5e5e]">{cust.lastPurchase}</td>
                </tr>
              ))}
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
            3 Branches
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
              {BRANCH_PERFORMANCE.map((br, idx) => (
                <tr
                  key={idx}
                  className={`hover:bg-[#faf8f5]/60 transition-colors ${idx % 2 === 1 ? "bg-[#faf8f5]/30" : ""
                    }`}
                >
                  <td className="py-3.5 px-3 font-semibold text-[#0c0a09]">{br.branch}</td>
                  <td className="py-3.5 px-3">{br.redeemed}</td>
                  <td className="py-3.5 px-3 font-mono font-semibold text-[#0c0a09]">{br.amountUsed}</td>
                  <td className="py-3.5 px-3 text-[#5e5e5e]">{br.customers}</td>
                  <td className="py-3.5 px-3 font-mono">{br.avgRedemption}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">14 vouchers</span>
              <span className="text-xs font-semibold text-[#ba1a1a]">₹28,500 at risk</span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Expiring in 30 Days</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">42 vouchers</span>
              <span className="text-xs text-[#5e5e5e]">₹84,000 value</span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Expired Vouchers</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">18 vouchers</span>
              <span className="text-xs text-[#5e5e5e]">₹24,200 unused</span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3.5 flex flex-col gap-1">
              <span className="text-[11px] text-[#5e5e5e]">Active w/ Remaining Balance</span>
              <span className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">212 vouchers</span>
              <span className="font-mono text-xs font-bold text-[#0c0a09]">₹6,31,000</span>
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
                Royal Gift Voucher is your best-selling offer
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">restaurant</span>
              </div>
              <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                Dine-in is the most common voucher redemption type
              </span>
            </div>
            <div className="bg-[#faf8f5] border border-[#e7e5e4] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">storefront</span>
              </div>
              <span className="text-xs sm:text-sm text-[#0c0a09] font-medium">
                GTS Main Branch has the highest voucher usage
              </span>
            </div>
            <div className="bg-[#ffdad6]/40 border border-[#ffdad6] rounded-xl p-3 sm:p-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#ba1a1a] text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">schedule</span>
              </div>
              <span className="text-xs sm:text-sm text-[#93000a] font-medium">
                14 vouchers will expire within the next 7 days
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
