"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAction, useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export type CashierLoyaltyRedemptionMode =
  "none" | "points_offset" | "burn_reward" | "claimed_voucher";

export interface SelectedCashierLoyaltyReward {
  mode: CashierLoyaltyRedemptionMode;
  pointsToDeduct: number;
  discountPaise: number;
  burnRewardId?: string;
  burnRewardTitle?: string;
  burnCategory?: string;
  burnVoucherId?: string;
  voucherCode?: string;
  requiresOtp?: boolean;
  otpVerified?: boolean;
  otpVerificationId?: string;
}

export const INITIAL_CASHIER_LOYALTY_SELECTION: SelectedCashierLoyaltyReward = {
  mode: "none",
  pointsToDeduct: 0,
  discountPaise: 0,
};

interface CashierRoyalRewardsPanelProps {
  orgId?: Id<"organizations">;
  loyaltyCheckoutDetails: any;
  currencySymbol: string;
  cartSubtotalPaise: number;
  cartItems?: Array<{
    itemId: string;
    lineTotalPaise: number;
    quantity?: number;
    unitPricePaise?: number;
  }>;
  customerName?: string;
  customerPhone: string;
  customerCountryCode?: string;
  selection: SelectedCashierLoyaltyReward;
  onChangeSelection: (next: SelectedCashierLoyaltyReward) => void;
  hasAppliedVoucher?: boolean;
}

