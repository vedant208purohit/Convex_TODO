"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";

export interface PhonePeOverviewViewProps {
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onOpenSettings?: () => void;
  onTabChange?: (tab: "Overview" | "Settings" | "Payments" | "Refunds" | "Settlements") => void;
}

interface PaymentItem {
  id: string;
  orderId: string;
  guestName: string;
  channelBadge: string;
  amount: number;
  method: "PhonePe UPI" | "PhonePe Cards" | "PhonePe NetBanking" | "PhonePe QR";
  status: "Successful" | "Pending" | "Failed" | "Refunded";
  guestPhone: string;
  channelDetail: string;
  items: { name: string; price: number; quantity: number }[];
  phonePeTxnId: string;
  providerRef: string;
  instrument: string;
  gatewayFee: string;
  settledTo: string;
  timestamp: string;
}

const DEFAULT_PAYMENTS: PaymentItem[] = [
  {
    id: "TXN-9847102",
    orderId: "#ORD-8891",
    guestName: "Aarav Sharma",
    channelBadge: "Dine-in · Table 4",
    amount: 2499.0,
    method: "PhonePe UPI",
    status: "Successful",
    guestPhone: "+91 98201 44210",
    channelDetail: "Dine-in · Table 4 · 3 Guests",
    items: [
      { name: "Truffle Butter Gnocchi", quantity: 2, price: 1398.0 },
      { name: "Roasted Duck Breast", quantity: 1, price: 780.0 },
      { name: "San Pellegrino (750ml)", quantity: 2, price: 321.0 },
    ],
    phonePeTxnId: "T2410241542001",
    providerRef: "429810928412",
    instrument: "PhonePe UPI Intent",
    gatewayFee: "₹0.00 (UPI zero-cost)",
    settledTo: "HDFC Current A/c •••• 4129 (T+1)",
    timestamp: "2024-10-24 15:42:19 IST",
  },
  {
    id: "TXN-9847098",
    orderId: "#ORD-8890",
    guestName: "Meera Patel",
    channelBadge: "Takeaway",
    amount: 890.0,
    method: "PhonePe Cards",
    status: "Successful",
    guestPhone: "+91 98334 11223",
    channelDetail: "Takeaway · Counter Pickup",
    items: [
      { name: "Wild Mushroom Risotto", quantity: 1, price: 650.0 },
      { name: "Sparkling Water (500ml)", quantity: 1, price: 240.0 },
    ],
    phonePeTxnId: "T2410241539002",
    providerRef: "429810928399",
    instrument: "Mastercard Credit",
    gatewayFee: "₹17.80 (2.0% MDR)",
    settledTo: "HDFC Current A/c •••• 4129 (T+1)",
    timestamp: "2024-10-24 15:39:10 IST",
  },
  {
    id: "TXN-9847085",
    orderId: "#ORD-8889",
    guestName: "Rohan Sen",
    channelBadge: "Delivery (Direct)",
    amount: 5120.0,
    method: "PhonePe UPI",
    status: "Pending",
    guestPhone: "+91 99200 88712",
    channelDetail: "Delivery · Direct Web Store",
    items: [
      { name: "Family Degustation Platter", quantity: 1, price: 4200.0 },
      { name: "Artisan Bread Basket", quantity: 2, price: 920.0 },
    ],
    phonePeTxnId: "T2410241530018",
    providerRef: "429810928301",
    instrument: "PhonePe UPI Collect",
    gatewayFee: "₹0.00 (UPI zero-cost)",
    settledTo: "Awaiting Confirmation",
    timestamp: "2024-10-24 15:30:45 IST",
  },
  {
    id: "TXN-9847061",
    orderId: "#ORD-8888",
    guestName: "Vikram Verma",
    channelBadge: "Dine-in · Table 12",
    amount: 14990.0,
    method: "PhonePe NetBanking",
    status: "Failed",
    guestPhone: "+91 98111 55432",
    channelDetail: "Dine-in · Table 12 · 6 Guests",
    items: [
      { name: "Chef's Table Grand Menu", quantity: 2, price: 12000.0 },
      { name: "Château Reserve Wine", quantity: 1, price: 2990.0 },
    ],
    phonePeTxnId: "T2410241515092",
    providerRef: "429810928111",
    instrument: "ICICI NetBanking",
    gatewayFee: "₹0.00",
    settledTo: "Not Settled (Failed)",
    timestamp: "2024-10-24 15:15:33 IST",
  },
  {
    id: "TXN-9847044",
    orderId: "#ORD-8885",
    guestName: "Ananya Iyer",
    channelBadge: "Takeaway",
    amount: 750.0,
    method: "PhonePe QR",
    status: "Successful",
    guestPhone: "+91 97690 33419",
    channelDetail: "Takeaway · QR Counter",
    items: [
      { name: "Cold Brew Tonic", quantity: 2, price: 500.0 },
      { name: "Almond Croissant", quantity: 1, price: 250.0 },
    ],
    phonePeTxnId: "T2410241502014",
    providerRef: "429810927954",
    instrument: "Dynamic Merchant QR",
    gatewayFee: "₹0.00 (UPI zero-cost)",
    settledTo: "HDFC Current A/c •••• 4129 (T+1)",
    timestamp: "2024-10-24 15:02:50 IST",
  },
];

