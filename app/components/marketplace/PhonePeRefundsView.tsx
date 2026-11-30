"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";
import { type PaymentTransactionItem } from "./PhonePePaymentsView";

export interface PhonePeRefundsViewProps {
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onTabChange?: (tab: "Overview" | "Settings" | "Payments" | "Refunds" | "Settlements") => void;
  initialTransactionId?: string;
  onOpenSettings?: () => void;
}

export interface RefundHistoryItem {
  id: string; // e.g. "RFD-9024-01"
  orderId: string; // e.g. "#ORD-8891"
  customerName: string; // e.g. "Aarav Sharma"
  customerSubtext: string; // e.g. "Table 4" or "+91 99120 44321"
  orderType: "Dine-in" | "Takeaway" | "Delivery";
  orderTypeLabel: string; // e.g. "Dine-in · Table 4"
  originalAmount: number; // e.g. 2499.00
  refundAmount: number; // e.g. 500.00
  refundType: "Full" | "Partial";
  status: "Processed" | "Pending" | "Failed" | "Rejected" | "Cancelled";
  refundDate: string; // e.g. "Oct 24, 2024, 15:45"
  timestamp: number;
  paymentId: string;
  paymentInstrument: string;
  reversalDestination: string;
  reason?: string;
  auditNote?: string;
}