export function CashierRoyalRewardsPanel({
  orgId,
  loyaltyCheckoutDetails,
  currencySymbol,
  cartSubtotalPaise,
  cartItems,
  customerName,
  customerPhone,
  customerCountryCode = "+91",
  selection,
  onChangeSelection,
  hasAppliedVoucher = false,
}: CashierRoyalRewardsPanelProps) {
  const convex = useConvex();
  const sendPosOtpAction = useAction(
    (api.customers as any).sendPosLoyaltyClaimOtp,
  );
  const verifyPosOtpMutation = useMutation(
    (api.customers as any).verifyPosLoyaltyClaimOtp,
  );

  const burnRewards: any[] = Array.isArray(loyaltyCheckoutDetails?.burnRewards)
    ? loyaltyCheckoutDetails.burnRewards
    : [];
  const claimedVouchers: any[] = Array.isArray(
    loyaltyCheckoutDetails?.claimedVouchers,
  )
    ? loyaltyCheckoutDetails.claimedVouchers
    : [];
  const hasRewardsCatalog =
    burnRewards.length > 0 || claimedVouchers.length > 0;

  const [activeTab, setActiveTab] = useState<"offset" | "rewards">(() =>
    selection.mode === "burn_reward" || selection.mode === "claimed_voucher"
      ? "rewards"
      : hasRewardsCatalog && !loyaltyCheckoutDetails?.redemption?.isEligible
        ? "rewards"
        : "offset",
  );

  const allowWithGiftCards = Boolean(
    loyaltyCheckoutDetails?.redemption?.allowWithGiftCards ?? true,
  );
  const isBlockedByVoucher = Boolean(hasAppliedVoucher) && !allowWithGiftCards;

  useEffect(() => {
    if (isBlockedByVoucher && selection.mode !== "none") {
      onChangeSelection(INITIAL_CASHIER_LOYALTY_SELECTION);
    }
  }, [isBlockedByVoucher, selection.mode, onChangeSelection]);

  useEffect(() => {
    if (
      selection.mode === "burn_reward" ||
      selection.mode === "claimed_voucher"
    ) {
      setActiveTab("rewards");
    } else if (selection.mode === "points_offset") {
      setActiveTab("offset");
    }
  }, [selection.mode]);

  // Voucher code manual lookup state
  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [voucherLookupBusy, setVoucherLookupBusy] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [qrScannerError, setQrScannerError] = useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [voucherLookupError, setVoucherLookupError] = useState<string | null>(
    null,
  );

  // 4-Digit POS OTP state
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setTimeout(
      () => setOtpCooldown((c) => Math.max(0, c - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  // Reset transient OTP inputs if phone changes
  useEffect(() => {
    setOtpDigits(["", "", "", ""]);
    setOtpSent(false);
    setOtpCooldown(0);
    setOtpError(null);
    setVoucherCodeInput("");
    setVoucherLookupError(null);
  }, [customerPhone]);

  if (!loyaltyCheckoutDetails?.isLoyaltyActive) return null;

  const maxPts = loyaltyCheckoutDetails.redemption?.maxRedeemablePoints || 0;
  const maxDiscountRupees =
    loyaltyCheckoutDetails.redemption?.maxRedeemableDiscountRupees || 0;
  const maxDiscountPaise =
    loyaltyCheckoutDetails.redemption?.maxRedeemableDiscountPaise ||
    Math.round(maxDiscountRupees * 100);
  const currentBal = loyaltyCheckoutDetails.member?.currentBalance || 0;
  const pointValuation =
    loyaltyCheckoutDetails.redemption?.pointValuation || 0.1;
  const currentBalanceValue = currentBal * pointValuation;
  const remainingAfterMax = Math.max(0, currentBal - maxPts);
  const displayMemberName =
    customerName?.trim() ||
    loyaltyCheckoutDetails.member?.customerName ||
    "Valued Diner";
  const programTitle = loyaltyCheckoutDetails.programName || "Royal Rewards";
  const ptsCurrencyName = loyaltyCheckoutDetails.currencyName || "Royal Points";
  const nextTierInfo = loyaltyCheckoutDetails.earning?.nextTier;
  const isOffsetApplied =
    selection.mode === "points_offset" && selection.pointsToDeduct > 0;

  const bestClaimableReward = useMemo(
    () => burnRewards.find((r) => r.isClaimable) || null,
    [burnRewards],
  );

  const handleSelectPointsOffset = (apply: boolean) => {
    if (!apply || maxPts <= 0) {
      onChangeSelection(INITIAL_CASHIER_LOYALTY_SELECTION);
      return;
    }
    onChangeSelection({
      mode: "points_offset",
      pointsToDeduct: maxPts,
      discountPaise: maxDiscountPaise,
    });
  };

  const handleSelectBurnReward = (reward: any) => {
    if (!reward.isClaimable) return;
    if (
      selection.mode === "burn_reward" &&
      selection.burnRewardId === String(reward.rewardId)
    ) {
      onChangeSelection(INITIAL_CASHIER_LOYALTY_SELECTION);
      return;
    }
    const alreadyOtpVerifiedForPhone =
      Boolean(selection.otpVerified) && Boolean(selection.otpVerificationId);
    onChangeSelection({
      mode: "burn_reward",
      pointsToDeduct: reward.pointsCost,
      discountPaise: reward.estimatedDiscountPaise || 0,
      burnRewardId: String(reward.rewardId),
      burnRewardTitle: reward.title,
      burnCategory: reward.rewardCategory,
      requiresOtp: Boolean(reward.requiresOtp),
      otpVerified: alreadyOtpVerifiedForPhone,
      otpVerificationId: alreadyOtpVerifiedForPhone
        ? selection.otpVerificationId
        : undefined,
    });
  };

  const handleApplyClaimedVoucher = (voucher: any) => {
    if (voucher.isCartSatisfied === false) {
      return;
    }
    if (
      selection.mode === "claimed_voucher" &&
      selection.burnVoucherId === String(voucher.voucherId)
    ) {
      onChangeSelection(INITIAL_CASHIER_LOYALTY_SELECTION);
      return;
    }
    onChangeSelection({
      mode: "claimed_voucher",
      pointsToDeduct: 0,
      discountPaise: voucher.estimatedDiscountPaise || 0,
      burnRewardId: String(voucher.rewardId),
      burnRewardTitle: voucher.rewardTitle,
      burnCategory: voucher.rewardCategory,
      burnVoucherId: String(voucher.voucherId),
      voucherCode: voucher.voucherCode,
      requiresOtp: false,
      otpVerified: true,
    });
  };

  const handleVerifyVoucherCode = async (overrideCode?: string) => {
    const trimmed = (
      typeof overrideCode === "string" ? overrideCode : voucherCodeInput
    ).trim();
    if (!trimmed) {
      setVoucherLookupError("Enter a 6-character voucher code.");
      return;
    }
    setVoucherLookupError(null);
    setVoucherLookupBusy(true);
    try {
      const res: any = await convex.query(
        (api.loyalty as any).verifyBurnVoucherCode,
        {
          ...(orgId ? { explicitOrgId: orgId } : {}),
          voucherCode: trimmed,
          phone: customerPhone || undefined,
          subtotalPaise: cartSubtotalPaise,
          ...(cartItems && cartItems.length > 0 ? { cartItems } : {}),
        },
      );
      if (!res?.valid || !res?.voucher) {
        setVoucherLookupError(res?.reason || "Invalid voucher code.");
        return;
      }
      handleApplyClaimedVoucher(res.voucher);
      setVoucherCodeInput("");
    } catch (err) {
      setVoucherLookupError(
        err instanceof Error ? err.message : "Failed to verify voucher code.",
      );
    } finally {
      setVoucherLookupBusy(false);
    }
  };

  useEffect(() => {
    if (!isQrScannerOpen) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const startCamera = async () => {
      setQrScannerError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setQrScannerError(
          "Camera access is not available in this browser. Use a USB scanner or enter code manually.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const canvas = document.createElement("canvas");
        const ctx2d = canvas.getContext("2d", { willReadFrequently: true });
        timerId = setInterval(() => {
          const video = videoRef.current;
          if (cancelled || !video || video.readyState < 2 || !ctx2d) return;
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 480;
          if (w <= 0 || h <= 0) return;
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          ctx2d.drawImage(video, 0, 0, w, h);
          const imgData = ctx2d.getImageData(0, 0, w, h);
          const decoded = jsQR(imgData.data, w, h, {
            inversionAttempts: "dontInvert",
          });
          const rawValue = decoded?.data?.trim();
          if (rawValue) {
            setIsQrScannerOpen(false);
            setVoucherCodeInput(rawValue.toUpperCase());
            handleVerifyVoucherCode(rawValue.toUpperCase());
          }
        }, 250);
      } catch {
        setQrScannerError(
          "Unable to access camera. Check browser permissions or enter the code manually.",
        );
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isQrScannerOpen]);

  const handleSendOtp = async () => {
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await sendPosOtpAction({
        ...(orgId ? { explicitOrgId: orgId } : {}),
        phone: customerPhone,
        countryCode: customerCountryCode,
      });
      if (res?.success) {
        setOtpSent(true);
        setOtpCooldown(res.cooldownSeconds || 60);
        setOtpDigits(["", "", "", ""]);
        setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
      }
    } catch (err) {
      setOtpError(
        err instanceof Error ? err.message : "Failed to send verification OTP.",
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const submitOtpCode = async (code: string) => {
    if (code.length !== 4 || otpBusy) return;
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await verifyPosOtpMutation({
        ...(orgId ? { explicitOrgId: orgId } : {}),
        phone: customerPhone,
        countryCode: customerCountryCode,
        otp: code,
      });
      if (res?.success) {
        onChangeSelection({
          ...selection,
          otpVerified: true,
          otpVerificationId: String(res.verificationId),
        });
      }
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Invalid OTP code.");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleOtpDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 3) {
      otpInputRefs.current[idx + 1]?.focus();
    }
    const joined = next.join("");
    if (joined.length === 4) {
      void submitOtpCode(joined);
    }
  };

  const showOtpBox =
    selection.mode === "burn_reward" && Boolean(selection.requiresOtp);

  return (
    <div
      className="p-5 sm:p-6 bg-[#fffdf7] border-2 border-amber-200/80 rounded-2xl space-y-3.5 shadow-sm relative overflow-hidden"
      data-testid="cashier-royal-rewards-panel"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-amber-200/60">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-white shrink-0 shadow-xs">
            <span className="material-symbols-outlined text-[21px]">
              workspace_premium
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-serif text-base font-bold text-[#0c0a09] leading-tight truncate">
                {programTitle}
              </span>
              {loyaltyCheckoutDetails.member?.tier && (
                <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold uppercase tracking-wider">
                  ★ {loyaltyCheckoutDetails.member.tier}
                </span>
              )}
            </div>
            <span className="text-xs text-[#5e5e5e] block truncate">
              Member:{" "}
              <strong className="text-[#0c0a09] font-semibold">
                {displayMemberName}
              </strong>
            </span>
          </div>
        </div>

        <div className="px-3.5 py-1.5 rounded-lg bg-white border border-amber-200 text-right shrink-0 shadow-2xs">
          <span className="text-[11px] text-[#7a716b] mr-1">
            Points Balance:
          </span>
          <span className="text-sm font-bold text-amber-800 tabular-nums">
            {currentBal.toLocaleString()}
          </span>
          <span className="text-[11px] text-[#7a716b] ml-1 tabular-nums">
            pts ({currencySymbol}
            {currentBalanceValue.toFixed(2)} equivalent)
          </span>
        </div>
      </div>

      {/* Cashier Upsell Prompt */}
      {(currentBal > 0 || bestClaimableReward) && (
        <div className="rounded-xl bg-amber-100/60 border border-amber-300/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
          <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center shrink-0 text-[11px] font-bold mt-0.5">
            💬
          </span>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-900">
              Guest has {currentBal.toLocaleString()} {ptsCurrencyName}! •
              Cashier Upsell Prompt
            </span>
            <p className="italic text-[#0c0a09] font-medium mt-0.5">
              {bestClaimableReward
                ? `“You have ${currentBal.toLocaleString()} ${ptsCurrencyName}. Would you like to redeem "${bestClaimableReward.title}" (${bestClaimableReward.pointsCost} pts) or apply an instant bill offset today?”`
                : `“You have ${currentBal.toLocaleString()} ${ptsCurrencyName} worth ${currencySymbol}${currentBalanceValue.toFixed(2)}. Would you like to apply them toward today's bill?”`}
            </p>
          </div>
        </div>
      )}

      {/* Two Spend Tabs */}
      <div className="border-b border-stone-200 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("offset")}
          className={`py-2 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 rounded-t-md ${
            activeTab === "offset"
              ? "border-[#0c0a09] text-[#0c0a09] bg-white"
              : "border-transparent text-stone-500 hover:text-[#0c0a09]"
          }`}
        >
          {isOffsetApplied && (
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
          )}
          <span>Tab 1: Instant Bill Offset</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rewards")}
          className={`py-2 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 rounded-t-md ${
            activeTab === "rewards"
              ? "border-[#0c0a09] text-[#0c0a09] bg-white"
              : "border-transparent text-stone-500 hover:text-[#0c0a09]"
          }`}
        >
          {(selection.mode === "burn_reward" ||
            selection.mode === "claimed_voucher") && (
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
          )}
          <span>Tab 2: Redeem Rewards &amp; Vouchers</span>
          {hasRewardsCatalog && (
            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
              {burnRewards.filter((r) => r.isClaimable).length +
                claimedVouchers.length}{" "}
              Active
            </span>
          )}
        </button>
      </div>

      {/* Gift Voucher Conflict Guardrail */}
      {isBlockedByVoucher ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-3 text-xs text-amber-900 font-medium">
          Loyalty points &amp; rewards cannot be combined with an active Gift
          Voucher (per Loyalty Settings). Remove the Gift Voucher to redeem
          points here.
        </div>
      ) : null}

      {/* Tab 1: Instant Bill Offset */}
      {!isBlockedByVoucher && activeTab === "offset" && (
        <div className="bg-white rounded-xl border border-stone-200/80 p-4 space-y-3.5">
          <div className="min-w-0">
            <span className="text-xs font-bold text-[#0c0a09] block">
              Redeem Points on Bill
            </span>
            <span className="text-[11.5px] text-[#5e5e5e] block mt-0.5">
              Max {loyaltyCheckoutDetails.redemption?.maxDiscountPercent}%
              coverage cap ={" "}
              <strong className="text-[#0c0a09]">
                {currencySymbol}
                {maxDiscountRupees.toFixed(2)}
              </strong>{" "}
              max discount allowed
            </span>
          </div>

          {loyaltyCheckoutDetails.redemption?.isEligible && maxPts > 0 ? (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-stone-50/90 border border-stone-200/80 flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#0c0a09]">
                      Auto-Calculated Order Benefit
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-bold uppercase tracking-wider">
                      FIXED BY CART RULES
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#5e5e5e] leading-snug">
                    Eligible Redemption:{" "}
                    <strong className="text-[#0c0a09]">
                      {maxPts.toLocaleString()} {ptsCurrencyName}
                    </strong>{" "}
                    • Discount Value:{" "}
                    <strong className="text-emerald-700">
                      -{currencySymbol}
                      {maxDiscountRupees.toFixed(2)}
                    </strong>
                  </p>
                  <p className="text-[11px] text-[#5e5e5e] leading-snug">
                    Customer Balance: {currentBal.toLocaleString()} pts →
                    Remaining after deduction:{" "}
                    <strong className="text-[#0c0a09]">
                      {remainingAfterMax.toLocaleString()} pts
                    </strong>
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#7a716b] block">
                    INSTANT BILL OFFSET
                  </span>
                  <span className="text-base font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                    {currencySymbol}
                    {maxDiscountRupees.toFixed(2)} OFF
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#0c0a09] block">
                    Apply points discount to this order?
                  </span>
                  <span className="text-[11px] text-[#7a716b] block">
                    Points auto-calculated per cart total.
                  </span>
                </div>

                <div className="inline-flex items-center p-1 rounded-xl bg-stone-100 border border-stone-200 shrink-0 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleSelectPointsOffset(true)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isOffsetApplied
                        ? "bg-[#0c0a09] text-white shadow-xs"
                        : "text-[#5e5e5e] hover:text-[#0c0a09]"
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[14px] ${
                        isOffsetApplied ? "text-emerald-400" : "text-stone-400"
                      }`}
                    >
                      check
                    </span>
                    <span>
                      Yes, Apply {maxPts} Pts (-{currencySymbol}
                      {maxDiscountRupees.toFixed(2)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPointsOffset(false)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      !isOffsetApplied
                        ? "bg-white text-[#0c0a09] shadow-2xs border border-stone-200/80"
                        : "text-[#5e5e5e] hover:text-[#0c0a09]"
                    }`}
                  >
                    No, Keep Points
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-stone-500 bg-stone-50 p-3 rounded-lg border border-stone-200/70 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-stone-400 shrink-0">
                info
              </span>
              <span>
                {loyaltyCheckoutDetails.redemption?.reasonIfNotEligible ||
                  "Redemption threshold not reached for this bill."}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Redeem Rewards & Vouchers */}
      {!isBlockedByVoucher && activeTab === "rewards" && (
        <div className="bg-white rounded-xl border border-amber-200/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0c0a09] uppercase tracking-wider">
              Available Rewards for {currentBal.toLocaleString()} Points
            </span>
            {selection.mode !== "none" && (
              <button
                type="button"
                onClick={() =>
                  onChangeSelection(INITIAL_CASHIER_LOYALTY_SELECTION)
                }
                className="text-xs font-semibold text-stone-600 hover:text-[#0c0a09] underline cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>

          {/* Pre-Claimed Vouchers & Manual Code Lookup */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                Enter Pre-Claimed Voucher Code
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={voucherCodeInput}
                  onChange={(e) =>
                    setVoucherCodeInput(e.target.value.toUpperCase())
                  }
                  placeholder="e.g. RW8421"
                  className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-xs font-mono uppercase focus:border-[#0c0a09] outline-none w-36"
                />
                <button
                  type="button"
                  disabled={voucherLookupBusy}
                  onClick={() => handleVerifyVoucherCode()}
                  className="px-3 py-1 rounded-lg bg-[#0c0a09] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer disabled:opacity-50"
                >
                  {voucherLookupBusy ? "Checking..." : "Apply Code"}
                </button>
              </div>
            </div>

            {voucherLookupError && (
              <p className="text-[11px] font-medium text-red-700">
                {voucherLookupError}
              </p>
            )}

            {claimedVouchers.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                {claimedVouchers.map((v) => {
                  const selected =
                    selection.mode === "claimed_voucher" &&
                    selection.burnVoucherId === String(v.voucherId);
                  const satisfied = v.isCartSatisfied !== false;
                  const formattedSavings = Number(
                    v.estimatedDiscountRupees || 0,
                  ).toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  });
                  return (
                    <button
                      key={String(v.voucherId)}
                      type="button"
                      disabled={!satisfied && !selected}
                      onClick={() => handleApplyClaimedVoucher(v)}
                      className={`text-left p-2.5 rounded-lg border-2 flex items-center justify-between gap-2 transition-all ${
                        selected
                          ? "border-[#0c0a09] bg-emerald-50 cursor-pointer"
                          : satisfied
                            ? "border-emerald-200 bg-white hover:border-emerald-400 cursor-pointer"
                            : "border-stone-200 bg-stone-50/70 opacity-75 cursor-not-allowed"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#0c0a09] truncate">
                          {v.rewardTitle}
                        </span>
                        <span
                          className={`block text-[10px] font-mono font-bold ${
                            satisfied ? "text-emerald-700" : "text-stone-500"
                          }`}
                        >
                          CODE: PREST-{v.voucherCode} · Saves {currencySymbol}
                          {formattedSavings}
                        </span>
                        {v.eligibleLabel && (
                          <span className="block text-[10px] text-stone-600 truncate mt-0.5">
                            Valid on: {v.eligibleLabel}
                          </span>
                        )}
                        {!satisfied && (
                          <span className="block text-[10px] font-medium text-amber-700 truncate mt-0.5">
                            {v.cartHint || "Add eligible item to cart to apply"}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                          selected
                            ? "bg-[#0c0a09] text-white"
                            : satisfied
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {selected ? "Applied" : satisfied ? "Use Pass" : "Locked"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2-Column Burn Reward Grid */}
          {burnRewards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-xs text-stone-500">
              No active reward catalog offers available right now for this cart.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {burnRewards.map((reward) => {
                const isSelected =
                  selection.mode === "burn_reward" &&
                  selection.burnRewardId === String(reward.rewardId);
                const claimable = Boolean(reward.isClaimable);
                const remaining = Math.max(0, currentBal - reward.pointsCost);
                const passThemeMap: Record<
                  string,
                  { cardBg: string; border: string; accentPill: string; mutedText: string }
                > = {
                  noir: {
                    cardBg: "bg-gradient-to-br from-[#0c0a09] via-[#1c1917] to-[#292524] text-white",
                    border: "border-stone-800",
                    accentPill: "bg-white/15 text-amber-200 border border-white/15",
                    mutedText: "text-stone-300",
                  },
                  amber: {
                    cardBg: "bg-gradient-to-br from-[#451a03] via-[#78350f] to-[#904d00] text-white",
                    border: "border-amber-900/50",
                    accentPill: "bg-amber-200/20 text-amber-100 border border-amber-200/30",
                    mutedText: "text-amber-100/80",
                  },
                  emerald: {
                    cardBg: "bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#065f46] text-white",
                    border: "border-emerald-900/50",
                    accentPill: "bg-emerald-200/15 text-emerald-100 border border-emerald-200/25",
                    mutedText: "text-emerald-100/80",
                  },
                  navy: {
                    cardBg: "bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] text-white",
                    border: "border-slate-700",
                    accentPill: "bg-sky-200/15 text-sky-100 border border-sky-200/25",
                    mutedText: "text-slate-300",
                  },
                };
                const themeStyle = passThemeMap[(reward as any).passTheme || "noir"] || passThemeMap.noir;

                return (
                  <button
                    key={String(reward.rewardId)}
                    type="button"
                    disabled={!claimable}
                    onClick={() => handleSelectBurnReward(reward)}
                    className={`text-left p-3.5 rounded-xl border-2 flex flex-col justify-between transition-all ${themeStyle.cardBg} ${
                      isSelected
                        ? "border-amber-300 ring-2 ring-amber-300/60 shadow-md cursor-pointer"
                        : claimable
                          ? `${themeStyle.border} hover:brightness-110 cursor-pointer shadow-xs`
                          : `${themeStyle.border} opacity-65 cursor-not-allowed`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span
                        className={`text-[9.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full whitespace-nowrap ${themeStyle.accentPill}`}
                      >
                        {(reward as any).badgeLabel ||
                          (reward.rewardCategory === "discount_reward"
                            ? "VIP PRIVILEGE"
                            : "MEMBER REWARD")}
                      </span>
                      {isSelected ? (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-300 text-[#0c0a09] shrink-0">
                          ✓ Selected
                        </span>
                      ) : claimable ? (
                        <span className="text-[10px] font-semibold text-emerald-200 bg-emerald-500/20 border border-emerald-300/30 px-2 py-0.5 rounded-full shrink-0">
                          Claimable
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-200 bg-white/10 border border-white/15 px-2 py-0.5 rounded-full shrink-0">
                          {reward.lockReason || "Unavailable"}
                        </span>
                      )}
                    </div>

                    <div className="flex items-start gap-2.5 min-w-0">
                      {(reward as any).customAssetUrl ? (
                        <img
                          src={(reward as any).customAssetUrl}
                          alt={reward.title}
                          className="w-10 h-10 rounded-lg object-cover border border-white/20 shrink-0 bg-black/25"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-white/20 bg-white/10 flex items-center justify-center shrink-0 text-amber-200 text-sm">
                          🎁
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="block font-bold text-xs text-white truncate">
                          {reward.title}
                        </span>
                        <span className={`block text-[11px] line-clamp-2 mt-0.5 ${themeStyle.mutedText}`}>
                          {reward.description ||
                            (reward.rewardCategory === "discount_reward"
                              ? "Applicable across dining bill subtotal"
                              : "Complimentary menu item privilege")}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-white/15 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 bg-white text-[#0c0a09] px-2 py-0.5 rounded-full font-bold tabular-nums text-[11px]">
                        ★ {reward.pointsCost.toLocaleString()} pts
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isSelected
                            ? "text-amber-300"
                            : themeStyle.mutedText
                        }`}
                      >
                        {isSelected
                          ? `Remaining: ${remaining.toLocaleString()} pts`
                          : reward.estimatedDiscountRupees > 0
                            ? `Saves ${currencySymbol}${reward.estimatedDiscountRupees.toLocaleString()}`
                            : reward.badgeLabel || "Member Reward"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* OTP Security Verification Box */}
          {showOtpBox && (
            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="block text-xs font-bold text-[#0c0a09]">
                  OTP Security Verification: {selection.burnRewardTitle} Claim
                </span>
                <p className="text-[11px] text-stone-600">
                  {selection.otpVerified ? (
                    <>
                      Mobile verified via 4-digit OTP for{" "}
                      <strong className="text-[#0c0a09]">
                        {customerCountryCode} {customerPhone}
                      </strong>
                    </>
                  ) : otpSent ? (
                    <>
                      Enter 4-digit OTP sent to{" "}
                      <strong className="text-[#0c0a09]">
                        {customerCountryCode} {customerPhone}
                      </strong>
                    </>
                  ) : (
                    <>
                      OTP required for reward voucher claim (
                      {customerCountryCode} {customerPhone})
                    </>
                  )}
                </p>
                {otpError && (
                  <p className="text-[11px] font-semibold text-red-700">
                    {otpError}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selection.otpVerified ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                    <span className="material-symbols-outlined text-[15px] text-emerald-600">
                      check_circle
                    </span>
                    Verified
                  </span>
                ) : (
                  <>
                    {otpSent && (
                      <div className="flex items-center gap-1.5">
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={(el) => {
                              otpInputRefs.current[idx] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={digit}
                            onChange={(e) =>
                              handleOtpDigitChange(idx, e.target.value)
                            }
                            aria-label={`OTP digit ${idx + 1}`}
                            className="w-8 h-8 rounded border border-emerald-300 bg-white font-mono font-bold text-sm text-center text-[#0c0a09] focus:border-[#0c0a09] outline-none shadow-2xs"
                          />
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={otpBusy || (otpSent && otpCooldown > 0)}
                      onClick={handleSendOtp}
                      className="px-3 py-1.5 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {otpBusy
                        ? "Sending..."
                        : otpSent
                          ? otpCooldown > 0
                            ? `Resend (${otpCooldown}s)`
                            : "Resend OTP"
                          : "Send 4-Digit OTP"}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Strip: Live Earning Preview + Next Tier Unlock Nudge */}
      {loyaltyCheckoutDetails.earning?.hasEligibleItems !== false && (
      <div className="bg-white rounded-xl border border-amber-200/70 px-3.5 py-2.5 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0">
            +
          </span>
          <span className="text-[#5e5e5e]">
            Current Eligible Order:{" "}
            <strong className="text-[#0c0a09]">
              {currencySymbol}
              {loyaltyCheckoutDetails.earning?.eligibleOrderRupees !== undefined
                ? loyaltyCheckoutDetails.earning.eligibleOrderRupees.toFixed(2)
                : (cartSubtotalPaise / 100).toFixed(2)}
            </strong>
            {loyaltyCheckoutDetails.earning?.taxesExcluded ? (
              <span className="text-[11px] text-[#7a716b] ml-1">
                (excl. tax)
              </span>
            ) : null}{" "}
            →{" "}
            <span className="text-amber-800 font-bold">
              Earning:{" "}
              {loyaltyCheckoutDetails.earning?.estimatedPointsEarned || 0}{" "}
              {ptsCurrencyName}
              {loyaltyCheckoutDetails.earning?.hasActiveEarningRule === false ? (
                <span className="text-[11px] font-medium text-[#7a716b] ml-1.5">
                  (Earning paused)
                </span>
              ) : null}
            </span>
          </span>
        </div>

        {nextTierInfo && (
          <span className="px-2.5 py-1 rounded-lg bg-[#fffdf7] border border-amber-200 text-[11px] font-semibold text-amber-900 whitespace-nowrap">
            Add {currencySymbol}
            {nextTierInfo.amountNeededRupees.toFixed(2)} more to unlock{" "}
            {nextTierInfo.tierLabel} ({nextTierInfo.pointsReward}{" "}
            {ptsCurrencyName})!
          </span>
        )}
      </div>
      )}
    </div>
  );
}
