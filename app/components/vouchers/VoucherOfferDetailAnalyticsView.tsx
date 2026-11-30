"use client";

import { useState } from "react";
import { Toast, type ToastMessage } from "../Toast";

interface VoucherOfferDetailAnalyticsViewProps {
  offerName?: string;
  startDate?: string;
  endDate?: string;
  customerPays?: string;
  voucherValue?: string;
  status?: string;
  onBackToDashboard?: () => void;
  onExportReport?: () => void;
  onTogglePause?: () => void;
  onEditOffer?: () => void;
  onShowToast?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  onNavigateTab?: (tab: "dashboard" | "analytics" | "settings") => void;
}

const SALES_CHART_CONFIGS = {
  "7d": {
    issuedD: "M 20 140 Q 100 110, 180 95 T 340 60 T 500 35 L 580 20",
    collectedD: "M 20 145 Q 100 120, 180 105 T 340 72 T 500 48 L 580 34",
    points: [
      { cx: 20, cy: 140 },
      { cx: 180, cy: 95 },
      { cx: 340, cy: 60 },
      { cx: 500, cy: 35 },
      { cx: 580, cy: 20 },
    ],
    labels: ["24 Dec", "25 Dec", "27 Dec", "29 Dec", "30 Dec"],
  },
  "30d": {
    issuedD: "M 20 150 Q 120 120, 200 100 T 360 65 T 480 40 L 580 25",
    collectedD: "M 20 155 Q 120 130, 200 112 T 360 80 T 480 55 L 580 38",
    points: [
      { cx: 20, cy: 150 },
      { cx: 200, cy: 100 },
      { cx: 360, cy: 65 },
      { cx: 480, cy: 40 },
      { cx: 580, cy: 25 },
    ],
    labels: ["01 Dec", "08 Dec", "15 Dec", "22 Dec", "30 Dec"],
  },
  all: {
    issuedD: "M 20 160 Q 140 130, 240 90 T 400 50 T 520 30 L 580 15",
    collectedD: "M 20 165 Q 140 140, 240 102 T 400 65 T 520 42 L 580 28",
    points: [
      { cx: 20, cy: 160 },
      { cx: 240, cy: 90 },
      { cx: 400, cy: 50 },
      { cx: 520, cy: 30 },
      { cx: 580, cy: 15 },
    ],
    labels: ["01 Oct", "15 Oct", "01 Nov", "15 Nov", "30 Dec"],
  },
};

const USAGE_CHART_DATA = {
  daily: [
    { label: "Mon", valuePct: 45, countPct: 30 },
    { label: "Tue", valuePct: 60, countPct: 48 },
    { label: "Wed", valuePct: 52, countPct: 40 },
    { label: "Thu", valuePct: 75, countPct: 62 },
    { label: "Fri", valuePct: 92, countPct: 80 },
    { label: "Sat", valuePct: 100, countPct: 88 },
    { label: "Sun", valuePct: 84, countPct: 70 },
  ],
  weekly: [
    { label: "W1", valuePct: 35, countPct: 25 },
    { label: "W2", valuePct: 55, countPct: 42 },
    { label: "W3", valuePct: 80, countPct: 68 },
    { label: "W4", valuePct: 100, countPct: 90 },
  ],
  monthly: [
    { label: "Oct", valuePct: 50, countPct: 40 },
    { label: "Nov", valuePct: 75, countPct: 65 },
    { label: "Dec", valuePct: 100, countPct: 88 },
  ],
};

const SUMMARY_KPIS = [
  {
    title: "Total Vouchers Sold",
    icon: "confirmation_number",
    value: "120",
    badge: "+14% vs last week",
  },
  {
    title: "Total Money Collected",
    icon: "account_balance_wallet",
    value: "₹5,40,000",
    badge: "Net revenue received",
  },
  {
    title: "Total Voucher Value Issued",
    icon: "loyalty",
    value: "₹6,00,000",
    badge: "Face value liability",
  },
  {
    title: "Total Value Redeemed",
    icon: "redeem",
    value: "₹2,00,000",
    badge: "33.3% of issued value",
  },
  {
    title: "Remaining Voucher Balance",
    icon: "savings",
    value: "₹4,00,000",
    badge: "Active unredeemed",
  },
  {
    title: "Available Vouchers",
    icon: "check_circle",
    value: "52",
    badge: "43.3% untouched",
  },
  {
    title: "Fully Used Vouchers",
    icon: "task_alt",
    value: "28",
    badge: "23.3% completed",
  },
  {
    title: "Expired Vouchers",
    icon: "event_busy",
    value: "4",
    badge: "3.3% lapsed",
    isError: true,
  },
];

