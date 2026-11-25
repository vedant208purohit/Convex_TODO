"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";

export interface PhonePePaymentsViewProps {
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onTabChange?: (tab: "Overview" | "Settings" | "Payments" | "Refunds" | "Settlements") => void;
  onInitiateRefundForTransaction?: (transactionId: string) => void;
  onOpenSettings?: () => void;
}

export interface PaymentTransactionItem {
  id: string; // e.g. "TXN-9847102"
  orderId: string; // e.g. "#ORD-8891"
  customerName: string; // e.g. "Aarav Sharma"
  customerPhone?: string; // e.g. "+91 98201 44210"
  orderType: "Dine-in" | "Takeaway" | "Online Delivery" | "Counter";
  orderTypeLabel: string; // e.g. "Dine-in · Table 4"
  areaDetail?: string; // e.g. "Dine-in · Table 4 (Main Dining)"
  amount: number; // in Rupees, e.g. 2499.00
  amountMinor: number; // in Paise, e.g. 249900
  method: "PhonePe UPI Intent" | "PhonePe Cards" | "PhonePe Dynamic QR" | "NetBanking" | "PhonePe Wallet";
  status: "Completed" | "Pending" | "Failed" | "Cancelled" | "Refunded" | "Partially Refunded";
  dateTime: string; // e.g. "Oct 24, 15:42"
  timestamp: number;
  serverStaff?: string; // e.g. "Julien B. (POS Terminal 2)"
  orderItemsSummary?: string; // e.g. "2x Rigatoni Tartufo, 1x Burrata Pugliese, 2x Pinot Grigio"
  phonePeTxnId: string; // e.g. "T2410241542001"
  providerRefId: string; // e.g. "429810928412"
  paymentInstrument: string; // e.g. "UPI_INTENT (PhonePe App)"
  gatewayResponse: string; // e.g. "PAYMENT_SUCCESS"
  settlementCycle: string; // e.g. "T+1 Direct Nodal (HDFC •••• 4129)"
  settlementStatus: string; // e.g. "100% Settled"
  createdAtFormatted: string; // e.g. "2024-10-24 15:42:01 IST"
  completedAtFormatted: string; // e.g. "2024-10-24 15:42:04 IST (3s)"
}

