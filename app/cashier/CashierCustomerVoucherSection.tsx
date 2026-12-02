"use client";

import React, { useState, useMemo } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

export interface AppliedVoucherState {
  voucherCode: string;
  offerName: string;
  amountPaise: number;
  remainingBalancePaise: number;
  originalValuePaise: number;
  availableCreditPaise: number;
  expiresAt?: number;
  reservationId?: string;
}

export interface CashierCustomerVoucherSectionProps {
  organizationId: any;
  organizationName?: string;
  customerPhone: string;
  orderTotalPaise: number;
  appliedVoucher: AppliedVoucherState | null;
  onApplyVoucher: (voucher: AppliedVoucherState) => void;
  onRemoveVoucher: () => void;
  onEditAmount: (newAmountPaise: number) => void;
  currencySymbol?: string;
  showToast?: (message: string) => void;
}

export function CashierCustomerVoucherSection({
  organizationId,
  organizationName,
  customerPhone,
  orderTotalPaise,
  appliedVoucher,
  onApplyVoucher,
  onRemoveVoucher,
  onEditAmount,
  currencySymbol = "₹",
  showToast,
}: CashierCustomerVoucherSectionProps) {
  const cleanPhone = (customerPhone || "").trim();
  const hasPhone = cleanPhone.replace(/\D/g, "").length >= 7;

  // 1. Query Customer Voucher Summary
  const voucherSummary = useQuery(
    api.voucherCashierCustomer.getCashierCustomerVoucherSummary,
    hasPhone && organizationId
      ? { explicitOrgId: organizationId, customerPhone: cleanPhone }
      : "skip"
  );

  // 2. Query Owned Vouchers List
  const vouchersList = useQuery(
    api.voucherCashierCustomer.listCashierCustomerVouchers,
    hasPhone && organizationId
      ? { explicitOrgId: organizationId, customerPhone: cleanPhone, filter: "active" }
      : "skip"
  );

  // 3. Query Transaction History (for View History modal)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const voucherHistory = useQuery(
    api.voucherCashierHistory.getCashierCustomerVoucherHistory,
    isHistoryModalOpen && hasPhone && organizationId
      ? { explicitOrgId: organizationId, customerPhone: cleanPhone, filter: "all" }
      : "skip"
  );

  // 4. Mutations for voucher operations
  const requestRedemptionOtpMutation = useMutation(
    api.voucherCashierRedemption.requestCashierVoucherRedemptionOtp
  );
  const verifyRedemptionOtpMutation = useMutation(
    api.voucherCashierRedemption.verifyCashierRedemptionOtp
  );
  const releaseReservationMutation = useMutation(
    api.voucherCashierRedemption.releaseVoucherRedemptionReservation
  );
  const sendClaimOtpMutation = useMutation(
    api.voucherCashierRedemption.sendCashierClaimOtp
  );
  const verifyClaimOtpMutation = useMutation(
    api.voucherCashierRedemption.verifyCashierClaimOtpAndAssociate
  );

  // Local state for Redeem Another Code
  const [manualCode, setManualCode] = useState("");
  const [isApplyingCode, setIsApplyingCode] = useState(false);
  const [claimOtpModal, setClaimOtpModal] = useState<{
    voucherCode: string;
    offerName?: string;
    maskedPhone?: string;
    testOtp?: string;
  } | null>(null);
  const [claimOtpInput, setClaimOtpInput] = useState("");
  const [isVerifyingClaim, setIsVerifyingClaim] = useState(false);

  // Local state for Redemption OTP modal (if needed)
  const [redemptionOtpModal, setRedemptionOtpModal] = useState<{
    reservationId: string;
    voucherCode: string;
    offerName: string;
    amountPaise: number;
    remainingBalancePaise: number;
    originalValuePaise: number;
    availableCreditPaise: number;
    expiresAt?: number;
    maskedPhone: string;
    testOtp?: string;
  } | null>(null);
  const [redemptionOtpInput, setRedemptionOtpInput] = useState("");
  const [isVerifyingRedemption, setIsVerifyingRedemption] = useState(false);

  // Local state for Edit Amount modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editAmountInput, setEditAmountInput] = useState("");

  const formatCurrency = (paise: number) => {
    return `${currencySymbol}${(paise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (timestamp?: number) => {
    if (!timestamp) return "Never";
    return new Date(timestamp).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const totalAvailableBalancePaise = voucherSummary?.totalAvailableBalance || 0;
  const activeVouchersCount = voucherSummary?.activeVouchersCount || 0;

  // Handler: Apply an available voucher to the order
  const handleApplyVoucher = async (v: any) => {
    if (orderTotalPaise <= 0) {
      showToast?.("Order total is already ₹0.00");
      return;
    }

    const maxApplicablePaise = Math.min(v.availableBalance, orderTotalPaise);
    if (maxApplicablePaise <= 0) {
      showToast?.("No available credit on this voucher");
      return;
    }

    try {
      // Create redemption reservation through backend
      const res = await requestRedemptionOtpMutation({
        explicitOrgId: organizationId,
        voucherCode: v.voucherCode,
        customerPhone: cleanPhone,
        orderTotalMinorUnits: orderTotalPaise,
        requestedRedeemAmount: maxApplicablePaise,
      });

      // If test environment or OTP returned, check if OTP modal is required
      if (res.testOtp && process.env.NODE_ENV !== "production") {
        // Auto-verify in test/dev environment for seamless POS experience
        try {
          await verifyRedemptionOtpMutation({
            explicitOrgId: organizationId,
            reservationId: res.reservationId,
            otp: res.testOtp,
          });

          onApplyVoucher({
            voucherCode: v.voucherCode,
            offerName: v.offerName,
            amountPaise: res.requestedRedeemAmount,
            remainingBalancePaise: v.remainingBalance,
            originalValuePaise: v.originalValue,
            availableCreditPaise: v.availableBalance,
            expiresAt: v.expiresAt,
            reservationId: res.reservationId,
          });
          showToast?.(`Voucher ${v.voucherCode} applied successfully`);
          return;
        } catch {
          // Fallback to manual OTP entry if auto-verify fails
        }
      }

      // Open OTP modal for customer verification
      setRedemptionOtpModal({
        reservationId: res.reservationId,
        voucherCode: v.voucherCode,
        offerName: v.offerName,
        amountPaise: res.requestedRedeemAmount,
        remainingBalancePaise: v.remainingBalance,
        originalValuePaise: v.originalValue,
        availableCreditPaise: v.availableBalance,
        expiresAt: v.expiresAt,
        maskedPhone: res.maskedPhone,
        testOtp: res.testOtp,
      });
      setRedemptionOtpInput(res.testOtp || "");
    } catch (err: any) {
      showToast?.(err?.message || "Failed to initiate voucher reservation");
    }
  };

  // Handler: Confirm Redemption OTP
  const handleConfirmRedemptionOtp = async () => {
    if (!redemptionOtpModal) return;
    if (!redemptionOtpInput.trim()) {
      showToast?.("Please enter OTP");
      return;
    }

    setIsVerifyingRedemption(true);
    try {
      await verifyRedemptionOtpMutation({
        explicitOrgId: organizationId,
        reservationId: redemptionOtpModal.reservationId,
        otp: redemptionOtpInput.trim(),
      });

      onApplyVoucher({
        voucherCode: redemptionOtpModal.voucherCode,
        offerName: redemptionOtpModal.offerName,
        amountPaise: redemptionOtpModal.amountPaise,
        remainingBalancePaise: redemptionOtpModal.remainingBalancePaise,
        originalValuePaise: redemptionOtpModal.originalValuePaise,
        availableCreditPaise: redemptionOtpModal.availableCreditPaise,
        expiresAt: redemptionOtpModal.expiresAt,
        reservationId: redemptionOtpModal.reservationId,
      });

      showToast?.(`Voucher ${redemptionOtpModal.voucherCode} applied`);
      setRedemptionOtpModal(null);
      setRedemptionOtpInput("");
    } catch (err: any) {
      showToast?.(err?.message || "Invalid OTP");
    } finally {
      setIsVerifyingRedemption(false);
    }
  };

  // Handler: Remove applied voucher
  const handleRemoveVoucher = async () => {
    if (!appliedVoucher) return;
    if (appliedVoucher.reservationId) {
      try {
        await releaseReservationMutation({
          explicitOrgId: organizationId,
          reservationId: appliedVoucher.reservationId,
          reason: "Cashier removed voucher from cart",
        });
      } catch {
        // Silently release
      }
    }
    onRemoveVoucher();
    showToast?.("Voucher removed from order");
  };

  // Handler: Open Edit Amount Modal
  const handleOpenEditAmount = () => {
    if (!appliedVoucher) return;
    setEditAmountInput((appliedVoucher.amountPaise / 100).toFixed(2));
    setIsEditModalOpen(true);
  };

  // Handler: Save Edited Amount
  const handleSaveEditAmount = () => {
    const val = parseFloat(editAmountInput);
    if (isNaN(val) || val <= 0) {
      showToast?.("Please enter a valid amount");
      return;
    }
    const paise = Math.round(val * 100);
    const maxPaise = Math.min(appliedVoucher?.availableCreditPaise || 0, orderTotalPaise);
    if (paise > maxPaise) {
      showToast?.(`Amount cannot exceed ${formatCurrency(maxPaise)}`);
      return;
    }
    onEditAmount(paise);
    setIsEditModalOpen(false);
    showToast?.(`Applied amount updated to ${formatCurrency(paise)}`);
  };

  // Handler: Redeem Another Voucher / Gift Card
  const handleApplyManualCode = async () => {
    const code = manualCode.trim().toUpperCase();
    if (!code) {
      showToast?.("Please enter a voucher code");
      return;
    }

    setIsApplyingCode(true);
    try {
      // 1. Check if already owned by customer in this store
      const matchingOwned = vouchersList?.find((v) => v.voucherCode.toUpperCase() === code);
      if (matchingOwned) {
        await handleApplyVoucher(matchingOwned);
        setManualCode("");
        return;
      }

      // 2. Request Claim OTP
      const otpRes = await sendClaimOtpMutation({
        explicitOrgId: organizationId,
        voucherCode: code,
        customerPhone: cleanPhone,
      });

      setClaimOtpModal({
        voucherCode: code,
        maskedPhone: otpRes.maskedPhone,
        testOtp: otpRes.testOtp,
      });
      setClaimOtpInput(otpRes.testOtp || "");
    } catch (err: any) {
      showToast?.(err?.message || "Invalid or unavailable voucher code");
    } finally {
      setIsApplyingCode(false);
    }
  };

  // Handler: Confirm Claim OTP and Associate
  const handleConfirmClaimOtp = async () => {
    if (!claimOtpModal) return;
    if (!claimOtpInput.trim()) {
      showToast?.("Please enter OTP");
      return;
    }

    setIsVerifyingClaim(true);
    try {
      const res = await verifyClaimOtpMutation({
        explicitOrgId: organizationId,
        voucherCode: claimOtpModal.voucherCode,
        customerPhone: cleanPhone,
        customerName: voucherSummary?.customer?.name || "Guest Patron",
        otp: claimOtpInput.trim(),
      });

      showToast?.(`Voucher ${res.voucherCode} claimed and added to patron wallet!`);
      setClaimOtpModal(null);
      setClaimOtpInput("");
      setManualCode("");
    } catch (err: any) {
      showToast?.(err?.message || "Failed to verify OTP");
    } finally {
      setIsVerifyingClaim(false);
    }
  };

  // If no phone entered yet, show prompt
  if (!hasPhone) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center space-x-2">
            <h3 className="font-serif text-lg text-stone-950 font-normal">
              Customer Vouchers &amp; Gift Cards
            </h3>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 bg-stone-100 px-2 py-0.5 rounded">
            Phone Required
          </span>
        </div>
        <div className="py-6 text-center text-xs text-stone-400">
          <svg className="w-8 h-8 text-stone-300 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
          <p className="font-medium text-stone-600">Enter customer phone number above to access vouchers</p>
          <p className="text-[11px] text-stone-400 mt-0.5">Available balances and gift cards will load automatically</p>
        </div>
      </div>
    );
  }

  // Calculate percentage of order covered
  const percentageCovered = appliedVoucher && orderTotalPaise > 0
    ? Math.min(100, Math.round((appliedVoucher.amountPaise / orderTotalPaise) * 100))
    : 0;

  const remainingBalanceAfterDeduction = appliedVoucher
    ? Math.max(0, appliedVoucher.availableCreditPaise - appliedVoucher.amountPaise)
    : 0;

  return (
    <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs">
      {/* 1. Header with Active Vouchers Count & Total Available Balance */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-100 gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="font-serif text-lg text-stone-950 font-normal">
              Customer Vouchers &amp; Gift Cards
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              {activeVouchersCount} Active Voucher{activeVouchersCount === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-0.5">
            <p className="text-xs text-stone-400">
              Linked to phone: <strong className="text-stone-700">{cleanPhone}</strong>
            </p>
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="text-[11px] text-stone-500 hover:text-stone-900 underline underline-offset-2 transition cursor-pointer"
            >
              View History
            </button>
          </div>
        </div>

        <div className="text-left sm:text-right bg-stone-50 sm:bg-transparent p-2 sm:p-0 rounded-lg">
          <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">
            Total Available Balance
          </span>
          <span className="font-serif text-xl font-bold text-emerald-600">
            {formatCurrency(totalAvailableBalancePaise)}
          </span>
        </div>
      </div>

      {/* 2. Voucher Cards List */}
      <div className="mt-4 space-y-3.5">
        {/* Applied Voucher Card (if applied) */}
        {appliedVoucher && (
          <div className="border-2 border-emerald-500 bg-emerald-50/30 rounded-xl p-4 transition relative shadow-2xs">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-emerald-600 text-white">
                    Applied
                  </span>
                  <h4 className="font-medium text-stone-900 text-sm">
                    {appliedVoucher.offerName}
                  </h4>
                  <span className="font-mono text-xs font-medium text-stone-500 bg-white px-2 py-0.5 rounded border border-stone-200">
                    {appliedVoucher.voucherCode}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 mt-2">
                  <span>
                    Original: <strong>{formatCurrency(appliedVoucher.originalValuePaise)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Used so far:{" "}
                    <strong>
                      {formatCurrency(appliedVoucher.originalValuePaise - appliedVoucher.availableCreditPaise)}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Available Credit:{" "}
                    <strong className="text-emerald-700">
                      {formatCurrency(appliedVoucher.availableCreditPaise)}
                    </strong>
                  </span>
                  {appliedVoucher.expiresAt && (
                    <>
                      <span>•</span>
                      <span className="text-stone-400">
                        Expires: {formatDate(appliedVoucher.expiresAt)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={handleOpenEditAmount}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-medium transition cursor-pointer"
                >
                  Edit Amount
                </button>
                <button
                  type="button"
                  onClick={handleRemoveVoucher}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 font-medium transition cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>

            {/* Applied Status Bar */}
            <div className="mt-3 pt-3 border-t border-emerald-200/60 flex flex-col sm:flex-row justify-between text-xs text-emerald-800 font-medium bg-emerald-100/60 -mx-4 -mb-4 px-4 py-2.5 rounded-b-[10px]">
              <span className="flex items-center space-x-1">
                <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    clipRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                    fillRule="evenodd"
                  />
                </svg>
                <span>
                  Applied <strong>{formatCurrency(appliedVoucher.amountPaise)}</strong> to this order ({percentageCovered}% of bill)
                </span>
              </span>
              <span className="text-stone-600 mt-1 sm:mt-0 font-normal">
                Remaining balance after deduction:{" "}
                <strong className="font-bold text-stone-900">
                  {formatCurrency(remainingBalanceAfterDeduction)}
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* Other Available Vouchers */}
        {vouchersList && vouchersList.length > 0 ? (
          vouchersList
            .filter((v) => !appliedVoucher || v.voucherCode !== appliedVoucher.voucherCode)
            .map((v) => {
              const isCovered = appliedVoucher !== null && appliedVoucher.amountPaise >= orderTotalPaise;

              return (
                <div
                  key={v._id}
                  className="border border-stone-200 hover:border-stone-300 bg-white rounded-xl p-4 transition shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-stone-100 text-stone-600">
                          Available
                        </span>
                        <h4 className="font-medium text-stone-900 text-sm">{v.offerName}</h4>
                        <span className="font-mono text-xs font-medium text-stone-500 bg-stone-50 px-2 py-0.5 rounded border border-stone-200">
                          {v.voucherCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 mt-2">
                        <span>
                          Original: <strong>{formatCurrency(v.originalValue)}</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Available Credit:{" "}
                          <strong className="text-stone-900">
                            {formatCurrency(v.availableBalance)}
                          </strong>
                        </span>
                        {v.expiresAt && (
                          <>
                            <span>•</span>
                            <span className="text-stone-400">
                              Expires: {formatDate(v.expiresAt)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="self-end sm:self-center">
                      {isCovered ? (
                        <button
                          type="button"
                          disabled
                          className="text-xs px-4 py-1.5 rounded-lg border border-stone-200 bg-stone-100 text-stone-400 font-medium cursor-not-allowed select-none"
                        >
                          Order Covered
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApplyVoucher(v)}
                          className="text-xs px-4 py-1.5 rounded-lg bg-stone-950 hover:bg-stone-850 text-white font-medium transition cursor-pointer shadow-xs active:scale-95"
                        >
                          Apply Voucher
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
        ) : (
          !appliedVoucher && (
            <div className="text-center py-5 text-xs text-stone-400 bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
              No active vouchers currently registered to this customer.
            </div>
          )
        )}
      </div>

      {/* 3. Quick Action to Enter Another Voucher */}
      <div className="mt-4 pt-4 border-t border-stone-100">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center space-x-1.5">
            <svg
              className="w-4 h-4 text-stone-700"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
              />
            </svg>
            <span className="text-xs font-semibold text-stone-900">
              Redeem Another Voucher / Gift Card
            </span>
          </div>
          <span className="text-[11px] text-stone-400">POS instant verification enabled</span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
              </svg>
            </div>
            <input
              id="voucher-entry-input"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApplyManualCode();
                }
              }}
              placeholder="e.g. PREST-XXXX-XXXX or scan code"
              className="w-full pl-9 pr-3.5 py-2 text-xs uppercase font-mono tracking-wider rounded-lg border border-stone-200 bg-[#fafafa] focus:bg-white focus:border-black focus:ring-black placeholder:normal-case placeholder:font-sans transition"
            />
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => {
                const scanned = prompt("Enter or scan barcode / QR code:");
                if (scanned) {
                  setManualCode(scanned.trim().toUpperCase());
                }
              }}
              className="inline-flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-medium transition shadow-2xs cursor-pointer"
              title="Scan voucher QR or barcode via hardware reader"
            >
              <svg className="w-4 h-4 text-stone-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M3 7V5a2 2 0 012-2h2m10 0h2a2 2 0 012 2v2m0 10v2a2 2 0 01-2 2h-2m-10 0H5a2 2 0 01-2-2v-2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
              </svg>
              <span className="hidden md:inline">Scan Barcode</span>
            </button>

            <button
              type="button"
              disabled={isApplyingCode || !manualCode.trim()}
              onClick={handleApplyManualCode}
              className="inline-flex items-center justify-center space-x-1 px-4 py-2 rounded-lg bg-black hover:bg-stone-900 text-white text-xs font-semibold shadow-xs transition active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>{isApplyingCode ? "Verifying..." : "Apply Voucher"}</span>
              <svg className="w-3.5 h-3.5 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
            </button>
          </div>
        </div>

        <p className="mt-2 text-[10px] text-stone-400 flex items-center space-x-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
          <span>Instant verification against guest phone ledger &amp; centralized POS database</span>
        </p>
      </div>

      {/* MODAL: Customer Voucher History */}
      {isHistoryModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <h4 className="font-serif text-lg font-bold text-stone-950">
                  Customer Voucher History
                </h4>
                <p className="text-xs text-stone-500">
                  Phone: <strong>{cleanPhone}</strong> • Store: {organizationName || "Current Store"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 transition"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {voucherHistory && voucherHistory.length > 0 ? (
                voucherHistory.map((tx: any) => (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/50 flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            tx.transactionType === "redemption"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {tx.transactionType}
                        </span>
                        <span className="text-xs font-semibold text-stone-900">
                          {tx.title}
                        </span>
                        {tx.voucherCode && (
                          <span className="text-[10px] font-mono text-stone-500">
                            {tx.voucherCode}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-stone-400 mt-1">
                        {formatDate(tx.timestamp)} • Channel: {tx.channel || "POS"}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-bold ${
                          tx.transactionType === "redemption"
                            ? "text-rose-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {tx.transactionType === "redemption" ? "-" : "+"}
                        {formatCurrency(tx.amount)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-stone-400">
                  No voucher transaction history found for this customer.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-stone-100 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-stone-950 text-white text-xs font-medium hover:bg-stone-850"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Edit Applied Amount */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-stone-200">
            <h4 className="font-serif text-lg font-bold text-stone-950 mb-1">
              Edit Applied Amount
            </h4>
            <p className="text-xs text-stone-500 mb-4">
              Enter the amount to deduct from voucher <strong>{appliedVoucher?.voucherCode}</strong>
            </p>

            <div className="mb-4">
              <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                Deduction Amount ({currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={
                  appliedVoucher
                    ? (Math.min(appliedVoucher.availableCreditPaise, orderTotalPaise) / 100).toFixed(2)
                    : undefined
                }
                value={editAmountInput}
                onChange={(e) => setEditAmountInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-black"
              />
              <p className="text-[10px] text-stone-400 mt-1">
                Maximum available:{" "}
                {appliedVoucher
                  ? formatCurrency(Math.min(appliedVoucher.availableCreditPaise, orderTotalPaise))
                  : ""}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEditAmount}
                className="px-4 py-2 rounded-lg bg-black text-white text-xs font-semibold hover:bg-stone-900"
              >
                Save Amount
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Claim OTP Verification */}
      {claimOtpModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-stone-200">
            <h4 className="font-serif text-lg font-bold text-stone-950 mb-1">
              Verify Customer OTP
            </h4>
            <p className="text-xs text-stone-500 mb-4">
              Enter the 6-digit OTP sent to <strong>{claimOtpModal.maskedPhone || cleanPhone}</strong> to claim voucher{" "}
              <strong>{claimOtpModal.voucherCode}</strong>
            </p>

            <div className="mb-4">
              <input
                type="text"
                maxLength={6}
                value={claimOtpInput}
                onChange={(e) => setClaimOtpInput(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full text-center text-xl font-mono tracking-widest px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-black"
              />
              {claimOtpModal.testOtp && (
                <p className="text-[10px] text-emerald-600 mt-1 font-mono text-center">
                  Test OTP: {claimOtpModal.testOtp}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClaimOtpModal(null)}
                className="px-3.5 py-2 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isVerifyingClaim}
                onClick={handleConfirmClaimOtp}
                className="px-4 py-2 rounded-lg bg-black text-white text-xs font-semibold hover:bg-stone-900"
              >
                {isVerifyingClaim ? "Verifying..." : "Verify & Claim"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Redemption OTP Verification */}
      {redemptionOtpModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-stone-200">
            <h4 className="font-serif text-lg font-bold text-stone-950 mb-1">
              Verify Redemption OTP
            </h4>
            <p className="text-xs text-stone-500 mb-4">
              Enter the OTP sent to <strong>{redemptionOtpModal.maskedPhone || cleanPhone}</strong> to apply{" "}
              <strong>{formatCurrency(redemptionOtpModal.amountPaise)}</strong> from{" "}
              <strong>{redemptionOtpModal.voucherCode}</strong>
            </p>

            <div className="mb-4">
              <input
                type="text"
                maxLength={6}
                value={redemptionOtpInput}
                onChange={(e) => setRedemptionOtpInput(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full text-center text-xl font-mono tracking-widest px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-1 focus:ring-black"
              />
              {redemptionOtpModal.testOtp && (
                <p className="text-[10px] text-emerald-600 mt-1 font-mono text-center">
                  Test OTP: {redemptionOtpModal.testOtp}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedemptionOtpModal(null)}
                className="px-3.5 py-2 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isVerifyingRedemption}
                onClick={handleConfirmRedemptionOtp}
                className="px-4 py-2 rounded-lg bg-black text-white text-xs font-semibold hover:bg-stone-900"
              >
                {isVerifyingRedemption ? "Verifying..." : "Confirm & Apply"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