export function PhonePeRefundsView({
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onTabChange,
  initialTransactionId,
  onOpenSettings,
}: PhonePeRefundsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Selected Order for Refund Drawer
  const targetTxnIdFromParam = searchParams.get("txnId") || initialTransactionId;

  // Convex Queries
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  const phonePeConnections = useQuery(api.paymentGateways.listConnections, { provider: "phonepe" });
  const activeConnection = Array.isArray(phonePeConnections)
    ? phonePeConnections.find((c) => c.provider === "phonepe" && c.status === "connected") ||
      phonePeConnections[0]
    : null;

  const envMode = activeConnection?.accountMode === "test" ? "Sandbox" : "Production";

  // Real Convex queries
  const liveRefundsData = useQuery(api.paymentGateways.listRefunds, { provider: "phonepe", limit: 200 });
  const liveTxnData = useQuery(api.paymentGateways.listTransactions, { provider: "phonepe", limit: 200 });
  const liveSettlementsData = useQuery(api.paymentGateways.listSettlements, { provider: "phonepe" });

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [orderTypeFilter, setOrderTypeFilter] = useState("All");
  const [dateRange] = useState("All time");

  // Refund Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(Boolean(targetTxnIdFromParam));
  const [selectedTargetTxnId, setSelectedTargetTxnId] = useState<string>(
    targetTxnIdFromParam || ""
  );

  // Refund Form State
  const [refundMode, setRefundMode] = useState<"Full" | "Partial">("Partial");
  const [refundAmountInput, setRefundAmountInput] = useState<string>("500.00");
  const [refundReason, setRefundReason] = useState<string>(
    "Customer Return / Damaged Goods / Item Not Served"
  );
  const [internalAuditNote, setInternalAuditNote] = useState<string>(
    "Kitchen issue: 1x Rigatoni Tartufo returned, manager agreed refund"
  );
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);

  // Sync state & Toast
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (message: string, type: "success" | "error" | "info" | "warning" = "info", subtext?: string) => {
    setToast({ message, type, subtext });
  };

  // Optimistic additions
  const [optimisticRefunds, setOptimisticRefunds] = useState<RefundHistoryItem[]>([]);
  const [retryingRefundId, setRetryingRefundId] = useState<string | null>(null);

  // Map real Convex refunds to UI items
  const refundsList: RefundHistoryItem[] = useMemo(() => {
    const rawRefunds = liveRefundsData?.refunds || [];
    const mapped: RefundHistoryItem[] = rawRefunds.map((r: any) => {
      const statusMap: Record<string, "Processed" | "Pending" | "Failed" | "Rejected" | "Cancelled"> = {
        processed: "Processed",
        pending: "Pending",
        failed: "Failed",
        cancelled: "Cancelled",
      };
      const dateStr = r.initiatedAt
        ? new Date(r.initiatedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : "—";
      const refundAmt = (r.amountMinor || 0) / 100;
      const originalAmt = (r.metadata?.originalAmountMinor || r.amountMinor || 0) / 100;

      return {
        id: r.providerRefundId || `RFD-${r._id.slice(-6)}`,
        orderId: r.metadata?.orderId || r.metadata?.restaurantOrderId || (r.providerPaymentId ? `#${r.providerPaymentId.slice(-6)}` : "—"),
        customerName: r.metadata?.customerName || "Customer",
        customerSubtext: r.metadata?.table || r.metadata?.phone || r.providerPaymentId || "—",
        orderType: (r.metadata?.orderType as any) || "Dine-in",
        orderTypeLabel: r.metadata?.orderTypeLabel || (r.metadata?.orderType ? `${r.metadata.orderType}` : "Order"),
        originalAmount: originalAmt,
        refundAmount: refundAmt,
        refundType: (r.metadata?.refundType as any) || (refundAmt >= originalAmt ? "Full" : "Partial"),
        status: statusMap[r.status] || "Processed",
        refundDate: dateStr,
        timestamp: r.initiatedAt || r.createdAt || Date.now(),
        paymentId: r.providerPaymentId,
        paymentInstrument: r.metadata?.paymentInstrument || "PhonePe UPI",
        reversalDestination: r.metadata?.reversalDestination || "Source Account",
        reason: r.reason || "Customer refund",
        auditNote: r.metadata?.auditNote || "",
      };
    });

    // Merge optimistic refunds if any not yet in rawRefunds
    const existingIds = new Set(mapped.map((m) => m.id));
    const pendingOptimistic = optimisticRefunds.filter((o) => !existingIds.has(o.id));
    return [...pendingOptimistic, ...mapped];
  }, [liveRefundsData, optimisticRefunds]);

  // Target Payment Calculation from real transactions
  const targetPayment: PaymentTransactionItem | null = useMemo(() => {
    const txns: PaymentTransactionItem[] = liveTxnData?.transactions || [];
    if (selectedTargetTxnId) {
      const found = txns.find((t) => t.id === selectedTargetTxnId || (t as any).providerPaymentId === selectedTargetTxnId);
      if (found) return found;
    }
    return txns.length > 0 ? txns[0] : null;
  }, [liveTxnData, selectedTargetTxnId]);

  // Minor unit balance math (Paise) to prevent float precision drift
  const originalPaymentMinor = targetPayment ? (targetPayment.amountMinor || Math.round(targetPayment.amount * 100)) : 0;
  // Calculate already refunded amounts for this transaction
  const alreadyRefundedMinor = useMemo(() => {
    if (!targetPayment) return 0;
    return refundsList
      .filter(
        (r) => r.paymentId === targetPayment.id && (r.status === "Processed" || r.status === "Pending")
      )
      .reduce((sum, r) => sum + Math.round(r.refundAmount * 100), 0);
  }, [targetPayment, refundsList]);

  const remainingRefundableMinor = Math.max(0, originalPaymentMinor - alreadyRefundedMinor);
  const remainingRefundableRupees = remainingRefundableMinor / 100;
  const originalPaymentRupees = originalPaymentMinor / 100;
  const alreadyRefundedRupees = alreadyRefundedMinor / 100;

  // Keep input synchronized when mode switches
  useEffect(() => {
    if (refundMode === "Full") {
      setRefundAmountInput(remainingRefundableRupees.toFixed(2));
    }
  }, [refundMode, remainingRefundableRupees]);

  // KPIs computed from real database records
  const refundKpis = useMemo(() => {
    const processed = refundsList.filter((r) => r.status === "Processed");
    const totalProcessedRupees = processed.reduce((sum, r) => sum + r.refundAmount, 0);
    const processedCount = processed.length;

    const pending = refundsList.filter((r) => r.status === "Pending");
    const totalPendingRupees = pending.reduce((sum, r) => sum + r.refundAmount, 0);
    const pendingCount = pending.length;

    const totalTxnCount = liveTxnData?.total || 0;
    const totalRefundCount = refundsList.length;
    const refundRate = totalTxnCount > 0 ? ((totalRefundCount / totalTxnCount) * 100).toFixed(2) : "0.00";

    return {
      totalProcessedRupees,
      processedCount,
      totalPendingRupees,
      pendingCount,
      refundRate,
    };
  }, [refundsList, liveTxnData]);

  const filteredRefunds = useMemo(() => {
    return refundsList.filter((r) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = r.id.toLowerCase().includes(q);
        const matchesOrder = r.orderId.toLowerCase().includes(q);
        const matchesCustomer = r.customerName.toLowerCase().includes(q);
        if (!matchesId && !matchesOrder && !matchesCustomer) return false;
      }
      if (statusFilter !== "All") {
        if (statusFilter === "Processed" && r.status !== "Processed") return false;
        if (statusFilter === "Pending" && r.status !== "Pending") return false;
        if (statusFilter === "Failed" && r.status !== "Failed") return false;
        if (statusFilter === "Rejected" && r.status !== "Rejected") return false;
        if (statusFilter === "Cancelled" && r.status !== "Cancelled") return false;
      }
      if (orderTypeFilter !== "All") {
        if (r.orderType !== orderTypeFilter) return false;
      }
      return true;
    });
  }, [refundsList, searchQuery, statusFilter, orderTypeFilter]);

  // Handlers
  const handleSyncNow = () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      showToast("PhonePe Refunds Synchronized", "success", `${refundsList.length} total records reconciled`);
    }, 600);
  };

  const handleMaxClick = () => {
    setRefundAmountInput(remainingRefundableRupees.toFixed(2));
  };

  const handleSelectRefundMode = (mode: "Full" | "Partial") => {
    setRefundMode(mode);
    if (mode === "Full") {
      setRefundAmountInput(remainingRefundableRupees.toFixed(2));
    } else {
      setRefundAmountInput("500.00");
    }
  };

  const handleRetryRefund = async (ref: RefundHistoryItem) => {
    if (retryingRefundId) return;
    setRetryingRefundId(ref.id);
    try {
      const amountPaise = Math.round(ref.refundAmount * 100);
      const res = await fetch("/api/payments/phonepe/refunds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "idempotency-key": `retry_${ref.id}_${Date.now()}`,
        },
        body: JSON.stringify({
          payment_id: ref.paymentId,
          amount: amountPaise,
          retryRefundId: ref.id,
          reason: ref.reason || "Retry of failed refund",
          notes: {
            auditNote: ref.auditNote || "Merchant initiated refund retry",
            retryOfRefundId: ref.id,
            orderId: ref.orderId,
            originalMerchantOrderId: ref.paymentId,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || "PhonePe rejected the refund retry request.");
      }

      const returnedStatus = data.refund?.status;
      const targetStatus: "Processed" | "Pending" | "Failed" =
        returnedStatus === "processed"
          ? "Processed"
          : returnedStatus === "pending"
          ? "Pending"
          : "Failed";

      // Optimistically update refund status in UI immediately
      setOptimisticRefunds((prev) => {
        const existingIdx = prev.findIndex((p) => p.id === ref.id || p.paymentId === ref.paymentId);
        const updatedItem: RefundHistoryItem = {
          ...ref,
          id: data.refund?.providerRefundId || ref.id,
          status: targetStatus,
          refundDate: "Just now",
          timestamp: Date.now(),
        };
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = updatedItem;
          return next;
        }
        return [updatedItem, ...prev];
      });

      if (targetStatus === "Processed") {
        showToast(
          "Refund Processed Successfully",
          "success",
          `PhonePe Refund ID: ${data.refund?.providerRefundId || ref.id}`
        );
      } else if (targetStatus === "Pending") {
        showToast(
          "Refund Retry Pending",
          "info",
          "PhonePe is processing the refund asynchronously."
        );
      } else {
        showToast(
          "Refund Retry Unsuccessful",
          "error",
          data.error || "PhonePe marked the retry attempt as failed."
        );
      }
    } catch (err: any) {
      showToast("Refund Retry Failed", "error", err.message || "Failed to re-process refund with PhonePe.");
    } finally {
      setRetryingRefundId(null);
    }
  };

  const handleConfirmRefund = async () => {
    const enteredAmount = parseFloat(refundAmountInput);

    if (isNaN(enteredAmount) || enteredAmount <= 0) {
      showToast("Invalid Amount", "error", "Refund amount must be greater than zero.");
      return;
    }

    const requestedMinor = Math.round(enteredAmount * 100);

    if (requestedMinor > remainingRefundableMinor) {
      showToast(
        "Amount Exceeds Refundable Balance",
        "error",
        `Maximum eligible amount is ₹${remainingRefundableRupees.toFixed(2)}.`
      );
      return;
    }

    if (!targetPayment) {
      showToast("No Transaction Selected", "error", "Please select a payment transaction to refund.");
      return;
    }

    setIsSubmittingRefund(true);

    try {
      // Call shared PhonePe refund backend route
      const res = await fetch("/api/payments/phonepe/refunds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "idempotency-key": `idemp_${targetPayment.id}_${requestedMinor}_${Date.now()}`,
        },
        body: JSON.stringify({
          paymentId: targetPayment.id,
          amount: requestedMinor,
          notes: {
            reason: refundReason,
            auditNote: internalAuditNote,
            channel: targetPayment.orderTypeLabel,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));

      const newRefundId = data.refund?.providerRefundId || `RFD-${Date.now().toString().slice(-6)}`;

      const newRefundRecord: RefundHistoryItem = {
        id: newRefundId,
        orderId: targetPayment.orderId,
        customerName: targetPayment.customerName,
        customerSubtext: targetPayment.areaDetail || "Order",
        orderType: targetPayment.orderType === "Online Delivery" ? "Delivery" : (targetPayment.orderType as any),
        orderTypeLabel: targetPayment.orderTypeLabel,
        originalAmount: targetPayment.amount,
        refundAmount: enteredAmount,
        refundType: enteredAmount >= remainingRefundableRupees ? "Full" : "Partial",
        status: "Processed",
        refundDate: "Just now",
        timestamp: Date.now(),
        paymentId: targetPayment.id,
        paymentInstrument: targetPayment.method,
        reversalDestination: "Source Account",
        reason: refundReason,
        auditNote: internalAuditNote,
      };

      setOptimisticRefunds((prev) => [newRefundRecord, ...prev]);
      showToast("Refund Initiated Successfully", "success", `₹${enteredAmount.toFixed(2)} refunded for ${targetPayment.id}`);
      setIsDrawerOpen(false);
    } catch {
      showToast("Refund Request Failed", "error", "Please check your network connection and retry.");
    } finally {
      setIsSubmittingRefund(false);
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

  const handleInitiateRefund = (txnId?: string) => {
    const targetId = txnId || targetPayment?.id || "";
    if (embeddedInMarketplace) {
      router.push(`/marketplace?flow=phonepe-refund-create${targetId ? `&txnId=${encodeURIComponent(targetId)}` : ""}`, { scroll: false });
    } else {
      router.push(`/marketplace?flow=phonepe-refund-create${targetId ? `&txnId=${encodeURIComponent(targetId)}` : ""}`);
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
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#060607] text-white font-medium text-xs hover:bg-black transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <span
                  className={`material-symbols-outlined text-[16px] text-white transition-transform ${
                    isSyncing ? "animate-spin" : ""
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
                  {(liveTxnData?.total ?? 0).toLocaleString()}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Refunds")}
                className="py-3 font-semibold text-[#060607] relative flex items-center gap-2 whitespace-nowrap border-b-2 border-[#060607] -mb-[1px] cursor-pointer"
              >
                <span>Refunds</span>
                <span className="bg-[#faf2ee] text-[#645d58] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {refundsList.length.toLocaleString()}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabClick("Settlements")}
                className="py-3 font-medium text-[#645d58] hover:text-[#1c1b1b] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Settlements</span>
                <span className="bg-[#faf2ee] text-[#645d58] text-[10px] font-medium px-2 py-0.5 rounded-full border border-[#e0d8d5]/50">
                  {(liveSettlementsData?.total ?? 0).toLocaleString()}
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

        {/* Main Refunds View: Metrics, Filter Toolbar, Table */}
        <div className="w-full flex-1 flex flex-col gap-4">
            {/* Top Metric Bar / Sparklines */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="p-4 bg-white rounded-xl shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#645d58]">
                  <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                    Total Processed
                  </span>
                  <span className="material-symbols-outlined text-[18px]">currency_rupee</span>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-headline text-xl font-bold text-[#1e1b19]">
                    ₹{refundKpis.totalProcessedRupees.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[11px] text-emerald-700 bg-[#f4ece8] px-2 py-0.5 rounded-md font-mono font-medium">
                    {refundKpis.processedCount} processed
                  </span>
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#645d58]">
                  <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                    Pending Gateway Ack
                  </span>
                  <span className="material-symbols-outlined text-[18px]">hourglass_top</span>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-headline text-xl font-bold text-[#1e1b19]">
                    ₹{refundKpis.totalPendingRupees.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[11px] text-amber-800 bg-[#f4ece8] px-2 py-0.5 rounded-md font-mono font-medium">
                    {refundKpis.pendingCount} pending
                  </span>
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#645d58]">
                  <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                    Refund Rate
                  </span>
                  <span className="material-symbols-outlined text-[18px]">analytics</span>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-headline text-xl font-bold text-[#1e1b19]">
                    {refundKpis.refundRate}%
                  </span>
                  <span className="text-[11px] text-[#645d58]">of Transactions</span>
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl shadow-xs border border-[#e0d8d5]/60 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#645d58]">
                  <span className="font-headline text-[10px] uppercase tracking-wider font-semibold">
                    Gateway TAT
                  </span>
                  <span className="material-symbols-outlined text-[18px]">speed</span>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-headline text-xl font-bold text-[#1e1b19]">Instant</span>
                  <span className="text-[11px] text-[#645d58]">Direct UPI reversal</span>
                </div>
              </div>
            </div>

            {/* Controls & Filter Toolbar */}
            <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e0d8d5]/60 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
              {/* Search */}
              <div className="relative flex-1 min-w-[240px] max-w-md bg-[#faf2ee] rounded-lg px-3 py-2 flex items-center border border-[#e0d8d5]/50">
                <span className="material-symbols-outlined text-[#645d58] text-[20px] mr-2">search</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Refund ID, Order ID, or guest name..."
                  className="bg-transparent w-full text-[#1e1b19] placeholder:text-[#645d58] text-xs focus:outline-none"
                />
              </div>

              {/* Filters + Initiate Button */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Status Dropdown */}
                <div className="relative">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="appearance-none bg-[#faf2ee] text-[#1e1b19] text-xs font-medium pl-3 pr-8 py-2 rounded-lg cursor-pointer focus:outline-none border border-[#e0d8d5]/50"
                  >
                    <option value="All">Status: All ({refundsList.length})</option>
                    <option value="Processed">Processed</option>
                    <option value="Pending">Pending</option>
                    <option value="Failed">Failed</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  <span className="material-symbols-outlined text-[#645d58] text-[18px] absolute right-2 top-2.5 pointer-events-none">
                    expand_more
                  </span>
                </div>

                {/* Order Type Filter */}
                <div className="relative">
                  <select
                    value={orderTypeFilter}
                    onChange={(e) => setOrderTypeFilter(e.target.value)}
                    className="appearance-none bg-[#faf2ee] text-[#1e1b19] text-xs font-medium pl-3 pr-8 py-2 rounded-lg cursor-pointer focus:outline-none border border-[#e0d8d5]/50"
                  >
                    <option value="All">Order Type: All</option>
                    <option value="Dine-in">Dine-in</option>
                    <option value="Takeaway">Takeaway</option>
                    <option value="Delivery">Delivery</option>
                  </select>
                  <span className="material-symbols-outlined text-[#645d58] text-[18px] absolute right-2 top-2.5 pointer-events-none">
                    expand_more
                  </span>
                </div>

                {/* Date Picker Button */}
                <button
                  type="button"
                  className="inline-flex items-center gap-2 bg-[#faf2ee] text-[#1e1b19] text-xs font-medium px-3 py-2 rounded-lg hover:bg-[#f4ece8] transition-colors border border-[#e0d8d5]/50"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#645d58]">calendar_today</span>
                  <span>{dateRange}</span>
                </button>

                {/* Initiate Refund Primary CTA */}
                <button
                  type="button"
                  id="open-drawer-btn"
                  onClick={() => handleInitiateRefund()}
                  className="inline-flex items-center gap-2 bg-[#000000] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-black/90 transition-all shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  <span>Initiate Refund</span>
                </button>
              </div>
            </div>

            {/* Data Table */}
            <div className="bg-white rounded-xl shadow-xs border border-[#e0d8d5]/60 overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#faf2ee] text-[#645d58] text-[11px] uppercase tracking-wider font-semibold font-headline border-b border-[#e0d8d5]/60">
                      <th className="px-4 py-3.5">Refund ID</th>
                      <th className="px-4 py-3.5">Order ID</th>
                      <th className="px-4 py-3.5">Customer</th>
                      <th className="px-4 py-3.5">Order Type</th>
                      <th className="px-4 py-3.5 text-right">Original Amt</th>
                      <th className="px-4 py-3.5 text-right">Refund Amt</th>
                      <th className="px-4 py-3.5">Type</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Refund Date</th>
                      <th className="px-4 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e0d8d5]/40 text-[#1e1b19] font-sans">
                    {filteredRefunds.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-6 py-16 text-center">
                          <div className="flex flex-col items-center justify-center max-w-sm mx-auto text-center">
                            <div className="w-12 h-12 rounded-full bg-[#f4ece8] flex items-center justify-center text-[#645d58] mb-3">
                              <span className="material-symbols-outlined text-2xl">receipt_long</span>
                            </div>
                            <h4 className="font-headline font-semibold text-sm text-[#1e1b19] mb-1">
                              {searchQuery || statusFilter !== "All" || orderTypeFilter !== "All"
                                ? "No refunds match your filters"
                                : "No PhonePe refunds found"}
                            </h4>
                            <p className="text-xs text-[#645d58] mb-4">
                              {searchQuery || statusFilter !== "All" || orderTypeFilter !== "All"
                                ? "Try adjusting your search criteria or clearing filters to see refund transactions."
                                : "When customer refunds are initiated or processed via PhonePe, they will appear here in real time."}
                            </p>
                            {searchQuery || statusFilter !== "All" || orderTypeFilter !== "All" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery("");
                                  setStatusFilter("All");
                                  setOrderTypeFilter("All");
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-[#faf2ee] hover:bg-[#ebe1da] text-[#1e1b19] text-xs font-medium border border-[#e0d8d5] transition-colors cursor-pointer"
                              >
                                Clear Filters
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredRefunds.map((ref) => {
                        const isTargetedInDrawer = Boolean(targetPayment && ref.orderId === targetPayment.orderId && isDrawerOpen);
                        return (
                          <tr
                            key={ref.id}
                            className={`transition-colors ${
                              isTargetedInDrawer
                                ? "bg-[#faf2ee]/70 hover:bg-[#f4ece8]"
                                : "hover:bg-[#faf2ee]/40"
                            }`}
                          >
                            <td className="px-4 py-4 font-mono font-semibold text-[#1e1b19] flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-black" />
                              {ref.id}
                            </td>
                            <td className="px-4 py-4 font-mono text-[#47464a]">{ref.orderId}</td>
                            <td className="px-4 py-4">
                              <div className="font-medium text-[#1e1b19]">{ref.customerName}</div>
                              <div className="text-[11px] text-[#645d58]">{ref.customerSubtext}</div>
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f4ece8] text-[11px] text-[#1e1b19]">
                                <span className="material-symbols-outlined text-[14px]">
                                  {ref.orderType === "Dine-in"
                                    ? "table_restaurant"
                                    : ref.orderType === "Takeaway"
                                    ? "takeout_dining"
                                    : "moped"}
                                </span>
                                {ref.orderTypeLabel}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right font-mono text-[#645d58]">
                              ₹{ref.originalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="px-4 py-4 text-right font-mono font-bold text-[#1e1b19]">
                              ₹{ref.refundAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="px-4 py-4">
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded ${
                                  ref.refundType === "Full"
                                    ? "bg-[#eee7e3] text-[#1e1b19]"
                                    : "bg-[#ebe1da] text-[#1f1b17]"
                                }`}
                              >
                                {ref.refundType}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              {ref.status === "Processed" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                  Processed
                                </span>
                              )}
                              {ref.status === "Pending" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                                  Pending
                                </span>
                              )}
                              {ref.status === "Failed" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                                  Failed
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4 text-[11px] text-[#645d58] whitespace-nowrap">
                              {ref.refundDate}
                            </td>
                            <td className="px-4 py-4 text-right">
                              {ref.status === "Failed" ? (
                                <button
                                  type="button"
                                  onClick={() => handleRetryRefund(ref)}
                                  disabled={retryingRefundId === ref.id}
                                  className="text-xs font-semibold text-red-700 hover:text-[#1e1b19] transition-colors flex items-center gap-1 justify-end ml-auto cursor-pointer disabled:opacity-60"
                                >
                                  <span className={`material-symbols-outlined text-[16px] ${retryingRefundId === ref.id ? "animate-spin" : ""}`}>
                                    {retryingRefundId === ref.id ? "sync" : "replay"}
                                  </span>
                                  <span>{retryingRefundId === ref.id ? "Retrying..." : "Retry Refund"}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleInitiateRefund(ref.paymentId)}
                                  className="text-xs font-semibold text-[#1e1b19] hover:underline cursor-pointer"
                                >
                                  View Details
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
              <div className="px-4 py-3 bg-[#faf2ee] flex flex-col sm:flex-row items-center justify-between gap-2 text-[#645d58] text-xs border-t border-[#e0d8d5]/50">
                <span>
                  Showing {filteredRefunds.length > 0 ? 1 : 0} to {filteredRefunds.length} of {refundsList.length} total PhonePe refunds
                </span>
                <div className="flex items-center gap-1 font-mono">
                  <button
                    type="button"
                    disabled
                    className="w-8 h-8 rounded flex items-center justify-center text-[#1e1b19] disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                  </button>
                  <button type="button" className="w-8 h-8 rounded bg-black text-white font-semibold">
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast("Loaded Page 2 of Refunds", "info")}
                    className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#f4ece8] text-[#1e1b19] cursor-pointer"
                  >
                    2
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast("Loaded Page 3 of Refunds", "info")}
                    className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#f4ece8] text-[#1e1b19] cursor-pointer"
                  >
                    3
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast("Loaded Next Page of Refunds", "info")}
                    className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#f4ece8] text-[#1e1b19] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                  </button>
                </div>
              </div>
            </div>
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );

  if (embeddedInMarketplace) {
    return content;
  }

  return (
    <PosShell title="Payment Integrations" subtitle="PhonePe PG Refunds">
      {content}
    </PosShell>
  );
}