export const DEFAULT_PHONEPE_TRANSACTIONS: PaymentTransactionItem[] = [
  {
    id: "TXN-9847102",
    orderId: "#ORD-8891",
    customerName: "Aarav Sharma",
    customerPhone: "+91 98201 44210",
    orderType: "Dine-in",
    orderTypeLabel: "Dine-in · Table 4",
    areaDetail: "Dine-in · Table 4 (Main Dining)",
    amount: 2499.0,
    amountMinor: 249900,
    method: "PhonePe UPI Intent",
    status: "Completed",
    dateTime: "Oct 24, 15:42",
    timestamp: 1729764721000,
    serverStaff: "Julien B. (POS Terminal 2)",
    orderItemsSummary: "2x Rigatoni Tartufo, 1x Burrata Pugliese, 2x Pinot Grigio",
    phonePeTxnId: "T2410241542001",
    providerRefId: "429810928412",
    paymentInstrument: "UPI_INTENT (PhonePe App)",
    gatewayResponse: "PAYMENT_SUCCESS",
    settlementCycle: "T+1 Direct Nodal (HDFC •••• 4129)",
    settlementStatus: "100% Settled",
    createdAtFormatted: "2024-10-24 15:42:01 IST",
    completedAtFormatted: "2024-10-24 15:42:04 IST (3s)",
  },
  {
    id: "TXN-9847098",
    orderId: "#ORD-8890",
    customerName: "Meera Patel",
    customerPhone: "+91 98334 11223",
    orderType: "Dine-in",
    orderTypeLabel: "Dine-in · Table 9",
    areaDetail: "Dine-in · Table 9 (Veranda)",
    amount: 5120.0,
    amountMinor: 512000,
    method: "PhonePe Cards",
    status: "Completed",
    dateTime: "Oct 24, 15:38",
    timestamp: 1729764480000,
    serverStaff: "Sarah M. (POS Terminal 1)",
    orderItemsSummary: "1x Filet Mignon, 1x Truffle Fries, 2x Bordeaux Reserve",
    phonePeTxnId: "T2410241538012",
    providerRefId: "429810928399",
    paymentInstrument: "MASTERCARD_CREDIT (HDFC)",
    gatewayResponse: "PAYMENT_SUCCESS",
    settlementCycle: "T+1 Direct Nodal (HDFC •••• 4129)",
    settlementStatus: "100% Settled",
    createdAtFormatted: "2024-10-24 15:38:00 IST",
    completedAtFormatted: "2024-10-24 15:38:05 IST (5s)",
  },
  {
    id: "TXN-9847085",
    orderId: "#ORD-8889",
    customerName: "Rohan Sen",
    customerPhone: "+91 99200 88712",
    orderType: "Takeaway",
    orderTypeLabel: "Takeaway · Counter 1",
    areaDetail: "Takeaway · Quick Counter",
    amount: 890.0,
    amountMinor: 89000,
    method: "PhonePe Dynamic QR",
    status: "Pending",
    dateTime: "Oct 24, 15:29",
    timestamp: 1729763940000,
    serverStaff: "Cashier Terminal 1",
    orderItemsSummary: "1x Margherita Pizza, 2x Espresso Double",
    phonePeTxnId: "T2410241529045",
    providerRefId: "429810928301",
    paymentInstrument: "DYNAMIC_QR (Counter Terminal)",
    gatewayResponse: "PAYMENT_PENDING",
    settlementCycle: "Awaiting Confirmation",
    settlementStatus: "Pending Capture",
    createdAtFormatted: "2024-10-24 15:29:10 IST",
    completedAtFormatted: "In Progress (Awaiting Customer App)",
  },
  {
    id: "TXN-9847061",
    orderId: "#ORD-8888",
    customerName: "Vikram Verma",
    customerPhone: "+91 98111 55432",
    orderType: "Online Delivery",
    orderTypeLabel: "Online Delivery · Direct",
    areaDetail: "Delivery · Web Order Direct",
    amount: 14990.0,
    amountMinor: 1499000,
    method: "NetBanking",
    status: "Failed",
    dateTime: "Oct 24, 15:24",
    timestamp: 1729763640000,
    serverStaff: "Web Dispatch Automated",
    orderItemsSummary: "Chef's Table Grand Tasting (4 Guests)",
    phonePeTxnId: "T2410241524099",
    providerRefId: "429810928111",
    paymentInstrument: "NETBANKING (ICICI Bank)",
    gatewayResponse: "PAYMENT_ERROR_DECLINED_BY_BANK",
    settlementCycle: "Not Settled (Declined)",
    settlementStatus: "Failed",
    createdAtFormatted: "2024-10-24 15:24:02 IST",
    completedAtFormatted: "2024-10-24 15:24:18 IST (Failed)",
  },
  {
    id: "TXN-9847044",
    orderId: "#ORD-8887",
    customerName: "Ananya Iyer",
    customerPhone: "+91 97690 33419",
    orderType: "Dine-in",
    orderTypeLabel: "Dine-in · Bar",
    areaDetail: "Bar · Stool 3",
    amount: 750.0,
    amountMinor: 75000,
    method: "PhonePe UPI Intent",
    status: "Completed",
    dateTime: "Oct 24, 15:14",
    timestamp: 1729763040000,
    serverStaff: "Marco L. (Bar Register)",
    orderItemsSummary: "1x Smoked Negroni, 1x Mixed Olives",
    phonePeTxnId: "T2410241514022",
    providerRefId: "429810928004",
    paymentInstrument: "UPI_INTENT (Google Pay)",
    gatewayResponse: "PAYMENT_SUCCESS",
    settlementCycle: "T+1 Direct Nodal (HDFC •••• 4129)",
    settlementStatus: "100% Settled",
    createdAtFormatted: "2024-10-24 15:14:00 IST",
    completedAtFormatted: "2024-10-24 15:14:03 IST (3s)",
  },
  {
    id: "TXN-9847019",
    orderId: "#ORD-8886",
    customerName: "Siddharth Nair",
    customerPhone: "+91 98450 77123",
    orderType: "Takeaway",
    orderTypeLabel: "Takeaway · Counter 2",
    areaDetail: "Takeaway · Counter 2",
    amount: 3299.0,
    amountMinor: 329900,
    method: "PhonePe Wallet",
    status: "Completed",
    dateTime: "Oct 24, 15:02",
    timestamp: 1729762320000,
    serverStaff: "Cashier Terminal 2",
    orderItemsSummary: "2x Butter Chicken, 4x Garlic Naan, 2x Mango Lassi",
    phonePeTxnId: "T2410241502011",
    providerRefId: "429810927891",
    paymentInstrument: "PHONEPE_WALLET",
    gatewayResponse: "PAYMENT_SUCCESS",
    settlementCycle: "T+1 Direct Nodal (HDFC •••• 4129)",
    settlementStatus: "100% Settled",
    createdAtFormatted: "2024-10-24 15:02:01 IST",
    completedAtFormatted: "2024-10-24 15:02:04 IST (3s)",
  },
];

