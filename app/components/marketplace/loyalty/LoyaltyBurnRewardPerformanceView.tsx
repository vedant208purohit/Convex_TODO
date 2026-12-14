"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  formatPhoneNumberWithCountryCode,
  formatStoreDate,
  formatStoreTime,
  getLocaleForCountry,
  getTimezoneForCountry,
  resolveOrganizationCurrency,
} from "@/lib/constants/countries";
import {
  formatCompactPoints,
  formatRelativeTime,
} from "./LoyaltyBurnDashboardView";

type PerformanceRange = "today" | "7d" | "30d" | "total";

interface RedemptionEntry {
  id: string;
  rewardTitle: string;
  categoryLabel: string;
  pointsBurned: number;
  currencyValue: number;
  customerLabel: string;
  customerPhone: string;
  sourceLabel: string;
  channelKey: string;
  orderNumber: string;
  orderTotal: number;
  createdAt: number;
}

export function LoyaltyBurnRewardPerformanceView({
  rewardId,
}: {
  rewardId: string;
}) {
  const router = useRouter();
  const [range, setRange] = useState<PerformanceRange>("30d");
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<"all" | "qr" | "cashier">(
    "all",
  );
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations?.[0];
  const orgCountry =
    activeOrg?.country || activeOrg?.billingAddress?.country || "";
  const orgTimezone =
    (activeOrg as any)?.organizationTimeZone ||
    getTimezoneForCountry(orgCountry);
  const orgLocale = getLocaleForCountry(orgCountry);
  const currencySymbol = useMemo(
    () => resolveOrganizationCurrency(activeOrg).symbol || "₹",
    [activeOrg],
  );

  const isValidConvexId = rewardId && rewardId.length > 10;
  const performanceRaw = useQuery(
    (api.loyalty as any).getBurnRewardPerformance,
    isValidConvexId
      ? {
          ...(activeOrg?._id ? { explicitOrgId: activeOrg._id } : {}),
          rewardId: rewardId as any,
          range,
        }
      : "skip",
  );

  const toggleBurnStatusMutation = useMutation(
    (api.loyalty as any).toggleBurnRewardStatus,
  );
  const duplicateBurnMutation = useMutation(
    (api.loyalty as any).duplicateBurnReward,
  );

  const perf =
    performanceRaw &&
    !Array.isArray(performanceRaw) &&
    typeof performanceRaw === "object" &&
    "reward" in performanceRaw
      ? (performanceRaw as {
          reward: any;
          pointRatio: number;
          metrics: {
            totalClaims: number;
            allTimeClaims: number;
            uniqueCustomers: number;
            totalPointsBurned: number;
            totalReliefCurrencyValue: number;
            totalLinkedOrderSales: number;
            avgOrderTotal: number;
            avgDailyClaims: number;
          };
          channelBreakdown: Array<{
            key: string;
            label: string;
            claims: number;
            pointsBurned: number;
            percentage: number;
          }>;
          dailySeries: Array<{
            date: string;
            claims: number;
            pointsBurned: number;
          }>;
          redemptions: RedemptionEntry[];
        })
      : null;

  const filteredRedemptions = useMemo(() => {
    if (!perf) return [];
    const q = searchQuery.trim().toLowerCase();
    return perf.redemptions.filter((r) => {
      if (channelFilter !== "all" && r.channelKey !== channelFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.customerLabel.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.sourceLabel.toLowerCase().includes(q) ||
        r.orderNumber.toLowerCase().includes(q)
      );
    });
  }, [perf, searchQuery, channelFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRedemptions.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRedemptions = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRedemptions.slice(start, start + PAGE_SIZE);
  }, [filteredRedemptions, safePage]);

  const handleExportBurnCsv = () => {
    if (filteredRedemptions.length === 0) return;
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      "Guest",
      "Phone",
      "Source / Order",
      "Order #",
      `Order Bill (${currencySymbol})`,
      "Points Burned",
      `Relief Value (${currencySymbol})`,
      "When",
    ];
    const rows = filteredRedemptions.map((entry) => {
      const formattedPhone = entry.customerPhone
        ? formatPhoneNumberWithCountryCode(entry.customerPhone, orgCountry) ||
          entry.customerPhone
        : "";
      const formattedDate = `${formatStoreDate(entry.createdAt, orgCountry, orgTimezone, { day: "2-digit", month: "short", year: "numeric" })}, ${formatStoreTime(entry.createdAt, orgTimezone, orgCountry)}`;
      return [
        entry.customerLabel,
        formattedPhone,
        entry.sourceLabel,
        entry.orderNumber || "",
        entry.orderTotal > 0 ? entry.orderTotal.toFixed(2) : "0.00",
        `-${entry.pointsBurned} PTS`,
        entry.currencyValue.toFixed(2),
        formattedDate,
      ]
        .map(escapeCsv)
        .join(",");
    });
    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const slug = (perf?.reward?.title || "burn-reward")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    link.href = url;
    link.setAttribute("download", `${slug}-redemptions.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const maxDailyClaims = useMemo(() => {
    if (!perf || perf.dailySeries.length === 0) return 1;
    return Math.max(1, ...perf.dailySeries.map((d) => d.claims));
  }, [perf]);

  const handleToggleStatus = async (
    nextStatus: "active" | "paused" | "ended",
  ) => {
    if (!perf?.reward?._id) return;
    setStatusError(null);
    setStatusNotice(null);
    setIsToggling(true);
    try {
      await toggleBurnStatusMutation({
        ...(activeOrg?._id ? { explicitOrgId: activeOrg._id } : {}),
        rewardId: perf.reward._id,
        status: nextStatus,
      });
      setStatusNotice(
        `Reward status updated to ${nextStatus.toUpperCase()}.`,
      );
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Failed to update reward status.",
      );
    } finally {
      setIsToggling(false);
    }
  };

  const handleDuplicate = async () => {
    if (!perf?.reward?._id) return;
    setStatusError(null);
    setStatusNotice(null);
    try {
      const clonedId = await duplicateBurnMutation({
        ...(activeOrg?._id ? { explicitOrgId: activeOrg._id } : {}),
        rewardId: perf.reward._id,
      });
      if (clonedId) {
        router.push(
          `/marketplace/loyalty/rewards/create?rewardId=${String(clonedId)}&step=1`,
        );
      }
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Unable to duplicate reward.",
      );
    }
  };

  if (performanceRaw === undefined && isValidConvexId) {
    return (
      <div className="min-h-screen bg-[#fcf8f6] flex items-center justify-center p-8 text-sm text-stone-600">
        Loading burning reward analytics...
      </div>
    );
  }

  if (!perf) {
    return (
      <div className="min-h-screen bg-[#fcf8f6] p-6 sm:p-10">
        <div className="max-w-3xl mx-auto bg-white rounded-xl border border-[#e7e5e4] p-8 text-center space-y-4">
          <span className="material-symbols-outlined text-[40px] text-stone-400">
            analytics
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0c0a09]">
            Reward Analytics Not Found
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            This burning reward could not be found in your active organization
            catalog.
          </p>
          <Link
            href="/marketplace/loyalty?tab=burning"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0c0a09] text-white text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            Return to Burning Catalog
          </Link>
        </div>
      </div>
    );
  }

  const reward = perf.reward;
  const lim = (reward.limits as Record<string, any>) || {};
  const hasCap =
    reward.unlimitedClaims === false &&
    typeof reward.maxTotalClaims === "number" &&
    reward.maxTotalClaims > 0;
  const capPct = hasCap
    ? Math.min(
        100,
        Math.round((perf.metrics.allTimeClaims / reward.maxTotalClaims) * 100),
      )
    : 0;
  const remainingPool = hasCap
    ? Math.max(0, reward.maxTotalClaims - perf.metrics.allTimeClaims)
    : null;

  return (
    <div className="min-h-screen bg-[#fcf8f6] text-[#0c0a09] font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Top Navigation & Actions Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#e7e5e4] pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <Link
                href="/marketplace/loyalty?tab=burning"
                className="inline-flex items-center gap-1 font-semibold text-stone-700 hover:text-[#0c0a09]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  arrow_back
                </span>
                Burning Rewards
              </Link>
              <span>/</span>
              <span>Reward Analytics</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0c0a09] tracking-tight">
                {reward.title}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  reward.status === "active"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : reward.status === "scheduled"
                      ? "bg-blue-50 text-blue-800 border-blue-200"
                      : reward.status === "paused"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-stone-100 text-stone-700 border-stone-200"
                }`}
              >
                {reward.status}
              </span>
              {reward.badgeLabel && (
                <span className="px-2 py-0.5 rounded bg-[#faf2ee] border border-[#e7e5e4] text-[10px] font-bold uppercase tracking-wider text-stone-700">
                  {reward.badgeLabel}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-stone-600">
              {(reward.pointsCost || 0).toLocaleString()} PTS required ·{" "}
              {reward.rewardCategory === "discount_reward"
                ? `Discount (${reward.discountMode === "percentage" ? `${reward.discountValue || 0}%` : `${currencySymbol}${reward.discountValue || 0}`})`
                : `Item Redemption (${(reward.itemSelectionMode || "specific_item").replace(/_/g, " ")})`}
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            {/* Period Filter */}
            <div className="inline-flex items-center rounded-lg bg-[#faf2ee] border border-[#e7e5e4] p-0.5 text-xs whitespace-nowrap">
              {[
                { id: "today" as const, label: "Today" },
                { id: "7d" as const, label: "7 Days" },
                { id: "30d" as const, label: "30 Days" },
                { id: "total" as const, label: "All Time" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md font-semibold cursor-pointer transition-all whitespace-nowrap ${
                    range === opt.id
                      ? "bg-[#0c0a09] text-white"
                      : "text-stone-600 hover:text-[#0c0a09]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {reward.status !== "draft" && (
              <button
                type="button"
                disabled={isToggling}
                onClick={() =>
                  handleToggleStatus(
                    reward.status === "active" ? "paused" : "active",
                  )
                }
                className="px-3 py-1.5 rounded-lg border border-[#e7e5e4] bg-white hover:bg-[#faf2ee] text-xs font-semibold text-[#0c0a09] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {reward.status === "active" ? "Pause Reward" : "Activate"}
              </button>
            )}

            <button
              type="button"
              onClick={handleDuplicate}
              className="px-3 py-1.5 rounded-lg border border-[#e7e5e4] bg-white hover:bg-[#faf2ee] text-xs font-semibold text-[#0c0a09] cursor-pointer whitespace-nowrap"
            >
              Duplicate
            </button>

            <Link
              href={`/marketplace/loyalty/rewards/create?rewardId=${String(reward._id)}&step=1`}
              className="px-3.5 py-1.5 rounded-lg bg-[#0c0a09] hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">
                edit
              </span>
              Edit Reward
            </Link>
          </div>
        </div>

        {statusError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            {statusError}
          </div>
        )}
        {statusNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            {statusNotice}
          </div>
        )}

        {/* 5 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="bg-white rounded-xl border border-[#e7e5e4] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Total Claims
            </span>
            <p className="text-2xl font-bold tabular-nums text-[#0c0a09] mt-1">
              {perf.metrics.totalClaims.toLocaleString()}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              {perf.metrics.avgDailyClaims} avg claims / day
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#e7e5e4] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Unique Customers
            </span>
            <p className="text-2xl font-bold tabular-nums text-[#0c0a09] mt-1">
              {perf.metrics.uniqueCustomers.toLocaleString()}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              All-time claims: {perf.metrics.allTimeClaims.toLocaleString()}
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#e7e5e4] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Points Burned
            </span>
            <p className="text-2xl font-bold tabular-nums text-[#0c0a09] mt-1">
              {formatCompactPoints(perf.metrics.totalPointsBurned)}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              {(perf.metrics.totalPointsBurned || 0).toLocaleString()} total PTS
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#e7e5e4] p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Bill Relief Given
            </span>
            <p className="text-2xl font-bold tabular-nums text-[#0c0a09] mt-1">
              {currencySymbol}
              {perf.metrics.totalReliefCurrencyValue.toLocaleString()}
            </p>
            <p className="text-[11px] text-stone-500 mt-1">
              Direct redemption offset
            </p>
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-xs bg-emerald-50/40">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Avg Linked Order Bill
            </span>
            <p className="text-2xl font-bold tabular-nums text-emerald-800 mt-1">
              {currencySymbol}
              {perf.metrics.avgOrderTotal.toLocaleString()}
            </p>
            <p className="text-[11px] text-emerald-700 mt-1">
              {currencySymbol}
              {perf.metrics.totalLinkedOrderSales.toLocaleString()} gross folio
            </p>
          </div>
        </div>

        {/* Main Two-Column Analytics Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Daily Trend + Redemption Ledger */}
          <div className="lg:col-span-8 space-y-6">
            {/* Daily Redemption Velocity */}
            <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0c0a09]">
                    Daily Redemption Velocity
                  </h2>
                  <p className="text-xs text-stone-500">
                    Voucher claims &amp; points burned across the selected period
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#faf2ee] border border-[#e7e5e4] text-stone-700">
                  {perf.dailySeries.length} Active Day
                  {perf.dailySeries.length === 1 ? "" : "s"}
                </span>
              </div>

              {perf.dailySeries.length === 0 ? (
                <div className="rounded-xl bg-[#faf2ee]/60 border border-dashed border-[#e7e5e4] p-8 text-center text-xs text-stone-500">
                  No redemptions recorded for this reward inside the selected
                  date range yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5 pt-2 items-end">
                  {perf.dailySeries.slice(-14).map((day) => {
                    const heightPct = Math.max(
                      12,
                      Math.round((day.claims / maxDailyClaims) * 100),
                    );
                    return (
                      <div
                        key={day.date}
                        className="flex flex-col items-center gap-1.5 bg-[#faf2ee]/50 rounded-lg p-2.5 border border-[#e7e5e4]/70"
                      >
                        <span className="text-[11px] font-bold tabular-nums text-[#0c0a09]">
                          {day.claims}
                        </span>
                        <div className="w-full h-20 flex items-end justify-center">
                          <div
                            className="w-5 rounded-t bg-[#0c0a09] transition-all"
                            style={{ height: `${heightPct}%` }}
                            title={`${day.date}: ${day.claims} claims · ${day.pointsBurned} PTS`}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-stone-500">
                          {formatStoreDate(
                            `${day.date}T12:00:00Z`,
                            orgCountry,
                            orgTimezone,
                            { day: "2-digit", month: "short" },
                          ) || day.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Customer Redemption Activity Ledger */}
            <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs overflow-hidden">
              <div className="p-5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0c0a09]">
                    Customer Redemption Activity
                  </h2>
                  <p className="text-xs text-stone-500">
                    Verified net voucher burns synced from POS &amp; Table QR
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Filter guest, phone, order #..."
                    className="px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-xs focus:bg-white focus:border-[#0c0a09] outline-none"
                  />
                  <select
                    value={channelFilter}
                    onChange={(e) => {
                      setChannelFilter(
                        e.target.value as "all" | "qr" | "cashier",
                      );
                      setCurrentPage(1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-medium outline-none"
                  >
                    <option value="all">All Channels</option>
                    <option value="qr">Table QR</option>
                    <option value="cashier">Cashier POS</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportBurnCsv}
                    disabled={filteredRedemptions.length === 0}
                    className="h-8 w-8 rounded-lg bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] flex items-center justify-center hover:bg-[#e7e5e4] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Export CSV"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      download
                    </span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf2ee] text-[10px] uppercase font-bold tracking-wider text-stone-500 border-b border-[#e7e5e4]">
                    <tr>
                      <th className="py-3 px-4">Guest</th>
                      <th className="py-3 px-3">Source / Order</th>
                      <th className="py-3 px-3 text-right">Order Bill</th>
                      <th className="py-3 px-3 text-right">Points Burned</th>
                      <th className="py-3 px-3 text-right">Relief Value</th>
                      <th className="py-3 px-4 text-right">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredRedemptions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 px-4 text-center text-stone-500"
                        >
                          No customer redemptions matched this filter.
                        </td>
                      </tr>
                    ) : (
                      paginatedRedemptions.map((entry) => (
                        <tr
                          key={entry.id}
                          className="hover:bg-[#faf2ee]/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#0c0a09]">
                              {entry.customerLabel}
                            </p>
                            {entry.customerPhone && (
                              <p className="text-[11px] text-stone-500 font-mono">
                                {formatPhoneNumberWithCountryCode(
                                  entry.customerPhone,
                                  orgCountry,
                                ) || entry.customerPhone}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 text-stone-700 font-medium">
                            {entry.sourceLabel}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-stone-700">
                            {entry.orderTotal > 0
                              ? `${currencySymbol}${entry.orderTotal.toLocaleString(orgLocale)}`
                              : "—"}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums font-bold text-[#0c0a09]">
                            -{entry.pointsBurned.toLocaleString(orgLocale)} PTS
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums font-semibold text-emerald-700">
                            {currencySymbol}
                            {entry.currencyValue.toLocaleString(orgLocale)}
                          </td>
                          <td
                            className="py-3 px-4 text-right text-stone-500 whitespace-nowrap"
                            title={formatRelativeTime(entry.createdAt)}
                          >
                            {`${formatStoreDate(entry.createdAt, orgCountry, orgTimezone, { day: "2-digit", month: "short" })}, ${formatStoreTime(entry.createdAt, orgTimezone, orgCountry)}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between px-5 py-3.5 text-xs text-stone-500 border-t border-stone-100">
                <span>
                  {filteredRedemptions.length === 0
                    ? "Showing 0 of 0 redemptions"
                    : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredRedemptions.length)} of ${filteredRedemptions.length} redemptions`}
                </span>
                {filteredRedemptions.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="h-7 w-7 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] hover:bg-[#e7e5e4] transition-colors disabled:text-stone-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Previous page"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        chevron_left
                      </span>
                    </button>
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                      .filter(
                        (p) =>
                          p === 1 ||
                          p === totalPages ||
                          Math.abs(p - safePage) <= 1,
                      )
                      .map((p, idx, arr) => {
                        const prev = arr[idx - 1];
                        const showEllipsis = prev !== undefined && p - prev > 1;
                        return (
                          <React.Fragment key={p}>
                            {showEllipsis && (
                              <span className="px-1 text-stone-400">…</span>
                            )}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(p)}
                              className={`h-7 w-7 rounded text-center text-xs transition-colors cursor-pointer ${
                                p === safePage
                                  ? "bg-[#0c0a09] text-white font-semibold"
                                  : "bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09] hover:bg-[#e7e5e4] font-medium"
                              }`}
                            >
                              {p}
                            </button>
                          </React.Fragment>
                        );
                      })}
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="h-7 w-7 rounded bg-[#faf2ee] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] hover:bg-[#e7e5e4] transition-colors disabled:text-stone-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Next page"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        chevron_right
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right 4 Cols: Touchpoints + Inventory Pool + Rule Configuration */}
          <div className="lg:col-span-4 space-y-5">
            {/* Supply & Cap Utilization */}
            <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Supply Cap Utilization
                </h3>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#faf2ee] border border-[#e7e5e4] text-[#0c0a09]">
                  {hasCap ? `${capPct}% Used` : "Unlimited"}
                </span>
              </div>

              {hasCap ? (
                <>
                  <div className="h-2 w-full bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0c0a09]"
                      style={{ width: `${capPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 text-xs pt-1">
                    <div>
                      <span className="block text-[10px] text-stone-500 uppercase">
                        Pool
                      </span>
                      <span className="font-bold tabular-nums">
                        {reward.maxTotalClaims.toLocaleString()}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="block text-[10px] text-stone-500 uppercase">
                        Claimed
                      </span>
                      <span className="font-bold tabular-nums">
                        {perf.metrics.allTimeClaims.toLocaleString()}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] text-emerald-700 uppercase">
                        Left
                      </span>
                      <span className="font-bold tabular-nums text-emerald-700">
                        {remainingPool?.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-stone-600">
                  No aggregate voucher limit configured — claims stay open while
                  the reward is active.
                </p>
              )}
            </section>

            {/* Channel Mix */}
            <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                Channel Redemption Mix
              </h3>
              <div className="space-y-3">
                {perf.channelBreakdown.map((ch) => (
                  <div key={ch.key} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0c0a09]">
                        {ch.label}
                      </span>
                      <span className="tabular-nums text-stone-600">
                        {ch.claims} ({ch.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#faf2ee] rounded-full overflow-hidden border border-[#e7e5e4]">
                      <div
                        className="h-full bg-[#0c0a09] rounded-full"
                        style={{ width: `${ch.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Configured Reward Guardrails */}
            <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                <h3 className="font-bold uppercase tracking-wider text-stone-600">
                  Configured Rules
                </h3>
                <Link
                  href={`/marketplace/loyalty/rewards/create?rewardId=${String(reward._id)}&step=1`}
                  className="text-amber-800 font-semibold hover:underline"
                >
                  Edit
                </Link>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-stone-500">Audience</span>
                <span className="font-semibold text-[#0c0a09]">
                  {reward.audienceSegment || "all"}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-stone-500">Per-Customer Limit</span>
                <span className="font-semibold text-[#0c0a09]">
                  {lim.perCustomerLimit === "unlimited" || !lim.perCustomerLimit
                    ? "Unlimited"
                    : `${lim.perCustomerLimit} (${reward.resetCadence || "never"})`}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-stone-500">Voucher Validity</span>
                <span className="font-semibold text-[#0c0a09]">
                  {lim.claimValidityDays === "same_day"
                    ? "Same Day"
                    : `${lim.claimValidityDays || 7} Days`}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-stone-500">Shift Window</span>
                <span className="font-semibold text-[#0c0a09]">
                  {lim.shiftMode === "time_window"
                    ? `${lim.shiftStartTime || "4:00 PM"} – ${lim.shiftEndTime || "7:00 PM"}`
                    : "All Day"}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-stone-500">Alcohol Exclusion</span>
                <span className="font-semibold text-[#0c0a09]">
                  {lim.excludeAlcohol === false ? "Off" : "Enforced"}
                </span>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