const CUSTOMER_PURCHASES = [
  {
    name: "Aarav Mehta",
    mobile: "+91 98201 44512",
    purchased: 3,
    totalPaid: "₹13,500",
    date: "18 Dec 2026",
  },
  {
    name: "Priya Nair",
    mobile: "+91 98112 77890",
    purchased: 2,
    totalPaid: "₹9,000",
    date: "16 Dec 2026",
  },
  {
    name: "Rohan Kapoor",
    mobile: "+91 99004 32109",
    purchased: 1,
    totalPaid: "₹4,500",
    date: "14 Dec 2026",
  },
];

const GIFTING_LIST = [
  {
    buyer: "Aarav Mehta",
    recipient: "Ananya Sharma",
    recipientMobile: "+91 98201 99120",
    code: "GTS-GIFT-8K92-45PX",
    date: "18 Dec 2026",
    status: "Partially Used",
    statusClass: "bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4]",
  },
  {
    buyer: "Priya Nair",
    recipient: "Vikram Joshi",
    recipientMobile: "+91 97654 11223",
    code: "GTS-GIFT-3M14-77LQ",
    date: "16 Dec 2026",
    status: "Available",
    statusClass: "bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4]",
  },
];

const BRANCH_BREAKDOWNS = [
  {
    branch: "GTS Main Branch",
    redeemed: 44,
    amountUsed: "₹1,05,000",
    customers: 39,
    avgUsage: "₹2,386",
  },
  {
    branch: "GTS Indiranagar",
    redeemed: 28,
    amountUsed: "₹61,000",
    customers: 25,
    avgUsage: "₹2,178",
  },
  {
    branch: "GTS Koramangala",
    redeemed: 18,
    amountUsed: "₹34,000",
    customers: 16,
    avgUsage: "₹1,888",
  },
];

const ISSUED_VOUCHERS = [
  {
    code: "GTS-GIFT-8K92-45PX",
    purchasedBy: "Aarav Mehta",
    giftedTo: "Ananya Sharma",
    originalValue: "₹5,000",
    amountUsed: "₹2,200",
    remaining: "₹2,800",
    purchaseDate: "18 Dec 2026",
    expiryDate: "18 Jun 2027",
    status: "Partially Used",
    badgeClass: "bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4]",
  },
  {
    code: "GTS-GIFT-3M14-77LQ",
    purchasedBy: "Priya Nair",
    giftedTo: "Vikram Joshi",
    originalValue: "₹5,000",
    amountUsed: "₹0",
    remaining: "₹5,000",
    purchaseDate: "16 Dec 2026",
    expiryDate: "16 Jun 2027",
    status: "Available",
    badgeClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
  },
  {
    code: "GTS-GIFT-9P21-10ZR",
    purchasedBy: "Rohan Kapoor",
    giftedTo: "Self",
    originalValue: "₹5,000",
    amountUsed: "₹5,000",
    remaining: "₹0",
    purchaseDate: "14 Dec 2026",
    expiryDate: "14 Jun 2027",
    status: "Fully Used",
    badgeClass: "bg-[#0c0a09] text-white",
  },
  {
    code: "GTS-GIFT-1X44-88WT",
    purchasedBy: "Karan Malhotra",
    giftedTo: "Self",
    originalValue: "₹5,000",
    amountUsed: "₹0",
    remaining: "₹5,000",
    purchaseDate: "01 Dec 2026",
    expiryDate: "15 Dec 2026",
    status: "Expired",
    badgeClass: "bg-[#ffdad6] text-[#93000a] border border-[#ffdad6]",
  },
];

const REDEMPTION_HISTORY = [
  {
    code: "GTS-GIFT-8K92-45PX",
    customer: "Ananya Sharma",
    orderNo: "#ORD-9042",
    branch: "GTS Main Branch",
    orderType: "Dine-in",
    amountUsed: "₹2,200",
    remaining: "₹2,800",
    dateTime: "20 Dec 2026, 08:42 PM",
  },
  {
    code: "GTS-GIFT-9P21-10ZR",
    customer: "Rohan Kapoor",
    orderNo: "#ORD-8911",
    branch: "GTS Indiranagar",
    orderType: "Takeaway",
    amountUsed: "₹2,500",
    remaining: "₹0",
    dateTime: "19 Dec 2026, 01:15 PM",
  },
];

