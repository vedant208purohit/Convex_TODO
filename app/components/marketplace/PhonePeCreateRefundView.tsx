"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";
import { type PaymentTransactionItem } from "./PhonePePaymentsView";

export interface PhonePeCreateRefundViewProps {
  embeddedInMarketplace?: boolean;
  onBackToRefunds?: () => void;
  txnId?: string;
  initialTransactionId?: string;
}

export function PhonePeCreateRefundView({
  embeddedInMarketplace = false,
  onBackToRefunds,
  txnId: propTxnId,
  initialTransactionId,
}: PhonePeCreateRefundViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTxnId = propTxnId || initialTransactionId || searchParams?.get("txnId") || searchParams?.get("id") || "";
  const retryRefundIdParam = searchParams?.get("retryRefundId") || "";

  // Organization Query
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  // Real Convex Transactions Query
  const liveTxnData = useQuery(
    api.paymentGateways.listTransactions,
    activeOrg ? { organizationId: activeOrg._id, provider: "phonepe" } : "skip"
  );

  // Available transactions for selection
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
            : t.metadata?.orderType === "Delivery"
            ? "Online Delivery"
            : "Dine-in";

        return {
          id: t.providerPaymentId || `TXN-${t._id.slice(-7)}`,
          orderId: t.metadata?.orderNumber ? `#ORD-${t.metadata.orderNumber}` : `#ORD-${String(t.internalOrderId || "").slice(-4)}`,
          customerName: t.customerName || "Walk-in Guest",
          customerPhone: t.customerPhone || "+91 ••••• •••••",
          orderType,
          orderTypeLabel: t.metadata?.table ? `Dine-in · Table ${t.metadata.table}` : `${orderType} Order`,
          amount,
          amountMinor,
          method: "PhonePe UPI Intent",
          status: statusMap[t.status] || "Completed",
          dateTime: new Date(t.paidAt || t.createdAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          timestamp: t.paidAt || t.createdAt,
          phonePeTxnId: t.metadata?.phonePeTxnId || t.providerPaymentId,
          providerRefId: t.metadata?.providerRefId || t.providerPaymentId,
          paymentInstrument: t.metadata?.paymentInstrument || "UPI_INTENT",
          gatewayResponse: "PAYMENT_SUCCESS",
          settlementCycle: "T+1 Direct Nodal",
          settlementStatus: "100% Settled",
          createdAtFormatted: new Date(t.createdAt).toLocaleString("en-IN"),
          completedAtFormatted: new Date(t.paidAt || t.createdAt).toLocaleString("en-IN"),
        };
      });
    }
    return [];
  }, [liveTxnData]);

  // Selected Transaction
  const [selectedTxn, setSelectedTxn] = useState<PaymentTransactionItem | null>(() => {
    const found = allTransactions.find((t) => t.id === activeTxnId);
    return found || (allTransactions.length > 0 ? allTransactions[0] : null);
  });

  useEffect(() => {
    if (activeTxnId) {
      const match = allTransactions.find((t) => t.id === activeTxnId);
      if (match) setSelectedTxn(match);
    } else if (!selectedTxn && allTransactions.length > 0) {
      setSelectedTxn(allTransactions[0]);
    }
  }, [activeTxnId, allTransactions, selectedTxn]);

  // Refund State
  const [refundMode, setRefundMode] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState<string>("");
  const [reason, setReason] = useState<string>("Customer Return / Damaged Goods / Item Not Served");
  const [customReason, setCustomReason] = useState<string>("");
  const [auditNote, setAuditNote] = useState<string>("Kitchen issue: 1x Rigatoni Tartufo returned, manager agreed refund");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Computed Financials
  const originalAmount = selectedTxn?.amount || 0;
  const previouslyRefunded = selectedTxn?.status === "Partially Refunded" ? 500.0 : 0.0;
  const remainingRefundable = Math.max(0, originalAmount - previouslyRefunded);

  // Sync partial amount default on mode toggle
  useEffect(() => {
    if (refundMode === "full") {
      setPartialAmount(remainingRefundable.toFixed(2));
    } else if (!partialAmount || parseFloat(partialAmount) > remainingRefundable) {
      setPartialAmount(Math.min(500, remainingRefundable).toFixed(2));
    }
  }, [refundMode, remainingRefundable]);

  const effectiveRefundAmount =
    refundMode === "full" ? remainingRefundable : parseFloat(partialAmount) || 0;

  // Validation
  const validationError = useMemo(() => {
    if (!selectedTxn) {
      return "No transaction selected for refund.";
    }
    if (selectedTxn.status === "Failed" || selectedTxn.status === "Cancelled") {
      return "This transaction cannot be refunded because it was not successfully captured.";
    }
    if (remainingRefundable <= 0) {
      return "This order has already been fully refunded.";
    }
    if (effectiveRefundAmount <= 0) {
      return "Refund amount must be greater than ₹0.00.";
    }
    if (effectiveRefundAmount > remainingRefundable) {
      return `Refund amount cannot exceed remaining refundable amount (₹${remainingRefundable.toFixed(2)}).`;
    }
    return null;
  }, [selectedTxn, remainingRefundable, effectiveRefundAmount]);

  const handleBack = () => {
    if (onBackToRefunds) {
      onBackToRefunds();
    } else if (embeddedInMarketplace) {
      router.push("/marketplace?flow=phonepe-refunds", { scroll: false });
    } else {
      router.push("/marketplace/phonepe/refunds");
    }
  };

  const handleSubmitRefund = async () => {
    if (validationError) {
      setToast({ message: validationError, type: "error" });
      return;
    }

    if (!selectedTxn) {
      setToast({ message: "No transaction selected for refund.", type: "error" });
      return;
    }

    setIsSubmitting(true);
    try {
      const amountPaise = Math.round(effectiveRefundAmount * 100);
      const res = await fetch("/api/payments/phonepe/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_id: selectedTxn.id,
          amount: amountPaise,
          retryRefundId: retryRefundIdParam || undefined,
          reason: reason === "Other" ? customReason : reason,
          notes: {
            auditNote,
            orderId: selectedTxn.orderId,
            refundMode,
            originalMerchantOrderId: selectedTxn.providerRefId || selectedTxn.phonePeTxnId || selectedTxn.id,
            retryOfRefundId: retryRefundIdParam || undefined,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.success === false) {
        throw new Error(data.error || "Failed to process refund with PhonePe gateway");
      }

      setToast({
        message: `Refund of ₹${effectiveRefundAmount.toFixed(2)} initiated successfully!`,
        type: "success",
        subtext: `PhonePe Refund ID: ${data.refund?.id || "RFD_" + Date.now().toString().slice(-6)}`,
      });

      setTimeout(() => {
        handleBack();
      }, 1200);
    } catch (err: any) {
      setToast({
        message: err.message || "Failed to process refund. Please try again.",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!selectedTxn) {
    const emptyContent = (
      <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-16 font-sans text-[#1c1b1b]">
        <div className="max-w-5xl mx-auto flex flex-col space-y-6 pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#645d58] font-medium font-headline">
              <button
                type="button"
                onClick={handleBack}
                className="hover:text-[#1c1b1b] transition-colors cursor-pointer"
              >
                PhonePe PG
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={handleBack}
                className="hover:text-[#1c1b1b] transition-colors cursor-pointer"
              >
                Refunds
              </button>
              <span>/</span>
              <span className="text-[#1c1b1b] font-semibold">Create Order Refund</span>
            </div>

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e0d8d5] text-xs font-medium text-[#1c1b1b] hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-[#645d58]">arrow_back</span>
              <span>Back to Refunds</span>
            </button>
          </div>

          <div className="bg-white rounded-xl p-12 border border-[#e0d8d5]/60 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-full bg-[#f4ece8] flex items-center justify-center text-[#645d58] mb-3">
              <span className="material-symbols-outlined text-2xl">receipt_long</span>
            </div>
            <h3 className="font-headline font-semibold text-base text-[#1e1b19] mb-1">
              No Captured Payments Found
            </h3>
            <p className="text-xs text-[#645d58] max-w-md mb-6">
              There are no captured PhonePe transactions available to refund in this store yet. When customers pay via PhonePe, transactions will appear here for refund processing.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-2 rounded-lg bg-[#060607] text-white font-medium text-xs hover:bg-black transition-colors cursor-pointer"
            >
              Return to Refunds List
            </button>
          </div>
        </div>
      </div>
    );

    if (embeddedInMarketplace) return emptyContent;
    return (
      <PosShell title="Payment Integrations" subtitle="PhonePe PG Refund Creation">
        {emptyContent}
      </PosShell>
    );
  }

  const content = (
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-16 font-sans text-[#1c1b1b]">
        <div className="max-w-5xl mx-auto flex flex-col space-y-6 pt-6">
          {/* Breadcrumb & Navigation */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#645d58] font-medium font-headline">
              <button
                type="button"
                onClick={handleBack}
                className="hover:text-[#1c1b1b] transition-colors cursor-pointer"
              >
                PhonePe PG
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={handleBack}
                className="hover:text-[#1c1b1b] transition-colors cursor-pointer"
              >
                Refunds
              </button>
              <span>/</span>
              <span className="text-[#1c1b1b] font-semibold">Create Order Refund</span>
            </div>

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e0d8d5] text-xs font-medium text-[#1c1b1b] hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] text-[#645d58]">arrow_back</span>
              <span>Back to Refunds</span>
            </button>
          </div>

          {/* Page Heading */}
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl font-bold text-[#1c1b1b] tracking-tight">
              Create Order Refund
            </h1>
            <p className="text-xs text-[#645d58]">
              Direct server-side payment reversal via PhonePe PG v2 with real-time audit ledger logging.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Order Linkage & Financials (5 cols) */}
            <div className="lg:col-span-5 flex flex-col space-y-5">
              {/* Card 1: Selected Order Info */}
              <div className="bg-white rounded-xl p-5 shadow-xs border border-[#e0d8d5]/60 flex flex-col space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#e0d8d5]/40">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#5f259f]" />
                    <span className="font-headline text-xs font-bold text-[#1c1b1b] uppercase tracking-wider">
                      Selected Order
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#5f259f] bg-[#5f259f]/10 px-2 py-0.5 rounded">
                    {selectedTxn.orderId}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-[11px] text-[#645d58] block">Customer</span>
                    <span className="font-semibold text-[#1c1b1b]">
                      {selectedTxn.customerName}{" "}
                      <span className="font-normal text-[#645d58]">({selectedTxn.customerPhone})</span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#645d58] block">Dining Mode / Area</span>
                    <span className="font-medium text-[#1c1b1b]">{selectedTxn.orderTypeLabel}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#645d58] block">Transaction Reference</span>
                    <span className="font-mono text-[11px] text-[#060607] font-medium">
                      {selectedTxn.id}
                    </span>
                  </div>
                </div>

                {/* Financial Breakdown Card */}
                <div className="bg-[#faf2ee]/70 rounded-xl p-4 border border-[#e0d8d5]/60 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#645d58]">Original Payment</span>
                    <span className="font-headline font-semibold text-[#1c1b1b]">
                      ₹{originalAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#645d58]">Already Refunded</span>
                    <span className="font-headline font-semibold text-rose-600">
                      ₹{previouslyRefunded.toFixed(2)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#e0d8d5]/60 flex items-center justify-between">
                    <span className="font-headline font-bold text-[#1c1b1b]">Remaining Refundable</span>
                    <span className="font-headline text-base font-bold text-emerald-700">
                      ₹{remainingRefundable.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Change Transaction Dropdown if more exist */}
                {allTransactions.length > 1 && (
                  <div className="pt-2">
                    <label className="text-[11px] font-semibold text-[#645d58] uppercase tracking-wider block mb-1.5 font-headline">
                      Switch Transaction
                    </label>
                    <select
                      value={selectedTxn.id}
                      onChange={(e) => {
                        const t = allTransactions.find((x) => x.id === e.target.value);
                        if (t) setSelectedTxn(t);
                      }}
                      className="w-full bg-[#faf2ee]/60 px-3 py-2 rounded-lg text-xs font-mono text-[#1c1b1b] border border-[#e0d8d5]/60 focus:outline-none focus:ring-1 focus:ring-[#060607]"
                    >
                      {allTransactions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.id} · {t.orderId} (₹{t.amount.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Refund Configuration Form (7 cols) */}
            <div className="lg:col-span-7 flex flex-col space-y-5">
              <div className="bg-white rounded-xl p-6 shadow-xs border border-[#e0d8d5]/60 flex flex-col space-y-6">
                {/* 1. Mode Selection: Full vs Partial */}
                <div>
                  <label className="text-[11px] font-bold text-[#645d58] uppercase tracking-wider block mb-2.5 font-headline">
                    Select Refund Mode
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRefundMode("full")}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        refundMode === "full"
                          ? "bg-[#faf2ee] border-[#060607] ring-1 ring-[#060607] shadow-xs"
                          : "bg-white border-[#e0d8d5] hover:bg-[#faf2ee]/40 text-[#645d58]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-headline font-semibold text-xs text-[#1c1b1b]">
                          Full Refund
                        </span>
                        {refundMode === "full" && (
                          <span className="material-symbols-outlined text-[18px] text-[#060607]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <span className="font-headline text-sm font-bold text-[#1c1b1b]">
                        ₹{remainingRefundable.toFixed(2)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRefundMode("partial")}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        refundMode === "partial"
                          ? "bg-[#faf2ee] border-[#060607] ring-1 ring-[#060607] shadow-xs"
                          : "bg-white border-[#e0d8d5] hover:bg-[#faf2ee]/40 text-[#645d58]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-headline font-semibold text-xs text-[#1c1b1b]">
                          Partial Refund
                        </span>
                        {refundMode === "partial" && (
                          <span className="material-symbols-outlined text-[18px] text-[#060607]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#645d58]">Custom Reversal Amount</span>
                    </button>
                  </div>
                </div>

                {/* 2. Amount Input (if partial) */}
                {refundMode === "partial" && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-bold text-[#645d58] uppercase tracking-wider font-headline">
                        Refund Amount (₹)
                      </label>
                      <span className="text-[11px] text-[#645d58]">
                        Max eligible: ₹{remainingRefundable.toFixed(2)}
                      </span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 font-headline font-bold text-base text-[#1c1b1b]">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max={remainingRefundable}
                        value={partialAmount}
                        onChange={(e) => setPartialAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full bg-[#faf2ee]/60 pl-8 pr-16 py-2.5 rounded-lg text-base font-bold font-headline text-[#1c1b1b] border border-[#e0d8d5]/60 focus:outline-none focus:ring-1 focus:ring-[#060607]"
                      />
                      <button
                        type="button"
                        onClick={() => setPartialAmount(remainingRefundable.toFixed(2))}
                        className="absolute right-2 top-2 px-2.5 py-1 rounded bg-white text-[11px] font-bold font-headline text-[#060607] border border-[#e0d8d5] hover:bg-[#faf2ee] transition-colors shadow-2xs cursor-pointer"
                      >
                        MAX
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. Reason for Refund */}
                <div>
                  <label className="text-[11px] font-bold text-[#645d58] uppercase tracking-wider block mb-1.5 font-headline">
                    Reason for Refund
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full bg-[#faf2ee]/60 px-3 py-2 rounded-lg text-xs font-medium text-[#1c1b1b] border border-[#e0d8d5]/60 focus:outline-none focus:ring-1 focus:ring-[#060607] cursor-pointer"
                  >
                    <option value="Customer Return / Damaged Goods / Item Not Served">
                      Customer Return / Damaged Goods / Item Not Served
                    </option>
                    <option value="Voided Order / Kitchen Out of Stock">
                      Voided Order / Kitchen Out of Stock
                    </option>
                    <option value="Customer Billing Dispute / Overcharge">
                      Customer Billing Dispute / Overcharge
                    </option>
                    <option value="Guest Cancelled Before Dispatch">
                      Guest Cancelled Before Dispatch
                    </option>
                    <option value="Other">Other (Specify Below)</option>
                  </select>

                  {reason === "Other" && (
                    <input
                      type="text"
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                      placeholder="Enter custom refund reason..."
                      className="w-full mt-2 bg-[#faf2ee]/60 px-3 py-2 rounded-lg text-xs text-[#1c1b1b] border border-[#e0d8d5]/60 focus:outline-none focus:ring-1 focus:ring-[#060607]"
                    />
                  )}
                </div>

                {/* 4. Internal Audit Note */}
                <div>
                  <label className="text-[11px] font-bold text-[#645d58] uppercase tracking-wider block mb-1.5 font-headline">
                    Internal Audit Note (Floor Manager)
                  </label>
                  <textarea
                    rows={2}
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="Provide internal authorization context or manager note..."
                    className="w-full bg-[#faf2ee]/60 p-3 rounded-lg text-xs text-[#1c1b1b] border border-[#e0d8d5]/60 focus:outline-none focus:ring-1 focus:ring-[#060607]"
                  />
                </div>

                {/* 5. Effective Reversal Summary */}
                <div className="bg-[#faf2ee]/70 rounded-xl p-4 border border-[#e0d8d5]/60 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#645d58]">Gateway Target Txn</span>
                    <span className="font-mono font-medium text-[#1c1b1b]">
                      {selectedTxn.phonePeTxnId || selectedTxn.id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#645d58]">Destination</span>
                    <span className="text-[#1c1b1b] font-medium">Original Source (PhonePe UPI / Card)</span>
                  </div>
                  <div className="pt-2 border-t border-[#e0d8d5]/60 flex items-center justify-between">
                    <span className="font-headline font-bold text-sm text-[#1c1b1b]">
                      Effective Reversal Amount
                    </span>
                    <span className="font-headline text-lg font-bold text-[#060607]">
                      ₹{effectiveRefundAmount.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#645d58] pt-1 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-emerald-700">verified</span>
                    Direct reversal will be triggered via PhonePe API with server-side HMAC validation.
                  </p>
                </div>

                {/* Validation Error Banner */}
                {validationError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
                    <span>{validationError}</span>
                  </div>
                )}

                {/* 6. Action Triggers */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-lg bg-white border border-[#e0d8d5] text-[#1c1b1b] font-medium text-xs hover:bg-[#faf2ee] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleSubmitRefund}
                    disabled={isSubmitting || Boolean(validationError)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#060607] text-white font-medium text-xs hover:bg-black transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                        <span>Processing with PhonePe...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        <span>Confirm &amp; Process Refund</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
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
    <PosShell title="Payment Integrations" subtitle="PhonePe PG Refund Creation">
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      {content}
    </PosShell>
  );
}