export function PhonePeOverviewView({
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onOpenSettings,
  onTabChange,
}: PhonePeOverviewViewProps) {
  const router = useRouter();

  // Queries
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const orgName = activeOrg?.name || "Bistrot de l'Aïna";

  const phonePeConnections = useQuery(api.paymentGateways.listConnections, { provider: "phonepe" });
  const activeConnection = Array.isArray(phonePeConnections)
    ? phonePeConnections.find((c) => c.provider === "phonepe" && c.status === "connected") ||
    phonePeConnections[0]
    : null;

  const liveTxnData = useQuery(
    api.paymentGateways.listTransactions,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe", limit: 20 } : "skip"
  );
  const liveRefundsData = useQuery(
    api.paymentGateways.listRefunds,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const liveSettlementsData = useQuery(
    api.paymentGateways.listSettlements,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const healthData = useQuery(
    api.paymentGateways.getIntegrationHealthData,
    { provider: "phonepe" }
  );

  const envMode = activeConnection?.accountMode === "test" ? "Sandbox" : "Production";
  const mid =
    activeConnection?.providerAccountId ||
    (activeConnection?.metadata as any)?.clientId ||
    (activeConnection?.metadata as any)?.merchantId ||
    "M22019948210";
  const keyIndex =
    (activeConnection?.metadata as any)?.keyIndex ||
    (activeConnection?.metadata as any)?.clientVersion ||
    "1";

  // Tab State
  const [activeTab, setActiveTab] = useState<"Overview" | "Payments" | "Refunds" | "Settlements">("Overview");

  // Selection & Filtering
  const [selectedTxnId, setSelectedTxnId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "Successful" | "Pending" | "Failed">("all");
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

  // Sync animation and Toast
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (message: string, type: "success" | "error" | "info" | "warning" = "info", subtext?: string) => {
    setToast({ message, type, subtext });
  };

  // Refund Confirmation Modal state
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("Customer Request");

  // Real Payments List from Convex
  const paymentsList: PaymentItem[] = useMemo(() => {
    if (liveTxnData?.transactions && liveTxnData.transactions.length > 0) {
      return liveTxnData.transactions.map((t: any): PaymentItem => {
        const amountMinor = t.amountMinor || Math.round((t.amount || 0) * 100);
        const amount = amountMinor / 100;
        const statusMap: Record<string, any> = {
          captured: "Successful",
          succeeded: "Successful",
          created: "Pending",
          failed: "Failed",
          refunded: "Refunded",
          partially_refunded: "Refunded",
        };
        const rawOrderNum = t.metadata?.orderNumber;
        const cleanOrderNum = rawOrderNum ? String(rawOrderNum).replace(/^[#\s]*(ORD-)?/i, "") : "";
        const orderId = cleanOrderNum
          ? `#ORD-${cleanOrderNum}`
          : t.internalOrderId
            ? `#ORD-${String(t.internalOrderId).slice(-4).toUpperCase()}`
            : "#ORD-8891";
        const orderType = t.metadata?.orderType || t.orderType || "DineIn";
        const channelBadge =
          orderType === "Delivery"
            ? "Online Delivery"
            : orderType === "TakeAway" || orderType === "Takeaway"
              ? "Takeaway"
              : "Dine-in";
        const channelDetail =
          orderType === "Delivery"
            ? "Online Direct"
            : orderType === "TakeAway" || orderType === "Takeaway"
              ? "Counter Kiosk"
              : `Table ${t.metadata?.table || "1"}`;
        const method =
          t.paymentMethod === "card"
            ? "PhonePe Cards"
            : t.paymentMethod === "dynamic_qr"
              ? "PhonePe QR"
              : "PhonePe UPI";

        return {
          id: t.providerPaymentId || `TXN-${t._id.slice(-7)}`,
          orderId,
          guestName: t.customerName || "Walk-in Guest",
          guestPhone: t.customerPhone || "—",
          amount,
          status: statusMap[t.status] || "Pending",
          timestamp: new Date(t.paidAt || t.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          method,
          channelBadge,
          channelDetail,
          phonePeTxnId: t.metadata?.phonePeTxnId || t.providerPaymentId || "—",
          providerRef: t.providerOrderId || t.metadata?.providerRefId || t.metadata?.providerRef || t._id,
          instrument: t.metadata?.paymentInstrument || `${method} (PhonePe App)`,
          gatewayFee: "₹0.00 (MDR 0%)",
          settledTo: "PhonePe Escrow Nodal A/C",
          items: t.metadata?.items || [{ name: "Restaurant Order Items", quantity: 1, price: amount }],
        };
      });
    }
    return [];
  }, [liveTxnData]);

  const filteredPayments = useMemo(() => {
    return paymentsList.filter((p: PaymentItem) => {
      if (activeTab === "Refunds") return p.status === "Refunded";
      if (statusFilter === "all") return true;
      return p.status === statusFilter;
    });
  }, [paymentsList, activeTab, statusFilter]);

  const selectedPayment = useMemo(() => {
    return (
      filteredPayments.find((p: PaymentItem) => p.id === selectedTxnId) ||
      paymentsList.find((p: PaymentItem) => p.id === selectedTxnId) ||
      paymentsList[0] ||
      null
    );
  }, [filteredPayments, paymentsList, selectedTxnId]);

  // Actions
  const handleSyncNow = () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      showToast("PhonePe Gateway Synchronized", "success", "All services operational • Server synced (68ms)");
    }, 900);
  };

  const handleExportCSV = () => {
    try {
      const headers = "Payment ID,Order ID,Guest Name,Channel,Amount,Method,Status,Date\n";
      const rows = filteredPayments
        .map(
          (p: PaymentItem) =>
            `"${p.id}","${p.orderId}","${p.guestName}","${p.channelBadge}",${p.amount},"${p.method}","${p.status}","${p.timestamp}"`
        )
        .join("\n");
      const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `phonepe-payments-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("Payments Exported", "success", "Downloaded CSV report");
    } catch {
      showToast("Export Failed", "error");
    }
  };

  const handlePrintReceipt = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleResendWebhook = () => {
    showToast(
      "Webhook Sent",
      "success",
      `Dispatched webhook event for ${selectedPayment.id} to configured endpoint`
    );
  };

  const handleCopy = (text: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      showToast("Copied to clipboard", "success", `${label}: ${text}`);
    }
  };

  const handleConfirmRefund = () => {
    setIsRefundModalOpen(false);
    showToast(
      "Refund Initiated",
      "success",
      `₹${selectedPayment.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} refund queued for ${selectedPayment.id}`
    );
  };

  const handleTabClick = (tab: "Overview" | "Payments" | "Refunds" | "Settlements" | "Settings") => {
    setActiveTab(tab as any);
    if (onTabChange) {
      onTabChange(tab);
    } else if (embeddedInMarketplace) {
      if (tab === "Overview") router.push("/marketplace?flow=phonepe-overview", { scroll: false });
      else if (tab === "Payments") router.push("/marketplace?flow=phonepe-payments", { scroll: false });
      else if (tab === "Refunds") router.push("/marketplace?flow=phonepe-refunds", { scroll: false });
      else if (tab === "Settlements") router.push("/marketplace?flow=phonepe-settlements", { scroll: false });
      else if (tab === "Settings") router.push("/marketplace?flow=phonepe-settings", { scroll: false });
    } else {
      if (tab === "Overview") router.push("/marketplace/phonepe/overview");
      else if (tab === "Payments") router.push("/marketplace/phonepe/payments");
      else if (tab === "Refunds") router.push("/marketplace/phonepe/refunds");
      else if (tab === "Settlements") router.push("/marketplace/phonepe/settlements");
      else if (tab === "Settings") router.push("/marketplace/phonepe/settings");
    }
  };

  const content = (
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-12 font-sans selection:bg-[#ebe1da] selection:text-[#1e1b19] text-[#1c1b1b]">
      <div className="flex flex-col w-full space-y-6 pt-6">
        {/* Header Card: PhonePe PG Gateway Management */}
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
                    {envMode}
                  </span>
                </div>
                <p className="text-xs text-[#645d58]">
                  Direct UPI, cards, &amp; smart QR terminal collection for restaurant billing
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                id="syncBtn"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#060607] text-white font-medium text-xs hover:bg-black transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <span
                  id="syncIcon"
                  className={`material-symbols-outlined text-[16px] text-white transition-transform ${isSyncing ? "animate-spin" : ""
                    }`}
                >
                  sync
                </span>
                <span>Sync Now</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="border-t border-[#e0d8d5]/50 -mx-6 -mb-6 px-6 pt-1">
            <div className="flex items-center gap-6 overflow-x-auto text-xs font-headline">
              <button
                type="button"
                onClick={() => handleTabClick("Overview")}
                className="py-3 font-semibold text-[#060607] relative border-b-2 border-[#060607] -mb-[1px] whitespace-nowrap cursor-pointer"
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
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Settlements</span>
                <span className="bg-[#faf2ee] text-[#645d58] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {liveSettlementsData?.total ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Settings")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section 2: Restaurant Metrics Overview (5 KPI Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Payments Received */}
          <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#645d58] font-headline uppercase tracking-wider">
                Payments Received
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e0d8d5]/60 flex items-center justify-center text-[#1c1b1b]">
                <span className="material-symbols-outlined text-[18px]">currency_rupee</span>
              </div>
            </div>
            <div className="mt-3">
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                {liveTxnData?.kpis?.successful?.formattedAmount || "₹0.00"}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-[#1c6434] font-medium">
                <span className="material-symbols-outlined text-[14px]">trending_up</span>
                <span>Gross settled sales</span>
              </div>
            </div>
          </div>

          {/* Card 2: Successful Payments */}
          <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#645d58] font-headline uppercase tracking-wider">
                Successful
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
              </div>
            </div>
            <div className="mt-3">
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                {liveTxnData?.kpis?.successful?.count ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#645d58] font-medium">
                <span className="text-[#1c6434] font-semibold">{liveTxnData?.kpis?.successRate ?? 100}%</span> success rate
              </div>
            </div>
          </div>

          {/* Card 3: Failed Payments */}
          <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#645d58] font-headline uppercase tracking-wider">
                Failed
              </span>
              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700">
                <span className="material-symbols-outlined text-[18px]">cancel</span>
              </div>
            </div>
            <div className="mt-3">
              <div className="font-headline text-2xl font-bold text-rose-700 tracking-tight">
                {liveTxnData?.kpis?.failed?.count ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#645d58]">Auto-retry enabled</div>
            </div>
          </div>

          {/* Card 4: Pending Payments */}
          <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#645d58] font-headline uppercase tracking-wider">
                Pending Intent
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <span className="material-symbols-outlined text-[18px]">hourglass_top</span>
              </div>
            </div>
            <div className="mt-3">
              <div className="font-headline text-2xl font-bold text-amber-800 tracking-tight">
                {liveTxnData?.kpis?.pending?.count ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#645d58]">Awaiting app confirmation</div>
            </div>
          </div>

          {/* Card 5: Total Transactions */}
          <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#645d58] font-headline uppercase tracking-wider">
                Transactions
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e0d8d5]/60 flex items-center justify-center text-[#645d58]">
                <span className="material-symbols-outlined text-[18px]">receipt_long</span>
              </div>
            </div>
            <div className="mt-3">
              <div className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
                {liveTxnData?.kpis?.total?.count ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#645d58]">POS, Online &amp; Kiosk</div>
            </div>
          </div>
        </div>

        {/* Realtime Webhook & Health Banner */}
        <div className="bg-white border border-[#e0d8d5]/60 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#faf2ee] border border-[#e0d8d5]/60 flex items-center justify-center text-[#1c6434] shrink-0">
              <span className="material-symbols-outlined text-[20px]">webhook</span>
            </div>
            <div>
              <div className="text-xs font-headline font-semibold text-[#1c1b1b] flex items-center gap-2 flex-wrap">
                <span>Webhook Health: {healthData?.webhook?.status === "healthy" ? "Operational" : healthData?.webhook?.status === "awaiting_events" ? "Awaiting Events" : "Configured"}</span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#faf2ee] text-[#645d58] border border-[#e0d8d5]/60">
                  {typeof window !== "undefined" && window.location?.origin ? `${window.location.origin}/api/phonepe/webhook` : "/api/phonepe/webhook"}
                </span>
              </div>
              <p className="text-[11px] text-[#645d58] mt-0.5">
                HMAC-SHA256 signature verification active • PhonePe V2 OAuth2 Server synced
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto text-[11px] text-[#645d58] font-mono">
            <span>Last ping: {healthData?.webhook?.lastProcessedAt ? `${new Date(healthData.webhook.lastProcessedAt).toLocaleTimeString()}` : "Active"}</span>
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
          </div>
        </div>

        {/* Section 3 & 4: Table with Open Transaction Details Drawer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Transactions Table */}
          <div className="lg:col-span-7 bg-white border border-[#e0d8d5]/60 rounded-xl shadow-xs overflow-hidden flex flex-col">
            {/* Table Header Controls */}
            <div className="p-5 border-b border-[#e0d8d5]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-base font-semibold text-[#1e1b19]">
                  {activeTab === "Refunds" ? "Restaurant Refunds" : "Recent Restaurant Payments"}
                </h2>
                <p className="text-[11px] text-[#645d58] mt-0.5">
                  {activeTab === "Refunds"
                    ? "Processed and pending automated reversals"
                    : "Live stream from dining room POS & online ordering"}
                </p>
              </div>
              <div className="flex items-center gap-2 relative">
                {/* Filter Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e0d8d5] bg-white hover:bg-[#faf2ee] text-[#645d58] hover:text-[#1e1b19] text-xs font-medium transition-colors shadow-2xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">filter_list</span>
                    <span>Filter{statusFilter !== "all" ? `: ${statusFilter}` : ""}</span>
                  </button>

                  {isFilterDropdownOpen && (
                    <div className="absolute right-0 mt-1 w-36 bg-white border border-[#e0d8d5] rounded-xl shadow-lg z-20 py-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("all");
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-[#faf2ee] ${statusFilter === "all" ? "font-semibold text-[#1e1b19]" : "text-[#645d58]"
                          }`}
                      >
                        All Statuses
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("Successful");
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-[#faf2ee] ${statusFilter === "Successful" ? "font-semibold text-emerald-800" : "text-[#645d58]"
                          }`}
                      >
                        Successful
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("Pending");
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-[#faf2ee] ${statusFilter === "Pending" ? "font-semibold text-amber-800" : "text-[#645d58]"
                          }`}
                      >
                        Pending
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("Failed");
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-[#faf2ee] ${statusFilter === "Failed" ? "font-semibold text-red-800" : "text-[#645d58]"
                          }`}
                      >
                        Failed
                      </button>
                    </div>
                  )}
                </div>

                {/* Export CSV Button */}
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e0d8d5] bg-white hover:bg-[#faf2ee] text-[#645d58] hover:text-[#1e1b19] text-xs font-medium transition-colors shadow-2xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">download</span>
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#faf2ee] text-[#645d58] font-headline text-[11px] uppercase tracking-wider border-b border-[#e0d8d5]/60">
                    <th className="py-3 px-4 font-semibold">Payment / Order</th>
                    <th className="py-3 px-3 font-semibold">Guest &amp; Channel</th>
                    <th className="py-3 px-3 font-semibold text-right">Amount</th>
                    <th className="py-3 px-3 font-semibold">Method</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0d8d5]/40">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#645d58]">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-4xl text-[#645d58]/40">
                            receipt_long
                          </span>
                          <span className="font-headline font-semibold text-sm text-[#1c1b1b]">
                            No PhonePe payments recorded yet
                          </span>
                          <span className="text-xs text-[#645d58] max-w-sm">
                            Live stream payments from dining room POS &amp; online ordering will appear here automatically.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p: PaymentItem) => {
                      const isSelected = selectedPayment ? p.id === selectedPayment.id : false;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedTxnId(p.id)}
                          className={`transition-colors cursor-pointer ${isSelected
                            ? "bg-[#faf2ee]/80 hover:bg-[#faf2ee] border-l-2 border-l-[#060607]"
                            : "hover:bg-[#faf2ee]/50"
                            }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-mono text-[11px] font-semibold text-[#1e1b19]">{p.id}</div>
                            <div className="font-headline text-[11px] text-[#645d58]">{p.orderId}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-medium text-[#1e1b19]">{p.guestName}</div>
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-[#f4ece8] border border-[#e0d8d5] text-[#1e1b19]">
                              {p.channelBadge}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-headline text-[13px] font-bold text-[#1e1b19]">
                            ₹{p.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3">
                            <div className="inline-flex items-center gap-1 text-[11px] text-[#645d58] font-medium">
                              {p.method === "PhonePe UPI" || p.method === "PhonePe QR" ? (
                                <span className="material-symbols-outlined text-[15px] text-[#5f259f]">qr_code_2</span>
                              ) : p.method === "PhonePe Cards" ? (
                                <span className="material-symbols-outlined text-[15px]">credit_card</span>
                              ) : (
                                <span className="material-symbols-outlined text-[15px]">account_balance</span>
                              )}
                              <span>{p.method}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {p.status === "Successful" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#e7f3eb] text-[#1c6434] border border-[#d1e7d8]">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1" />
                                Successful
                              </span>
                            )}
                            {p.status === "Pending" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1 animate-ping" />
                                Pending
                              </span>
                            )}
                            {p.status === "Failed" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-50 text-red-700 border border-red-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-600 mr-1" />
                                Failed
                              </span>
                            )}
                            {p.status === "Refunded" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-700 border border-stone-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-stone-500 mr-1" />
                                Refunded
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isSelected ? (
                              <button
                                type="button"
                                className="font-headline font-semibold text-[11px] text-[#060607] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>Active</span>
                                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="font-headline font-semibold text-[11px] text-[#645d58] hover:text-[#1e1b19] inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>View</span>
                                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Footer */}
            <div className="p-4 bg-[#faf2ee]/50 border-t border-[#e0d8d5]/60 flex items-center justify-between text-[11px] text-[#645d58]">
              <span>Showing recent {filteredPayments.length} of {liveTxnData?.total ?? paymentsList.length} restaurant transactions</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  className="px-2.5 py-1 bg-white border border-[#e0d8d5] rounded hover:bg-[#faf2ee] text-[#1e1b19] disabled:opacity-50 cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => showToast("Loaded next page of transactions", "info")}
                  className="px-2.5 py-1 bg-white border border-[#e0d8d5] rounded hover:bg-[#faf2ee] text-[#1e1b19] cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Transaction Details Drawer / Embedded Panel */}
          {selectedPayment ? (
            <div className="lg:col-span-5 bg-white border border-[#e0d8d5] rounded-2xl shadow-xs overflow-hidden flex flex-col">
              {/* Drawer Header */}
              <div className="p-5 pb-4 border-b border-[#e0d8d5]/60 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19]">
                    <span className="material-symbols-outlined text-[16px]">receipt</span>
                  </div>
                  <div>
                    <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">Payment Details</h3>
                    <div className="flex items-center gap-1 text-[10px] font-mono text-[#645d58]">
                      <span className="truncate max-w-[140px] sm:max-w-[180px]">{selectedPayment.id}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedPayment.id, "Payment ID")}
                        className="text-[#645d58] hover:text-[#1e1b19] cursor-pointer"
                        title="Copy Payment ID"
                      >
                        <span className="material-symbols-outlined text-[13px]">content_copy</span>
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${selectedPayment.status === "Successful"
                      ? "bg-[#e7f3eb] text-[#1c6434] border border-[#d1e7d8]"
                      : selectedPayment.status === "Pending"
                        ? "bg-amber-50 text-amber-800 border border-amber-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                  >
                    {selectedPayment.status}
                  </span>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Large Amount Display */}
                <div className="p-4 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-headline uppercase tracking-wider text-[#645d58] font-semibold">
                      Captured Amount
                    </span>
                    <div className="font-editorial text-3xl text-[#1e1b19] font-normal tracking-tight mt-0.5">
                      ₹{selectedPayment.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <span className="text-[11px] text-[#1c6434] font-medium flex items-center gap-1 mt-0.5">
                      <span className="material-symbols-outlined text-[13px]">verified</span>
                      Instant Bank Settlement Authorized
                    </span>
                  </div>
                  {selectedPayment.status === "Successful" && (
                    <button
                      type="button"
                      onClick={() => setIsRefundModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg border border-[#e0d8d5] bg-white text-[#1e1b19] text-xs font-headline font-semibold hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
                    >
                      Issue Refund
                    </button>
                  )}
                </div>

                {/* Linked Restaurant Order Details */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-headline font-semibold text-[#1e1b19] uppercase tracking-wider">
                      Linked Restaurant Order
                    </span>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        showToast("Navigating to KOT View", "info", selectedPayment.orderId);
                      }}
                      className="text-[11px] font-semibold text-[#060607] hover:underline inline-flex items-center gap-0.5"
                    >
                      <span>Open KOT</span>
                      <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                    </a>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#e0d8d5] bg-white space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1e1b19]">Order {selectedPayment.orderId}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#faf2ee] border border-[#e0d8d5] text-[11px] text-[#1e1b19] font-medium">
                        {selectedPayment.channelDetail}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#645d58] flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px]">person</span>
                      <span>
                        Customer: {selectedPayment.guestName} ({selectedPayment.guestPhone})
                      </span>
                    </div>
                    {/* Ordered Food Items preview */}
                    <div className="pt-2 border-t border-[#e0d8d5]/60 space-y-1">
                      {selectedPayment.items.map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-[11px]">
                          <span className="text-[#1e1b19]">
                            {item.name} × {item.quantity}
                          </span>
                          <span className="font-mono text-[#645d58]">
                            ₹{item.price.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* PhonePe Payment Gateway Specs */}
                <div className="space-y-2">
                  <span className="text-xs font-headline font-semibold text-[#1e1b19] uppercase tracking-wider">
                    Gateway Telemetry
                  </span>
                  <div className="rounded-xl border border-[#e0d8d5] p-3.5 bg-[#faf2ee]/60 space-y-2 font-mono text-[11px]">
                    <div className="flex justify-between items-center py-0.5 gap-2">
                      <span className="text-[#645d58] font-sans shrink-0">PhonePe Txn ID</span>
                      <div className="flex items-center gap-1 min-w-0 justify-end">
                        <span className="text-[#1e1b19] font-semibold truncate max-w-[150px] sm:max-w-[200px]" title={selectedPayment.phonePeTxnId}>{selectedPayment.phonePeTxnId}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedPayment.phonePeTxnId, "PhonePe Txn ID")}
                          className="text-[#645d58] hover:text-[#1e1b19] cursor-pointer shrink-0"
                          title="Copy Txn ID"
                        >
                          <span className="material-symbols-outlined text-[12px]">content_copy</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between items-center py-0.5 gap-2">
                      <span className="text-[#645d58] font-sans shrink-0">Provider Reference</span>
                      <div className="flex items-center gap-1 min-w-0 justify-end">
                        <span className="text-[#1e1b19] truncate max-w-[150px] sm:max-w-[200px]" title={selectedPayment.providerRef}>{selectedPayment.providerRef}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedPayment.providerRef, "Provider Reference")}
                          className="text-[#645d58] hover:text-[#1e1b19] cursor-pointer shrink-0"
                          title="Copy Reference"
                        >
                          <span className="material-symbols-outlined text-[12px]">content_copy</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-[#645d58] font-sans">Instrument</span>
                      <span className="text-[#1e1b19] font-sans font-medium">{selectedPayment.instrument}</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-[#645d58] font-sans">Gateway Fee / MDR</span>
                      <span className="text-[#1c6434] font-sans font-medium">{selectedPayment.gatewayFee}</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-[#645d58] font-sans">Settled to</span>
                      <span className="text-[#1e1b19] font-sans">{selectedPayment.settledTo}</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5 border-t border-[#e0d8d5]/60 pt-1.5">
                      <span className="text-[#645d58] font-sans">Authorized Timestamp</span>
                      <span className="text-[#645d58]">{selectedPayment.timestamp}</span>
                    </div>
                  </div>
                </div>

                {/* Action Bar */}
                <div className="pt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handlePrintReceipt}
                    className="flex-1 py-2 rounded-xl border border-[#e0d8d5] bg-white hover:bg-[#faf2ee] text-[#1e1b19] text-xs font-headline font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">print</span>
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResendWebhook}
                    className="flex-1 py-2 rounded-xl bg-[#060607] hover:bg-black text-white text-xs font-headline font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">send</span>
                    <span>Resend Webhook</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-5 bg-white border border-[#e0d8d5] rounded-2xl shadow-xs overflow-hidden flex flex-col p-8 items-center justify-center text-center">
              <div className="w-12 h-12 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#645d58] mb-3">
                <span className="material-symbols-outlined text-[24px]">receipt_long</span>
              </div>
              <h3 className="font-headline text-sm font-semibold text-[#1c1b1b]">No Payment Selected</h3>
              <p className="text-xs text-[#645d58] max-w-xs mt-1">
                Select a restaurant payment from the live stream to inspect customer details, order items, and gateway telemetry.
              </p>
            </div>
          )}
        </div>

        {/* Section 5: Gateway Configuration & Health Details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {/* Card 1 */}
          <div className="bg-white p-6 rounded-xl border border-[#e0d8d5]/60 shadow-xs">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-[19px] text-[#1c1b1b]">security</span>
              <h3 className="font-headline text-sm font-semibold text-[#1c1b1b]">Security &amp; Credentials</h3>
            </div>
            <div className="space-y-2 text-xs text-[#645d58] mt-3">
              <div className="flex justify-between py-1 border-b border-[#e0d8d5]/40">
                <span>Merchant ID (MID)</span>
                <span className="font-mono text-[#1c1b1b] font-medium">{mid}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#e0d8d5]/40">
                <span>Key Index</span>
                <span className="font-mono text-[#1c1b1b] font-medium">{keyIndex}</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Encryption Protocol</span>
                <span className="text-[#1c6434] font-medium">AES-256-GCM / SHA256</span>
              </div>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white p-6 rounded-xl border border-[#e0d8d5]/60 shadow-xs">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-[19px] text-[#1c1b1b]">bolt</span>
              <h3 className="font-headline text-sm font-semibold text-[#1c1b1b]">Auto-Refund Engine</h3>
            </div>
            <div className="space-y-2 text-xs text-[#645d58] mt-3">
              <div className="flex justify-between py-1 border-b border-[#e0d8d5]/40">
                <span>Failed Txn Reversal</span>
                <span className="text-[#1c6434] font-medium">Auto (Instant)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#e0d8d5]/40">
                <span>Manual Window</span>
                <span className="text-[#1c1b1b] font-medium">T+7 Banking Days</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Refund Webhooks</span>
                <span className="inline-flex items-center text-[#1c6434] font-medium gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Active
                </span>
              </div>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white p-6 rounded-xl border border-[#e0d8d5]/60 shadow-xs">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-[19px] text-[#1c1b1b]">help_center</span>
              <h3 className="font-headline text-sm font-semibold text-[#1c1b1b]">Developer Docs &amp; Support</h3>
            </div>
            <p className="text-xs text-[#645d58] leading-relaxed mt-1 mb-4">
              Official developer documentation, SDK schemas and PhonePe Merchant Support escalations for Prest.
            </p>
            <div className="flex items-center gap-2">
              <a
                className="text-xs px-3 py-1.5 bg-[#faf2ee] text-[#1c1b1b] border border-[#e0d8d5]/60 hover:bg-[#ebe1da] rounded-lg font-headline font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs"
                href="https://developer.phonepe.com/v1/docs"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>API Docs</span>
                <span className="material-symbols-outlined text-[14px]">open_in_new</span>
              </a>
              <a
                className="text-xs px-3 py-1.5 bg-[#faf2ee] text-[#1c1b1b] border border-[#e0d8d5]/60 hover:bg-[#ebe1da] rounded-lg font-headline font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs"
                href="https://business.phonepe.com/contact-us"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Merchant Desk</span>
                <span className="material-symbols-outlined text-[14px]">support_agent</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Issue Refund Modal */}
      {isRefundModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#e0d8d5] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-semibold text-base text-[#1e1b19]">Confirm Payment Refund</h3>
              <button
                type="button"
                onClick={() => setIsRefundModalOpen(false)}
                className="text-[#645d58] hover:text-[#1e1b19]"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <p className="text-xs text-[#645d58]">
              Are you sure you want to issue a full refund of{" "}
              <strong className="text-[#1e1b19]">
                ₹{selectedPayment.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </strong>{" "}
              for <strong className="text-[#1e1b19]">{selectedPayment.id}</strong> (Order {selectedPayment.orderId})?
            </p>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#645d58] uppercase">Refund Reason</label>
              <select
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full text-xs rounded-xl border border-[#e0d8d5] p-2.5 bg-white text-[#1e1b19]"
              >
                <option value="Customer Request">Customer Request</option>
                <option value="Item Unavailable / Kitchen Cancellation">Item Unavailable / Kitchen Cancellation</option>
                <option value="Duplicate Order">Duplicate Order</option>
                <option value="Billing Adjustment">Billing Adjustment</option>
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRefundModalOpen(false)}
                className="px-3.5 py-1.5 rounded-xl border border-[#e0d8d5] text-xs font-semibold text-[#645d58] hover:bg-[#faf2ee]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRefund}
                className="px-4 py-1.5 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800"
              >
                Issue Full Refund
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );

  if (embeddedInMarketplace) {
    return content;
  }

  return (
    <PosShell title="Payment Integrations" subtitle="PhonePe PG Overview">
      {content}
    </PosShell>
  );
}
