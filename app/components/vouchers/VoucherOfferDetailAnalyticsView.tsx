"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Toast, type ToastMessage } from "../Toast";

interface VoucherOfferDetailAnalyticsViewProps {
  offerId?: string;
  offerName?: string;
  startDate?: string;
  endDate?: string;
  customerPays?: string;
  voucherValue?: string;
  status?: string;
  onBackToDashboard?: () => void;
  onExportReport?: () => void;
  onTogglePause?: () => void;
  onEditOffer?: () => void;
  onShowToast?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  onNavigateTab?: (tab: "dashboard" | "analytics" | "settings") => void;
}

function formatINRMinor(paise: number): string {
  return "₹" + Math.round((paise || 0) / 100).toLocaleString("en-IN");
}

function formatShortDate(ts?: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(ts?: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatStatusLabel(status?: string): { label: string; badgeClass: string } {
  switch (status) {
    case "unused":
    case "active":
      return {
        label: "Available",
        badgeClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
      };
    case "partially_redeemed":
      return {
        label: "Partially Used",
        badgeClass: "bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4]",
      };
    case "fully_redeemed":
      return {
        label: "Fully Used",
        badgeClass: "bg-[#0c0a09] text-white",
      };
    case "expired":
      return {
        label: "Expired",
        badgeClass: "bg-[#ffdad6] text-[#93000a] border border-[#ffdad6]",
      };
    case "blocked":
      return {
        label: "Blocked",
        badgeClass: "bg-[#ffdad6] text-[#93000a] border border-[#ffdad6]",
      };
    default:
      return {
        label: status || "Available",
        badgeClass: "bg-[#faf8f5] text-[#0c0a09] border border-[#e7e5e4]",
      };
  }
}

function formatActionLabel(action: string): string {
  switch (action) {
    case "offer_created":
      return "Offer Created";
    case "offer_published":
      return "Offer Published";
    case "offer_scheduled":
      return "Offer Scheduled";
    case "offer_updated":
    case "draft_saved":
      return "Offer Edited";
    case "offer_paused":
      return "Offer Paused";
    case "offer_resumed":
      return "Offer Resumed";
    case "offer_archived":
      return "Offer Archived";
    default:
      return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function VoucherOfferDetailAnalyticsView({
  offerId,
  offerName = "Royal Gift Voucher",
  startDate = "1 Dec 2026",
  endDate = "31 Dec 2026",
  customerPays = "₹4,500",
  voucherValue = "₹5,000",
  status = "Active",
  onBackToDashboard,
  onExportReport,
  onTogglePause,
  onEditOffer,
  onShowToast,
  onNavigateTab,
}: VoucherOfferDetailAnalyticsViewProps) {
  const [localToast, setLocalToast] = useState<ToastMessage | null>(null);
  const [salesRange, setSalesRange] = useState<"7d" | "30d" | "all">("30d");
  const [usageGranularity, setUsageGranularity] = useState<"daily" | "weekly" | "monthly">("daily");

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  const queryArgs =
    activeOrg && offerId
      ? { offerIdOrDocId: offerId, explicitOrgId: activeOrg._id }
      : ("skip" as const);

  const offerData = useQuery(api.voucherOffers.getVoucherOffer, queryArgs);
  const offerAnalytics = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferAnalytics,
    queryArgs
  );
  const salesTrend = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferSalesTrend,
    activeOrg && offerId
      ? {
          offerIdOrDocId: offerId,
          explicitOrgId: activeOrg._id,
          days: salesRange === "7d" ? 7 : salesRange === "30d" ? 30 : 365,
        }
      : "skip"
  );
  const redemptionTrend = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferRedemptionTrend,
    activeOrg && offerId
      ? {
          offerIdOrDocId: offerId,
          explicitOrgId: activeOrg._id,
          days: usageGranularity === "daily" ? 7 : usageGranularity === "weekly" ? 28 : 90,
        }
      : "skip"
  );
  const customerInsights = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferCustomerInsights,
    activeOrg && offerId
      ? { offerIdOrDocId: offerId, explicitOrgId: activeOrg._id, page: 1, pageSize: 20 }
      : "skip"
  );
  const giftingAnalytics = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferGiftingAnalytics,
    queryArgs
  );
  const branchPerformance = useQuery(
    api.voucherAdminOfferAnalytics.getVoucherOfferBranchPerformance,
    queryArgs
  );
  const issuedVouchersData = useQuery(
    api.voucherAdminIssued.listIssuedVouchers,
    activeOrg && offerId
      ? { explicitOrgId: activeOrg._id, offerId, pageSize: 20 }
      : "skip"
  );
  const redemptionsData = useQuery(
    api.voucherAdminTransactions.listVoucherRedemptions,
    activeOrg && offerId
      ? { explicitOrgId: activeOrg._id, offerId, pageSize: 20 }
      : "skip"
  );
  const activityLogs = useQuery(
    api.voucherAdminExports.listVoucherActivityLogs,
    activeOrg && offerId
      ? { explicitOrgId: activeOrg._id, entityId: offerId, limit: 10 }
      : "skip"
  );

  const pauseOffer = useMutation(api.voucherOffers.pauseVoucherOffer);
  const resumeOffer = useMutation(api.voucherOffers.resumeVoucherOffer);

  const triggerToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    if (onShowToast) {
      onShowToast(msg, type);
    } else {
      setLocalToast({ message: msg, type, subtext });
    }
  };

  const resolvedOffer = offerData?.offer;
  const resolvedOfferName =
    resolvedOffer?.customerDisplayName ||
    resolvedOffer?.internalName ||
    offerAnalytics?.offerName ||
    offerName;
  const resolvedStartDate = resolvedOffer?.validityConfig?.offerStartDate
    ? formatShortDate(resolvedOffer.validityConfig.offerStartDate)
    : startDate;
  const resolvedEndDate = resolvedOffer?.validityConfig?.offerEndDate
    ? formatShortDate(resolvedOffer.validityConfig.offerEndDate)
    : endDate;
  const resolvedCustomerPays = resolvedOffer
    ? formatINRMinor(resolvedOffer.purchasePrice)
    : customerPays;
  const resolvedVoucherValue = resolvedOffer
    ? formatINRMinor(resolvedOffer.totalVoucherValue)
    : voucherValue;
  const resolvedStatus =
    offerData?.effectiveStatus || resolvedOffer?.status || offerAnalytics?.status || status;

  const [localPausedOverride, setLocalPausedOverride] = useState<boolean | null>(null);
  const isPaused =
    localPausedOverride !== null
      ? localPausedOverride
      : resolvedStatus.toLowerCase() === "paused";

  // Section 1: Summary KPIs
  const summaryKpis = useMemo(() => {
    const sold = offerAnalytics?.totalVouchersSold ?? 0;
    const revenue = offerAnalytics?.totalPurchaseRevenue ?? 0;
    const issuedVal = offerAnalytics?.totalVoucherValueIssued ?? 0;
    const redeemedVal = offerAnalytics?.totalRedeemedValue ?? 0;
    const remaining = offerAnalytics?.remainingBalance ?? 0;
    const unused = offerAnalytics?.unusedVouchers ?? 0;
    const fullyUsed = offerAnalytics?.fullyRedeemedVouchers ?? 0;
    const expired = offerAnalytics?.expiredVouchers ?? 0;
    const totalIssuedCount =
      unused +
      (offerAnalytics?.partiallyRedeemedVouchers ?? 0) +
      fullyUsed +
      expired +
      (offerAnalytics?.blockedVouchers ?? 0);

    const pct = (n: number, d: number) => (d > 0 ? `${((n / d) * 100).toFixed(1)}%` : "0.0%");

    return [
      {
        title: "Total Vouchers Sold",
        icon: "confirmation_number",
        value: String(sold),
        badge: "Units purchased",
      },
      {
        title: "Total Money Collected",
        icon: "account_balance_wallet",
        value: formatINRMinor(revenue),
        badge: "Net revenue received",
      },
      {
        title: "Total Voucher Value Issued",
        icon: "loyalty",
        value: formatINRMinor(issuedVal),
        badge: "Face value liability",
      },
      {
        title: "Total Value Redeemed",
        icon: "redeem",
        value: formatINRMinor(redeemedVal),
        badge: `${pct(redeemedVal, issuedVal)} of issued value`,
      },
      {
        title: "Remaining Voucher Balance",
        icon: "savings",
        value: formatINRMinor(remaining),
        badge: "Active unredeemed",
      },
      {
        title: "Available Vouchers",
        icon: "check_circle",
        value: String(unused),
        badge: `${pct(unused, totalIssuedCount)} untouched`,
      },
      {
        title: "Fully Used Vouchers",
        icon: "task_alt",
        value: String(fullyUsed),
        badge: `${pct(fullyUsed, totalIssuedCount)} completed`,
      },
      {
        title: "Expired Vouchers",
        icon: "event_busy",
        value: String(expired),
        badge: `${pct(expired, totalIssuedCount)} lapsed`,
        isError: true,
      },
    ];
  }, [offerAnalytics]);

  // Section 2: Sales Performance Chart Config
  const salesConfig = useMemo(() => {
    const series = salesTrend || [];
    if (series.length === 0) {
      return {
        issuedD: "M 20 140 L 580 140",
        collectedD: "M 20 145 L 580 145",
        points: [{ cx: 20, cy: 140 }, { cx: 580, cy: 140 }],
        labels: ["No data"],
      };
    }

    const facePerUnit = resolvedOffer?.totalVoucherValue ?? 0;
    const maxVal = Math.max(
      1,
      ...series.map((s) => Math.max(s.revenue, s.unitsSold * facePerUnit))
    );
    const stepX = series.length > 1 ? (580 - 20) / (series.length - 1) : 0;

    const pts = series.map((s, idx) => {
      const cx = series.length === 1 ? 300 : Math.round(20 + idx * stepX);
      const issuedVal = facePerUnit > 0 ? s.unitsSold * facePerUnit : s.revenue;
      const cyIssued = Math.round(145 - (issuedVal / maxVal) * 120);
      const cyCollected = Math.round(145 - (s.revenue / maxVal) * 120);
      return { cx, cy: cyIssued, cyCollected, label: s.date.slice(5) };
    });

    const issuedD = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.cx} ${p.cy}`)
      .join(" ");
    const collectedD = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.cx} ${p.cyCollected}`)
      .join(" ");

    return {
      issuedD,
      collectedD,
      points: pts.map((p) => ({ cx: p.cx, cy: p.cy })),
      labels: pts.slice(-5).map((p) => p.label),
    };
  }, [salesTrend, resolvedOffer]);

  // Section 3: Redemption Performance Bar Chart
  const usageBars = useMemo(() => {
    const series = redemptionTrend || [];
    if (series.length === 0) {
      return [{ label: "—", valuePct: 0, countPct: 0 }];
    }
    const maxAmt = Math.max(1, ...series.map((s) => s.amountRedeemed));
    const maxCnt = Math.max(1, ...series.map((s) => s.redemptionCount));
    return series.slice(-7).map((s) => ({
      label: s.date.slice(5),
      valuePct: Math.max(5, Math.round((s.amountRedeemed / maxAmt) * 100)),
      countPct: Math.max(5, Math.round((s.redemptionCount / maxCnt) * 100)),
    }));
  }, [redemptionTrend]);

  // Section 4: Status Breakdown
  const statusBreakdown = useMemo(() => {
    const available = offerAnalytics?.unusedVouchers ?? 0;
    const partial = offerAnalytics?.partiallyRedeemedVouchers ?? 0;
    const full = offerAnalytics?.fullyRedeemedVouchers ?? 0;
    const expired = offerAnalytics?.expiredVouchers ?? 0;
    const blocked = offerAnalytics?.blockedVouchers ?? 0;
    const total = available + partial + full + expired + blocked;
    const circumference = 238.7;
    const seg = (n: number) => (total > 0 ? (n / total) * circumference : 0);
    const pct = (n: number) => (total > 0 ? `${((n / total) * 100).toFixed(1)}%` : "0.0%");

    const availableLen = seg(available);
    const partialLen = seg(partial);
    const fullLen = seg(full);
    const expiredLen = seg(expired);

    return {
      total,
      available,
      partial,
      full,
      expired,
      blocked,
      circumference,
      availableLen,
      partialLen,
      fullLen,
      expiredLen,
      pct,
    };
  }, [offerAnalytics]);

  // Section 5 & 6: Customer Insights & Gifting
  const customerItems = customerInsights?.items || [];
  const issuedItems = issuedVouchersData?.items || [];
  const redemptionItems = redemptionsData?.items || [];
  const branchItems = branchPerformance || [];
  const activityItems = activityLogs || [];

  const customerSummary = useMemo(() => {
    const buyerCounts = new Map<string, { name: string; mobile: string; count: number; totalPaid: number; latestDate: number }>();
    let giftCount = 0;
    const recipients = new Set<string>();

    for (const item of customerItems) {
      const key = item.buyerPhone || item.buyerName;
      const existing = buyerCounts.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalPaid += resolvedOffer?.purchasePrice ?? item.originalValue;
        if (item.issuedAt > existing.latestDate) existing.latestDate = item.issuedAt;
      } else {
        buyerCounts.set(key, {
          name: item.buyerName,
          mobile: item.buyerPhone,
          count: 1,
          totalPaid: resolvedOffer?.purchasePrice ?? item.originalValue,
          latestDate: item.issuedAt,
        });
      }
      if (item.isGift) {
        giftCount++;
        if (item.recipientName) recipients.add(item.recipientName);
      }
    }

    const buyers = Array.from(buyerCounts.values());
    const uniqueBuyers = buyers.length;
    const repeatBuyers = buyers.filter((b) => b.count > 1).length;
    const totalRevenue = offerAnalytics?.totalPurchaseRevenue ?? 0;
    const totalSold = offerAnalytics?.totalVouchersSold ?? 0;
    const avgPurchase = totalSold > 0 ? Math.round(totalRevenue / totalSold) : (resolvedOffer?.purchasePrice ?? 0);

    return {
      uniqueBuyers,
      repeatBuyers,
      giftCount,
      recipientCount: recipients.size,
      avgPurchase,
      rows: buyers.slice(0, 10),
    };
  }, [customerItems, offerAnalytics, resolvedOffer]);

  const giftingRows = useMemo(
    () => customerItems.filter((item) => item.isGift).slice(0, 10),
    [customerItems]
  );

  // Section 8 & 9: Order Type & Channel breakdown from redemptions
  const channelAndOrderStats = useMemo(() => {
    let posCount = 0;
    let posAmount = 0;
    let qrCount = 0;
    let qrAmount = 0;

    let dineInCount = 0;
    let dineInAmount = 0;
    let takeawayCount = 0;
    let takeawayAmount = 0;
    let deliveryCount = 0;
    let deliveryAmount = 0;

    for (const r of redemptionItems) {
      if (r.status !== "completed") continue;
      const ch = (r.channel || "").toLowerCase();
      if (ch.includes("qr")) {
        qrCount++;
        qrAmount += r.redeemedAmount;
      } else {
        posCount++;
        posAmount += r.redeemedAmount;
      }

      const ot = ((r as any).orderType || r.channel || "").toLowerCase();
      if (ot.includes("take")) {
        takeawayCount++;
        takeawayAmount += r.redeemedAmount;
      } else if (ot.includes("deliv")) {
        deliveryCount++;
        deliveryAmount += r.redeemedAmount;
      } else {
        dineInCount++;
        dineInAmount += r.redeemedAmount;
      }
    }

    const totalChannel = posCount + qrCount;
    const posPct = totalChannel > 0 ? Math.round((posCount / totalChannel) * 100) : 0;
    const qrPct = totalChannel > 0 ? 100 - posPct : 0;

    return {
      posCount,
      posAmount,
      posPct,
      qrCount,
      qrAmount,
      qrPct,
      dineInCount,
      dineInAmount,
      takeawayCount,
      takeawayAmount,
      deliveryCount,
      deliveryAmount,
    };
  }, [redemptionItems]);

  // Section 13: Performance Insights
  const performanceInsights = useMemo(() => {
    const topBranch =
      branchItems.length > 0
        ? [...branchItems].sort((a, b) => b.totalRedeemedAmount - a.totalRedeemedAmount)[0]
        : null;
    const totalCompletedRedemptions = redemptionItems.filter((r) => r.status === "completed").length;
    const totalRedeemedVal = offerAnalytics?.totalRedeemedValue ?? 0;
    const avgRedemption =
      totalCompletedRedemptions > 0 ? Math.round(totalRedeemedVal / totalCompletedRedemptions) : 0;
    const remainingVal = offerAnalytics?.remainingBalance ?? 0;
    const issuedVal = offerAnalytics?.totalVoucherValueIssued ?? 0;
    const unusedPct = issuedVal > 0 ? ((remainingVal / issuedVal) * 100).toFixed(1) : "0.0";

    const now = Date.now();
    const fourteenDays = 14 * 86400000;
    const approachingExpiry = issuedItems.filter(
      (v) =>
        v.expiresAt &&
        v.expiresAt > now &&
        v.expiresAt - now <= fourteenDays &&
        v.remainingBalance > 0
    ).length;

    const topDay =
      salesTrend && salesTrend.length > 0
        ? [...salesTrend].sort((a, b) => b.unitsSold - a.unitsSold)[0]
        : null;

    return [
      {
        label: "Best-Selling Period",
        headline: topDay ? topDay.date : "No sales yet",
        subtext: topDay ? `${topDay.unitsSold} vouchers sold` : "Awaiting first purchase",
      },
      {
        label: "Highest-Performing Branch",
        headline: topBranch ? topBranch.branch : "No redemptions yet",
        subtext: topBranch
          ? `${formatINRMinor(topBranch.totalRedeemedAmount)} redeemed across ${topBranch.redemptionCount} orders`
          : "Awaiting first redemption",
      },
      {
        label: "Most Common Redemption Method",
        headline:
          channelAndOrderStats.posCount >= channelAndOrderStats.qrCount
            ? `Cashier POS (${channelAndOrderStats.posPct}%)`
            : `QR Ordering (${channelAndOrderStats.qrPct}%)`,
        subtext: `${channelAndOrderStats.posCount + channelAndOrderStats.qrCount} total completed redemptions`,
      },
      {
        label: "Average Redemption Amount",
        headline: formatINRMinor(avgRedemption),
        subtext: `Across ${totalCompletedRedemptions} total redemptions`,
      },
      {
        label: "Unused Voucher Balance",
        headline: formatINRMinor(remainingVal),
        subtext: `${unusedPct}% of issued value still active`,
      },
      {
        label: "Vouchers Approaching Expiry",
        headline: `${approachingExpiry} Vouchers`,
        subtext: "Expiring within next 14 days",
        isWarning: approachingExpiry > 0,
      },
    ];
  }, [branchItems, redemptionItems, offerAnalytics, issuedItems, salesTrend, channelAndOrderStats]);

  const handleBack = () => {
    if (onBackToDashboard) {
      onBackToDashboard();
    } else if (onNavigateTab) {
      onNavigateTab("dashboard");
    }
  };

  const handleExport = () => {
    if (onExportReport) {
      onExportReport();
    }
    const rows: string[] = [
      "Section,Field,Value",
      `Summary,Offer Name,"${resolvedOfferName}"`,
      `Summary,Status,${resolvedStatus}`,
      `Summary,Total Vouchers Sold,${offerAnalytics?.totalVouchersSold ?? 0}`,
      `Summary,Total Money Collected,${formatINRMinor(offerAnalytics?.totalPurchaseRevenue ?? 0)}`,
      `Summary,Total Voucher Value Issued,${formatINRMinor(offerAnalytics?.totalVoucherValueIssued ?? 0)}`,
      `Summary,Total Value Redeemed,${formatINRMinor(offerAnalytics?.totalRedeemedValue ?? 0)}`,
      `Summary,Remaining Balance,${formatINRMinor(offerAnalytics?.remainingBalance ?? 0)}`,
      "",
      "Issued Vouchers,Voucher Code,Buyer,Recipient,Original Value,Redeemed,Remaining,Status",
      ...issuedItems.map(
        (v) =>
          `Issued,${v.voucherCode},"${v.buyerName}","${v.recipientName || "Self"}",${formatINRMinor(v.originalValue)},${formatINRMinor(v.redeemedValue)},${formatINRMinor(v.remainingBalance)},${v.effectiveStatus}`
      ),
      "",
      "Redemptions,Voucher Code,Customer,Order Number,Branch,Channel,Amount Used,Remaining Balance",
      ...redemptionItems.map(
        (r) =>
          `Redemption,${r.voucherCode},"${r.redeemedByName}",${r.orderId || r.redemptionId},"${r.branch}",${r.channel},${formatINRMinor(r.redeemedAmount)},${formatINRMinor(r.remainingBalance)}`
      ),
    ];

    if (typeof window !== "undefined" && typeof document !== "undefined") {
      const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${offerId || "offer"}-analytics-report.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    if (!onExportReport) {
      triggerToast(`Exported analytics report for ${resolvedOfferName}`, "success");
    }
  };

  const handlePauseToggle = async () => {
    const nextState = !isPaused;
    if (activeOrg && offerId) {
      try {
        if (nextState) {
          await pauseOffer({ offerIdOrDocId: offerId, explicitOrgId: activeOrg._id });
        } else {
          await resumeOffer({ offerIdOrDocId: offerId, explicitOrgId: activeOrg._id });
        }
        setLocalPausedOverride(nextState);
        onTogglePause?.();
        if (!onTogglePause) {
          triggerToast(
            nextState ? `${resolvedOfferName} paused` : `${resolvedOfferName} resumed`,
            nextState ? "warning" : "success"
          );
        }
      } catch (err: any) {
        triggerToast(err?.message || "Failed to update offer status", "error");
      }
    } else {
      setLocalPausedOverride(nextState);
      if (onTogglePause) {
        onTogglePause();
      } else {
        triggerToast(
          nextState ? `${resolvedOfferName} paused` : `${resolvedOfferName} resumed`,
          nextState ? "warning" : "success"
        );
      }
    }
  };

  const handleEdit = () => {
    if (onEditOffer) {
      onEditOffer();
    } else {
      triggerToast(`Editing ${resolvedOfferName}...`, "info");
    }
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8 w-full font-sans">
      {/* Fallback Toast (Menu module standard) when rendered standalone */}
      {!onShowToast && <Toast toast={localToast} onClose={() => setLocalToast(null)} />}

      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-2 border-b border-[#e7e5e4]">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                isPaused
                  ? "bg-[#faf8f5] text-[#5e5e5e] border border-[#e7e5e4]"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPaused ? "bg-[#5e5e5e]" : "bg-emerald-600"
                }`}
              ></span>
              {isPaused ? "Paused" : "Active"}
            </span>
            <span className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
              Offer Analytics • Dec 2026
            </span>
          </div>

          <h1 className="font-garamond text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0c0a09] tracking-tight">
            {resolvedOfferName} – Analytics
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-1.5 text-xs text-[#5e5e5e] pt-0.5">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">calendar_today</span>
              <span>Start: <strong className="text-[#0c0a09] font-medium">{resolvedStartDate}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">event</span>
              <span>End: <strong className="text-[#0c0a09] font-medium">{resolvedEndDate}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">payments</span>
              <span>Customer Pays: <strong className="text-[#0c0a09] font-medium font-mono">{resolvedCustomerPays}</strong></span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">confirmation_number</span>
              <span>Voucher Value: <strong className="text-[#0c0a09] font-medium font-mono">{resolvedVoucherValue}</strong></span>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Back to Dashboard</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export Report</span>
          </button>
          <button
            type="button"
            onClick={handlePauseToggle}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#e7e5e4] text-[#0c0a09] font-medium text-xs sm:text-sm hover:bg-[#faf8f5] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isPaused ? "play_circle" : "pause_circle"}
            </span>
            <span>{isPaused ? "Resume Offer" : "Pause Offer"}</span>
          </button>
          <button
            type="button"
            onClick={handleEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0c0a09] hover:bg-[#262626] text-white font-medium text-xs sm:text-sm shadow-xs transition-colors cursor-pointer border border-[#0c0a09]"
          >
            <span className="material-symbols-outlined text-[18px]">edit</span>
            <span>Edit Offer</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: OFFER PERFORMANCE SUMMARY (4x2 Grid) */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            01 • Offer Performance Summary
          </span>
          <span className="text-[11px] text-[#5e5e5e]">Updated 2 mins ago</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4.5">
          {summaryKpis.map((kpi, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#5e5e5e] font-medium">{kpi.title}</span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                    kpi.isError
                      ? "bg-[#ffdad6]/50 text-[#ba1a1a] border-[#ffdad6]"
                      : "bg-[#faf8f5] text-[#0c0a09] border-[#e7e5e4]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{kpi.icon}</span>
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-garamond text-2xl sm:text-3xl font-bold text-[#0c0a09] leading-tight">
                  {kpi.value}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    kpi.isError ? "text-[#ba1a1a]" : "text-[#5e5e5e]"
                  }`}
                >
                  {kpi.badge}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2 & 3: SALES PERFORMANCE & REDEMPTION PERFORMANCE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 2: Line Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
                02 • Sales Performance
              </span>
              <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                {resolvedOfferName} Sales
              </h2>
            </div>
            <div className="flex items-center gap-1 bg-[#faf8f5] p-1 rounded-xl border border-[#e7e5e4] self-start sm:self-auto">
              {(["7d", "30d", "all"] as const).map((rng) => (
                <button
                  key={rng}
                  type="button"
                  onClick={() => setSalesRange(rng)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    salesRange === rng
                      ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                      : "text-[#5e5e5e] hover:text-[#0c0a09]"
                  }`}
                >
                  {rng === "7d" ? "7 Days" : rng === "30d" ? "30 Days" : "All"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5e5e5e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09]"></span>
              <span>Voucher Value Issued (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5e5e5e]"></span>
              <span>Money Collected (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#928c8a]"></span>
              <span>Vouchers Sold (Qty)</span>
            </span>
          </div>

          <div className="w-full h-56 relative pt-4 overflow-x-auto">
            <div className="min-w-[480px] h-full">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 600 180">
                {/* Grid lines */}
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="30" y2="30" />
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="80" y2="80" />
                <line stroke="#e7e5e4" strokeDasharray="4 4" x1="0" x2="600" y1="130" y2="130" />

                {/* Issued Value Line */}
                <path
                  d={salesConfig.issuedD}
                  fill="none"
                  stroke="#0c0a09"
                  strokeLinecap="round"
                  strokeWidth="2.5"
                  className="transition-all duration-300"
                />

                {/* Money Collected Line */}
                <path
                  d={salesConfig.collectedD}
                  fill="none"
                  stroke="#5e5e5e"
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                  strokeWidth="2"
                  className="transition-all duration-300"
                />

                {/* Data Points */}
                {salesConfig.points.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.cx}
                    cy={pt.cy}
                    r="4"
                    fill="#0c0a09"
                    className="transition-all duration-300"
                  />
                ))}

                {/* X Axis Labels */}
                {salesConfig.labels.map((lbl, i) => {
                  const x =
                    salesConfig.labels.length > 1
                      ? 20 + i * ((580 - 20) / (salesConfig.labels.length - 1))
                      : 20;
                  return (
                    <text
                      key={i}
                      x={x}
                      y="170"
                      fill="#5e5e5e"
                      fontSize="10"
                      textAnchor="middle"
                    >
                      {lbl}
                    </text>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Section 3: Bar Chart */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
                03 • Redemption Performance
              </span>
              <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                Voucher Usage Over Time
              </h2>
            </div>
            <div className="flex items-center gap-1 bg-[#faf8f5] p-1 rounded-xl border border-[#e7e5e4] self-start sm:self-auto">
              {(["daily", "weekly", "monthly"] as const).map((ug) => (
                <button
                  key={ug}
                  type="button"
                  onClick={() => setUsageGranularity(ug)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${
                    usageGranularity === ug
                      ? "bg-[#0c0a09] text-white shadow-xs font-semibold"
                      : "text-[#5e5e5e] hover:text-[#0c0a09]"
                  }`}
                >
                  {ug}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#5e5e5e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0c0a09]"></span>
              <span>Value Used (₹)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#cec5bf]"></span>
              <span>Redemptions</span>
            </span>
          </div>

          <div className="w-full h-56 flex items-end justify-between gap-2 pt-6 pb-2 px-2">
            {usageBars.map((bar, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full flex items-end justify-center gap-1 h-36">
                  <div
                    className="w-3 bg-[#0c0a09] rounded-t-sm transition-all duration-300"
                    style={{ height: `${bar.valuePct}%` }}
                    title={`Value Used: ${bar.valuePct}%`}
                  ></div>
                  <div
                    className="w-3 bg-[#cec5bf] rounded-t-sm transition-all duration-300"
                    style={{ height: `${bar.countPct}%` }}
                    title={`Redemptions: ${bar.countPct}%`}
                  ></div>
                </div>
                <span className="text-[11px] text-[#5e5e5e] font-medium">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4 & 9: VOUCHER STATUS BREAKDOWN & REDEMPTION CHANNEL */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 4: Donut Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              04 • Voucher Status Breakdown
            </span>
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              Distribution of {statusBreakdown.total} Issued Vouchers
            </h2>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-40 h-40 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" fill="none" r="38" stroke="#faf8f5" strokeWidth="14" />
                {/* Available */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#0c0a09"
                  strokeDasharray={`${statusBreakdown.availableLen.toFixed(1)} ${statusBreakdown.circumference}`}
                  strokeDashoffset="0"
                  strokeWidth="14"
                />
                {/* Partially Used */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#5e5e5e"
                  strokeDasharray={`${statusBreakdown.partialLen.toFixed(1)} ${statusBreakdown.circumference}`}
                  strokeDashoffset={(-statusBreakdown.availableLen).toFixed(1)}
                  strokeWidth="14"
                />
                {/* Fully Used */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#928c8a"
                  strokeDasharray={`${statusBreakdown.fullLen.toFixed(1)} ${statusBreakdown.circumference}`}
                  strokeDashoffset={(-(statusBreakdown.availableLen + statusBreakdown.partialLen)).toFixed(1)}
                  strokeWidth="14"
                />
                {/* Expired */}
                <circle
                  cx="50"
                  cy="50"
                  fill="none"
                  r="38"
                  stroke="#ba1a1a"
                  strokeDasharray={`${statusBreakdown.expiredLen.toFixed(1)} ${statusBreakdown.circumference}`}
                  strokeDashoffset={(-(statusBreakdown.availableLen + statusBreakdown.partialLen + statusBreakdown.fullLen)).toFixed(1)}
                  strokeWidth="14"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">{statusBreakdown.total}</span>
                <span className="text-[11px] text-[#5e5e5e]">Total</span>
              </div>
            </div>

            <div className="flex-1 w-full grid grid-cols-1 gap-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09]"></span>
                  <span className="text-[#0c0a09]">Available</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  {statusBreakdown.available} <span className="text-[#5e5e5e] font-normal">({statusBreakdown.pct(statusBreakdown.available)})</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5e5e5e]"></span>
                  <span className="text-[#0c0a09]">Partially Used</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  {statusBreakdown.partial} <span className="text-[#5e5e5e] font-normal">({statusBreakdown.pct(statusBreakdown.partial)})</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#928c8a]"></span>
                  <span className="text-[#0c0a09]">Fully Used</span>
                </span>
                <span className="font-semibold text-[#0c0a09]">
                  {statusBreakdown.full} <span className="text-[#5e5e5e] font-normal">({statusBreakdown.pct(statusBreakdown.full)})</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a]"></span>
                  <span className="text-[#ba1a1a]">Expired</span>
                </span>
                <span className="font-semibold text-[#ba1a1a]">
                  {statusBreakdown.expired} <span className="font-normal">({statusBreakdown.pct(statusBreakdown.expired)})</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#e7e5e4]"></span>
                  <span className="text-[#5e5e5e]">Blocked</span>
                </span>
                <span className="font-semibold text-[#5e5e5e]">
                  {statusBreakdown.blocked} <span className="font-normal">({statusBreakdown.pct(statusBreakdown.blocked)})</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 9: Redemption Channel */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
              09 • Redemption Channel
            </span>
            <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
              POS vs QR Ordering
            </h2>
          </div>
          <div className="flex flex-col gap-4 my-auto">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#0c0a09] font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">point_of_sale</span>
                  Cashier POS Redemptions
                </span>
                <span className="font-bold text-[#0c0a09]">{channelAndOrderStats.posPct}%</span>
              </div>
              <div className="w-full h-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-full overflow-hidden">
                <div className="h-full bg-[#0c0a09] rounded-full" style={{ width: `${channelAndOrderStats.posPct}%` }}></div>
              </div>
              <span className="text-[11px] text-[#5e5e5e]">
                {channelAndOrderStats.posCount} redemptions • {formatINRMinor(channelAndOrderStats.posAmount)}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#0c0a09] font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#5e5e5e]">qr_code_scanner</span>
                  QR Ordering Redemptions
                </span>
                <span className="font-bold text-[#0c0a09]">{channelAndOrderStats.qrPct}%</span>
              </div>
              <div className="w-full h-3 bg-[#faf8f5] border border-[#e7e5e4] rounded-full overflow-hidden">
                <div className="h-full bg-[#5e5e5e] rounded-full" style={{ width: `${channelAndOrderStats.qrPct}%` }}></div>
              </div>
              <span className="text-[11px] text-[#5e5e5e]">
                {channelAndOrderStats.qrCount} redemptions • {formatINRMinor(channelAndOrderStats.qrAmount)}
              </span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] text-xs text-[#5e5e5e]">
            Cashier POS remains the primary redemption channel across all branches.
          </div>
        </div>
      </section>

      {/* SECTION 5 & 6: CUSTOMER PURCHASE INSIGHTS & GIFTING PERFORMANCE */}
      <section className="flex flex-col gap-6">
        {/* Customer Purchase Insights */}
        <div className="flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            05 • Customer Purchase Insights
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Unique Buyers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{customerSummary.uniqueBuyers}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Repeat Buyers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{customerSummary.repeatBuyers}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Purchased as Gifts</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{giftingAnalytics?.totalGiftedVouchers ?? customerSummary.giftCount}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Gift Recipients</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{customerSummary.recipientCount}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs col-span-2 sm:col-span-1">
              <span className="text-[11px] text-[#5e5e5e]">Avg. Purchase Value</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{formatINRMinor(customerSummary.avgPurchase)}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Mobile Number</th>
                  <th className="py-3 px-4">Vouchers Purchased</th>
                  <th className="py-3 px-4">Total Paid</th>
                  <th className="py-3 px-4">Purchase Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {customerSummary.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-xs text-[#5e5e5e]">
                      No customer purchases recorded for this offer yet.
                    </td>
                  </tr>
                ) : (
                  customerSummary.rows.map((cp, idx) => (
                    <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#0c0a09]">{cp.name}</td>
                      <td className="py-3 px-4 font-mono text-[#5e5e5e]">{cp.mobile}</td>
                      <td className="py-3 px-4">{cp.count}</td>
                      <td className="py-3 px-4 font-mono font-medium text-[#0c0a09]">{formatINRMinor(cp.totalPaid)}</td>
                      <td className="py-3 px-4 text-[#5e5e5e]">{formatShortDate(cp.latestDate)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onShowToast?.(`Viewing details for ${cp.name}`, "info")}
                          className="text-[#0c0a09] font-medium hover:underline cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Gifting Performance */}
        <div className="flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            06 • Gifting Performance
          </span>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Total Gifted Vouchers</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{giftingAnalytics?.totalGiftedVouchers ?? 0}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Purchased for Self</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{giftingAnalytics?.purchasedForSelf ?? 0}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Total Recipients</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{customerSummary.recipientCount}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs">
              <span className="text-[11px] text-[#5e5e5e]">Gifted Vouchers Redeemed</span>
              <div className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09] mt-1">{giftingAnalytics?.giftedVouchersRedeemed ?? 0}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Buyer Name</th>
                  <th className="py-3 px-4">Recipient Name</th>
                  <th className="py-3 px-4">Recipient Mobile</th>
                  <th className="py-3 px-4">Voucher Code</th>
                  <th className="py-3 px-4">Purchase Date</th>
                  <th className="py-3 px-4">Voucher Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {giftingRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-xs text-[#5e5e5e]">
                      No gifted vouchers recorded for this offer yet.
                    </td>
                  </tr>
                ) : (
                  giftingRows.map((gift, idx) => {
                    const st = formatStatusLabel(gift.status);
                    return (
                      <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                        <td className="py-3 px-4 font-semibold text-[#0c0a09]">{gift.buyerName}</td>
                        <td className="py-3 px-4 text-[#0c0a09]">{gift.recipientName || "—"}</td>
                        <td className="py-3 px-4 font-mono text-[#5e5e5e]">{gift.buyerPhone}</td>
                        <td className="py-3 px-4 font-mono text-xs">{gift.voucherCode}</td>
                        <td className="py-3 px-4 text-[#5e5e5e]">{formatShortDate(gift.issuedAt)}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 7 & 8: BRANCH-WISE PERFORMANCE & ORDER TYPE PERFORMANCE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            07 • Branch-Wise Performance
          </span>
          <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                  <th className="py-3 px-4">Branch Name</th>
                  <th className="py-3 px-4">Vouchers Redeemed</th>
                  <th className="py-3 px-4">Total Amount Used</th>
                  <th className="py-3 px-4">Customers Served</th>
                  <th className="py-3 px-4">Average Usage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e5e4]/60">
                {branchItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 px-4 text-center text-xs text-[#5e5e5e]">
                      No branch redemptions recorded yet.
                    </td>
                  </tr>
                ) : (
                  branchItems.map((br, idx) => (
                    <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#0c0a09]">{br.branch}</td>
                      <td className="py-3 px-4">{br.redemptionCount}</td>
                      <td className="py-3 px-4 font-mono font-medium text-[#0c0a09]">{formatINRMinor(br.totalRedeemedAmount)}</td>
                      <td className="py-3 px-4 text-[#5e5e5e]">{br.uniqueCustomersCount}</td>
                      <td className="py-3 px-4 font-mono text-[#5e5e5e]">{formatINRMinor(br.averageRedemptionAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            08 • Order Type Performance
          </span>
          <div className="flex flex-col gap-3">
            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">restaurant</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Dine-in</div>
                  <div className="text-[11px] text-[#5e5e5e]">{channelAndOrderStats.dineInCount} redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">{formatINRMinor(channelAndOrderStats.dineInAmount)}</div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">takeout_dining</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Takeaway</div>
                  <div className="text-[11px] text-[#5e5e5e]">{channelAndOrderStats.takeawayCount} redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">{formatINRMinor(channelAndOrderStats.takeawayAmount)}</div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#e7e5e4] shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[20px]">delivery_dining</span>
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0c0a09]">Delivery</div>
                  <div className="text-[11px] text-[#5e5e5e]">{channelAndOrderStats.deliveryCount} redemptions</div>
                </div>
              </div>
              <div className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">{formatINRMinor(channelAndOrderStats.deliveryAmount)}</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 10: ISSUED VOUCHER LIST */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            10 • Issued Voucher List
          </span>
          <span className="text-[11px] text-[#5e5e5e]">
            Showing {issuedItems.length} of {issuedVouchersData?.total ?? issuedItems.length} vouchers
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                <th className="py-3 px-4">Voucher Code</th>
                <th className="py-3 px-4">Purchased By</th>
                <th className="py-3 px-4">Gifted To</th>
                <th className="py-3 px-4">Original Value</th>
                <th className="py-3 px-4">Amount Used</th>
                <th className="py-3 px-4">Remaining</th>
                <th className="py-3 px-4">Purchase Date</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60">
              {issuedItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 px-4 text-center text-xs text-[#5e5e5e]">
                    No vouchers issued for this offer yet.
                  </td>
                </tr>
              ) : (
                issuedItems.map((vch, idx) => {
                  const st = formatStatusLabel(vch.effectiveStatus || vch.status);
                  return (
                    <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0c0a09]">{vch.voucherCode}</td>
                      <td className="py-3 px-4 text-[#0c0a09]">{vch.buyerName}</td>
                      <td className="py-3 px-4 text-[#5e5e5e]">{vch.isGift ? vch.recipientName || "Recipient" : "Self"}</td>
                      <td className="py-3 px-4 font-mono">{formatINRMinor(vch.originalValue)}</td>
                      <td className="py-3 px-4 font-mono text-[#5e5e5e]">{formatINRMinor(vch.redeemedValue)}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#0c0a09]">{formatINRMinor(vch.remainingBalance)}</td>
                      <td className="py-3 px-4 text-[#5e5e5e]">{formatShortDate(vch.issuedAt)}</td>
                      <td className="py-3 px-4 text-[#5e5e5e]">{vch.expiresAt ? formatShortDate(vch.expiresAt) : "Never"}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 11: REDEMPTION HISTORY */}
      <section className="flex flex-col gap-3">
        <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
          11 • Redemption History
        </span>
        <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#faf8f5] text-[#5e5e5e] text-[10px] uppercase font-bold border-b border-[#e7e5e4]">
                <th className="py-3 px-4">Voucher Code</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Order Number</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Order Type</th>
                <th className="py-3 px-4">Amount Used</th>
                <th className="py-3 px-4">Remaining Balance</th>
                <th className="py-3 px-4">Date &amp; Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e5e4]/60">
              {redemptionItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 px-4 text-center text-xs text-[#5e5e5e]">
                    No redemptions recorded for this offer yet.
                  </td>
                </tr>
              ) : (
                redemptionItems.map((rh, idx) => (
                  <tr key={idx} className="hover:bg-[#faf8f5] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0c0a09]">{rh.voucherCode}</td>
                    <td className="py-3 px-4 text-[#0c0a09]">{rh.redeemedByName}</td>
                    <td className="py-3 px-4 font-mono text-[#5e5e5e]">{rh.orderId || rh.redemptionId}</td>
                    <td className="py-3 px-4 text-[#0c0a09]">{rh.branch}</td>
                    <td className="py-3 px-4 text-[#5e5e5e]">{(rh as any).orderType || rh.channel}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#0c0a09]">{formatINRMinor(rh.redeemedAmount)}</td>
                    <td className="py-3 px-4 font-mono text-[#5e5e5e]">{formatINRMinor(rh.remainingBalance)}</td>
                    <td className="py-3 px-4 text-[#5e5e5e]">{formatDateTime(rh.redeemedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 12 & 13: OFFER ACTIVITY HISTORY & PERFORMANCE INSIGHTS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Section 12: Timeline */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-4 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            12 • Offer Activity History
          </span>
          <div className="flex flex-col gap-4 relative pl-3 border-l-2 border-[#e7e5e4] ml-2">
            {activityItems.length === 0 ? (
              <div className="text-xs text-[#5e5e5e] py-2">No activity logs recorded yet.</div>
            ) : (
              activityItems.map((act, idx) => (
                <div key={idx} className="flex flex-col gap-0.5 relative">
                  <span className="absolute -left-[19px] top-1 w-3 h-3 rounded-full bg-white border-2 border-[#0c0a09]"></span>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-semibold text-[#0c0a09]">{formatActionLabel(act.action)}</span>
                    <span className="text-[11px] text-[#5e5e5e]">{formatDateTime(act.timestamp)}</span>
                  </div>
                  <span className="text-xs text-[#5e5e5e]">By {act.actorName || act.actorUserId}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Section 13: Performance Insights */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <span className="text-[10px] uppercase font-bold text-[#5e5e5e] tracking-wider">
            13 • Performance Insights
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {performanceInsights.map((ins, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-4 border shadow-xs flex flex-col gap-1 ${
                  ins.isWarning
                    ? "bg-[#ffdad6]/30 border-[#ffdad6]"
                    : "bg-white border-[#e7e5e4]"
                }`}
              >
                <span className="text-[11px] text-[#5e5e5e]">{ins.label}</span>
                <span
                  className={`font-garamond text-base sm:text-lg font-bold ${
                    ins.isWarning ? "text-[#ba1a1a]" : "text-[#0c0a09]"
                  }`}
                >
                  {ins.headline}
                </span>
                <span className="text-xs text-[#5e5e5e]">{ins.subtext}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
