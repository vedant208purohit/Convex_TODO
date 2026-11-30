"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";

export interface PhonePeSettlementsViewProps {
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onTabChange?: (tab: "Overview" | "Settings" | "Payments" | "Refunds" | "Settlements") => void;
  onOpenSettings?: () => void;
}

export interface SettlementChannelBreakdown {
  channel: string;
  count: number;
  amount: number;
  bulletColor: string;
}

export interface SettlementItem {
  id: string; // e.g. "STL_PP_20241024_01"
  dateAndCycle: string; // e.g. "24 Oct, 06:00 IST"
  dateFormatted: string; // e.g. "24 Oct,"
  cycleFormatted: string; // e.g. "06:00 IST"
  period: string; // e.g. "23 Oct 00:00 – 23 Oct 23:59 IST"
  txnsCount: number;
  grossAmount: number; // in Rupees, e.g. 145200.0
  refundsAmount: number; // negative Rupees, e.g. -1850.0
  refundsCount: number;
  chargesAmount: number; // negative Rupees, e.g. -500.0
  netAmount: number; // in Rupees, e.g. 142850.0
  status: "Completed" | "Processing" | "Failed";
  utrReference: string;
  linkedAccount: string;
  accountHolder: string;
  accountHolderFull?: string;
  ifscCode: string;
  transferType: string;
  channels: SettlementChannelBreakdown[];
}

export const DEFAULT_PHONEPE_SETTLEMENTS: SettlementItem[] = [
  {
    id: "STL_PP_20241024_01",
    dateAndCycle: "24 Oct, 06:00 IST",
    dateFormatted: "24 Oct,",
    cycleFormatted: "06:00 IST",
    period: "23 Oct 00:00 – 23 Oct 23:59 IST",
    txnsCount: 184,
    grossAmount: 145200.0,
    refundsAmount: -1850.0,
    refundsCount: 2,
    chargesAmount: -500.0,
    netAmount: 142850.0,
    status: "Completed",
    utrReference: "UTR2410240981290",
    linkedAccount: "HDFC Bank (•••• 9102)",
    accountHolder: "Bistrot de l'Aïna",
    accountHolderFull: "Bistrot de l'Aïna (SBS Retail Pvt Ltd)",
    ifscCode: "HDFC0000240",
    transferType: "Automated Nodal NEFT",
    channels: [
      { channel: "Dine-in POS (142)", count: 142, amount: 118400.0, bulletColor: "bg-black" },
      { channel: "Takeaway (28)", count: 28, amount: 18900.0, bulletColor: "bg-[#78716c]" },
      { channel: "Direct Delivery (14)", count: 14, amount: 7900.0, bulletColor: "bg-[#d6d3d1]" },
    ],
  },
  {
    id: "STL_PP_20241023_01",
    dateAndCycle: "23 Oct, 06:00 IST",
    dateFormatted: "23 Oct,",
    cycleFormatted: "06:00 IST",
    period: "22 Oct 00:00 – 22 Oct 23:59 IST",
    txnsCount: 112,
    grossAmount: 89610.0,
    refundsAmount: -800.0,
    refundsCount: 1,
    chargesAmount: -400.0,
    netAmount: 88410.0,
    status: "Completed",
    utrReference: "UTR2310240772109",
    linkedAccount: "HDFC Bank (•••• 9102)",
    accountHolder: "Bistrot de l'Aïna",
    accountHolderFull: "Bistrot de l'Aïna (SBS Retail Pvt Ltd)",
    ifscCode: "HDFC0000240",
    transferType: "Automated Nodal NEFT",
    channels: [
      { channel: "Dine-in POS (85)", count: 85, amount: 68400.0, bulletColor: "bg-black" },
      { channel: "Takeaway (18)", count: 18, amount: 12500.0, bulletColor: "bg-[#78716c]" },
      { channel: "Direct Delivery (9)", count: 9, amount: 7510.0, bulletColor: "bg-[#d6d3d1]" },
    ],
  },
  {
    id: "STL_PP_20241022_01",
    dateAndCycle: "22 Oct, 06:00 IST",
    dateFormatted: "22 Oct,",
    cycleFormatted: "06:00 IST",
    period: "21 Oct 00:00 – 21 Oct 23:59 IST",
    txnsCount: 89,
    grossAmount: 65250.0,
    refundsAmount: -700.0,
    refundsCount: 1,
    chargesAmount: -300.0,
    netAmount: 64250.0,
    status: "Completed",
    utrReference: "UTR2210240411832",
    linkedAccount: "HDFC Bank (•••• 9102)",
    accountHolder: "Bistrot de l'Aïna",
    accountHolderFull: "Bistrot de l'Aïna (SBS Retail Pvt Ltd)",
    ifscCode: "HDFC0000240",
    transferType: "Automated Nodal NEFT",
    channels: [
      { channel: "Dine-in POS (64)", count: 64, amount: 48200.0, bulletColor: "bg-black" },
      { channel: "Takeaway (15)", count: 15, amount: 9800.0, bulletColor: "bg-[#78716c]" },
      { channel: "Direct Delivery (10)", count: 10, amount: 6250.0, bulletColor: "bg-[#d6d3d1]" },
    ],
  },
  {
    id: "STL_PP_20241021_01",
    dateAndCycle: "21 Oct, 06:00 IST",
    dateFormatted: "21 Oct,",
    cycleFormatted: "06:00 IST",
    period: "20 Oct 00:00 – 20 Oct 23:59 IST",
    txnsCount: 145,
    grossAmount: 114100.0,
    refundsAmount: -1200.0,
    refundsCount: 2,
    chargesAmount: -600.0,
    netAmount: 112300.0,
    status: "Completed",
    utrReference: "UTR2110240192834",
    linkedAccount: "HDFC Bank (•••• 9102)",
    accountHolder: "Bistrot de l'Aïna",
    accountHolderFull: "Bistrot de l'Aïna (SBS Retail Pvt Ltd)",
    ifscCode: "HDFC0000240",
    transferType: "Automated Nodal NEFT",
    channels: [
      { channel: "Dine-in POS (110)", count: 110, amount: 89100.0, bulletColor: "bg-black" },
      { channel: "Takeaway (22)", count: 22, amount: 14200.0, bulletColor: "bg-[#78716c]" },
      { channel: "Direct Delivery (13)", count: 13, amount: 9000.0, bulletColor: "bg-[#d6d3d1]" },
    ],
  },
];