const ACTIVITY_TIMELINE = [
  {
    title: "Offer Resumed",
    time: "12 Dec 2026, 09:00 AM",
    actor: "By Vikramaditya (Admin)",
    icon: "play_circle",
  },
  {
    title: "Offer Paused",
    time: "10 Dec 2026, 06:30 PM",
    actor: "By Vikramaditya (Admin)",
    icon: "pause_circle",
  },
  {
    title: "Offer Edited",
    time: "05 Dec 2026, 11:20 AM",
    actor: "By Meera Krishnan (Manager)",
    icon: "edit",
  },
  {
    title: "Offer Published",
    time: "01 Dec 2026, 08:00 AM",
    actor: "By Vikramaditya (Admin)",
    icon: "publish",
  },
  {
    title: "Offer Created",
    time: "28 Nov 2026, 04:15 PM",
    actor: "By Meera Krishnan (Manager)",
    icon: "add_circle",
  },
];

const PERFORMANCE_INSIGHTS = [
  {
    label: "Best-Selling Period",
    headline: "15 Dec – 22 Dec 2026",
    subtext: "46 vouchers sold (38% of total)",
  },
  {
    label: "Highest-Performing Branch",
    headline: "GTS Main Branch",
    subtext: "₹1,05,000 redeemed across 44 orders",
  },
  {
    label: "Most Common Redemption Method",
    headline: "Cashier POS (64%)",
    subtext: "Preferred for high-value Dine-in bills",
  },
  {
    label: "Average Redemption Amount",
    headline: "₹2,222",
    subtext: "Across 90 total redemptions",
  },
  {
    label: "Unused Voucher Balance",
    headline: "₹4,00,000",
    subtext: "66.7% of issued value still active",
  },
  {
    label: "Vouchers Approaching Expiry",
    headline: "6 Vouchers",
    subtext: "Expiring within next 14 days",
    isWarning: true,
  },
];