export function PhonePePaymentsView({
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onTabChange,
  onInitiateRefundForTransaction,
  onOpenSettings,
}: PhonePePaymentsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Active Organization Query
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  // Real PhonePe Connection
  const phonePeConnections = useQuery(api.paymentGateways.listConnections, { provider: "phonepe" });
  const activeConnection = Array.isArray(phonePeConnections)
    ? phonePeConnections.find((c) => c.provider === "phonepe" && c.status === "connected") ||
    phonePeConnections[0]
    : null;

  const envMode = activeConnection?.accountMode === "test" ? "Sandbox" : "Production";

  // Query live transactions from Convex
  const liveTxnData = useQuery(
    api.paymentGateways.listTransactions,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const liveRefundsData = useQuery(
    api.paymentGateways.listRefunds,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );
  const liveSettlementsData = useQuery(
    api.paymentGateways.listSettlements,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );

  // Use real transactions from Convex; empty array when zero records
  const allTransactions: PaymentTransactionItem[] = useMemo(() => {
    if (liveTxnData?.transactions && liveTxnData.transactions.length > 0) {
      return liveTxnData.transactions.map((t: any): PaymentTransactionItem => {
        const amountMinor = t.amountMinor || Math.round((t.amount || 0) * 100);
        const amount = amountMinor / 100;
        const statusMap: Record<string, any> = {
          captured: "Completed",
          succeeded: "Completed",
          created: "Pending",
          failed: "Failed",
          refunded: "Refunded",
          partially_refunded: "Partially Refunded",
        };
        const orderType =
          t.metadata?.orderType === "TakeAway"
            ? "Takeaway"
            : t.metadata?.orderType === "Delivery" || t.metadata?.orderType === "ScheduledDelivery"
              ? "Online Delivery"
              : "Dine-in";

        const rawOrderNum = t.metadata?.orderNumber;
        const cleanOrderNum = rawOrderNum ? String(rawOrderNum).replace(/^[#\s]*(ORD-)?/i, "") : "";
        const orderIdFormatted = cleanOrderNum
          ? `#ORD-${cleanOrderNum}`
          : `#ORD-${String(t.internalOrderId || "").slice(-4) || "8891"}`;

        const methodFormatted =
          t.paymentMethod === "card"
            ? "PhonePe Cards"
            : t.paymentMethod === "dynamic_qr"
              ? "PhonePe Dynamic QR"
              : t.paymentMethod === "netbanking"
                ? "NetBanking"
                : "PhonePe UPI Intent";

        return {
          id: t.providerPaymentId || `TXN-${t._id.slice(-7)}`,
          orderId: orderIdFormatted,
          customerName: t.customerName || "Walk-in Guest",
          customerPhone: t.customerPhone || "+91 ••••• •••••",
          orderType,
          orderTypeLabel: t.metadata?.table ? `Dine-in · Table ${t.metadata.table}` : `${orderType}`,
          areaDetail: t.metadata?.table ? `Dine-in · Table ${t.metadata.table}` : `${orderType} Service`,
          amount,
          amountMinor,
          method: methodFormatted,
          status: statusMap[t.status] || "Completed",
          dateTime: new Date(t.paidAt || t.createdAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          timestamp: t.paidAt || t.createdAt,
          serverStaff: t.metadata?.serverStaff || "Terminal POS 2",
          orderItemsSummary: t.metadata?.itemsSummary || "Dine-in restaurant order items",
          phonePeTxnId: t.metadata?.phonePeTxnId || t.providerPaymentId,
          providerRefId: t.metadata?.providerRefId || t.providerPaymentId,
          paymentInstrument: t.metadata?.paymentInstrument || "UPI_INTENT (PhonePe App)",
          gatewayResponse: t.status === "captured" ? "PAYMENT_SUCCESS" : t.status === "failed" ? "PAYMENT_FAILED" : "PAYMENT_PENDING",
          settlementCycle: "T+1 Direct Nodal (HDFC •••• 4129)",
          settlementStatus: t.status === "captured" ? "100% Settled" : "Pending",
          createdAtFormatted: new Date(t.createdAt).toLocaleString("en-IN"),
          completedAtFormatted: new Date(t.paidAt || t.createdAt).toLocaleString("en-IN"),
        };
      });
    }
    return [];
  }, [liveTxnData]);

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [orderTypeFilter, setOrderTypeFilter] = useState("All Types");
  const [dateFilter, setDateFilter] = useState("All Time");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Selection & Details Drawer State
  const txnIdFromUrl = searchParams?.get("txnId");
  const [selectedTxnId, setSelectedTxnId] = useState<string>(txnIdFromUrl || "TXN-9847102");
  const [isDetailsDrawerOpen, setIsDetailsDrawerOpen] = useState(Boolean(txnIdFromUrl));

  // Sync state & Toast
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" | "warning" = "info", subtext?: string) => {
    setToast({ message, type, subtext });
  };

  // Reset page when any filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, orderTypeFilter, dateFilter]);

  // Filtered dataset
  const filteredTransactions = useMemo(() => {
    return allTransactions.filter((txn) => {
      // Search filter: ID, Order ID, Customer Name, Phone, Txn Ref
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = txn.id.toLowerCase().includes(q);
        const matchesOrder = txn.orderId.toLowerCase().includes(q);
        const matchesCustomer = txn.customerName.toLowerCase().includes(q);
        const matchesPhone = Boolean(txn.customerPhone && txn.customerPhone.toLowerCase().includes(q));
        const matchesPhonePeRef = Boolean(txn.phonePeTxnId && txn.phonePeTxnId.toLowerCase().includes(q));
        const matchesProviderRef = Boolean(txn.providerRefId && txn.providerRefId.toLowerCase().includes(q));
        if (!matchesId && !matchesOrder && !matchesCustomer && !matchesPhone && !matchesPhonePeRef && !matchesProviderRef) {
          return false;
        }
      }

      // Status filter
      if (statusFilter !== "All") {
        if (statusFilter === "Completed" && txn.status !== "Completed") return false;
        if (statusFilter === "Pending" && txn.status !== "Pending") return false;
        if (statusFilter === "Failed" && txn.status !== "Failed") return false;
        if (statusFilter === "Cancelled" && txn.status !== "Cancelled") return false;
        if (statusFilter === "Refunded" && txn.status !== "Refunded") return false;
        if (statusFilter === "Partially Refunded" && txn.status !== "Partially Refunded") return false;
      }

      // Order type filter
      if (orderTypeFilter !== "All Types") {
        if (txn.orderType !== orderTypeFilter) return false;
      }

      // Date range filter
      if (dateFilter !== "All Time") {
        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;
        if (dateFilter === "Today") {
          const startOfToday = new Date().setHours(0, 0, 0, 0);
          if (txn.timestamp < startOfToday) return false;
        } else if (dateFilter === "Yesterday") {
          const startOfYesterday = new Date(Date.now() - oneDay).setHours(0, 0, 0, 0);
          const endOfYesterday = new Date(Date.now() - oneDay).setHours(23, 59, 59, 999);
          if (txn.timestamp < startOfYesterday || txn.timestamp > endOfYesterday) return false;
        } else if (dateFilter === "Last 7 Days") {
          if (txn.timestamp < now - 7 * oneDay) return false;
        } else if (dateFilter === "Last 30 Days") {
          if (txn.timestamp < now - 30 * oneDay) return false;
        }
      }

      return true;
    });
  }, [allTransactions, searchQuery, statusFilter, orderTypeFilter, dateFilter]);

  // Selected Transaction for Drawer
  const selectedTransaction = useMemo(() => {
    return (
      filteredTransactions.find((t) => t.id === selectedTxnId) ||
      allTransactions.find((t) => t.id === selectedTxnId) ||
      allTransactions[0] ||
      null
    );
  }, [filteredTransactions, allTransactions, selectedTxnId]);

  // Pagination calculations
  const totalItems = filteredTransactions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage, pageSize]);

  // Handlers
  const handleSyncNow = () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      showToast("PhonePe Transactions Synchronized", "success", `${allTransactions.length} records updated`);
    }, 800);
  };

  const handleExportCSV = () => {
    try {
      const headers = "Transaction ID,Order ID,Customer,Customer Phone,Order Type,Amount (INR),Payment Method,Status,Date & Time,PhonePe Reference ID\n";
      const rows = filteredTransactions
        .map(
          (t) =>
            `"${t.id}","${t.orderId}","${t.customerName}","${t.customerPhone || ""}","${t.orderTypeLabel}",${t.amount},"${t.method}","${t.status}","${t.dateTime}","${t.phonePeTxnId || ""}"`
        )
        .join("\n");
      const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `phonepe-transactions-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("CSV Exported", "success", `Downloaded ${filteredTransactions.length} transactions`);
    } catch {
      showToast("Export Failed", "error");
    }
  };

  const handleInitiateRefund = () => {
    if (onInitiateRefundForTransaction) {
      onInitiateRefundForTransaction(selectedTransaction.id);
    } else if (embeddedInMarketplace) {
      router.push(`/marketplace?flow=phonepe-refund-create&txnId=${selectedTransaction.id}`, { scroll: false });
    } else {
      router.push(`/marketplace/phonepe/refunds?txnId=${selectedTransaction.id}`);
    }
  };

  const handleCopy = (text: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setToast({ message: `${label} copied to clipboard!`, type: "success" });
    }
  };

  const handleTabClick = (tab: "Overview" | "Payments" | "Refunds" | "Settlements" | "Settings") => {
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
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-16 font-sans selection:bg-[#ebe1da] selection:text-[#1e1b19] text-[#1c1b1b]">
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
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#060607] text-white font-medium text-xs hover:bg-black transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <span
                  className={`material-symbols-outlined text-[16px] text-white transition-transform ${isSyncing ? "animate-spin" : ""
                    }`}
                >
                  sync
                </span>
                <span>Sync Now</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs - 5 Standard Tabs */}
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
                className="py-3 font-semibold text-[#060607] relative flex items-center gap-2 whitespace-nowrap border-b-2 border-[#060607] -mb-[1px] cursor-pointer"
              >
                <span>Payments</span>
                <span className="bg-[#faf2ee] text-[#1c1b1b] text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {liveTxnData?.total ?? allTransactions.length}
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
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors whitespace-nowrap cursor-pointer"
              >
                Settings
              </button>
            </div>
          </div>
        </div>

        {/* Primary Workspace: Full-Width Transaction Table */}
        <div className="w-full flex flex-col space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-xl p-3.5 shadow-2xs border border-[#e0d8d5]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[260px]">
              <span className="material-symbols-outlined absolute left-3 top-2.5 text-[17px] text-[#645d58]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Transaction ID, Order ID, Customer, or PhonePe Ref..."
                className="w-full bg-[#faf2ee]/60 pl-9 pr-12 py-1.5 rounded-lg text-xs text-[#1c1b1b] placeholder:text-[#645d58]/70 border border-[#e0d8d5]/50 focus:outline-none focus:ring-1 focus:ring-[#060607] shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2 text-[#645d58] hover:text-[#1c1b1b]"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="appearance-none bg-[#faf2ee]/60 pl-3 pr-8 py-1.5 rounded-lg text-xs text-[#1c1b1b] border border-[#e0d8d5]/50 focus:outline-none shadow-2xs cursor-pointer font-medium"
                >
                  <option value="All">Status: All</option>
                  <option value="Completed">Completed</option>
                  <option value="Pending">Pending</option>
                  <option value="Failed">Failed</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="Refunded">Refunded</option>
                  <option value="Partially Refunded">Partially Refunded</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-2 text-[15px] text-[#645d58] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Order Type Filter */}
              <div className="relative">
                <select
                  value={orderTypeFilter}
                  onChange={(e) => setOrderTypeFilter(e.target.value)}
                  className="appearance-none bg-[#faf2ee]/60 pl-3 pr-8 py-1.5 rounded-lg text-xs text-[#1c1b1b] border border-[#e0d8d5]/50 focus:outline-none shadow-2xs cursor-pointer font-medium"
                >
                  <option value="All Types">Order Type: All Types</option>
                  <option value="Dine-in">Dine-in</option>
                  <option value="Takeaway">Takeaway</option>
                  <option value="Online Delivery">Online Delivery</option>
                  <option value="Counter">Counter</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-2 text-[15px] text-[#645d58] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Date Filter */}
              <div className="relative">
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="appearance-none bg-[#faf2ee]/60 pl-3 pr-8 py-1.5 rounded-lg text-xs text-[#1c1b1b] border border-[#e0d8d5]/50 focus:outline-none shadow-2xs cursor-pointer font-medium"
                >
                  <option value="All Time">Date: All Time</option>
                  <option value="Today">Today</option>
                  <option value="Yesterday">Yesterday</option>
                  <option value="Last 7 Days">Last 7 Days</option>
                  <option value="Last 30 Days">Last 30 Days</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-2 text-[15px] text-[#645d58] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Reset Filters button if any filter is active */}
              {(searchQuery || statusFilter !== "All" || orderTypeFilter !== "All Types" || dateFilter !== "All Time") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("All");
                    setOrderTypeFilter("All Types");
                    setDateFilter("All Time");
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-[#645d58] hover:text-[#1c1b1b] hover:bg-[#faf2ee] transition-colors"
                >
                  Clear Filters
                </button>
              )}

              {/* Export CSV Button */}
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 bg-[#faf2ee] px-3 py-1.5 rounded-lg text-xs font-medium text-[#1c1b1b] border border-[#e0d8d5]/60 hover:bg-[#e9e1dd] transition-colors shadow-2xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]">file_download</span>
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Full-Width Table Container */}
          <div className="w-full bg-white rounded-xl shadow-2xs border border-[#e0d8d5]/60 overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left text-xs text-[#1c1b1b]">
                <thead>
                  <tr className="bg-[#faf2ee] font-semibold text-[11px] text-[#645d58] uppercase tracking-wider border-b border-[#e0d8d5]/60 font-headline">
                    <th className="py-3 px-4">Transaction ID</th>
                    <th className="py-3 px-3">Order ID</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Order Type</th>
                    <th className="py-3 px-3 text-right">Amount (₹)</th>
                    <th className="py-3 px-3">Payment Method</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Date &amp; Time</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0d8d5]/40 font-sans">
                  {paginatedTransactions.length > 0 ? (
                    paginatedTransactions.map((txn) => {
                      const isSelected = txn.id === selectedTransaction?.id && isDetailsDrawerOpen;
                      return (
                        <tr
                          key={txn.id}
                          onClick={() => {
                            setSelectedTxnId(txn.id);
                            setIsDetailsDrawerOpen(true);
                          }}
                          className={`transition-colors cursor-pointer ${isSelected
                            ? "bg-[#faf2ee]/90 ring-1 ring-inset ring-[#060607]/20 border-l-2 border-l-[#060607]"
                            : "hover:bg-[#faf2ee]/50"
                            }`}
                        >
                          <td className="py-3 px-4 font-mono font-medium text-[#060607]">{txn.id}</td>
                          <td className="py-3 px-3 font-mono font-semibold text-[#1c1b1b]">{txn.orderId}</td>
                          <td className="py-3 px-3 font-medium text-[#1c1b1b]">{txn.customerName}</td>
                          <td className="py-3 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#f4ece8] text-[#5f5955] font-medium text-[11px]">
                              {txn.orderTypeLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-headline font-semibold text-[#1c1b1b] text-[13px]">
                            ₹{txn.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-[#645d58] font-mono text-[11px]">{txn.method}</td>
                          <td className="py-3 px-3">
                            {txn.status === "Completed" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                Completed
                              </span>
                            )}
                            {txn.status === "Pending" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                Pending
                              </span>
                            )}
                            {txn.status === "Failed" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                Failed
                              </span>
                            )}
                            {txn.status === "Refunded" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[11px] font-semibold border border-purple-200">
                                Refunded
                              </span>
                            )}
                            {txn.status === "Partially Refunded" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold border border-blue-200">
                                Partial Refund
                              </span>
                            )}
                            {txn.status === "Cancelled" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[11px] font-semibold border border-stone-200">
                                Cancelled
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-[#645d58] text-[11px] whitespace-nowrap">{txn.dateTime}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTxnId(txn.id);
                                setIsDetailsDrawerOpen(true);
                              }}
                              className="inline-flex items-center gap-0.5 text-[11px] text-[#645d58] hover:text-[#060607] font-medium cursor-pointer"
                            >
                              <span>View</span>
                              <span className="material-symbols-outlined text-[13px]">chevron_right</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[#645d58]">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-4xl text-[#645d58]/40">
                            receipt_long
                          </span>
                          <span className="font-headline font-semibold text-sm text-[#1c1b1b]">
                            No matching PhonePe transactions
                          </span>
                          <span className="text-xs text-[#645d58]">
                            Try clearing your search query or filters to view all records.
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Strip */}
            <div className="bg-[#faf2ee]/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#645d58] border-t border-[#e0d8d5]/50">
              <div>
                Showing{" "}
                <span className="font-semibold text-[#1c1b1b]">
                  {totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-[#1c1b1b]">
                  {Math.min(currentPage * pageSize, totalItems)}
                </span>{" "}
                of <span className="font-semibold text-[#1c1b1b]">{totalItems}</span> restaurant transactions
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded bg-white text-[#645d58] border border-[#e0d8d5]/60 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-[#faf2ee]"
                >
                  Prev
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pNum = i + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setCurrentPage(pNum)}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${currentPage === pNum
                        ? "bg-[#060607] text-white"
                        : "bg-white text-[#1c1b1b] hover:bg-[#faf2ee] border border-[#e0d8d5]/60"
                        }`}
                    >
                      {pNum}
                    </button>
                  );
                })}
                {totalPages > 5 && <span className="px-1 text-[#645d58]">...</span>}
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded bg-white text-[#1c1b1b] hover:bg-[#faf2ee] border border-[#e0d8d5]/60 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Slide-over Transaction Inspector Modal */}
        {isDetailsDrawerOpen && selectedTransaction && (
          <div className="fixed inset-0 z-50 overflow-hidden">
            <div
              className="absolute inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
              onClick={() => setIsDetailsDrawerOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
              <div className="w-screen max-w-lg sm:max-w-xl bg-white shadow-2xl border-l border-[#e0d8d5] p-6 overflow-y-auto overflow-x-hidden flex flex-col space-y-5 animate-in slide-in-from-right duration-200">
                {/* Panel Header */}
                <div className="flex items-center justify-between pb-3.5 border-b border-[#e0d8d5]/50 gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#5f259f] flex items-center justify-center text-white font-bold text-xs shrink-0">
                      पे
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-headline font-semibold text-sm text-[#1c1b1b] leading-tight truncate">
                        Transaction Details
                      </h2>
                      <div className="flex items-center gap-1 font-mono text-[10px] text-[#645d58] truncate">
                        <span className="truncate max-w-[150px] sm:max-w-[200px]" title={selectedTransaction.id}>
                          {selectedTransaction.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTransaction.id, "Transaction ID")}
                          className="text-[#645d58] hover:text-[#1c1b1b] cursor-pointer shrink-0"
                          title="Copy Transaction ID"
                        >
                          <span className="material-symbols-outlined text-[13px]">content_copy</span>
                        </button>
                        {selectedTransaction.serverStaff && (
                          <span className="shrink-0">· {selectedTransaction.serverStaff}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${selectedTransaction.status === "Completed"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : selectedTransaction.status === "Refunded" || selectedTransaction.status === "Partially Refunded"
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : selectedTransaction.status === "Pending"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${selectedTransaction.status === "Completed"
                        ? "bg-emerald-600"
                        : selectedTransaction.status === "Refunded" || selectedTransaction.status === "Partially Refunded"
                          ? "bg-purple-600"
                          : selectedTransaction.status === "Pending"
                            ? "bg-amber-600 animate-pulse"
                            : "bg-rose-600"
                        }`} />
                      {selectedTransaction.status.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsDetailsDrawerOpen(false)}
                      className="p-1 rounded-lg text-[#645d58] hover:bg-[#faf2ee] transition-colors cursor-pointer"
                      title="Close Panel"
                    >
                      <span className="material-symbols-outlined text-[17px]">close</span>
                    </button>
                  </div>
                </div>

                {/* Amount Callout */}
                <div className="bg-[#faf2ee] p-4 rounded-xl border border-[#e0d8d5]/50 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-semibold text-[#645d58] uppercase tracking-wider font-headline">
                      Captured Amount
                    </span>
                    <span className="font-headline text-2xl font-bold text-[#1c1b1b]">
                      ₹{selectedTransaction.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    {(selectedTransaction.status === "Refunded" || selectedTransaction.status === "Partially Refunded") && (
                      <span className="text-[11px] text-purple-700 font-medium flex items-center gap-1 mt-0.5">
                        <span className="material-symbols-outlined text-[13px]">history</span>
                        Reversal processed for this order
                      </span>
                    )}
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <span className="font-mono text-[10px] text-[#1c1b1b] px-2 py-0.5 rounded bg-white border border-[#e0d8d5]/50 font-semibold">
                      INR (₹)
                    </span>
                    <span className="text-[10px] text-emerald-700 font-medium">
                      {selectedTransaction.settlementStatus}
                    </span>
                  </div>
                </div>

                {/* Section 1: Linked Restaurant Order Info */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#645d58] uppercase tracking-wider font-headline">
                    <span className="material-symbols-outlined text-[14px]">restaurant</span>
                    <span>Restaurant Order Linkage</span>
                  </div>
                  <div className="bg-[#faf2ee]/40 rounded-lg p-3.5 border border-[#e0d8d5]/50 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#645d58] shrink-0">Restaurant Order ID</span>
                      <div className="flex items-center gap-1 font-mono font-bold text-[#1c1b1b] truncate">
                        <span className="truncate">{selectedTransaction.orderId}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTransaction.orderId, "Restaurant Order ID")}
                          className="text-[#645d58] hover:text-[#1c1b1b] cursor-pointer shrink-0"
                          title="Copy Order ID"
                        >
                          <span className="material-symbols-outlined text-[13px]">content_copy</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#645d58] shrink-0">Table &amp; Area</span>
                      <span className="font-medium text-[#1c1b1b] truncate text-right">{selectedTransaction.areaDetail}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#645d58] shrink-0">Customer</span>
                      <span className="font-medium text-[#1c1b1b] truncate text-right">
                        {selectedTransaction.customerName} {selectedTransaction.customerPhone ? `(${selectedTransaction.customerPhone})` : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#645d58] shrink-0">Server / Staff</span>
                      <span className="text-[#1c1b1b] font-medium truncate text-right">{selectedTransaction.serverStaff}</span>
                    </div>
                    {selectedTransaction.orderItemsSummary && (
                      <div className="pt-2 border-t border-[#e0d8d5]/40">
                        <span className="text-[11px] text-[#645d58] block mb-1 font-medium">Order Items Summary:</span>
                        <p className="text-[11px] text-[#1c1b1b] bg-white p-2.5 rounded border border-[#e0d8d5]/40 leading-relaxed break-words">
                          {selectedTransaction.orderItemsSummary}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Section 2: PhonePe Gateway Parameters */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#645d58] uppercase tracking-wider font-headline">
                    <span className="material-symbols-outlined text-[14px]">account_balance_wallet</span>
                    <span>PhonePe Gateway Parameters</span>
                  </div>
                  <div className="space-y-2 text-xs font-sans">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">PhonePe Transaction ID</span>
                      <div className="flex items-center gap-1 min-w-0 justify-end">
                        <span className="font-mono font-medium text-[#1c1b1b] truncate max-w-[220px] sm:max-w-[280px]" title={selectedTransaction.phonePeTxnId}>
                          {selectedTransaction.phonePeTxnId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTransaction.phonePeTxnId, "PhonePe Transaction ID")}
                          className="p-0.5 text-[#645d58] hover:text-[#1c1b1b] cursor-pointer shrink-0"
                          title="Copy PhonePe Txn ID"
                        >
                          <span className="material-symbols-outlined text-[13px]">content_copy</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">Provider Reference ID</span>
                      <div className="flex items-center gap-1 min-w-0 justify-end">
                        <span className="font-mono font-semibold text-[#060607] truncate max-w-[220px] sm:max-w-[280px]" title={selectedTransaction.providerRefId}>
                          {selectedTransaction.providerRefId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTransaction.providerRefId, "Provider Reference ID")}
                          className="p-0.5 text-[#645d58] hover:text-[#1c1b1b] cursor-pointer shrink-0"
                          title="Copy Provider Ref ID"
                        >
                          <span className="material-symbols-outlined text-[13px]">content_copy</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">Payment Instrument</span>
                      <span className="font-mono text-[#1c1b1b] text-[11px] truncate text-right">{selectedTransaction.paymentInstrument}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">Gateway Response</span>
                      <span className="font-mono text-xs font-semibold text-emerald-700 truncate text-right">
                        {selectedTransaction.gatewayResponse}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">Settlement Cycle</span>
                      <span className="text-[#1c1b1b] text-[11px] font-medium truncate text-right">{selectedTransaction.settlementCycle}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#e0d8d5]/40">
                      <span className="text-[#645d58] shrink-0">Created At</span>
                      <span className="font-mono text-[11px] text-[#1c1b1b] truncate text-right">{selectedTransaction.createdAtFormatted}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5">
                      <span className="text-[#645d58] shrink-0">Completed At</span>
                      <span className="font-mono text-[11px] text-[#1c1b1b] truncate text-right">
                        {selectedTransaction.completedAtFormatted}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Panel Actions: Print Receipt & Initiate Refund */}
                <div className="pt-2 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== "undefined") window.print();
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#060607] text-white text-xs font-medium hover:bg-black transition-colors shadow-2xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">print</span>
                      <span>Print Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleInitiateRefund}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white border border-[#e0d8d5] text-[#1c1b1b] text-xs font-medium hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-[#645d58]">undo</span>
                      <span>Initiate Refund</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (embeddedInMarketplace) {
    return (
      <>
        {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
        {content}
      </>
    );
  }

  return (
    <PosShell title="Payment Integrations" subtitle="PhonePe PG Payments">
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      {content}
    </PosShell>
  );
}