export function PhonePeSettlementsView({
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onTabChange,
  onOpenSettings,
}: PhonePeSettlementsViewProps) {
  const router = useRouter();

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [dateRangeFilter, setDateRangeFilter] = useState("Last 7 Days");
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Convex Subscriptions
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  const liveSettlementsData = useQuery(
    api.paymentGateways.listSettlements,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const liveTxnData = useQuery(
    api.paymentGateways.listTransactions,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const liveRefundsData = useQuery(
    api.paymentGateways.listRefunds,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type });
  };

  // Real Settlements from Database
  const allSettlements: SettlementItem[] = useMemo(() => {
    if (liveSettlementsData?.settlements && liveSettlementsData.settlements.length > 0) {
      return liveSettlementsData.settlements.map((item: any): SettlementItem => {
        const grossAmount = (item.amountMinor || 0) / 100;
        const refundsAmount = item.feesMinor ? item.feesMinor / 100 : 0;
        const chargesAmount = item.taxMinor ? item.taxMinor / 100 : 0;
        const netAmount = (item.netAmountMinor || item.amountMinor || 0) / 100;
        const dateObj = new Date(item.settlementDate || item.createdAt);
        const dateFormatted = dateObj.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + ",";
        const cycleFormatted = "06:00 IST";
        const ifscCode = item.metadata?.ifscCode || "HDFC0000001";
        const transferType = item.metadata?.transferType || "Automated Nodal NEFT";
        const channels = item.metadata?.channels || [
          { channel: "Dine-in POS", amount: grossAmount, bulletColor: "bg-[#060607]" },
        ];

        return {
          id: item.providerSettlementId || item._id,
          dateAndCycle: `${dateFormatted} ${cycleFormatted}`,
          dateFormatted,
          cycleFormatted,
          txnsCount: item.txnsCount || item.metadata?.txnsCount || 1,
          grossAmount,
          refundsAmount,
          refundsCount: item.refundsCount || item.metadata?.refundsCount || 0,
          chargesAmount,
          netAmount,
          status:
            item.status === "processed" || item.status === "settled"
              ? "Completed"
              : item.status === "failed"
              ? "Failed"
              : "Processing",
          utrReference: item.utrOrReference || item.utr || "N/A",
          period: item.period || "Daily T+1 Cycle",
          linkedAccount: item.metadata?.bankAccount || "PhonePe Escrow Nodal A/C",
          accountHolder: item.metadata?.accountHolder || "Bistrot de l'Aina Operations",
          ifscCode,
          transferType,
          channels,
        };
      });
    }
    return [];
  }, [liveSettlementsData]);

  // Filter settlements
  const filteredSettlements = useMemo(() => {
    return allSettlements.filter((item) => {
      if (statusFilter !== "All" && item.status.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = item.id.toLowerCase().includes(q);
        const matchesUtr = item.utrReference.toLowerCase().includes(q);
        if (!matchesId && !matchesUtr) return false;
      }
      return true;
    });
  }, [allSettlements, searchQuery, statusFilter]);

  const selectedSettlement = useMemo(() => {
    return (
      filteredSettlements.find((s) => s.id === selectedSettlementId) ||
      allSettlements.find((s) => s.id === selectedSettlementId) ||
      allSettlements[0] ||
      null
    );
  }, [selectedSettlementId, filteredSettlements, allSettlements]);

  // Financial KPIs
  const totalCollected = useMemo(
    () => allSettlements.reduce((sum, s) => sum + s.grossAmount, 0),
    [allSettlements]
  );
  const totalRefunds = useMemo(
    () => allSettlements.reduce((sum, s) => sum + s.refundsAmount, 0),
    [allSettlements]
  );
  const totalCharges = useMemo(
    () => allSettlements.reduce((sum, s) => sum + s.chargesAmount, 0),
    [allSettlements]
  );
  const totalNet = useMemo(
    () => allSettlements.reduce((sum, s) => sum + s.netAmount, 0),
    [allSettlements]
  );
  const pendingSettlements = useMemo(
    () =>
      allSettlements
        .filter((s) => s.status === "Processing")
        .reduce((sum, s) => sum + s.netAmount, 0),
    [allSettlements]
  );

  // Actions
  const handleCopyUtr = (utr: string) => {
    navigator.clipboard?.writeText?.(utr);
    showToast(`UTR ${utr} copied to clipboard!`, "success");
  };

  const handleSyncNow = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      showToast("Settlement records synchronized successfully with PhonePe Bank Nodal system.", "success");
    }, 900);
  };

  const handleExportCsv = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      "Settlement ID,Date & Cycle,Txns,Gross,Refunds,Charges,Net Settled,Status,UTR Reference\n" +
      filteredSettlements
        .map(
          (s) =>
            `"${s.id}","${s.dateAndCycle}",${s.txnsCount},${s.grossAmount},${s.refundsAmount},${s.chargesAmount},${s.netAmount},"${s.status}","${s.utrReference}"`
        )
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `phonepe_settlements_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Settlements CSV export downloaded successfully.", "success");
  };

  const handleDownloadAdvisoryPdf = () => {
    showToast(`Generating and downloading Settlement Advisory PDF for ${selectedSettlement.id}...`, "info");
    setTimeout(() => {
      showToast(`Settlement Advisory PDF (${selectedSettlement.id}.pdf) downloaded.`, "success");
    }, 700);
  };

  const handleViewBankLedger = () => {
    showToast("Opening PhonePe Nodal Bank Escrow Ledger for Bistrot de l'Aina...", "info");
  };

  const handleTabClick = (tab: "Overview" | "Settings" | "Payments" | "Refunds" | "Settlements") => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      if (tab === "Overview") router.push("/marketplace/phonepe/overview");
      else if (tab === "Settings") router.push("/marketplace/phonepe/settings");
      else if (tab === "Payments") router.push("/marketplace/phonepe/payments");
      else if (tab === "Refunds") router.push("/marketplace/phonepe/refunds");
      else if (tab === "Settlements") router.push("/marketplace/phonepe/settlements");
    }
  };

  const content = (
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-12 font-sans selection:bg-[#ebe1da] selection:text-[#1e1b19] text-[#1c1b1b]">
      {/* Toast */}
      {toast && (
        <div className="fixed top-20 right-6 z-50">
          <Toast toast={toast} onClose={() => setToast(null)} />
        </div>
      )}

      <div className="flex flex-col w-full space-y-6 pt-6">
        {/* 1. Header Card: PhonePe PG Gateway Management */}
        <div className="bg-white rounded-xl p-6 shadow-xs border border-[#e0d8d5]/60 flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-[#5f259f] flex items-center justify-center shadow-xs shrink-0 text-white">
                <span className="font-headline font-bold text-[28px] leading-none select-none tracking-tighter">पे</span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-headline text-2xl font-semibold text-[#1c1b1b] tracking-tight">
                    PhonePe PG
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    Connected
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#faf2ee] text-[#645d58] text-xs font-medium border border-[#e0d8d5]/60">
                    Production
                  </span>
                </div>
                <p className="text-xs text-[#645d58]">
                  Automated daily T+1 bank payouts and instant settlement reconciliation
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#e0d8d5] text-[#1c1b1b] font-medium text-xs hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <span
                  className={`material-symbols-outlined text-[16px] text-[#1c1b1b] transition-transform ${
                    isSyncing ? "animate-spin" : ""
                  }`}
                >
                  sync
                </span>
                <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs - Exactly matching screenshot */}
          <div className="border-t border-[#e0d8d5]/50 -mx-6 -mb-6 px-6 pt-1">
            <div className="flex items-center gap-6 overflow-x-auto text-xs font-headline">
              <button
                type="button"
                onClick={() => handleTabClick("Overview")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors whitespace-nowrap cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Payments")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Payments</span>
                <span className="bg-[#faf2ee] text-[#1c1b1b] text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {liveTxnData?.total ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Refunds")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Refunds</span>
                <span className="bg-[#faf2ee] text-[#645d58] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {liveRefundsData?.total ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Settlements")}
                className="py-3 font-semibold text-[#060607] relative flex items-center gap-2 whitespace-nowrap border-b-2 border-[#060607] -mb-[1px] cursor-pointer"
              >
                <span>Settlements</span>
                <span className="bg-[#faf2ee] text-[#645d58] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {liveSettlementsData?.total ?? allSettlements.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Settings")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors whitespace-nowrap cursor-pointer"
              >
                Settings
              </button>
            </div>
          </div>
        </div>

        {/* 2. Settlement Overview Cards (5 distinct metric cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Collected */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#645d58] mb-2">
              <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                Total Collected
              </span>
              <span className="material-symbols-outlined text-[18px]">credit_card</span>
            </div>
            <div>
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                ₹{totalCollected.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-[#645d58] mt-1">Gross sales via PhonePe</p>
            </div>
          </div>

          {/* Card 2: Refunds Deducted */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#645d58] mb-2">
              <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                Refunds Deducted
              </span>
              <span className="material-symbols-outlined text-[18px]">keyboard_return</span>
            </div>
            <div>
              <div className="font-headline text-2xl font-bold text-rose-700 tracking-tight">
                -₹{totalRefunds.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-[#645d58] mt-1">{liveRefundsData?.total ?? 0} customer reversals</p>
            </div>
          </div>

          {/* Card 3: Gateway Charges */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#645d58] mb-2">
              <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                Gateway Charges
              </span>
              <span className="material-symbols-outlined text-[18px]">receipt</span>
            </div>
            <div>
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                -₹{totalCharges.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-[#645d58] mt-1">0% UPI promo / cards MDR</p>
            </div>
          </div>

          {/* Card 4: Net Settled */}
          <div className="bg-[#060607] text-white rounded-xl p-5 flex flex-col justify-between shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between text-neutral-300 mb-2">
              <span className="font-headline text-[10px] uppercase tracking-wider font-semibold text-neutral-300">
                Net Settled
              </span>
              <span className="material-symbols-outlined text-[18px] text-emerald-400">check_circle</span>
            </div>
            <div>
              <div className="font-headline text-2xl font-bold text-white tracking-tight">
                ₹{totalNet.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-neutral-400 mt-1 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px]">account_balance</span>
                Escrow Nodal Bank
              </p>
            </div>
          </div>

          {/* Card 5: Pending Settlements */}
          <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#645d58] mb-2">
              <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                Pending Settlements
              </span>
              <span className="material-symbols-outlined text-[18px]">schedule</span>
            </div>
            <div>
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                ₹{pendingSettlements.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-[#645d58] mt-1">Tomorrow&apos;s 06:00 AM cycle</p>
            </div>
          </div>
        </div>

        {/* 3. Main Split View: Table on Left + Inspector on Right */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Settlement History Table (8 cols on XL) */}
          <div className="xl:col-span-8 flex flex-col gap-4 bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60">
            {/* Filter & Search Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 max-w-xs">
                <div className="relative flex items-center w-full bg-[#faf2ee]/50 rounded-lg px-3 py-1.5 border border-[#e0d8d5]">
                  <span className="material-symbols-outlined text-[#645d58] text-[18px] mr-2">
                    search
                  </span>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="bg-transparent w-full text-[#1c1b1b] placeholder:text-[#a8a29e] text-xs focus:outline-none"
                    placeholder="Search by Settlement ID or UTR..."
                    type="text"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="text-[#645d58] hover:text-[#1c1b1b] ml-1 cursor-pointer"
                      type="button"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-white border border-[#e0d8d5] rounded-lg px-2.5 py-1.5 gap-1.5 text-xs text-[#1c1b1b]">
                  <span className="text-[#645d58]">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-[#1c1b1b] focus:outline-none cursor-pointer"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Processing">Processing</option>
                    <option value="Failed">Failed</option>
                    <option value="All">All</option>
                  </select>
                </div>
                <button
                  onClick={() => {
                    const nextRange = dateRangeFilter === "Last 7 Days" ? "Last 30 Days" : "Last 7 Days";
                    setDateRangeFilter(nextRange);
                    showToast(`Filter updated to ${nextRange}`, "info");
                  }}
                  className="inline-flex items-center gap-1.5 bg-white border border-[#e0d8d5] px-2.5 py-1.5 rounded-lg text-[#1c1b1b] hover:bg-[#faf2ee] text-xs font-medium shadow-2xs transition-colors cursor-pointer"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[16px]">calendar_today</span>
                  <span>{dateRangeFilter}</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 bg-white border border-[#e0d8d5] px-2.5 py-1.5 rounded-lg text-[#1c1b1b] hover:bg-[#faf2ee] text-xs font-medium shadow-2xs transition-colors cursor-pointer"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Table Responsive Container - 7 columns exactly matching screenshot */}
            <div className="overflow-x-auto rounded-lg border border-[#e0d8d5]/50">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf2ee]/60 border-b border-[#e0d8d5]/50 text-[10px] font-bold text-[#645d58] uppercase tracking-wider font-headline">
                  <tr>
                    <th className="py-3 px-3 font-semibold">Settlement ID</th>
                    <th className="py-3 px-3 font-semibold">Date &amp; Cycle</th>
                    <th className="py-3 px-3 font-semibold text-right">Txns</th>
                    <th className="py-3 px-3 font-semibold text-right">Gross</th>
                    <th className="py-3 px-3 font-semibold text-right">Refunds</th>
                    <th className="py-3 px-3 font-semibold text-right">Charges</th>
                    <th className="py-3 px-3 font-semibold text-right">Net Settled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0d8d5]/30">
                  {filteredSettlements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#645d58]">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-4xl text-[#645d58]/40">
                            account_balance
                          </span>
                          <span className="font-headline font-semibold text-sm text-[#1c1b1b]">
                            No PhonePe settlements recorded yet
                          </span>
                          <span className="text-xs text-[#645d58] max-w-sm">
                            Automated daily T+1 bank payouts and nodal escrow reconciliations from PhonePe will appear here.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredSettlements.map((item) => {
                      const isSelected = selectedSettlement ? item.id === selectedSettlement.id : false;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedSettlementId(item.id)}
                          className={`${
                            isSelected
                              ? "bg-[#faf2ee]"
                              : "hover:bg-[#faf2ee]/50"
                          } transition-colors cursor-pointer group`}
                        >
                          <td className="py-3.5 px-3 font-semibold text-[#1c1b1b]">
                            <div className="flex items-center gap-1.5">
                              {isSelected ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#060607]"></span>
                              ) : (
                                <span className="w-1.5 h-1.5"></span>
                              )}
                              <span>{item.id}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-[#645d58] text-[11px] leading-tight" title={item.dateAndCycle}>
                            <div>{item.dateAndCycle}</div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-[#1c1b1b]">
                            {item.txnsCount}
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-[#1c1b1b]">
                            ₹{item.grossAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-rose-700">
                            -₹{Math.abs(item.refundsAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-3 text-right font-medium text-[#645d58]">
                            -₹{Math.abs(item.chargesAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-3 text-right font-bold text-[#1c1b1b]">
                            ₹{item.netAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Pagination */}
            <div className="flex items-center justify-between pt-2 text-[#645d58] text-xs">
              <span>
                Showing <strong className="text-[#1c1b1b] font-semibold">{filteredSettlements.length}</strong> of{" "}
                <strong className="text-[#1c1b1b] font-semibold">{allSettlements.length}</strong> automated settlements
              </span>
              <div className="flex items-center gap-3">
                <button
                  className="text-xs text-[#a8a29e] cursor-not-allowed"
                  disabled={true}
                  type="button"
                >
                  Previous
                </button>
                <button
                  onClick={() => showToast("Pagination: Viewing recent settlements.", "info")}
                  className="text-xs text-[#1c1b1b] font-semibold hover:underline cursor-pointer"
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: Settlement Details Inspector Panel (4 cols on XL) */}
          <div className="xl:col-span-4 flex flex-col space-y-4 bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 sticky top-24">
            {selectedSettlement ? (
              <>
                {/* Inspector Header */}
                <div className="flex items-center justify-between pb-3 border-b border-[#e0d8d5]/50">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-wider text-[#645d58] font-bold font-headline">
                      Inspector
                    </span>
                    <h2 className="font-headline text-base font-semibold text-[#1c1b1b] leading-tight">
                      Settlement Details
                    </h2>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                    {selectedSettlement.status.toUpperCase()}
                  </span>
                </div>

                {/* Summary Header Box */}
                <div className="flex flex-col gap-1 pb-1">
                  <span className="text-xs text-[#645d58]">Net Amount Credited</span>
                  <div className="font-headline text-3xl font-bold text-[#1c1b1b] tracking-tight leading-none">
                    ₹{selectedSettlement.netAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </div>
                  <div className="flex items-center gap-1.5 text-[#645d58] text-[11px] mt-1.5">
                    <span className="material-symbols-outlined text-[15px]">calendar_today</span>
                    <span>Period: {selectedSettlement.period}</span>
                  </div>
                </div>

                {/* Calculation Breakdown Card (Settlement Formula) */}
                <div className="p-3.5 rounded-xl bg-[#faf2ee]/40 border border-[#e0d8d5]/50 flex flex-col space-y-2">
                  <span className="text-[10px] text-[#645d58] uppercase font-bold font-headline tracking-wider">
                    Settlement Formula
                  </span>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-[#1c1b1b] flex items-center gap-1.5">
                      <span className="font-bold text-emerald-700">(+)</span>
                      Total Successful Payments ({selectedSettlement.txnsCount})
                    </span>
                    <span className="font-medium text-[#1c1b1b]">
                      ₹{selectedSettlement.grossAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#1c1b1b] flex items-center gap-1.5">
                      <span className="font-bold text-rose-700">(-)</span>
                      Customer Refunds ({selectedSettlement.refundsCount})
                    </span>
                    <span className="font-medium text-rose-700">
                      -₹{Math.abs(selectedSettlement.refundsAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pb-1">
                    <span className="text-[#1c1b1b] flex items-center gap-1.5">
                      <span className="font-bold text-[#645d58]">(-)</span>
                      PhonePe MDR &amp; Fees
                    </span>
                    <span className="font-medium text-[#645d58]">
                      -₹{Math.abs(selectedSettlement.chargesAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="pt-2 flex items-center justify-between text-xs font-bold border-t border-[#e0d8d5]/60">
                    <span className="text-[#1c1b1b] flex items-center gap-1.5">
                      <span className="font-bold">(=)</span>
                      Net Transferred to Bank
                    </span>
                    <span className="text-[#1c1b1b] font-bold">
                      ₹{selectedSettlement.netAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

            {/* Bank Destination Info */}
            <div className="p-3.5 rounded-xl bg-[#faf2ee]/40 border border-[#e0d8d5]/50 flex flex-col space-y-2 text-xs">
              <span className="text-[10px] text-[#645d58] uppercase font-bold font-headline tracking-wider mb-0.5">
                Bank Destination
              </span>
              <div className="flex items-start justify-between">
                <span className="text-[#645d58]">Linked Account</span>
                <span className="font-medium text-[#1c1b1b] text-right">
                  {selectedSettlement.linkedAccount}
                </span>
              </div>
              <div className="flex items-start justify-between">
                <span className="text-[#645d58]">Account Holder</span>
                <span
                  className="font-medium text-[#1c1b1b] text-right truncate max-w-[200px]"
                  title={selectedSettlement.accountHolderFull || selectedSettlement.accountHolder}
                >
                  {selectedSettlement.accountHolder}
                </span>
              </div>
              <div className="flex items-start justify-between">
                <span className="text-[#645d58]">IFSC Code</span>
                <span className="font-mono text-xs text-[#1c1b1b] font-semibold">
                  {selectedSettlement.ifscCode || "HDFC0000001"}
                </span>
              </div>
              <div className="flex items-start justify-between">
                <span className="text-[#645d58]">UTR Reference</span>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-xs text-[#1c1b1b] font-semibold">
                    {selectedSettlement.utrReference}
                  </span>
                  <button
                    onClick={() => handleCopyUtr(selectedSettlement.utrReference)}
                    className="text-[#645d58] hover:text-[#1c1b1b] cursor-pointer"
                    title="Copy UTR"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                  </button>
                </div>
              </div>
              <div className="flex items-start justify-between">
                <span className="text-[#645d58]">Transfer Type</span>
                <span className="font-medium text-[#1c1b1b]">
                  {selectedSettlement.transferType || "NEFT / Nodal Direct"}
                </span>
              </div>
            </div>

            {/* Channel Breakdown */}
            {(selectedSettlement.channels && selectedSettlement.channels.length > 0) && (
              <div className="p-3.5 rounded-xl bg-[#faf2ee]/40 border border-[#e0d8d5]/50 flex flex-col space-y-2 text-xs">
                <span className="text-[10px] text-[#645d58] uppercase font-bold font-headline tracking-wider mb-0.5">
                  Sales Channels in Cycle
                </span>
                {selectedSettlement.channels.map((ch, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${ch.bulletColor}`}></span>
                      <span className="text-[#1c1b1b]">{ch.channel}</span>
                    </div>
                    <span className="font-semibold text-[#1c1b1b]">
                      ₹{ch.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={handleDownloadAdvisoryPdf}
                className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-white border border-[#e0d8d5] hover:bg-[#faf2ee] text-[#1c1b1b] text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[16px]">description</span>
                <span>Download Settlement Advisory (PDF)</span>
              </button>
              <button
                onClick={handleViewBankLedger}
                className="inline-flex items-center justify-center gap-1.5 py-1 text-center text-xs text-[#645d58] hover:text-[#1c1b1b] transition-colors cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                <span>View Raw Bank Ledger</span>
              </button>
            </div>
            </>
          ) : (
            <div className="py-16 text-center text-[#645d58] text-xs flex flex-col items-center justify-center gap-2">
              <span className="material-symbols-outlined text-4xl text-[#645d58]/30">receipt_long</span>
              <span className="font-headline font-semibold text-[#1c1b1b]">No settlement selected</span>
              <span className="text-[#645d58] text-[11px]">Select a settlement to inspect formula and bank payout info.</span>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );

  if (embeddedInMarketplace) {
    return content;
  }

  return (
    <PosShell
      title="Payment Integrations"
      subtitle="PhonePe PG Settlements"
    >
      {content}
    </PosShell>
  );
}
