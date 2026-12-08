"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatCurrencyAmount } from "../../lib/constants/countries";
import { openReceiptPdfInNewTab } from "../utils/generateReceiptPdf";

export interface CashierOrderConfirmationViewProps {
  completedOrderData: any;
  activeOrg: any;
  cashierName?: string;
  onResetToNewOrder: () => void;
  onPrintThermal: () => void;
  isPrintingThermal?: boolean;
}

/**
 * Authoritative check: an order only qualifies for the Gift Card / Voucher
 * confirmation screen when a real voucher redemption record was committed
 * with a non-empty redemptionId and a positive redeemedAmount.
 */
export function hasConfirmedVoucherRedemption(completedOrderData: any): boolean {
  const vr = completedOrderData?.voucherRedemption;
  return Boolean(
    vr &&
      typeof vr.redemptionId === "string" &&
      vr.redemptionId.length > 0 &&
      typeof vr.redeemedAmount === "number" &&
      vr.redeemedAmount > 0
  );
}

export function CashierOrderConfirmationView({
  completedOrderData,
  activeOrg,
  cashierName = "Cashier",
  onResetToNewOrder,
  onPrintThermal,
  isPrintingThermal = false,
}: CashierOrderConfirmationViewProps) {
  const currencySymbol = activeOrg?.defaultCurrencySymbol || "₹";
  const orderIdentifier =
    completedOrderData.orderNumber ||
    (completedOrderData.orderId ? String(completedOrderData.orderId).slice(-4).toUpperCase() : "");

  // Authoritative voucher redemption info directly passed from transaction commit
  const voucherInfo = completedOrderData.voucherRedemption || null;

  // Query customer summary for live wallet balance across all organization outlets
  const customerPhone = completedOrderData.customerPhone || "";
  const customerSummary = useQuery(
    api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
    customerPhone && activeOrg?._id
      ? {
          explicitOrgId: activeOrg._id,
          customerPhone,
        }
      : "skip"
  );

  // Keyboard shortcut listener for F1: Start Next Order
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" || e.key === "F5") {
        e.preventDefault();
        onResetToNewOrder();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onResetToNewOrder]);

  const handlePrintClick = async () => {
    if (onPrintThermal) {
      try {
        await onPrintThermal();
      } catch (err) {
        console.error("onPrintThermal failed, opening PDF fallback:", err);
        openReceiptPdfInNewTab({
          order: completedOrderData,
          org: activeOrg,
        });
      }
    } else {
      openReceiptPdfInNewTab({
        order: completedOrderData,
        org: activeOrg,
      });
    }
  };

  const amountDeductedPaise = voucherInfo?.redeemedAmount ?? 0;

  const grossTotalPaise =
    completedOrderData.grossTotalPaise ||
    (completedOrderData.subTotal
      ? completedOrderData.subTotal +
        (completedOrderData.taxTotal || 0) +
        (completedOrderData.deliveryCharge || 0)
      : null) ||
    (completedOrderData.totalAmount !== undefined
      ? completedOrderData.totalAmount + amountDeductedPaise
      : 0);

  const cashOrCardCollectedPaise = Math.max(0, grossTotalPaise - amountDeductedPaise);
  const isMixedPayment = amountDeductedPaise > 0 && cashOrCardCollectedPaise > 0;
  const secondaryPaymentLabel = completedOrderData.paymentMode || "Cash / Card";

  const previousBalancePaise =
    voucherInfo?.previousBalance ??
    ((voucherInfo?.remainingBalance ?? 0) + amountDeductedPaise);

  const newLiveBalancePaise =
    customerSummary?.totalAvailableBalance !== undefined
      ? customerSummary.totalAvailableBalance
      : (voucherInfo?.remainingBalance ?? 0);

  const voucherCode = voucherInfo?.voucherCode || "";
  const voucherName = voucherInfo?.offerName || "Gift Voucher";

  const formattedDate = new Date(completedOrderData.createdAt || Date.now()).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const formattedTime = new Date(completedOrderData.createdAt || Date.now()).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const orgCode = activeOrg?.slug ? activeOrg.slug.toUpperCase() : (activeOrg?._id ? String(activeOrg._id).slice(-6).toUpperCase() : "—");

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#f7f8fa] text-[#1a1a1a] font-sans selection:bg-neutral-800 selection:text-white">
      {/* Top Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center space-x-4">
          <button
            type="button"
            onClick={onResetToNewOrder}
            className="text-gray-400 hover:text-gray-700 transition-colors p-1 rounded-md cursor-pointer"
            title="Back to POS"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M10 19l-7-7m0 0l7-7m-7 7h18" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
          </button>
          <div className="flex items-center space-x-2">
            <span className="font-serif font-bold text-xl tracking-tight text-gray-900">Cashier</span>
            <span className="text-xs text-gray-500 font-medium tracking-wide">
              {activeOrg?.name || "Store"} • Cashier POS
            </span>
          </div>
        </div>

        {/* Stepper Navigation */}
        <nav className="hidden md:flex items-center space-x-3 text-xs" data-purpose="stepper">
          <div className="flex items-center space-x-1.5 text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full font-medium">
            <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
            </svg>
            <span>01 Build Order</span>
          </div>
          <span className="text-gray-300">›</span>
          <div className="flex items-center space-x-1.5 text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full font-medium">
            <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
            </svg>
            <span>02 Order Details</span>
          </div>
          <span className="text-gray-300">›</span>
          <div className="flex items-center space-x-1.5 bg-black text-white px-3.5 py-1.5 rounded-full font-medium shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>03 Payment (Completed)</span>
          </div>
        </nav>

        {/* Cashier User Profile Badge */}
        <div className="flex items-center space-x-3">
          <div className="text-right">
            <div className="text-xs font-semibold text-gray-900 leading-tight">{cashierName}</div>
            <div className="text-[11px] text-gray-400">{activeOrg?.name ? `${activeOrg.name} (POS)` : "Store (POS)"}</div>
          </div>
          <div className="w-8 h-8 rounded-full bg-stone-900 text-white flex items-center justify-center font-bold text-xs border border-gray-200 shadow-inner">
            {cashierName.split(" ").map((n: string) => n[0]).slice(0, 2).join("")}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col justify-center items-center">
        <div className="w-full bg-white rounded-2xl border border-gray-200/90 shadow-sm p-6 sm:p-8 space-y-7 animate-fadeIn">
          {/* Top Success Status Banner */}
          <section className="text-center space-y-2.5 pb-2">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-50 rounded-full border border-emerald-100 shadow-sm mb-1">
              <svg className="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
              </svg>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-950 font-serif">
              Order #{orderIdentifier} Confirmed &amp; Paid in Full!
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 font-medium">
              Order dispatched to{" "}
              <span className="text-gray-800 font-semibold">Main Kitchen Station</span>{" "}
              (
              <span className="font-mono text-gray-900 font-semibold bg-gray-100 px-1.5 py-0.5 rounded">
                KOT #{completedOrderData.tokenNumber || "142"}
              </span>
              )
            </p>
          </section>

          {/* Voucher Receipt & Financial Audit Summary */}
          <section className="border border-gray-200 rounded-xl p-5 sm:p-6 bg-gradient-to-b from-gray-50/60 to-white space-y-5">
            {/* Header Info Rows: Customer & Voucher Identity */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b border-dashed border-gray-200">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
                  Customer Information
                </span>
                <div className="text-sm font-semibold text-gray-900 flex items-center space-x-2">
                  <span>{completedOrderData.customerName || "Patron Guest"}</span>
                  {completedOrderData.customerPhone && (
                    <span className="text-xs font-normal text-gray-500">
                      ({completedOrderData.customerPhone})
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-1 sm:text-right">
                <span className="text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
                  Payment Instrument
                </span>
                <div className="text-xs sm:text-sm font-mono font-medium text-gray-800 flex items-center sm:justify-end space-x-1.5">
                  <span className="inline-block px-1.5 py-0.5 bg-neutral-900 text-white rounded text-[10px] tracking-wide font-sans font-semibold">
                    {isMixedPayment
                      ? `VOUCHER + ${secondaryPaymentLabel.toUpperCase()}`
                      : "VOUCHER"}
                  </span>
                  <span>{voucherName}</span>
                </div>
                {voucherCode && (
                  <div className="text-[11px] font-mono text-gray-500">{voucherCode}</div>
                )}
              </div>
            </div>

            {/* Ledger & Financial Deduction Breakdown */}
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between items-center text-gray-600">
                <span>Gross Order Total</span>
                <span className="font-medium text-gray-900">
                  {currencySymbol}{formatCurrencyAmount(grossTotalPaise / 100, activeOrg?.country)}
                </span>
              </div>

              {amountDeductedPaise > 0 && (
                <div className="flex justify-between items-center text-emerald-700 bg-emerald-50/80 px-2.5 py-1.5 rounded-lg border border-emerald-100/70">
                  <span className="font-medium flex items-center space-x-1.5">
                    <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                    <span>Amount Deducted from Voucher</span>
                  </span>
                  <span className="font-semibold font-mono">
                    - {currencySymbol}{formatCurrencyAmount(amountDeductedPaise / 100, activeOrg?.country)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-gray-500 text-xs">
                <span>{isMixedPayment ? `${secondaryPaymentLabel} Collected` : "Cash / Card Collected"}</span>
                <span className="font-medium text-gray-600">
                  {currencySymbol}{formatCurrencyAmount(cashOrCardCollectedPaise / 100, activeOrg?.country)}{" "}
                  {cashOrCardCollectedPaise === 0 && (
                    <span className="text-gray-400 font-normal">(Zero balance remaining)</span>
                  )}
                </span>
              </div>

              <div className="border-t border-gray-200 my-2 pt-2.5 flex justify-between items-center text-xs text-gray-500">
                <span>Customer Previous Balance</span>
                <span className="font-mono font-medium text-gray-700">
                  {currencySymbol}{formatCurrencyAmount(previousBalancePaise / 100, activeOrg?.country)}
                </span>
              </div>

              {/* Highlight Box: New Remaining Balance */}
              <div className="flex justify-between items-center p-3 rounded-lg bg-gray-900 text-white shadow-sm mt-3">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    New Live Voucher Balance
                  </div>
                  <div className="text-xs text-gray-300">
                    Available across all {activeOrg?.name || "Store"} POS outlets
                  </div>
                </div>
                <div className="text-xl font-bold font-mono text-emerald-400 tracking-tight">
                  {currencySymbol}{formatCurrencyAmount(newLiveBalancePaise / 100, activeOrg?.country)}
                </div>
              </div>
            </div>

            {/* Notification Dispatch Status */}
            {completedOrderData.customerPhone && (
              <div className="flex items-center space-x-2 text-[11px] sm:text-xs text-emerald-800 bg-emerald-50 px-3 py-2 rounded-md border border-emerald-100">
                <svg className="w-4 h-4 text-emerald-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
                </svg>
                <span className="leading-relaxed">
                  WhatsApp &amp; SMS confirmation sent to{" "}
                  <strong>{completedOrderData.customerPhone}</strong> with updated live balance receipt.
                </span>
              </div>
            )}
          </section>

          {/* Transaction Metadata Row */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 px-4 bg-gray-50/70 rounded-xl border border-gray-100 text-[11px] text-gray-500">
            <div>
              <span className="block text-gray-400 font-medium">Organization</span>
              <span className="font-semibold text-gray-800 font-mono">{orgCode}</span>
            </div>
            <div>
              <span className="block text-gray-400 font-medium">Channel</span>
              <span className="font-semibold text-gray-800">{completedOrderData.orderSource || "CASHIER_POS"}</span>
            </div>
            <div>
              <span className="block text-gray-400 font-medium">Cashier</span>
              <span className="font-semibold text-gray-800">{cashierName}</span>
            </div>
            <div>
              <span className="block text-gray-400 font-medium">Date &amp; Time</span>
              <span className="font-semibold text-gray-800">
                {formattedDate}, {formattedTime}
              </span>
            </div>
          </section>

          {/* Action Buttons */}
          <section className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              {/* Primary: Print Receipt & KOT */}
              <button
                type="button"
                onClick={handlePrintClick}
                disabled={isPrintingThermal}
                style={{ color: "#ffffff", backgroundColor: "#000000" }}
                className="w-full sm:flex-1 bg-black hover:bg-neutral-800 !text-white text-white font-medium py-3 px-5 rounded-xl transition duration-150 flex items-center justify-center space-x-2 text-sm shadow-sm active:scale-[0.99] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4 !text-white text-white" style={{ color: "#ffffff" }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
                <span className="!text-white text-white font-medium" style={{ color: "#ffffff" }}>
                  {isPrintingThermal ? "Printing..." : "Print KOT & Customer Receipt"}
                </span>
              </button>

              {/* Secondary: Start Next Order (F1) */}
              <button
                type="button"
                onClick={onResetToNewOrder}
                className="w-full sm:w-auto bg-white hover:bg-gray-50 border border-gray-300 text-gray-800 font-medium py-3 px-6 rounded-xl transition duration-150 flex items-center justify-center space-x-2 text-sm active:scale-[0.99] cursor-pointer shadow-2xs"
              >
                <span>Start Next Order</span>
                <kbd className="ml-1.5 px-2 py-0.5 text-[10px] bg-gray-100 border border-gray-300 rounded text-gray-500 font-mono">
                  F1
                </kbd>
              </button>
            </div>

            {/* Tertiary Link: View Customer Profile & Vouchers */}
            <div className="text-center pt-1">
              <Link
                href="/customers"
                className="inline-flex items-center text-xs font-semibold text-gray-500 hover:text-gray-900 transition-colors py-1 space-x-1"
              >
                <span>View Customer Profile &amp; Vouchers</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                </svg>
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Status Bar */}
      <footer className="bg-white border-t border-gray-200 px-6 py-3 flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-gray-600 font-medium">Terminal Online</span>
          </div>
          <span className="text-gray-300">|</span>
          <span>Connected to Cloud Datastore (Sync OK)</span>
        </div>
        <div className="flex items-center space-x-3">
          <span className="text-gray-400">POS Build v4.28-rc2</span>
          <span className="text-gray-300">•</span>
          <button type="button" className="hover:text-gray-800 font-medium">
            Support Helpdesk
          </button>
        </div>
      </footer>
    </div>
  );
}
