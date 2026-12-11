"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";
import { useLoyaltyMasterSettings } from "./useLoyaltyMasterSettings";

interface LoyaltyDetailDrawerProps {
  isOpen: boolean;
  isInstalled?: boolean;
  onClose: () => void;
  onInstall?: () => Promise<void> | void;
}

export function LoyaltyDetailDrawer({
  isOpen,
  isInstalled = false,
  onClose,
  onInstall,
}: LoyaltyDetailDrawerProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";
  const master = useLoyaltyMasterSettings(activeOrg?._id);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    try {
      setIsSubmitting(true);
      if (onInstall) {
        await onInstall();
        return;
      }
    } catch (err) {
      console.error("Installation failed:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-sm transition-opacity duration-300">
      {/* Backdrop click to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer Panel */}
      <div className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="px-6 sm:px-8 pt-5 pb-4 bg-white shadow-xs flex items-start justify-between gap-4 relative z-20 border-b border-stone-100">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#0c0a09] flex items-center justify-center text-white shadow-md flex-shrink-0">
              <span
                className="material-symbols-outlined text-[30px] sm:text-[32px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                stars
              </span>
            </div>
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 truncate">
                  Loyalty &amp; Rewards
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4] text-[10px] font-bold tracking-wider uppercase font-sans">
                  PREST OFFICIAL ADD-ON
                </span>
              </div>
              <span className="text-xs sm:text-sm text-stone-500 truncate mt-0.5 font-sans">
                Restaurant Customer Retention &amp; Points Engine
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900 flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Drawer Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 flex flex-col gap-6 bg-white font-sans">
          {/* Hero Visual / Graphic Banner */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#eff4ff] via-[#e5eeff] to-[#dce9ff] p-5 sm:p-6 shadow-xs border border-blue-100">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
              <div className="flex flex-col gap-1 max-w-sm">
                <span className="text-[10px] font-bold tracking-wider text-[#7a716b] uppercase font-sans">
                  Enterprise Engagement Suite
                </span>
                <h3 className="font-serif text-lg sm:text-xl font-bold text-stone-900 leading-snug">
                  Reward Diners, Drive Repeat Reservations
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 mt-1 leading-relaxed">
                  Build customer loyalty by giving points on restaurant orders.
                  Customers can check their points, earn extra points on special
                  days and use points when paying their bills.
                </p>
              </div>

              {/* Graphic Micro-Display / Stat Badge */}
              <div className="w-full sm:w-44 rounded-xl bg-white p-3.5 shadow-sm border border-stone-100 flex flex-col gap-1.5 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
                    Redemption
                  </span>
                  <span className="material-symbols-outlined text-[#0c0a09] text-[16px]">
                    verified
                  </span>
                </div>
                <span className="text-base font-bold text-stone-900">
                  {master.pointsAmount * 10} Pts = {currencySymbol}
                  {master.formatCurrencyAmount(master.currencyValue * 10)}
                </span>
                <div className="w-full bg-stone-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-[#0c0a09] h-full w-3/4 rounded-full" />
                </div>
                <span className="text-[11px] font-semibold text-emerald-600">
                  +24.8% Repeat Rate
                </span>
              </div>
            </div>
            {/* Decorative subtle ring */}
            <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-black/5 pointer-events-none" />
          </div>

          {/* Section: WHAT YOU GET */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                What You Get
              </span>
              <span className="text-xs text-stone-500">
                8 Built-in Features
              </span>
            </div>

            {/* Feature Cards Grid (2-column layout) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Benefit 1 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    {currencyInfo.code === "INR"
                      ? "currency_rupee"
                      : "payments"}
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Points on Orders
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Set points diners receive based on order total (e.g.{" "}
                    {currencySymbol}100 = 10 pts).
                  </span>
                </div>
              </div>

              {/* Benefit 2 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    military_tech
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    First Order Bonus
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Give new customers extra bonus points on their first order
                    automatically.
                  </span>
                </div>
              </div>

              {/* Benefit 3 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    cake
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Birthday Bonus
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Award celebration points 3 days before guest registered
                    birthday.
                  </span>
                </div>
              </div>

              {/* Benefit 4 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    event_repeat
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Special Day Points
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Configure 2x double point multipliers on slower midweek
                    shifts.
                  </span>
                </div>
              </div>

              {/* Benefit 5 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    receipt_long
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Use Points on Bills
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Redeem accumulated points directly for instantaneous
                    checkout discounts.
                  </span>
                </div>
              </div>

              {/* Benefit 6 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    hourglass_bottom
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Points Expiry
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Set validity periods (e.g. 90 days rolling) and automated
                    alert nudges.
                  </span>
                </div>
              </div>

              {/* Benefit 7 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    chat
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Customer Alerts
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Notify diners via SMS &amp; WhatsApp when points credit or
                    redeem.
                  </span>
                </div>
              </div>

              {/* Benefit 8 */}
              <div className="p-3.5 rounded-xl bg-[#eff4ff]/60 border border-blue-50/80 shadow-xs flex gap-3 items-start hover:bg-[#e5eeff]/80 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-stone-900 shadow-xs flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    qr_code_2
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-stone-900">
                    Customer Points Page
                  </span>
                  <span className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">
                    Mobile view for diners to check points balances &amp; earn
                    offers on QR menus.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section: WHERE IT WORKS */}
          <div className="flex flex-col gap-2 pt-1">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              Where It Works
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                { icon: "point_of_sale", label: "Cashier POS" },
                { icon: "table_restaurant", label: "Dine-in" },
                { icon: "shopping_bag", label: "Takeaway" },
                { icon: "moped", label: "Delivery" },
                { icon: "qr_code_scanner", label: "QR Table Ordering" },
                { icon: "smartphone", label: "Customer QR Ordering" },
              ].map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100/90 text-stone-800 text-xs font-medium border border-stone-200/50"
                >
                  <span className="material-symbols-outlined text-[15px] text-stone-700">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Section: BEFORE YOU START (Callout Note) */}
          <div className="rounded-xl bg-[#eff4ff]/70 p-4 border border-blue-100 shadow-xs flex gap-3.5 items-start">
            <div className="w-8 h-8 rounded-lg bg-blue-100/80 flex items-center justify-center text-blue-900 flex-shrink-0 mt-0.5">
              <span className="material-symbols-outlined text-[20px]">
                info
              </span>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-bold text-stone-900">
                Before You Start
              </span>
              <ul className="text-xs text-stone-600 flex flex-col gap-1 list-disc pl-4 leading-relaxed">
                <li>
                  After installing, you can configure your rewards name, points
                  value, earning rules, and redemption ratios in{" "}
                  <strong className="text-stone-900">Loyalty Settings</strong>.
                </li>
                <li>
                  Your existing restaurant menu, pricing tiers, and active
                  captain ordering processes will remain completely unchanged.
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Drawer Sticky Footer */}
        <div className="p-5 sm:p-6 bg-white border-t border-stone-200/70 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] flex flex-col gap-3 relative z-20 font-sans">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {isInstalled ? (
              <div className="flex items-center gap-2 flex-1 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push("/marketplace/loyalty/settings");
                  }}
                  className="h-10 px-4 rounded-lg bg-[#eff4ff] hover:bg-blue-100 text-[#0b1c30] text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    tune
                  </span>
                  <span>Program Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push("/marketplace/loyalty");
                  }}
                  className="h-10 px-5 rounded-lg bg-black text-white hover:bg-stone-800 text-xs sm:text-sm font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    dashboard
                  </span>
                  <span>Open Dashboard</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleInstallClick}
                className="h-10 px-6 flex-1 rounded-lg bg-black text-white hover:bg-stone-800 text-sm font-semibold shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined text-[18px] animate-spin">
                      progress_activity
                    </span>
                    <span>Activating...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">
                      verified
                    </span>
                    <span>Purchase &amp; Install Add-on</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-center">
            <span className="material-symbols-outlined text-[14px] text-emerald-600">
              lock
            </span>
            <span className="text-[11px] text-stone-500 font-sans">
              No external accounts required. Managed directly in PREST POS.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