export function VoucherOfferDetailAnalyticsView({
  offerName = "Royal Gift Voucher",
  startDate = "1 Dec 2026",
  endDate = "31 Dec 2026",
  customerPays = "₹4,500",
  voucherValue = "₹5,000",
  status = "Active",
  onBackToDashboard,
  onExportReport,
  onTogglePause,
  onEditOffer,
  onShowToast,
  onNavigateTab,
}: VoucherOfferDetailAnalyticsViewProps) {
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

  const [salesRange, setSalesRange] = useState<"7d" | "30d" | "all">("30d");
  const [usageGranularity, setUsageGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [isPaused, setIsPaused] = useState(status.toLowerCase() === "paused");

  const salesConfig = SALES_CHART_CONFIGS[salesRange];
  const usageBars = USAGE_CHART_DATA[usageGranularity];

  const handleBack = () => {
    if (onBackToDashboard) {
      onBackToDashboard();
    } else if (onNavigateTab) {
      onNavigateTab("dashboard");
    }
  };

  const handleExport = () => {
    if (onExportReport) {
      onExportReport();
    } else {
      triggerToast(`Exporting analytics report for ${offerName}...`, "info");
    }
  };

  const handlePauseToggle = () => {
    const nextState = !isPaused;
    setIsPaused(nextState);
    if (onTogglePause) {
      onTogglePause();
    } else {
      triggerToast(
        nextState ? `${offerName} paused` : `${offerName} resumed`,
        nextState ? "warning" : "success"
      );
    }
  };

  const handleEdit = () => {
    if (onEditOffer) {
      onEditOffer();
    } else {
      triggerToast(`Editing ${offerName}...`, "info");
    }
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8 w-full font-sans">
      {/* Fallback Toast (Menu module standard) when rendered standalone */}
      {!onShowToast && <Toast toast={localToast} onClose={() => setLocalToast(null)} />}

      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-2 border-b border-[#e7e5e4]">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                isPaused
                  ? "bg-[#faf8f5] text-[#5e5e5e] border border-[#e7e5e4]"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPaused ? "bg-[#5e5e5e]" : "bg-emerald-600"
                }`}
              ></span>
              {isPaused ? "Paused" : "Active"}
            </span>
            <span className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
              Offer Analytics • Dec 2026
            </span>
          </div>

          <h1 className="font-garamond text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0c0a09] tracking-tight">
            {offerName} – Analytics
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-1.5 text-xs text-[#5e5e5e] pt-0.5">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">calendar_today</span>
              <span>Start: <strong className="text-[#0c0a09] font-medium">{startDate}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">event</span>
              <span>End: <strong className="text-[#0c0a09] font-medium">{endDate}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">payments</span>
              <span>Customer Pays: <strong className="text-[#0c0a09] font-medium font-mono">{customerPays}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">confirmation_number</span>
              <span>Voucher Value: <strong className="text-[#0c0a09] font-medium font-mono">{voucherValue}</strong></span>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Back to Dashboard</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export Report</span>
          </button>
          <button
            type="button"
            onClick={handlePauseToggle}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isPaused ? "play_circle" : "pause_circle"}
            </span>
            <span>{isPaused ? "Resume Offer" : "Pause Offer"}</span>
          </button>
          <button
            type="button"
            onClick={handleEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white font-medium text-xs sm:text-sm shadow-xs transition-colors cursor-pointer border border-[#0c0a09]"
          >
            <span className="material-symbols-outlined text-[18px]">edit</span>
            <span>Edit Offer</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: OFFER PERFORMANCE SUMMARY (4x2 Grid) */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            01 • Offer Performance Summary
          </span>
          <span className="text-[11px] text-[#5e5e5e]">Updated 2 mins ago</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4.5">
          {SUMMARY_KPIS.map((kpi, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#5e5e5e] font-medium">{kpi.title}</span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                    kpi.isError
                      ? "bg-[#ffdad6]/50 text-[#ba1a1a] border-[#ffdad6]"
                      : "bg-[#faf8f5] text-[#0c0a09] border-[#e7e5e4]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{kpi.icon}</span>
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">
                  {kpi.value}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    kpi.isError ? "text-[#ba1a1a]" : "text-[#5e5e5e]"
                  }`}
                >
                  {kpi.badge}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2 & 3: SALES PERFORMANCE & REDEMPTION PERFORMANCE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 2: Line Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
                02 • Sales Performance
              </span>
              <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {offerName} Sales
              </h2>
            </div>
            <div className="flex items-center gap-1 bg-[#faf8f5] p-1 rounded-xl border border-[#e7e5e4] self-start sm:self-auto">
              {(["7d", "30d", "all"] as const).map((rng) => (
                <button
                  key={rng}
                  type="button"
                  onClick={() => setSalesRange(rng)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    salesRange === rng
                      ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                      : "text-[#5e5e5e] hover:text-[#0c0a09]"
                  }`}
                >
                  {rng === "7d" ? "7 Days" : rng === "30d" ? "30 Days" : "All"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5e5e5e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09]"></span>
              <span>Voucher Value Issued (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5e5e5e]"></span>
              <span>Money Collected (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#928c8a]"></span>
              <span>Vouchers Sold (Qty)</span>
            </span>
          </div>

          <div className="w-full h-56 relative pt-4 overflow-x-auto">
            <div className="min-w-[480px] h-full">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 600 180">
                {/* Grid lines */}
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="30" y2="30" />
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="80" y2="80" />
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="130" y2="130" />

                {/* Issued Value Line */}
                <path
                  d={salesConfig.issuedD}
                  fill="none"
                  stroke="#0c0a09"
                  strokeLinecap="round"
                  strokeWidth="2.5"
                  className="transition-all duration-300"
                />

                {/* Money Collected Line */}
                <path
                  d={salesConfig.collectedD}
                  fill="none"
                  stroke="#5e5e5e"
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                  strokeWidth="2"
                  className="transition-all duration-300"
                />

                {/* Data Points */}
                {salesConfig.points.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.cx}
                    cy={pt.cy}
                    r="4"
                    fill="#0c0a09"
                    className="transition-all duration-300"
                  />
                ))}

                {/* X Axis Labels */}
                {salesConfig.labels.map((lbl, i) => {
                  const x = 20 + i * ((580 - 20) / (salesConfig.labels.length - 1));
                  return (
                    <text
                      key={i}
                      x={x}
                      y="170"
                      fill="#5e5e5e"
                      fontSize="10"
                      textAnchor="middle"
                    >
                      {lbl}
                    </text>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Section 3: Bar Chart */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
                03 • Redemption Performance
              </span>
              <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                Voucher Usage Over Time
              </h2>
            </div>
            <div className="flex items-center gap-1 bg-[#faf8f5] p-1 rounded-xl border border-[#e7e5e4] self-start sm:self-auto">
              {(["daily", "weekly", "monthly"] as const).map((ug) => (
                <button
                  key={ug}
                  type="button"
                  onClick={() => setUsageGranularity(ug)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${
                    usageGranularity === ug
                      ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                      : "text-[#5e5e5e] hover:text-[#0c0a09]"
                  }`}
                >
                  {ug}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#5e5e5e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0c0a09]"></span>
              <span>Value Used (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#cec5bf]"></span>
              <span>Redemptions</span>
            </span>
          </div>

          <div className="w-full h-56 flex items-end justify-between gap-2 pt-6 pb-2 px-2">
            {usageBars.map((bar, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full flex items-end justify-center gap-1 h-36">
                  <div
                    className="w-3 bg-[#0c0a09] rounded-t-sm transition-all duration-300"
                    style={{ height: `${bar.valuePct}%` }}
                    title={`Value Used: ${bar.valuePct}%`}
                  ></div>
                  <div
                    className="w-3 bg-[#cec5bf] rounded-t-sm transition-all duration-300"
                    style={{ height: `${bar.countPct}%` }}
                    title={`Redemptions: ${bar.countPct}%`}
                  ></div>
                </div>
                <span className="text-[11px] text-[#5e5e5e] font-medium">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4 & 9: VOUCHER STATUS BREAKDOWN & REDEMPTION CHANNEL */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 4: Donut Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              04 • Voucher Status Breakdown
            </span>
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Distribution of 120 Issued Vouchers
            </h2>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-40 h-40 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" fill="none" r="38" stroke="#faf8f5" strokeWidth="14" />
                {/* Available 43.3% */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#0c0a09"
                  strokeDasharray="103.4 238.7"
                  strokeDashoffset="0"
                  strokeWidth="14"
                />
                {/* Partially Used 28.3% */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#5e5e5e"
                  strokeDasharray="67.5 238.7"
                  strokeDashoffset="-103.4"
                  strokeWidth="14"
                />
                {/* Fully Used 23.3% */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#928c8a"
                  strokeDasharray="55.6 238.7"
                  strokeDashoffset="-170.9"
                  strokeWidth="14"
                />
                {/* Expired 3.3% */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#ba1a1a"
                  strokeDasharray="7.9 238.7"
                  strokeDashoffset="-226.5"
                  strokeWidth="14"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">120</span>
                <span className="text-[11px] text-[#5e5e5e]">Total</span>
              </div>
            </div>

            <div className="flex-1 w-full grid grid-cols-1 gap-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09]"></span>
                  <span className="text-[#0c0a09]">Available</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  52 <span className="text-[#5e5e5e] font-normal">(43.3%)</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5e5e5e]"></span>
                  <span className="text-[#0c0a09]">Partially Used</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  34 <span className="text-[#5e5e5e] font-normal">(28.3%)</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#928c8a]"></span>
                  <span className="text-[#0c0a09]">Fully Used</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  28 <span className="text-[#5e5e5e] font-normal">(23.3%)</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a]"></span>
                  <span className="text-[#ba1a1a]">Expired</span>
                </span>
                <span className="font-semibold text-[#ba1a1a]">
                  4 <span className="font-normal">(3.3%)</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#e7e5e4]"></span>
                  <span className="text-[#5e5e5e]">Cancelled</span>
                </span>
                <span className="font-semibold text-[#5e5e5e]">
                  2 <span className="font-normal">(1.7%)</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 9: Redemption Channel */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              09 • Redemption Channel
            </span>
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              POS vs QR Ordering
            </h2>
          </div>
          <div className="flex flex-col gap-4 my-auto">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#0c0a09] font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">point_of_sale</span>
                  Cashier POS Redemptions
                </span>
                <span className="font-bold text-[#0c0a09]">64%</span>
              </div>
              <div className="w-full h-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-full overflow-hidden">
                <div className="h-full bg-[#0c0a09] rounded-full" style={{ width: "64%" }}></div>
              </div>
              <span className="text-[11px] text-[#5e5e5e]">58 redemptions • ₹1,28,000</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#0c0a09] font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">qr_code_scanner</span>
                  QR Ordering Redemptions
                </span>
                <span className="font-bold text-[#0c0a09]">36%</span>
              </div>
              <div className="w-full h-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-full overflow-hidden">
                <div className="h-full bg-[#5e5e5e] rounded-full" style={{ width: "36%" }}></div>
              </div>
              <span className="text-[11px] text-[#5e5e5e]">32 redemptions • ₹72,000</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] text-xs text-[#5e5e5e]">
            Cashier POS remains the primary redemption channel across all branches.
          </div>
        </div>
      </section>

      {/* SECTION 5 & 6: CUSTOMER PURCHASE INSIGHTS & GIFTING PERFORMANCE */}
      <section className="flex flex-col gap-6">
        {/* Customer Purchase Insights */}
        <div className="flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            05 • Customer Purchase Insights
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Unique Buyers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">104</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Repeat Buyers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">16</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Purchased as Gifts</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">48</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Gift Recipients</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">45</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs col-span-2 sm:col-span-1">
              <span className="text-[11px] text-[#5e5e5e]">Avg. Purchase Value</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">₹4,500</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Mobile Number</th>
                  <th className="py-3 px-4">Vouchers Purchased</th>
                  <th className="py-3 px-4">Total Paid</th>
                  <th className="py-3 px-4">Purchase Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {CUSTOMER_PURCHASES.map((cp, idx) => (
                  <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0c0a09]">{cp.name}</td>
                    <td className="py-3 px-4 font-mono text-[#5e5e5e]">{cp.mobile}</td>
                    <td className="py-3 px-4">{cp.purchased}</td>
                    <td className="py-3 px-4 font-mono font-medium text-[#0c0a09]">{cp.totalPaid}</td>
                    <td className="py-3 px-4 text-[#5e5e5e]">{cp.date}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onShowToast?.(`Viewing details for ${cp.name}`, "info")}
                        className="text-[#0c0a09] font-medium hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Gifting Performance */}
        <div className="flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            06 • Gifting Performance
          </span>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Total Gifted Vouchers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">48</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Purchased for Self</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">72</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Total Recipients</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">45</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Gifted Vouchers Redeemed</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">29</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Buyer Name</th>
                  <th className="py-3 px-4">Recipient Name</th>
                  <th className="py-3 px-4">Recipient Mobile</th>
                  <th className="py-3 px-4">Voucher Code</th>
                  <th className="py-3 px-4">Purchase Date</th>
                  <th className="py-3 px-4">Voucher Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {GIFTING_LIST.map((gift, idx) => (
                  <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0c0a09]">{gift.buyer}</td>
                    <td className="py-3 px-4 text-[#0c0a09]">{gift.recipient}</td>
                    <td className="py-3 px-4 font-mono text-[#5e5e5e]">{gift.recipientMobile}</td>
                    <td className="py-3 px-4 font-mono text-xs">{gift.code}</td>
                    <td className="py-3 px-4 text-[#5e5e5e]">{gift.date}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${gift.statusClass}`}>
                        {gift.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 7 & 8: BRANCH-WISE PERFORMANCE & ORDER TYPE PERFORMANCE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            07 • Branch-Wise Performance
          </span>
          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Branch Name</th>
                  <th className="py-3 px-4">Vouchers Redeemed</th>
                  <th className="py-3 px-4">Total Amount Used</th>
                  <th className="py-3 px-4">Customers Served</th>
                  <th className="py-3 px-4">Average Usage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {BRANCH_BREAKDOWNS.map((br, idx) => (
                  <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0c0a09]">{br.branch}</td>
                    <td className="py-3 px-4">{br.redeemed}</td>
                    <td className="py-3 px-4 font-mono font-medium text-[#0c0a09]">{br.amountUsed}</td>
                    <td className="py-3 px-4 text-[#5e5e5e]">{br.customers}</td>
                    <td className="py-3 px-4 font-mono text-[#5e5e5e]">{br.avgUsage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            08 • Order Type Performance
          </span>
          <div className="flex flex-col gap-3">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">restaurant</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Dine-in</div>
                  <div className="text-[11px] text-[#5e5e5e]">62 redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">₹1,42,000</div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">takeout_dining</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Takeaway</div>
                  <div className="text-[11px] text-[#5e5e5e]">18 redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">₹38,000</div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">delivery_dining</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Delivery</div>
                  <div className="text-[11px] text-[#5e5e5e]">10 redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">₹20,000</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 10: ISSUED VOUCHER LIST */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            10 • Issued Voucher List
          </span>
          <span className="text-[11px] text-[#5e5e5e]">Showing 4 of 120 vouchers</span>
        </div>
        <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                <th className="py-3 px-4">Voucher Code</th>
                <th className="py-3 px-4">Purchased By</th>
                <th className="py-3 px-4">Gifted To</th>
                <th className="py-3 px-4">Original Value</th>
                <th className="py-3 px-4">Amount Used</th>
                <th className="py-3 px-4">Remaining</th>
                <th className="py-3 px-4">Purchase Date</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60">
              {ISSUED_VOUCHERS.map((vch, idx) => (
                <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0c0a09]">{vch.code}</td>
                  <td className="py-3 px-4 text-[#0c0a09]">{vch.purchasedBy}</td>
                  <td className="py-3 px-4 text-[#5e5e5e]">{vch.giftedTo}</td>
                  <td className="py-3 px-4 font-mono">{vch.originalValue}</td>
                  <td className="py-3 px-4 font-mono text-[#5e5e5e]">{vch.amountUsed}</td>
                  <td className="py-3 px-4 font-mono font-semibold text-[#0c0a09]">{vch.remaining}</td>
                  <td className="py-3 px-4 text-[#5e5e5e]">{vch.purchaseDate}</td>
                  <td className="py-3 px-4 text-[#5e5e5e]">{vch.expiryDate}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${vch.badgeClass}`}>
                      {vch.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 11: REDEMPTION HISTORY */}
      <section className="flex flex-col gap-3">
        <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
          11 • Redemption History
        </span>
        <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                <th className="py-3 px-4">Voucher Code</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Order Number</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Order Type</th>
                <th className="py-3 px-4">Amount Used</th>
                <th className="py-3 px-4">Remaining Balance</th>
                <th className="py-3 px-4">Date &amp; Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60">
              {REDEMPTION_HISTORY.map((rh, idx) => (
                <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0c0a09]">{rh.code}</td>
                  <td className="py-3 px-4 text-[#0c0a09]">{rh.customer}</td>
                  <td className="py-3 px-4 font-mono text-[#5e5e5e]">{rh.orderNo}</td>
                  <td className="py-3 px-4 text-[#0c0a09]">{rh.branch}</td>
                  <td className="py-3 px-4 text-[#5e5e5e]">{rh.orderType}</td>
                  <td className="py-3 px-4 font-mono font-semibold text-[#0c0a09]">{rh.amountUsed}</td>
                  <td className="py-3 px-4 font-mono text-[#5e5e5e]">{rh.remaining}</td>
                  <td className="py-3 px-4 text-[#5e5e5e]">{rh.dateTime}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 12 & 13: OFFER ACTIVITY HISTORY & PERFORMANCE INSIGHTS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 12: Timeline */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            12 • Offer Activity History
          </span>
          <div className="flex flex-col gap-4 relative pl-3 border-l-2 border-[#e7e5e4] ml-2">
            {ACTIVITY_TIMELINE.map((act, idx) => (
              <div key={idx} className="flex flex-col gap-0.5 relative">
                <span className="absolute -left-[19px] top-1 w-3 h-3 rounded-full bg-white border-2 border-[#0c0a09]"></span>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#0c0a09]">{act.title}</span>
                  <span className="text-[11px] text-[#5e5e5e]">{act.time}</span>
                </div>
                <span className="text-xs text-[#5e5e5e]">{act.actor}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Section 13: Performance Insights */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            13 • Performance Insights
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {PERFORMANCE_INSIGHTS.map((ins, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-4 border shadow-xs flex flex-col gap-1 ${
                  ins.isWarning
                    ? "bg-[#ffdad6]/30 border-[#ffdad6]"
                    : "bg-white border-[#e7e5e4]"
                }`}
              >
                <span className="text-[11px] text-[#5e5e5e]">{ins.label}</span>
                <span
                  className={`font-garamond text-base sm:text-lg font-bold ${
                    ins.isWarning ? "text-[#ba1a1a]" : "text-[#0c0a09]"
                  }`}
                >
                  {ins.headline}
                </span>
                <span className="text-xs text-[#5e5e5e]">{ins.subtext}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
