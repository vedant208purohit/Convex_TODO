import { v } from "convex/values";
import { mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { resolveStoreOrganization } from "./organizationUsers";
import { resolveAssetOrStorageUrl } from "./assetResolver";
import {
  formatPhoneNumberWithCountryCode,
  getLocaleForCountry,
  getTimezoneForCountry,
} from "../lib/constants/countries";

export const getLoyaltyStatus = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);

    // 1. Check marketplace installation record
    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();

    const isInstalled = Boolean(
      installation &&
      installation.status !== "uninstalled" &&
      (installation.status === "installed" ||
        installation.status === "active" ||
        installation.status === "live"),
    );

    // 2. Check loyalty program config
    const program = await ctx.db
      .query("loyalty_programs")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    return {
      organizationId: org._id,
      orgName: org.name,
      isInstalled,
      installationStatus: installation?.status || "not_installed",
      actionType: installation?.actionType || "purchase",
      installedAt: installation?.installedAt,
      program: program || null,
      setupMode: program?.setupMode || "pending_setup",
    };
  },
});

export const activateLoyaltyApp = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    setupMode: v.optional(
      v.union(
        v.literal("pending_setup"),
        v.literal("configured"),
        v.literal("deferred"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();
    const mode = args.setupMode || "pending_setup";

    // 1. Find or create listing reference
    const listing = await ctx.db
      .query("marketplaceListings")
      .withIndex("by_slug", (q) => q.eq("slug", "prest-loyalty-rewards"))
      .first();

    // 2. Upsert installation record
    const existingInst = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();

    let installationId;
    if (existingInst) {
      await ctx.db.patch(existingInst._id, {
        status: mode === "deferred" ? "installed" : "active",
        statusText:
          mode === "deferred"
            ? "Installed — Setup Deferred"
            : "Active — Setup in Progress",
        actionType: "configure",
        isPaid: true,
        uninstalledAt: undefined,
        updatedAt: now,
      });
      installationId = existingInst._id;
    } else {
      installationId = await ctx.db.insert("marketplaceInstallations", {
        organizationId: org._id,
        listingId: listing?._id as any,
        appSlug: "prest-loyalty-rewards",
        status: mode === "deferred" ? "installed" : "active",
        statusText:
          mode === "deferred"
            ? "Installed — Setup Deferred"
            : "Active — Setup in Progress",
        actionType: "configure",
        isPaid: true,
        licenseType: "subscription",
        installedAt: now,
        purchasedAt: now,
        installedByUserId: (org as any).adminUserId || "system",
        createdAt: now,
        updatedAt: now,
      });
    }

    // 3. Upsert loyalty program record
    const existingProgram = await ctx.db
      .query("loyalty_programs")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    if (existingProgram) {
      await ctx.db.patch(existingProgram._id, {
        setupMode: mode,
        status: mode === "deferred" ? "draft" : "active",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("loyalty_programs", {
        organizationId: org._id,
        programName: `${org.name} Rewards`,
        currencyName: "Points",
        earnRateRupees: 100, // ₹100 spent
        earnPoints: 10, // 10 pts (1 pt per ₹10)
        redeemRatePoints: 100, // 100 pts
        redeemValueRupees: 10, // ₹10 discount
        firstOrderBonus: 50,
        birthdayBonus: 100,
        specialDayMultiplier: 2,
        maxDiscountPercent: 20,
        pointsExpiryDays: 90,
        setupMode: mode,
        status: mode === "deferred" ? "draft" : "active",
        createdAt: now,
        updatedAt: now,
      });
    }

    return {
      success: true,
      installationId,
      setupMode: mode,
    };
  },
});

export const getDraftRule = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const draftRule = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .filter((q) => q.eq(q.field("status"), "draft"))
      .order("desc")
      .first();

    return draftRule || null;
  },
});

export const saveDraftRule = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    ruleId: v.optional(v.id("loyalty_rules")),
    ruleName: v.string(),
    description: v.optional(v.string()),
    customerSegment: v.string(),
    actionType: v.string(),
    actionConfig: v.any(),
    orderScope: v.any(),
    conditions: v.optional(v.any()),
    limits: v.optional(v.any()),
    currentStep: v.number(),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    if (args.ruleId) {
      const existing = await ctx.db.get(args.ruleId);
      if (existing) {
        await ctx.db.patch(args.ruleId, {
          ruleName: args.ruleName,
          description: args.description,
          customerSegment: args.customerSegment,
          actionType: args.actionType,
          actionConfig: args.actionConfig,
          orderScope: args.orderScope,
          conditions: args.conditions,
          limits: args.limits,
          currentStep: args.currentStep,
          updatedAt: now,
        });
        return { success: true, ruleId: args.ruleId };
      }
    }

    const ruleId = await ctx.db.insert("loyalty_rules", {
      organizationId: org._id,
      ruleName: args.ruleName,
      description: args.description,
      customerSegment: args.customerSegment,
      actionType: args.actionType,
      actionConfig: args.actionConfig,
      orderScope: args.orderScope,
      conditions: args.conditions,
      limits: args.limits,
      currentStep: args.currentStep,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    });

    return { success: true, ruleId };
  },
});

export const activateLoyaltyRule = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    ruleId: v.optional(v.id("loyalty_rules")),
    ruleData: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    let targetRuleId = args.ruleId;
    if (!targetRuleId && !args.ruleData) {
      const existingDraft = await ctx.db
        .query("loyalty_rules")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .filter((q) => q.eq(q.field("status"), "draft"))
        .order("desc")
        .first();
      if (existingDraft) {
        targetRuleId = existingDraft._id;
      }
    }

    const markLoyaltyLiveOnActivation = async () => {
      const existingInst = await ctx.db
        .query("marketplaceInstallations")
        .withIndex("by_org_and_app", (q) =>
          q
            .eq("organizationId", org._id)
            .eq("appSlug", "prest-loyalty-rewards"),
        )
        .first();

      if (existingInst && existingInst.status !== "uninstalled") {
        await ctx.db.patch(existingInst._id, {
          status: "live",
          statusText: "Installed & Active",
          actionType: "open",
          configuration: {
            ...(existingInst.configuration || {}),
            setupMode: "configured",
          },
          updatedAt: now,
        });
      }

      const existingProgram = await ctx.db
        .query("loyalty_programs")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .first();
      if (existingProgram) {
        await ctx.db.patch(existingProgram._id, {
          setupMode: "configured",
          status: "active",
          updatedAt: now,
        });
      }
    };

    if (targetRuleId) {
      const existingRuleDoc: any = await ctx.db.get(targetRuleId);
      const effectiveLimits = args.ruleData?.limits ?? existingRuleDoc?.limits;
      const targetStatus = isScheduledFutureRule(
        effectiveLimits,
        now,
        (org as any)?.organizationTimeZone,
      )
        ? "scheduled"
        : "active";

      const patchData: any = {
        status: targetStatus,
        currentStep: 6,
        updatedAt: now,
      };
      if (args.ruleData) {
        if (args.ruleData.ruleName) patchData.ruleName = args.ruleData.ruleName;
        if (args.ruleData.description)
          patchData.description = args.ruleData.description;
        if (args.ruleData.customerSegment)
          patchData.customerSegment = args.ruleData.customerSegment;
        if (args.ruleData.actionType)
          patchData.actionType = args.ruleData.actionType;
        if (args.ruleData.actionConfig)
          patchData.actionConfig = args.ruleData.actionConfig;
        if (args.ruleData.orderScope)
          patchData.orderScope = args.ruleData.orderScope;
        if (args.ruleData.conditions)
          patchData.conditions = args.ruleData.conditions;
        if (args.ruleData.limits) patchData.limits = args.ruleData.limits;
      }
      await ctx.db.patch(targetRuleId, patchData);
      await markLoyaltyLiveOnActivation();
      return { success: true, ruleId: targetRuleId, status: targetStatus };
    }

    if (args.ruleData) {
      const targetStatus = isScheduledFutureRule(
        args.ruleData.limits,
        now,
        (org as any)?.organizationTimeZone,
      )
        ? "scheduled"
        : "active";

      const ruleId = await ctx.db.insert("loyalty_rules", {
        organizationId: org._id,
        ruleName: args.ruleData.ruleName || "High Value Order Bonus",
        description: args.ruleData.description,
        customerSegment: args.ruleData.customerSegment || "all",
        actionType: args.ruleData.actionType || "special-days",
        actionConfig: args.ruleData.actionConfig || {},
        orderScope: args.ruleData.orderScope || {},
        conditions: args.ruleData.conditions || {},
        limits: args.ruleData.limits || {},
        currentStep: 6,
        status: targetStatus,
        createdAt: now,
        updatedAt: now,
      });
      await markLoyaltyLiveOnActivation();
      return { success: true, ruleId, status: targetStatus };
    }

    return { success: false, error: "No rule found to activate" };
  },
});

function normalizePhoneKey(rawPhone: string): string {
  const digits = rawPhone.trim().replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatShortDateTime(
  ts: number,
  timeZone = "Asia/Kolkata",
  locale = "en-IN",
): string {
  try {
    const d = new Date(ts);
    const datePart = d.toLocaleDateString(locale, {
      timeZone,
      day: "2-digit",
      month: "short",
    });
    const timePart = d.toLocaleTimeString(locale, {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return `${datePart}, ${timePart}`;
  } catch {
    return "Just now";
  }
}

function formatChartDate(
  ts: number,
  timeZone = "Asia/Kolkata",
  locale = "en-IN",
): string {
  try {
    return new Date(ts).toLocaleDateString(locale, {
      timeZone,
      day: "2-digit",
      month: "short",
    });
  } catch {
    return "Today";
  }
}

export const listLoyaltyRules = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const rules = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .order("desc")
      .collect();

    const ledgerEntries = await ctx.db
      .query("loyalty_ledger")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .order("desc")
      .collect();

    const members = await ctx.db
      .query("loyalty_members")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const memberByPhone = new Map<string, (typeof members)[number]>();
    for (const m of members) {
      memberByPhone.set(normalizePhoneKey(m.phone), m);
    }

    const earnEntries = ledgerEntries.filter(
      (e) => e.type === "earn" || e.type === "bonus",
    );
    const burnEntries = ledgerEntries.filter((e) => e.type === "burn");

    const now = Date.now();
    const orgCountry =
      (org as any)?.country || (org as any)?.billingAddress?.country || "";
    const orgTz = resolveIanaTimeZone(
      orgCountry ? getTimezoneForCountry(orgCountry) : undefined,
      (org as any)?.organizationTimeZone,
    );
    const orgLocale = getLocaleForCountry(orgCountry);
    const orderCache = new Map<string, any>();

    const enrichedRules = await Promise.all(
      rules.map(async (rule) => {
        const effectiveStatus = resolveEffectiveRuleStatus(rule, now, orgTz);
        const ruleEarns = earnEntries.filter(
          (e) =>
            e.ruleId === rule._id ||
            (!e.ruleId && e.ruleName === rule.ruleName),
        );
        const earnedOrderIds = new Set(
          ruleEarns.map((e) => e.orderId).filter(Boolean),
        );
        const ruleBurns = burnEntries.filter(
          (e) =>
            e.ruleId === rule._id ||
            (e.orderId !== undefined && earnedOrderIds.has(e.orderId)),
        );

        const pointsGivenRaw = ruleEarns.reduce(
          (sum, e) => sum + (e.points || 0),
          0,
        );
        const ruleReversedAdj = ledgerEntries.filter(
          (e) =>
            e.type === "adjustment" &&
            e.orderId !== undefined &&
            (e.ruleId === rule._id ||
              (!e.ruleId && e.ruleName === rule.ruleName)),
        );
        const reversedPoints = Math.max(
          0,
          ruleReversedAdj.reduce((sum, e) => sum - (e.points || 0), 0),
        );
        const pointsGiven = Math.max(0, pointsGivenRaw - reversedPoints);
        const pointsUsed = ruleBurns.reduce(
          (sum, e) => sum + (e.points || 0),
          0,
        );
        const ordersRewarded = ruleEarns.length;
        const uniquePhones = new Set(
          ruleEarns.map((e) => normalizePhoneKey(e.phone)),
        );
        const customersRewarded = uniquePhones.size;

        // Group daily orders for Performance Over Time chart
        const dayCountMap = new Map<
          string,
          { date: string; count: number; ts: number }
        >();
        for (const e of ruleEarns) {
          const dateLabel = formatChartDate(e.createdAt, orgTz, orgLocale);
          const existing = dayCountMap.get(dateLabel);
          if (existing) {
            existing.count += 1;
          } else {
            dayCountMap.set(dateLabel, {
              date: dateLabel,
              count: 1,
              ts: e.createdAt,
            });
          }
        }
        const sortedDays = Array.from(dayCountMap.values()).sort(
          (a, b) => a.ts - b.ts,
        );
        const maxDayCount = sortedDays.reduce(
          (m, d) => Math.max(m, d.count),
          0,
        );
        const dailyOrders = sortedDays.slice(-7).map((d) => ({
          date: d.date,
          count: d.count,
          peak: maxDayCount > 0 && d.count === maxDayCount,
        }));
        const avgDailyOrders =
          sortedDays.length > 0
            ? Math.round(ordersRewarded / sortedDays.length)
            : 0;

        const recentEarns = ruleEarns.slice(0, 500);
        const activities = await Promise.all(
          recentEarns.map(async (entry) => {
            let orderDoc: any = null;
            if (entry.orderId) {
              const key = String(entry.orderId);
              if (orderCache.has(key)) {
                orderDoc = orderCache.get(key);
              } else {
                orderDoc = await ctx.db.get(entry.orderId);
                orderCache.set(key, orderDoc);
              }
            }
            const phoneKey = normalizePhoneKey(entry.phone);
            const member = memberByPhone.get(phoneKey);
            const customerName =
              member?.customerName || orderDoc?.customerName || "Valued Diner";
            const billAmountPaise =
              entry.currencyValue ?? orderDoc?.totalAmount ?? 0;

            const rawPhone = orderDoc?.customerPhone || entry.phone;
            const formattedPhone = rawPhone
              ? formatPhoneNumberWithCountryCode(rawPhone, orgCountry)
              : "";

            return {
              id: entry._id,
              customerName,
              initials: getInitials(customerName),
              phone: formattedPhone || rawPhone,
              orderNumber: orderDoc?.orderNumber
                ? `#${orderDoc.orderNumber}`
                : "#POS",
              billAmount: Math.round((billAmountPaise / 100) * 100) / 100,
              rewardPoints: entry.points,
              dateTime: formatShortDateTime(entry.createdAt, orgTz, orgLocale),
              createdAt: entry.createdAt,
              branch: org.name,
            };
          }),
        );

        return {
          ...rule,
          status: effectiveStatus,
          stats: {
            customersRewarded,
            ordersRewarded,
            pointsGiven,
            pointsUsed,
            avgDailyOrders,
            dailyOrders,
          },
          activities,
        };
      }),
    );

    return enrichedRules;
  },
});

export const ensureSingleActiveLoyaltyRule = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const activeRules = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    if (activeRules.length <= 1) {
      return { adjusted: 0, activeRuleId: activeRules[0]?._id ?? null };
    }

    const sorted = [...activeRules].sort(
      (a, b) =>
        (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0),
    );
    const winner = sorted[0];
    const now = Date.now();
    for (const extra of sorted.slice(1)) {
      await ctx.db.patch(extra._id, { status: "paused", updatedAt: now });
    }
    return { adjusted: sorted.length - 1, activeRuleId: winner._id };
  },
});

export const toggleLoyaltyRuleStatus = mutation({
  args: {
    ruleId: v.id("loyalty_rules"),
  },
  handler: async (ctx, args) => {
    const rule = await ctx.db.get(args.ruleId);
    if (!rule) throw new Error("Rule not found");
    const now = Date.now();
    const nextStatus = rule.status === "active" ? "paused" : "active";
    await ctx.db.patch(args.ruleId, {
      status: nextStatus,
      updatedAt: now,
    });
    return { success: true, status: nextStatus };
  },
});

export const duplicateLoyaltyRule = mutation({
  args: {
    ruleId: v.id("loyalty_rules"),
  },
  handler: async (ctx, args) => {
    const rule = await ctx.db.get(args.ruleId);
    if (!rule) throw new Error("Rule not found");
    const now = Date.now();
    const newId = await ctx.db.insert("loyalty_rules", {
      organizationId: rule.organizationId,
      ruleName: `${rule.ruleName} (Copy)`,
      description: rule.description,
      customerSegment: rule.customerSegment,
      actionType: rule.actionType,
      actionConfig: rule.actionConfig,
      orderScope: rule.orderScope,
      conditions: rule.conditions,
      limits: rule.limits,
      currentStep: rule.currentStep,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    });
    return { success: true, ruleId: newId };
  },
});

export const archiveLoyaltyRule = mutation({
  args: {
    ruleId: v.id("loyalty_rules"),
  },
  handler: async (ctx, args) => {
    const rule = await ctx.db.get(args.ruleId);
    if (!rule) throw new Error("Rule not found");
    await ctx.db.patch(args.ruleId, {
      status: "archived",
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

function resolveDashboardDateWindow(params: {
  period: string;
  nowMs: number;
  orgTz: string;
  customDays?: number;
  customStartDate?: string;
  customEndDate?: string;
}) {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const { period, nowMs, orgTz } = params;
  const zonedNow = getZonedDateParts(nowMs, orgTz);

  let windowStartMs = nowMs - 30 * DAY_MS;
  let windowEndMs = nowMs;
  let windowDurationMs = 30 * DAY_MS;
  let windowDays = 30;

  const parseYmd = (raw?: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((raw || "").trim());
    if (!m) return null;
    return {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
    };
  };

  if (period === "today") {
    windowStartMs = resolveZonedMidnightMs(
      zonedNow.year,
      zonedNow.month,
      zonedNow.day,
      orgTz,
    );
    windowEndMs = nowMs;
    windowDurationMs = DAY_MS;
    windowDays = 1;
  } else if (period === "7d") {
    windowDurationMs = 7 * DAY_MS;
    windowStartMs = nowMs - windowDurationMs;
    windowEndMs = nowMs;
    windowDays = 7;
  } else if (period === "month") {
    windowStartMs = resolveZonedMidnightMs(
      zonedNow.year,
      zonedNow.month,
      1,
      orgTz,
    );
    windowEndMs = nowMs;
    windowDurationMs = Math.max(DAY_MS, nowMs - windowStartMs);
    windowDays = Math.max(1, Math.ceil((nowMs - windowStartMs) / DAY_MS));
  } else if (period === "custom") {
    const startParts = parseYmd(params.customStartDate);
    const endParts = parseYmd(params.customEndDate);
    if (startParts && endParts) {
      const sMs = resolveZonedMidnightMs(
        startParts.year,
        startParts.month,
        startParts.day,
        orgTz,
      );
      const eMs =
        resolveZonedMidnightMs(
          endParts.year,
          endParts.month,
          endParts.day,
          orgTz,
        ) +
        DAY_MS -
        1;
      if (sMs <= eMs) {
        windowStartMs = sMs;
        windowEndMs = eMs;
      } else {
        windowStartMs = resolveZonedMidnightMs(
          endParts.year,
          endParts.month,
          endParts.day,
          orgTz,
        );
        windowEndMs =
          resolveZonedMidnightMs(
            startParts.year,
            startParts.month,
            startParts.day,
            orgTz,
          ) +
          DAY_MS -
          1;
      }
      windowDurationMs = Math.max(DAY_MS, windowEndMs - windowStartMs + 1);
      windowDays = Math.max(1, Math.round(windowDurationMs / DAY_MS));
    } else if (params.customDays) {
      windowDays = Math.max(1, params.customDays);
      windowDurationMs = windowDays * DAY_MS;
      windowStartMs = nowMs - windowDurationMs;
      windowEndMs = nowMs;
    }
  }

  const prevWindowStartMs = windowStartMs - windowDurationMs;
  return {
    windowStartMs,
    windowEndMs,
    windowDurationMs,
    windowDays,
    prevWindowStartMs,
  };
}

export const getLoyaltyDashboardMetrics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    period: v.optional(v.string()),
    customDays: v.optional(v.number()),
    customStartDate: v.optional(v.string()),
    customEndDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const period = args.period || "30d";
    const now = Date.now();

    // Active rules count
    const rules = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const orgCountry =
      (org as any)?.country || (org as any)?.billingAddress?.country || "";
    const orgTz = resolveIanaTimeZone(
      orgCountry ? getTimezoneForCountry(orgCountry) : undefined,
      (org as any)?.organizationTimeZone,
    );
    const activeRulesCount = rules.filter(
      (r) => resolveEffectiveRuleStatus(r, now, orgTz) === "active",
    ).length;
    const activeOffersCount = activeRulesCount;

    // Resolve time window boundaries from real timestamps in store timezone
    const { windowStartMs, windowEndMs, prevWindowStartMs } =
      resolveDashboardDateWindow({
        period,
        nowMs: now,
        orgTz,
        customDays: args.customDays,
        customStartDate: args.customStartDate,
        customEndDate: args.customEndDate,
      });

    // Aggregate real totals from loyalty_ledger
    const ledgerEntries = await ctx.db
      .query("loyalty_ledger")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const allTimeEarnCounts = new Map<string, number>();
    for (const e of ledgerEntries) {
      if (e.type === "earn" || e.type === "bonus") {
        const key = normalizePhoneKey(e.phone);
        allTimeEarnCounts.set(key, (allTimeEarnCounts.get(key) || 0) + 1);
      }
    }

    const periodEntries = ledgerEntries.filter(
      (e) => e.createdAt >= windowStartMs && e.createdAt <= windowEndMs,
    );
    const prevPeriodEntries = ledgerEntries.filter(
      (e) => e.createdAt >= prevWindowStartMs && e.createdAt < windowStartMs,
    );

    const periodEarns = periodEntries.filter(
      (e) => e.type === "earn" || e.type === "bonus",
    );
    const periodReversed = Math.max(
      0,
      periodEntries
        .filter(
          (e) =>
            e.type === "adjustment" &&
            e.orderId !== undefined &&
            ((e.points || 0) < 0 || Boolean(e.ruleId || e.ruleName)),
        )
        .reduce((sum, e) => sum - (e.points || 0), 0),
    );
    const periodBurns = periodEntries.filter((e) => e.type === "burn");

    const totalPointsGiven = Math.max(
      0,
      periodEarns.reduce((sum, e) => sum + (e.points || 0), 0) - periodReversed,
    );
    const pointsUsed = periodBurns.reduce((sum, e) => sum + (e.points || 0), 0);

    const prevPointsGiven = prevPeriodEntries
      .filter((e) => e.type === "earn" || e.type === "bonus")
      .reduce((sum, e) => sum + (e.points || 0), 0);

    let pointsGrowthPercent = "0%";
    if (prevPointsGiven > 0) {
      const pct = Math.round(
        ((totalPointsGiven - prevPointsGiven) / prevPointsGiven) * 100,
      );
      pointsGrowthPercent = pct >= 0 ? `+${pct}%` : `${pct}%`;
    } else if (totalPointsGiven > 0) {
      pointsGrowthPercent = "+100%";
    }

    const uniqueCustomerPhones = new Set(
      periodEarns.map((e) => normalizePhoneKey(e.phone)),
    );
    const customersRewarded = uniqueCustomerPhones.size;
    let returningCount = 0;
    for (const phoneKey of uniqueCustomerPhones) {
      if ((allTimeEarnCounts.get(phoneKey) || 0) > 1) {
        returningCount += 1;
      }
    }
    const returningPercent =
      customersRewarded > 0
        ? `${Math.round((returningCount / customersRewarded) * 100)}% returning`
        : "0% returning";

    // Program / redemption conversion rate
    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();
    const redemptionRatio =
      installation?.configuration?.loyaltyRedemptionSettings?.ratio;

    const program = await ctx.db
      .query("loyalty_programs")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const redeemRatePoints =
      redemptionRatio?.pointsAmount || program?.redeemRatePoints || 100;
    const redeemValueRupees =
      redemptionRatio?.currencyValue || program?.redeemValueRupees || 10;
    const pointRatio =
      redeemRatePoints > 0 ? redeemValueRupees / redeemRatePoints : 0.1;
    const pointsUsedValue = Math.round(pointsUsed * pointRatio);

    return {
      activeOffersCount,
      totalPointsGiven,
      pointsGrowthPercent,
      customersRewarded,
      returningPercent,
      pointsUsed,
      pointsUsedValue,
      period,
    };
  },
});

export function resolveIanaTimeZone(rawTz?: string, orgTz?: string): string {
  const candidates = [orgTz, rawTz];
  for (const raw of candidates) {
    const trimmed = (raw || "").trim().split(" ")[0];
    if (!trimmed) continue;
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: trimmed });
      return trimmed;
    } catch {
      // Invalid IANA timezone identifier; try next candidate or fallback
    }
  }
  return "Asia/Kolkata";
}

function isScheduledFutureRule(
  limits: any,
  nowMs: number,
  orgTz?: string,
): boolean {
  if (!limits || limits.scheduleType !== "range" || !limits.startDate) {
    return false;
  }
  const tz = resolveIanaTimeZone(limits.timezone, orgTz);
  const clock = getLocalClockParts(nowMs, tz);
  if (clock.isoDate < limits.startDate) return true;
  if (clock.isoDate === limits.startDate && limits.startTime) {
    const startMin = parseClockMinutes(limits.startTime);
    if (startMin !== null && clock.minutesOfDay < startMin) return true;
  }
  return false;
}

export function resolveEffectiveRuleStatus(
  rule: any,
  nowMs: number,
  orgTz?: string,
): string {
  if (!rule) return "draft";
  if (rule.status === "scheduled") {
    if (
      rule.limits?.autoActivateOnStart !== false &&
      !isScheduledFutureRule(rule.limits, nowMs, orgTz)
    ) {
      return "active";
    }
    return "scheduled";
  }
  return rule.status;
}

function parseClockMinutes(clock?: string): number | null {
  if (!clock) return null;
  const trimmed = clock.trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let hour = Number(match12[1]);
    const min = Number(match12[2]);
    const period = match12[3].toUpperCase();
    if (period === "PM" && hour < 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;
    return hour * 60 + min;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }
  return null;
}

function getLocalClockParts(nowMs: number, timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const hour = Number(map.hour || 0) % 24;
    const minute = Number(map.minute || 0);
    return {
      weekday: (map.weekday || "mon").toLowerCase().slice(0, 3),
      isoDate: `${map.year}-${map.month}-${map.day}`,
      minutesOfDay: hour * 60 + minute,
    };
  } catch {
    const d = new Date(nowMs);
    const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    return {
      weekday: days[d.getDay()],
      isoDate: d.toISOString().slice(0, 10),
      minutesOfDay: d.getHours() * 60 + d.getMinutes(),
    };
  }
}

export interface LoyaltyCheckoutEvalContext {
  subtotalRupees: number;
  billTotalRupees?: number;
  discountRupees?: number;
  taxRupees?: number;
  serviceChargeRupees?: number;
  packagingFeeRupees?: number;
  hasExistingMember: boolean;
  hasPriorEarnedOrders?: boolean;
  customerPhone?: string;
  orderType?: string;
  channel?: "cashier" | "qr" | "online";
  hasDiscountApplied?: boolean;
  cartItems?: Array<{
    itemId: string;
    categoryName?: string;
    lineTotalPaise: number;
  }>;
  ruleEarnOrderCount?: number;
  ruleEarnPointsSum?: number;
  customerRuleEarnCount?: number;
  customerRuleEarnTodayCount?: number;
  nowMs?: number;
  orgTimeZone?: string;
}

export function evaluateLoyaltyRulePoints(
  rule: any,
  params: LoyaltyCheckoutEvalContext,
): number {
  const cfg = rule?.actionConfig || {};
  const scope = rule?.orderScope || {};
  const cond = rule?.conditions || {};
  const limits = rule?.limits || {};
  const { subtotalRupees, hasExistingMember } = params;
  if (subtotalRupees <= 0) return 0;

  // Step 1: Customer Segment
  const segment = rule?.customerSegment || "all";
  const hasPrior = Boolean(params.hasPriorEarnedOrders ?? hasExistingMember);
  if (segment === "first_time" && hasPrior) return 0;
  if (segment === "returning" && !hasPrior) return 0;
  if (segment === "loyalty_members" && !hasExistingMember) return 0;
  if (segment === "selected_custom") {
    const selectedList = Array.isArray(cond.selectedCustomerPhones)
      ? cond.selectedCustomerPhones
      : Array.isArray(scope.selectedCustomerPhones)
        ? scope.selectedCustomerPhones
        : [];
    const allowedSet = new Set(
      selectedList
        .map((p: string) => normalizePhoneKey(String(p || "")))
        .filter(Boolean),
    );
    const custPhone = params.customerPhone
      ? normalizePhoneKey(params.customerPhone)
      : "";
    if (!custPhone || allowedSet.size === 0 || !allowedSet.has(custPhone)) {
      return 0;
    }
  }

  // Step 3: Order Types
  if (params.orderType && scope.orderTypes) {
    const ot = params.orderType;
    if (ot === "DineIn" && scope.orderTypes.dine_in === false) return 0;
    if (
      (ot === "TakeAway" || ot === "ScheduledPickup") &&
      scope.orderTypes.takeaway === false
    ) {
      return 0;
    }
    if (
      (ot === "Delivery" || ot === "ScheduledDelivery") &&
      scope.orderTypes.delivery === false
    ) {
      return 0;
    }
  }

  // Step 3: Ordering Channels (qr / cashier / online)
  if (params.channel && scope.channels) {
    if (scope.channels[params.channel] === false) return 0;
  }

  // Step 4: Discounted orders guardrail
  if (cond.allowDiscountedOrders === false && params.hasDiscountApplied) {
    return 0;
  }

  // Step 5: Schedule Date & Time Bounds + Global & Per-Customer Limits
  const nowMs = params.nowMs ?? Date.now();
  const tz = resolveIanaTimeZone(
    limits.timezone || cfg.timezone,
    params.orgTimeZone,
  );
  const clock = getLocalClockParts(nowMs, tz);
  const schedType = limits.scheduleType || "range";

  if (schedType !== "ongoing") {
    if (schedType !== "immediate" && limits.startDate) {
      if (clock.isoDate < limits.startDate) return 0;
      if (clock.isoDate === limits.startDate && limits.startTime) {
        const sMin = parseClockMinutes(limits.startTime);
        if (sMin !== null && clock.minutesOfDay < sMin) return 0;
      }
    }
    if (limits.endDate) {
      if (clock.isoDate > limits.endDate) return 0;
      if (clock.isoDate === limits.endDate && limits.endTime) {
        const eMin = parseClockMinutes(limits.endTime);
        if (eMin !== null && clock.minutesOfDay > eMin) return 0;
      }
    }
  }

  if (
    limits.unlimitedOrders === false &&
    limits.maxTotalOrders !== undefined &&
    limits.maxTotalOrders !== ""
  ) {
    const capOrders = Number(limits.maxTotalOrders);
    if (
      Number.isFinite(capOrders) &&
      (params.ruleEarnOrderCount ?? 0) >= capOrders
    ) {
      return 0;
    }
  }
  if (
    limits.unlimitedPoints === false &&
    limits.maxTotalPoints !== undefined &&
    limits.maxTotalPoints !== ""
  ) {
    const capPts = Number(limits.maxTotalPoints);
    if (Number.isFinite(capPts) && (params.ruleEarnPointsSum ?? 0) >= capPts) {
      return 0;
    }
  }

  if (limits.customerLimitType === "once") {
    if ((params.customerRuleEarnCount ?? 0) >= 1) return 0;
  } else {
    if (
      limits.ordersPerDayLimit !== undefined &&
      limits.ordersPerDayLimit !== "unlimited"
    ) {
      const perDay = Number(limits.ordersPerDayLimit);
      if (
        Number.isFinite(perDay) &&
        perDay > 0 &&
        (params.customerRuleEarnTodayCount ?? 0) >= perDay
      ) {
        return 0;
      }
    }
    if (
      limits.totalOrdersPerCustomer !== undefined &&
      limits.totalOrdersPerCustomer !== "unlimited"
    ) {
      const totalPerCust = Number(limits.totalOrdersPerCustomer);
      if (
        Number.isFinite(totalPerCust) &&
        totalPerCust > 0 &&
        (params.customerRuleEarnCount ?? 0) >= totalPerCust
      ) {
        return 0;
      }
    }
  }

  // Step 3: Menu Scope & Bill Calculation Basis (with Step 3 Section 05 Fee Exclusions)
  const discountOffsetRupees =
    params.hasDiscountApplied &&
    params.discountRupees &&
    params.discountRupees > 0
      ? params.discountRupees
      : 0;
  const exclusions = scope.exclusions || {};
  const taxRupees = Math.max(0, params.taxRupees ?? 0);
  const serviceChargeRupees = Math.max(0, params.serviceChargeRupees ?? 0);
  const packagingFeeRupees = Math.max(0, params.packagingFeeRupees ?? 0);

  let effectiveSubtotal: number;
  if (scope.billCalcMode === "final_bill") {
    let baseBill =
      params.billTotalRupees !== undefined
        ? params.billTotalRupees
        : Math.max(0, subtotalRupees - discountOffsetRupees) +
          taxRupees +
          serviceChargeRupees +
          packagingFeeRupees;
    if (exclusions.excludeTaxes === true) baseBill -= taxRupees;
    if (exclusions.excludeServiceCharges === true)
      baseBill -= serviceChargeRupees;
    if (exclusions.excludePackagingFees === true)
      baseBill -= packagingFeeRupees;
    effectiveSubtotal = Math.max(0, baseBill);
  } else {
    let baseFood = Math.max(0, subtotalRupees - discountOffsetRupees);
    if (exclusions.excludeTaxes === false) baseFood += taxRupees;
    if (exclusions.excludeServiceCharges === false)
      baseFood += serviceChargeRupees;
    if (exclusions.excludePackagingFees === false)
      baseFood += packagingFeeRupees;
    effectiveSubtotal = Math.max(0, baseFood);
  }

  if (
    Array.isArray(params.cartItems) &&
    params.cartItems.length > 0 &&
    scope.menuScopeMode &&
    scope.menuScopeMode !== "all"
  ) {
    const mode = scope.menuScopeMode;
    let eligiblePaise = 0;

    if (mode === "categories") {
      const allowedCats = new Set(
        (scope.selectedCategories || []).map((c: string) =>
          c.trim().toLowerCase(),
        ),
      );
      for (const it of params.cartItems) {
        const cat = (it.categoryName || "").trim().toLowerCase();
        if (cat && allowedCats.has(cat)) {
          eligiblePaise += Math.max(0, it.lineTotalPaise || 0);
        }
      }
    } else if (mode === "items") {
      const allowedItems = new Set((scope.selectedItemIds || []).map(String));
      for (const it of params.cartItems) {
        if (allowedItems.has(String(it.itemId))) {
          eligiblePaise += Math.max(0, it.lineTotalPaise || 0);
        }
      }
    } else if (mode === "exclude_items") {
      const excludedItems = new Set((scope.selectedItemIds || []).map(String));
      for (const it of params.cartItems) {
        if (!excludedItems.has(String(it.itemId))) {
          eligiblePaise += Math.max(0, it.lineTotalPaise || 0);
        }
      }
    }

    const eligibleSubtotal = eligiblePaise / 100;
    if (eligibleSubtotal <= 0) return 0;
    const shareRatio =
      subtotalRupees > 0 ? Math.min(1, eligibleSubtotal / subtotalRupees) : 0;
    let adjustedEligible = Math.max(
      0,
      eligibleSubtotal - discountOffsetRupees * shareRatio,
    );
    if (scope.billCalcMode === "final_bill") {
      const includedFees =
        (exclusions.excludeTaxes === true ? 0 : taxRupees) +
        (exclusions.excludeServiceCharges === true ? 0 : serviceChargeRupees) +
        (exclusions.excludePackagingFees === true ? 0 : packagingFeeRupees);
      adjustedEligible += includedFees * shareRatio;
    } else {
      const includedFees =
        (exclusions.excludeTaxes === false ? taxRupees : 0) +
        (exclusions.excludeServiceCharges === false ? serviceChargeRupees : 0) +
        (exclusions.excludePackagingFees === false ? packagingFeeRupees : 0);
      adjustedEligible += includedFees * shareRatio;
    }
    effectiveSubtotal = Math.max(0, adjustedEligible);
    if (effectiveSubtotal <= 0) return 0;
  }

  // Step 2: Action Type & Points Calculation
  if (rule.actionType === "first-order") {
    const minSpend = Number(
      cfg.firstOrderBonus?.minSpend ?? cfg.firstOrderMinSpend ?? 500,
    );
    const pts = Number(
      cfg.firstOrderBonus?.points ??
        cfg.firstOrderBonusPoints ??
        cfg.bonusPoints ??
        100,
    );
    if (!hasPrior && effectiveSubtotal >= minSpend) {
      return Math.max(0, Math.floor(pts));
    }
    return 0;
  }

  if (rule.actionType === "special-days") {
    const freq = cfg.scheduleFreq || "weekly";

    if (freq === "weekly") {
      if (!Array.isArray(cfg.selectedDays) || cfg.selectedDays.length === 0) {
        return 0;
      }
      const normalized = cfg.selectedDays.map((d: string) =>
        String(d).toLowerCase().slice(0, 3),
      );
      if (!normalized.includes(clock.weekday)) return 0;
    } else if (freq === "dates") {
      if (!Array.isArray(cfg.specificDates) || cfg.specificDates.length === 0) {
        return 0;
      }
      if (!cfg.specificDates.includes(clock.isoDate)) return 0;
    } else if (freq === "range") {
      if (cfg.dateRangeStart && clock.isoDate < cfg.dateRangeStart) return 0;
      if (cfg.dateRangeEnd && clock.isoDate > cfg.dateRangeEnd) return 0;
    }

    if (cfg.timeScope === "custom") {
      const startMin = parseClockMinutes(cfg.startTime);
      const endMin = parseClockMinutes(cfg.endTime);
      if (startMin !== null && endMin !== null) {
        const inWindow =
          startMin <= endMin
            ? clock.minutesOfDay >= startMin && clock.minutesOfDay <= endMin
            : clock.minutesOfDay >= startMin || clock.minutesOfDay <= endMin;
        if (!inWindow) return 0;
      }
    }

    if (cond.minOrderSpend && effectiveSubtotal < Number(cond.minOrderSpend)) {
      return 0;
    }

    const tiers =
      Array.isArray(cfg.specialDaysTiers) && cfg.specialDaysTiers.length > 0
        ? cfg.specialDaysTiers
        : Array.isArray(cfg.amountTiers)
          ? cfg.amountTiers
          : [];
    const matchingTiers = tiers
      .filter((t: any) => effectiveSubtotal >= Number(t.minAmount || 0))
      .sort(
        (a: any, b: any) => Number(b.minAmount || 0) - Number(a.minAmount || 0),
      );
    if (matchingTiers.length === 0) return 0;

    const basePts = Number(matchingTiers[0].points || 0);
    const bonusModel = cfg.bonusModel || "total";
    if (bonusModel === "double") {
      return Math.max(0, Math.floor(basePts * 2));
    }
    if (bonusModel === "fixed") {
      const fixedBonus = Number(cfg.bonusFixedPoints ?? 0);
      return Math.max(0, Math.floor(basePts + fixedBonus));
    }
    return Math.max(0, Math.floor(basePts));
  }

  if (cfg.spendingMode === "single") {
    const spend = Number(cfg.singleRate?.spend ?? cfg.singleRateSpend ?? 100);
    const pts = Number(cfg.singleRate?.points ?? cfg.singleRatePoints ?? 10);
    if (spend > 0 && effectiveSubtotal >= spend) {
      return Math.max(0, Math.floor(effectiveSubtotal / spend) * pts);
    }
    return 0;
  }

  if (Array.isArray(cfg.amountTiers) && cfg.amountTiers.length > 0) {
    if (cond.minOrderSpend && effectiveSubtotal < Number(cond.minOrderSpend)) {
      return 0;
    }
    const matchingTiers = cfg.amountTiers
      .filter((t: any) => effectiveSubtotal >= Number(t.minAmount || 0))
      .sort(
        (a: any, b: any) => Number(b.minAmount || 0) - Number(a.minAmount || 0),
      );
    if (matchingTiers.length > 0) {
      return Math.max(0, Math.floor(Number(matchingTiers[0].points || 0)));
    }
    return 0;
  }

  const minOrderSpend = Number(
    scope.minOrderSpend || cond.minOrderSpend || 1000,
  );
  if (effectiveSubtotal >= minOrderSpend) {
    return Math.max(
      0,
      Math.floor(Number(cfg.bonusPoints || cfg.bonusFixedPoints || 100)),
    );
  }
  return 0;
}

async function resolveCartItemsCategories(
  ctx: any,
  cartItems?: Array<{
    itemId: string;
    categoryName?: string;
    lineTotalPaise: number;
    quantity?: number;
    unitPricePaise?: number;
  }>,
) {
  if (!cartItems || cartItems.length === 0) return undefined;
  const resolved = [];
  for (const it of cartItems) {
    let categoryName = it.categoryName;
    let unitPricePaise: number | undefined = it.unitPricePaise;
    if (it.itemId) {
      try {
        const itemDoc: any = await ctx.db.get(it.itemId as any);
        if (
          unitPricePaise === undefined &&
          itemDoc?.price !== undefined &&
          Number.isFinite(Number(itemDoc.price))
        ) {
          unitPricePaise = Math.max(0, Math.round(Number(itemDoc.price)));
        }
        if (!categoryName && itemDoc?.categoryId) {
          const catDoc: any = await ctx.db.get(itemDoc.categoryId);
          if (catDoc?.name) categoryName = catDoc.name;
        }
      } catch {
        // Ignore non-Convex IDs (e.g. mock item identifiers)
      }
    }
    resolved.push({
      itemId: it.itemId,
      categoryName,
      lineTotalPaise: it.lineTotalPaise,
      quantity: it.quantity,
      unitPricePaise,
    });
  }
  return resolved;
}

async function collectRuleAndCustomerLedgerUsage(
  ctx: any,
  orgId: any,
  activeRules: any[],
  cleanPhone: string,
  nowMs: number,
  orgTimeZone?: string,
) {
  const needsGlobalBudget = activeRules.some(
    (r) =>
      r?.limits &&
      ((r.limits.unlimitedOrders === false &&
        r.limits.maxTotalOrders !== undefined) ||
        (r.limits.unlimitedPoints === false &&
          r.limits.maxTotalPoints !== undefined)),
  );
  const needsCustomerFreq = activeRules.some(
    (r) =>
      r?.limits?.customerLimitType === "once" ||
      (r?.limits?.ordersPerDayLimit !== undefined &&
        r?.limits?.ordersPerDayLimit !== "unlimited") ||
      (r?.limits?.totalOrdersPerCustomer !== undefined &&
        r?.limits?.totalOrdersPerCustomer !== "unlimited"),
  );

  const ruleOrderCounts = new Map<string, number>();
  const rulePointsSums = new Map<string, number>();
  const custRuleTotalCounts = new Map<string, number>();
  const custRuleTodayCounts = new Map<string, number>();
  let hasPriorEarnedLedger = false;

  const summarizeEntriesWithReversals = (
    entries: any[],
    countPhoneSpecific: boolean,
  ) => {
    const orderRuleEarned = new Map<string, number>();
    const orderRuleReversed = new Map<string, number>();
    const orderRuleMeta = new Map<
      string,
      { ruleId: string; phone: string; createdAt: number }
    >();

    for (const entry of entries) {
      if (entry.type === "earn") {
        if (cleanPhone && entry.phone === cleanPhone) {
          hasPriorEarnedLedger = true;
        }
        if (!entry.ruleId) continue;
        const rKey = String(entry.ruleId);
        if (entry.orderId) {
          const ok = `${rKey}::${String(entry.orderId)}`;
          orderRuleEarned.set(
            ok,
            (orderRuleEarned.get(ok) || 0) + (entry.points || 0),
          );
          if (!orderRuleMeta.has(ok)) {
            orderRuleMeta.set(ok, {
              ruleId: rKey,
              phone: entry.phone,
              createdAt: entry.createdAt,
            });
          }
        } else {
          if (!countPhoneSpecific) {
            ruleOrderCounts.set(rKey, (ruleOrderCounts.get(rKey) || 0) + 1);
            rulePointsSums.set(
              rKey,
              (rulePointsSums.get(rKey) || 0) + (entry.points || 0),
            );
          }
          if (countPhoneSpecific || entry.phone === cleanPhone) {
            custRuleTotalCounts.set(
              rKey,
              (custRuleTotalCounts.get(rKey) || 0) + 1,
            );
            const matchingRule = activeRules.find(
              (r) => String(r._id) === rKey,
            );
            const tz = resolveIanaTimeZone(
              matchingRule?.limits?.timezone ||
                matchingRule?.actionConfig?.timezone,
              orgTimeZone,
            );
            if (
              getLocalClockParts(entry.createdAt, tz).isoDate ===
              getLocalClockParts(nowMs, tz).isoDate
            ) {
              custRuleTodayCounts.set(
                rKey,
                (custRuleTodayCounts.get(rKey) || 0) + 1,
              );
            }
          }
        }
      } else if (
        entry.type === "adjustment" &&
        entry.orderId !== undefined &&
        (entry.points || 0) < 0 &&
        entry.ruleId
      ) {
        const ok = `${String(entry.ruleId)}::${String(entry.orderId)}`;
        orderRuleReversed.set(
          ok,
          (orderRuleReversed.get(ok) || 0) + Math.abs(entry.points || 0),
        );
      }
    }

    for (const [ok, earned] of orderRuleEarned.entries()) {
      const meta = orderRuleMeta.get(ok)!;
      const reversed = orderRuleReversed.get(ok) || 0;
      const netPts = Math.max(0, earned - reversed);
      if (!countPhoneSpecific) {
        rulePointsSums.set(
          meta.ruleId,
          (rulePointsSums.get(meta.ruleId) || 0) + netPts,
        );
        if (netPts > 0) {
          ruleOrderCounts.set(
            meta.ruleId,
            (ruleOrderCounts.get(meta.ruleId) || 0) + 1,
          );
        }
      }
      if (netPts > 0 && cleanPhone && meta.phone === cleanPhone) {
        custRuleTotalCounts.set(
          meta.ruleId,
          (custRuleTotalCounts.get(meta.ruleId) || 0) + 1,
        );
        const matchingRule = activeRules.find(
          (r) => String(r._id) === meta.ruleId,
        );
        const tz = resolveIanaTimeZone(
          matchingRule?.limits?.timezone ||
            matchingRule?.actionConfig?.timezone,
          orgTimeZone,
        );
        if (
          getLocalClockParts(meta.createdAt, tz).isoDate ===
          getLocalClockParts(nowMs, tz).isoDate
        ) {
          custRuleTodayCounts.set(
            meta.ruleId,
            (custRuleTodayCounts.get(meta.ruleId) || 0) + 1,
          );
        }
      }
    }
  };

  if (needsGlobalBudget) {
    const allOrgLedger = await ctx.db
      .query("loyalty_ledger")
      .withIndex("by_org", (q: any) => q.eq("organizationId", orgId))
      .collect();
    summarizeEntriesWithReversals(allOrgLedger, false);
  } else if (cleanPhone) {
    const customerLedger = await ctx.db
      .query("loyalty_ledger")
      .withIndex("by_org_and_phone", (q: any) =>
        q.eq("organizationId", orgId).eq("phone", cleanPhone),
      )
      .collect();
    summarizeEntriesWithReversals(customerLedger, true);
  }

  return {
    ruleOrderCounts,
    rulePointsSums,
    custRuleTotalCounts,
    custRuleTodayCounts,
    hasPriorEarnedLedger,
  };
}

function normalizeVoucherCode(raw: string): string {
  return (raw || "")
    .trim()
    .toUpperCase()
    .replace(/^PREST[-_\s]*/i, "")
    .replace(/[^A-Z0-9]/g, "");
}

function isAlcoholBurnCategory(catName?: string): boolean {
  const n = (catName || "").toLowerCase();
  return (
    n.includes("alcohol") ||
    n.includes("bar") ||
    n.includes("liquor") ||
    n.includes("wine") ||
    n.includes("beer") ||
    n.includes("cocktail") ||
    n.includes("spirits")
  );
}

function isBurnRewardInScheduleAndShift(
  reward: Doc<"loyalty_burn_rewards">,
  nowMs: number,
  orgTz?: string,
): boolean {
  const lim = (reward.limits as Record<string, any>) || {};
  const tz = resolveIanaTimeZone(lim.timezone, orgTz);
  const clock = getLocalClockParts(nowMs, tz);

  if (Array.isArray(lim.availableDays) && lim.availableDays.length > 0) {
    const allowedDays = lim.availableDays.map((d: string) =>
      String(d).toLowerCase().slice(0, 3),
    );
    if (!allowedDays.includes(clock.weekday)) {
      return false;
    }
  }

  if (lim.shiftMode === "time_window") {
    const startMin = parseClockMinutes(lim.shiftStartTime);
    const endMin = parseClockMinutes(lim.shiftEndTime);
    if (startMin !== null && endMin !== null) {
      if (startMin <= endMin) {
        if (clock.minutesOfDay < startMin || clock.minutesOfDay > endMin) {
          return false;
        }
      } else {
        if (clock.minutesOfDay < startMin && clock.minutesOfDay > endMin) {
          return false;
        }
      }
    }
  }

  return true;
}

function isBurnRewardChannelAndOrderEligible(
  reward: Doc<"loyalty_burn_rewards">,
  channel?: "cashier" | "qr" | "online",
  orderType?: string,
): boolean {
  const lim = (reward.limits as Record<string, any>) || {};
  if (channel && lim.claimChannels) {
    const isQrOrOnline = channel === "qr" || channel === "online";
    if (isQrOrOnline && lim.claimChannels.qr === false) return false;
    if (channel === "cashier" && lim.claimChannels.cashier === false)
      return false;
  }

  if (orderType && lim.orderTypes) {
    const normalized = orderType.toLowerCase();
    if (normalized.includes("dine") && lim.orderTypes.dine_in === false)
      return false;
    if (
      (normalized.includes("take") || normalized.includes("pickup")) &&
      lim.orderTypes.takeaway === false
    ) {
      return false;
    }
    if (normalized.includes("deliver") && lim.orderTypes.delivery === false)
      return false;
  }

  return true;
}

function isBurnRewardAudienceEligible(
  reward: Doc<"loyalty_burn_rewards">,
  params: {
    cleanPhone: string;
    memberTier?: string | null;
    hasPriorEarnedOrders: boolean;
    allowGuestPreview?: boolean;
  },
): boolean {
  const segment = reward.audienceSegment || "all";
  const lim = (reward.limits as Record<string, any>) || {};
  if (segment === "all" || segment === "loyalty_members") {
    return params.allowGuestPreview ? true : Boolean(params.cleanPhone);
  }
  if (!params.cleanPhone) return false;
  if (segment === "first_time") {
    return !params.hasPriorEarnedOrders;
  }
  if (segment === "returning") {
    return params.hasPriorEarnedOrders;
  }
  if (segment === "vip_tiers") {
    const allowed = Array.isArray(lim.allowedTiers)
      ? lim.allowedTiers.map((t: string) => String(t).toLowerCase())
      : [];
    const memberTierLower = (params.memberTier || "").toLowerCase();
    return Boolean(memberTierLower && allowed.includes(memberTierLower));
  }
  if (segment === "selected_custom") {
    const phones = Array.isArray(lim.selectedCustomerPhones)
      ? lim.selectedCustomerPhones.map((p: string) =>
          normalizePhoneKey(String(p)),
        )
      : [];
    return phones.includes(params.cleanPhone);
  }
  return true;
}

function getCadencePeriodStartMs(
  cadence: string | undefined,
  nowMs: number,
  tz: string,
): number {
  if (!cadence || cadence === "never") return 0;
  const parts = getZonedDateParts(nowMs, tz);
  if (cadence === "daily") {
    return resolveZonedMidnightMs(parts.year, parts.month, parts.day, tz);
  }
  if (cadence === "weekly") {
    const localMid = resolveZonedMidnightMs(
      parts.year,
      parts.month,
      parts.day,
      tz,
    );
    return localMid - 6 * 24 * 60 * 60 * 1000;
  }
  if (cadence === "monthly") {
    return resolveZonedMidnightMs(parts.year, parts.month, 1, tz);
  }
  return 0;
}

async function computeBurnRewardCartBenefit(
  ctx: QueryCtx | MutationCtx,
  reward: Doc<"loyalty_burn_rewards">,
  params: {
    subtotalRupees: number;
    resolvedCartItems?: Array<{
      itemId: string;
      categoryName?: string;
      lineTotalPaise: number;
      quantity?: number;
      unitPricePaise?: number;
    }>;
  },
): Promise<{
  estimatedDiscountRupees: number;
  estimatedDiscountPaise: number;
  isCartSatisfied: boolean;
  cartHint?: string;
  eligibleLabel?: string;
}> {
  const lim = (reward.limits as Record<string, any>) || {};
  const excludeAlcohol = lim.excludeAlcohol !== false;
  const items = params.resolvedCartItems || [];
  const hasCartSnapshot = items.length > 0;

  if (reward.rewardCategory === "discount_reward") {
    const minSpend = Math.max(0, Number(reward.minSpendAmount) || 0);
    if (params.subtotalRupees > 0 && params.subtotalRupees < minSpend) {
      return {
        estimatedDiscountRupees: 0,
        estimatedDiscountPaise: 0,
        isCartSatisfied: false,
        cartHint: `Min spend ₹${minSpend.toLocaleString()} required`,
      };
    }

    let eligibleRupees = params.subtotalRupees;
    if (hasCartSnapshot) {
      const catWhitelist = Array.isArray(reward.eligibleCategories)
        ? reward.eligibleCategories.map((c) => c.trim().toLowerCase())
        : [];
      const matchingItems = items.filter((it) => {
        if (excludeAlcohol && isAlcoholBurnCategory(it.categoryName))
          return false;
        if (
          reward.discountScope === "specific_categories" &&
          catWhitelist.length > 0
        ) {
          return catWhitelist.includes(
            (it.categoryName || "").trim().toLowerCase(),
          );
        }
        return true;
      });
      eligibleRupees =
        matchingItems.reduce((s, it) => s + Math.max(0, it.lineTotalPaise), 0) /
        100;
      if (eligibleRupees <= 0) {
        return {
          estimatedDiscountRupees: 0,
          estimatedDiscountPaise: 0,
          isCartSatisfied: false,
          cartHint: "No eligible non-excluded items in cart",
        };
      }
    }

    let rawDiscount = 0;
    if (reward.discountMode === "flat") {
      rawDiscount = Math.min(
        eligibleRupees,
        Math.max(0, Number(reward.discountValue) || 0),
      );
    } else {
      const pct = Math.max(0, Math.min(100, Number(reward.discountValue) || 0));
      rawDiscount = (eligibleRupees * pct) / 100;
      if (reward.hasMaxCap && Number(reward.maxDiscountCap) > 0) {
        rawDiscount = Math.min(rawDiscount, Number(reward.maxDiscountCap));
      }
      rawDiscount = Math.min(rawDiscount, eligibleRupees);
    }

    const rounded = Math.round(rawDiscount * 100) / 100;
    return {
      estimatedDiscountRupees: rounded,
      estimatedDiscountPaise: Math.round(rounded * 100),
      isCartSatisfied: true,
    };
  }

  // Item Redemption
  const selectedIds = Array.isArray(reward.selectedItemIds)
    ? reward.selectedItemIds
    : [];
  const selectedCats = Array.isArray(reward.selectedCategoryNames)
    ? reward.selectedCategoryNames.map((c) => c.trim().toLowerCase())
    : [];
  const rawCategoryNames = Array.isArray(reward.selectedCategoryNames)
    ? reward.selectedCategoryNames.map((c) => c.trim()).filter(Boolean)
    : [];

  let catalogPaise = 0;
  const eligibleItemNames: string[] = [];
  for (const idStr of selectedIds) {
    try {
      const doc: any = await ctx.db.get(idStr as any);
      if (doc?.name && typeof doc.name === "string") {
        eligibleItemNames.push(doc.name.trim());
      }
      if (doc?.price !== undefined) {
        const unitPaise = Math.round(Number(doc.price) || 0);
        catalogPaise = Math.max(catalogPaise, unitPaise);
      }
    } catch {}
  }

  const eligibleLabel =
    reward.itemSelectionMode === "from_category" && rawCategoryNames.length > 0
      ? rawCategoryNames.join(", ")
      : eligibleItemNames.length > 0
        ? eligibleItemNames.slice(0, 2).join(" / ") +
          (eligibleItemNames.length > 2 ? "…" : "")
        : undefined;

  if (hasCartSnapshot) {
    const qualifying = items.filter((it) => {
      if (excludeAlcohol && isAlcoholBurnCategory(it.categoryName))
        return false;
      if (reward.itemSelectionMode === "from_category") {
        return selectedCats.includes(
          (it.categoryName || "").trim().toLowerCase(),
        );
      }
      return selectedIds.includes(String(it.itemId));
    });

    if (qualifying.length > 0) {
      const pickCount =
        reward.itemSelectionMode === "multi_choice_bundle"
          ? Math.max(1, Number(reward.bundlePickCount) || 1)
          : 1;
      const unitPricesPaise: number[] = [];
      for (const q of qualifying) {
        const lineTotal = Math.max(0, q.lineTotalPaise || 0);
        if (lineTotal <= 0) continue;
        let unitPaise = lineTotal;
        let qty = 1;
        if (q.unitPricePaise && q.unitPricePaise > 0) {
          qty =
            q.quantity && q.quantity > 0
              ? Math.max(1, Math.floor(q.quantity))
              : Math.max(1, Math.round(lineTotal / q.unitPricePaise));
          unitPaise = Math.min(Math.round(lineTotal / qty), q.unitPricePaise);
        } else if (q.quantity && q.quantity > 0) {
          qty = Math.max(1, Math.floor(q.quantity));
          unitPaise = Math.round(lineTotal / qty);
        }
        const pushCount = Math.min(qty, pickCount);
        for (let i = 0; i < pushCount; i++) {
          unitPricesPaise.push(unitPaise);
        }
      }
      const sortedPaise = unitPricesPaise.sort((a, b) => b - a);
      const discPaise = sortedPaise
        .slice(0, pickCount)
        .reduce((sum, p) => sum + p, 0);
      return {
        estimatedDiscountRupees: Math.round((discPaise / 100) * 100) / 100,
        estimatedDiscountPaise: discPaise,
        isCartSatisfied: true,
        eligibleLabel,
      };
    }

    return {
      estimatedDiscountRupees: Math.round((catalogPaise / 100) * 100) / 100,
      estimatedDiscountPaise: catalogPaise,
      isCartSatisfied: false,
      cartHint: eligibleLabel
        ? `Add ${eligibleLabel} to cart to apply`
        : "Add eligible item to cart to apply",
      eligibleLabel,
    };
  }

  return {
    estimatedDiscountRupees: Math.round((catalogPaise / 100) * 100) / 100,
    estimatedDiscountPaise: catalogPaise,
    isCartSatisfied: true,
    eligibleLabel,
  };
}

function generateSecureVoucherCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `RW${suffix}`;
}

function computeVoucherExpiryMs(
  claimValidityDays: number | string | undefined,
  nowMs: number,
  orgTz: string,
): number {
  const tz = resolveIanaTimeZone(undefined, orgTz);
  if (claimValidityDays === "same_day") {
    const p = getZonedDateParts(nowMs, tz);
    return (
      resolveZonedMidnightMs(p.year, p.month, p.day, tz) +
      24 * 60 * 60 * 1000 -
      1
    );
  }
  const days = Math.max(1, Number(claimValidityDays) || 7);
  return nowMs + days * 24 * 60 * 60 * 1000;
}

async function autoPauseBurnRewardIfDepleted(
  ctx: MutationCtx,
  orgId: Id<"organizations">,
  rewardId: Id<"loyalty_burn_rewards">,
  nowMs: number,
) {
  const reward = await ctx.db.get(rewardId);
  if (
    !reward ||
    String(reward.organizationId) !== String(orgId) ||
    reward.status !== "active" ||
    reward.unlimitedClaims !== false ||
    !reward.maxTotalClaims ||
    reward.maxTotalClaims <= 0
  ) {
    return;
  }

  const vouchers = await ctx.db
    .query("loyalty_burn_vouchers")
    .withIndex("by_reward", (q) => q.eq("rewardId", rewardId))
    .collect();
  const voucherClaimsCount = vouchers.filter(
    (v) => v.status === "claimed" || v.status === "redeemed",
  ).length;

  const ledgerEntries = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_burn_reward", (q) => q.eq("burnRewardId", rewardId))
    .collect();
  const netBurns = await computeNetBurnEntries(ctx, ledgerEntries);
  const unvoucheredBurnsCount = netBurns.filter(
    (b) => b.entry.burnVoucherId === undefined,
  ).length;

  if (voucherClaimsCount + unvoucheredBurnsCount >= reward.maxTotalClaims) {
    await ctx.db.patch(rewardId, {
      status: "paused",
      updatedAt: nowMs,
    });
  }
}

async function countBurnRewardClaimsAndCustomerUsage(
  ctx: QueryCtx | MutationCtx,
  orgId: Id<"organizations">,
  reward: Doc<"loyalty_burn_rewards">,
  cleanPhone: string,
  nowMs: number,
  orgTz: string,
): Promise<{
  totalRewardClaims: number;
  customerPeriodClaims: number;
}> {
  const vouchers = await ctx.db
    .query("loyalty_burn_vouchers")
    .withIndex("by_reward", (q) => q.eq("rewardId", reward._id))
    .collect();
  const activeVouchers = vouchers.filter(
    (v) => v.status === "claimed" || v.status === "redeemed",
  );

  const ledgerEntries = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_burn_reward", (q) => q.eq("burnRewardId", reward._id))
    .collect();
  const netBurns = await computeNetBurnEntries(ctx, ledgerEntries);
  const unvoucheredBurns = netBurns.filter(
    (b) => b.entry.burnVoucherId === undefined,
  );

  const totalRewardClaims = activeVouchers.length + unvoucheredBurns.length;

  const periodStartMs = getCadencePeriodStartMs(
    reward.resetCadence,
    nowMs,
    orgTz,
  );
  let customerPeriodClaims = 0;
  for (const v of activeVouchers) {
    if (
      normalizePhoneKey(v.phone) === cleanPhone &&
      v.claimedAt >= periodStartMs &&
      v.claimedAt <= nowMs
    ) {
      customerPeriodClaims += 1;
    }
  }
  for (const b of unvoucheredBurns) {
    if (
      normalizePhoneKey(b.entry.phone) === cleanPhone &&
      b.entry.createdAt >= periodStartMs &&
      b.entry.createdAt <= nowMs
    ) {
      customerPeriodClaims += 1;
    }
  }

  return { totalRewardClaims, customerPeriodClaims };
}

async function evaluateOrgBurnRewardsForMember(
  ctx: QueryCtx | MutationCtx,
  params: {
    orgId: Id<"organizations">;
    orgTz?: string;
    cleanPhone: string;
    allowGuestPreview?: boolean;
    memberDoc: Doc<"loyalty_members"> | null;
    hasPriorEarnedOrders: boolean;
    currentBalance: number;
    subtotalRupees: number;
    channel?: "cashier" | "qr" | "online";
    orderType?: string;
    resolvedCartItems?: Array<{
      itemId: string;
      categoryName?: string;
      lineTotalPaise: number;
      quantity?: number;
      unitPricePaise?: number;
    }>;
    nowMs: number;
  },
) {
  const tz = resolveIanaTimeZone(undefined, params.orgTz);
  const [allBurnRewards, memberVouchersRaw] = await Promise.all([
    ctx.db
      .query("loyalty_burn_rewards")
      .withIndex("by_org", (q) => q.eq("organizationId", params.orgId))
      .collect(),
    params.cleanPhone
      ? ctx.db
          .query("loyalty_burn_vouchers")
          .withIndex("by_org_and_phone", (q) =>
            q.eq("organizationId", params.orgId).eq("phone", params.cleanPhone),
          )
          .collect()
      : Promise.resolve([]),
  ]);

  const activeBurnRewards = allBurnRewards.filter(
    (r) => resolveEffectiveBurnRewardStatus(r, params.nowMs) === "active",
  );

  const evaluatedRewards: Array<{
    rewardId: Id<"loyalty_burn_rewards">;
    title: string;
    description: string;
    badgeLabel?: string;
    passTheme: string;
    rewardCategory: "item_redemption" | "discount_reward";
    itemSelectionMode?: string;
    pointsCost: number;
    pointsNeeded: number;
    isClaimable: boolean;
    lockReason?: string;
    isCartSatisfied: boolean;
    cartHint?: string;
    eligibleLabel?: string;
    estimatedDiscountRupees: number;
    estimatedDiscountPaise: number;
    requiresOtp: boolean;
    excludeAlcohol: boolean;
    allowStackingWithEarn: boolean;
    claimValidityDays: number | "same_day";
    customAssetUrl?: string;
  }> = [];

  for (const reward of activeBurnRewards) {
    if (
      !isBurnRewardChannelAndOrderEligible(
        reward,
        params.channel,
        params.orderType,
      )
    ) {
      continue;
    }
    if (!isBurnRewardInScheduleAndShift(reward, params.nowMs, tz)) {
      continue;
    }
    if (
      !isBurnRewardAudienceEligible(reward, {
        cleanPhone: params.cleanPhone,
        memberTier: params.memberDoc?.tier,
        hasPriorEarnedOrders: params.hasPriorEarnedOrders,
        allowGuestPreview: params.allowGuestPreview,
      })
    ) {
      continue;
    }

    const lim = (reward.limits as Record<string, any>) || {};
    const { totalRewardClaims, customerPeriodClaims } =
      await countBurnRewardClaimsAndCustomerUsage(
        ctx,
        params.orgId,
        reward,
        params.cleanPhone,
        params.nowMs,
        tz,
      );

    if (
      reward.unlimitedClaims === false &&
      typeof reward.maxTotalClaims === "number" &&
      totalRewardClaims >= reward.maxTotalClaims
    ) {
      continue;
    }

    const perCust = lim.perCustomerLimit;
    if (
      perCust !== undefined &&
      perCust !== "unlimited" &&
      Number(perCust) > 0 &&
      customerPeriodClaims >= Number(perCust)
    ) {
      continue;
    }

    const pointsCost = Math.max(1, Number(reward.pointsCost) || 1);
    const pointsNeeded = Math.max(0, pointsCost - params.currentBalance);
    const benefit = await computeBurnRewardCartBenefit(ctx, reward, {
      subtotalRupees: params.subtotalRupees,
      resolvedCartItems: params.resolvedCartItems,
    });

    let isClaimable = pointsNeeded === 0 && benefit.isCartSatisfied;
    let lockReason: string | undefined;
    if (pointsNeeded > 0) {
      isClaimable = false;
      lockReason = `Need ${pointsNeeded.toLocaleString()} more pts`;
    } else if (!benefit.isCartSatisfied) {
      isClaimable = false;
      lockReason = benefit.cartHint;
    }

    let resolvedRewardImageUrl: string | undefined =
      reward.visualAssetSource === "custom_banner"
        ? reward.customAssetUrl || undefined
        : undefined;
    if (
      !resolvedRewardImageUrl &&
      reward.rewardCategory !== "discount_reward"
    ) {
      const firstItemId = (reward.selectedItemIds || [])[0];
      if (firstItemId) {
        try {
          const itemDoc: any = await ctx.db.get(firstItemId as any);
          if (itemDoc) {
            resolvedRewardImageUrl =
              (await resolveAssetOrStorageUrl(ctx, {
                assetId: itemDoc.imageAssetId,
                storageId: itemDoc.imageStorageId,
                organizationId: reward.organizationId,
              })) ||
              itemDoc.imageUrl ||
              itemDoc.image ||
              undefined;
          }
        } catch {}
      }
    }
    if (!resolvedRewardImageUrl && reward.customAssetUrl) {
      resolvedRewardImageUrl = reward.customAssetUrl;
    }

    evaluatedRewards.push({
      rewardId: reward._id,
      title: reward.title,
      description: reward.description || "",
      badgeLabel: reward.badgeLabel,
      passTheme: reward.passTheme || "noir",
      rewardCategory: reward.rewardCategory,
      itemSelectionMode: reward.itemSelectionMode,
      pointsCost,
      pointsNeeded,
      isClaimable,
      lockReason,
      isCartSatisfied: benefit.isCartSatisfied,
      cartHint: benefit.cartHint,
      eligibleLabel: benefit.eligibleLabel,
      estimatedDiscountRupees: benefit.estimatedDiscountRupees,
      estimatedDiscountPaise: benefit.estimatedDiscountPaise,
      requiresOtp: lim.verificationModes?.mobile_otp !== false,
      excludeAlcohol: lim.excludeAlcohol !== false,
      allowStackingWithEarn: lim.allowStackingWithEarn !== false,
      claimValidityDays: lim.claimValidityDays ?? 7,
      customAssetUrl: resolvedRewardImageUrl,
    });
  }

  evaluatedRewards.sort((a, b) => {
    if (a.isClaimable !== b.isClaimable) return a.isClaimable ? -1 : 1;
    return a.pointsCost - b.pointsCost;
  });

  const rewardById = new Map(allBurnRewards.map((r) => [String(r._id), r]));
  const claimedVouchers: Array<{
    voucherId: Id<"loyalty_burn_vouchers">;
    voucherCode: string;
    rewardId: Id<"loyalty_burn_rewards">;
    rewardTitle: string;
    rewardCategory: "item_redemption" | "discount_reward";
    pointsBurned: number;
    estimatedDiscountRupees: number;
    estimatedDiscountPaise: number;
    isCartSatisfied: boolean;
    cartHint?: string;
    eligibleLabel?: string;
    expiresAt: number;
    claimChannel: "qr" | "cashier";
  }> = [];

  for (const v of memberVouchersRaw) {
    if (v.status !== "claimed" || v.expiresAt < params.nowMs) continue;
    const reward = rewardById.get(String(v.rewardId));
    if (!reward) continue;
    const benefit = await computeBurnRewardCartBenefit(ctx, reward, {
      subtotalRupees: params.subtotalRupees,
      resolvedCartItems: params.resolvedCartItems,
    });
    claimedVouchers.push({
      voucherId: v._id,
      voucherCode: v.voucherCode,
      rewardId: v.rewardId,
      rewardTitle: v.rewardTitle,
      rewardCategory: v.rewardCategory,
      pointsBurned: v.pointsBurned,
      estimatedDiscountRupees: benefit.estimatedDiscountRupees,
      estimatedDiscountPaise: benefit.estimatedDiscountPaise,
      isCartSatisfied: benefit.isCartSatisfied,
      cartHint: benefit.cartHint,
      eligibleLabel: benefit.eligibleLabel,
      expiresAt: v.expiresAt,
      claimChannel: v.claimChannel,
    });
  }

  return {
    activeBurnRewardsCount: activeBurnRewards.length,
    burnRewards: evaluatedRewards,
    claimedVouchers,
  };
}

type OrderChannelType =
  | "DineIn"
  | "TakeAway"
  | "ScheduledPickup"
  | "Delivery"
  | "ScheduledDelivery"
  | "POS";

function isChannelEnabled(
  configSettings: any,
  orderType?: OrderChannelType,
): boolean {
  const channels = configSettings?.channels;
  if (!channels) return true;
  switch (orderType) {
    case "DineIn":
      return channels.tableQr !== false;
    case "TakeAway":
    case "ScheduledPickup":
      return channels.takeaway !== false;
    case "Delivery":
    case "ScheduledDelivery":
      return channels.delivery !== false;
    case "POS":
    default:
      return channels.pos !== false;
  }
}

export const getMemberLoyaltyCheckoutDetails = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    phone: v.optional(v.string()),
    subtotalPaise: v.number(),
    orderType: v.optional(v.string()),
    channel: v.optional(
      v.union(v.literal("cashier"), v.literal("qr"), v.literal("online")),
    ),
    billTotalPaise: v.optional(v.number()),
    discountAmountPaise: v.optional(v.number()),
    taxPaise: v.optional(v.number()),
    serviceChargePaise: v.optional(v.number()),
    packagingFeePaise: v.optional(v.number()),
    hasDiscountApplied: v.optional(v.boolean()),
    nowMs: v.optional(v.number()),
    cartItems: v.optional(
      v.array(
        v.object({
          itemId: v.string(),
          categoryName: v.optional(v.string()),
          lineTotalPaise: v.number(),
          quantity: v.optional(v.number()),
          unitPricePaise: v.optional(v.number()),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const rawPhone = (args.phone || "").trim();
    const cleanPhone = rawPhone ? normalizePhoneKey(rawPhone) : "";
    const hasValidPhone = cleanPhone.length >= 7;
    const effectiveChannel =
      args.channel ||
      (args.orderType === "DineIn"
        ? "qr"
        : args.orderType === "TakeAway" ||
            args.orderType === "ScheduledPickup" ||
            args.orderType === "Delivery" ||
            args.orderType === "ScheduledDelivery"
          ? "online"
          : "cashier");
    if (!hasValidPhone && effectiveChannel === "cashier") {
      return {
        isLoyaltyActive: false,
        hasValidPhone: false,
        reason: "Invalid phone number",
      };
    }

    // 1. Check if Loyalty App is installed and active
    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();

    const isInstalled = Boolean(
      installation &&
      installation.status !== "uninstalled" &&
      (installation.status === "installed" ||
        installation.status === "active" ||
        installation.status === "live"),
    );

    if (!isInstalled) {
      return { isLoyaltyActive: false, reason: "Loyalty program not active" };
    }

    // 1.5 Strict POS Cashier & Per-Order-Channel Gating
    const configSettings =
      installation?.configuration?.loyaltyRedemptionSettings;
    if (configSettings?.allowRedemptionInCart === false) {
      return {
        isLoyaltyActive: false,
        reason: "Points redemption in cart & POS is disabled",
      };
    }
    const effectiveOrderChannel: OrderChannelType =
      (args.orderType as OrderChannelType) ||
      (effectiveChannel === "qr"
        ? "DineIn"
        : effectiveChannel === "online"
          ? "TakeAway"
          : "POS");
    if (!isChannelEnabled(configSettings, effectiveOrderChannel)) {
      return {
        isLoyaltyActive: false,
        reason: "Loyalty disabled for this ordering channel",
      };
    }

    const nowMs = args.nowMs ?? Date.now();
    const orgTz = (org as any)?.organizationTimeZone;
    const allOrgRules = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .order("desc")
      .collect();

    const activeRulesRaw = allOrgRules.filter(
      (r) => resolveEffectiveRuleStatus(r, nowMs, orgTz) === "active",
    );

    const resolvedCartItems = await resolveCartItemsCategories(
      ctx,
      args.cartItems,
    );

    // 2. Fetch member balance (new members / guests start at 0 points)
    const memberDoc = hasValidPhone
      ? await ctx.db
          .query("loyalty_members")
          .withIndex("by_org_and_phone", (q) =>
            q.eq("organizationId", org._id).eq("phone", cleanPhone),
          )
          .first()
      : null;

    const currentBalance = memberDoc ? memberDoc.currentBalance : 0;

    // Pre-check earning rules & active burn rewards
    const activeRules = [...activeRulesRaw].sort(
      (a, b) =>
        (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0),
    );
    const usage = hasValidPhone
      ? await collectRuleAndCustomerLedgerUsage(
          ctx,
          org._id,
          activeRules,
          cleanPhone,
          nowMs,
          orgTz,
        )
      : {
          hasPriorEarnedLedger: false,
          ruleOrderCounts: new Map<string, number>(),
          rulePointsSums: new Map<string, number>(),
          custRuleTotalCounts: new Map<string, number>(),
          custRuleTodayCounts: new Map<string, number>(),
        };

    const subtotalRupees = args.subtotalPaise / 100;

    const orgBurnEval = await evaluateOrgBurnRewardsForMember(ctx, {
      orgId: org._id,
      orgTz,
      cleanPhone,
      allowGuestPreview: !hasValidPhone,
      memberDoc,
      hasPriorEarnedOrders:
        usage.hasPriorEarnedLedger ||
        Boolean(memberDoc && memberDoc.totalEarned > 0),
      currentBalance,
      subtotalRupees,
      channel: effectiveChannel,
      orderType: args.orderType,
      resolvedCartItems,
      nowMs,
    });

    if (
      activeRulesRaw.length === 0 &&
      orgBurnEval.activeBurnRewardsCount === 0
    ) {
      return {
        isLoyaltyActive: false,
        reason: "No active loyalty earning offers",
      };
    }

    // 3. Resolve Redemption Policy (Section 5 minSpend removed — order value rules live in Steps 1-6)
    const pointsAmount = configSettings?.ratio?.pointsAmount || 10;
    const currencyValue = configSettings?.ratio?.currencyValue || 1;
    const pointConversionRate = currencyValue / pointsAmount;
    const minPointsThreshold = configSettings?.minPointsThreshold || 100;
    const rupeeCeilingMode = configSettings?.rupeeCeiling?.mode || "capped";
    const rupeeCeiling =
      rupeeCeilingMode === "none"
        ? 0
        : (configSettings?.rupeeCeiling?.amount ?? 500);
    const orderCapMode = configSettings?.orderCap?.mode || "tiered";
    const tiers = configSettings?.orderCap?.tiers || [
      { min: 500, max: 1999, percent: 15 },
      { min: 2000, max: 4999, percent: 25 },
      { min: 5000, max: 999999, percent: 35 },
    ];
    const flatPercent = configSettings?.orderCap?.flatPercent || 20;

    let maxPercent = flatPercent;
    if (orderCapMode === "tiered") {
      const matchedTier = tiers.find((t: any) => {
        const tMin = t.min ?? t.minBill ?? 0;
        const tMax = t.max ?? t.maxBill ?? Infinity;
        return subtotalRupees >= tMin && subtotalRupees <= tMax;
      });
      if (matchedTier) {
        maxPercent = matchedTier.percent ?? matchedTier.maxBurnPercent ?? 15;
      } else {
        const firstMin = tiers[0]?.min ?? tiers[0]?.minBill ?? 500;
        if (subtotalRupees < firstMin) {
          maxPercent = tiers[0]?.percent ?? tiers[0]?.maxBurnPercent ?? 15;
        } else {
          const last = tiers[tiers.length - 1];
          maxPercent = last?.percent ?? last?.maxBurnPercent ?? 35;
        }
      }
    }

    const hasEnoughPoints = currentBalance >= minPointsThreshold;
    const isEligible = hasValidPhone && hasEnoughPoints && subtotalRupees > 0;

    let reasonIfNotEligible = "";
    if (!hasValidPhone) {
      reasonIfNotEligible = "Verify mobile number to redeem points";
    } else if (!hasEnoughPoints) {
      reasonIfNotEligible = `Minimum ${minPointsThreshold} points required to redeem`;
    }

    const maxDiscountFromPercent = (subtotalRupees * maxPercent) / 100;
    const maxDiscountAllowed =
      rupeeCeilingMode === "capped" && rupeeCeiling > 0
        ? Math.min(maxDiscountFromPercent, rupeeCeiling)
        : maxDiscountFromPercent;
    const balanceInCurrency = currentBalance * pointConversionRate;
    const maxRedeemableDiscount = isEligible
      ? Math.min(maxDiscountAllowed, balanceInCurrency)
      : 0;
    const maxRedeemablePoints = isEligible
      ? Math.floor(maxRedeemableDiscount / pointConversionRate)
      : 0;

    // 4. Calculate Points to Earn on this order (strictly evaluating Steps 1-5 rules)

    const needsOrderHistoryCheck = activeRules.some(
      (r) =>
        r?.customerSegment === "first_time" ||
        r?.customerSegment === "returning",
    );
    let hasStorePriorOrder = false;
    if (cleanPhone && needsOrderHistoryCheck && !usage.hasPriorEarnedLedger) {
      const orgOrders = await ctx.db
        .query("orders")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect();
      hasStorePriorOrder = orgOrders.some(
        (o) =>
          o.isRejected !== true &&
          Boolean(o.customerPhone) &&
          normalizePhoneKey(o.customerPhone || "") === cleanPhone,
      );
    }

    let estimatedPointsEarned = 0;
    const earnedBreakdown: Array<{
      ruleId: any;
      ruleName: string;
      points: number;
    }> = [];

    const evalBaseParams = {
      subtotalRupees,
      billTotalRupees:
        args.billTotalPaise !== undefined
          ? args.billTotalPaise / 100
          : undefined,
      discountRupees:
        args.discountAmountPaise !== undefined
          ? args.discountAmountPaise / 100
          : undefined,
      taxRupees: args.taxPaise !== undefined ? args.taxPaise / 100 : undefined,
      serviceChargeRupees:
        args.serviceChargePaise !== undefined
          ? args.serviceChargePaise / 100
          : undefined,
      packagingFeeRupees:
        args.packagingFeePaise !== undefined
          ? args.packagingFeePaise / 100
          : undefined,
      hasExistingMember: Boolean(memberDoc),
      hasPriorEarnedOrders:
        usage.hasPriorEarnedLedger ||
        hasStorePriorOrder ||
        Boolean(memberDoc && memberDoc.totalEarned > 0),
      customerPhone: cleanPhone,
      orderType: args.orderType,
      channel: effectiveChannel,
      hasDiscountApplied: args.hasDiscountApplied,
      cartItems: resolvedCartItems,
      nowMs,
      orgTimeZone: orgTz,
    };

    for (const rule of activeRules) {
      const ruleKey = String(rule._id);
      const rulePts = evaluateLoyaltyRulePoints(rule, {
        ...evalBaseParams,
        ruleEarnOrderCount: usage.ruleOrderCounts.get(ruleKey) || 0,
        ruleEarnPointsSum: usage.rulePointsSums.get(ruleKey) || 0,
        customerRuleEarnCount: usage.custRuleTotalCounts.get(ruleKey) || 0,
        customerRuleEarnTodayCount: usage.custRuleTodayCounts.get(ruleKey) || 0,
      });

      if (rulePts > 0) {
        estimatedPointsEarned += rulePts;
        earnedBreakdown.push({
          ruleId: rule._id,
          ruleName: rule.ruleName,
          points: rulePts,
        });
      }
    }

    const offerName =
      earnedBreakdown.length > 0
        ? earnedBreakdown.map((b) => b.ruleName).join(" + ")
        : "No Qualifying Offer";
    const matchedRuleId: string | undefined =
      earnedBreakdown.length > 0 ? earnedBreakdown[0].ruleId : undefined;

    // Compute real next-tier unlock nudge across active tiered rules
    let nextTier: {
      tierLabel: string;
      amountNeededRupees: number;
      pointsReward: number;
    } | null = null;
    for (const r of activeRules) {
      const rKey = String(r._id);
      const currentRulePts =
        earnedBreakdown.find((b) => String(b.ruleId) === rKey)?.points || 0;
      const rCfg = r?.actionConfig || {};
      const tiersRaw =
        r.actionType === "special-days" && Array.isArray(rCfg.specialDaysTiers)
          ? rCfg.specialDaysTiers
          : Array.isArray(rCfg.amountTiers) && rCfg.spendingMode !== "single"
            ? rCfg.amountTiers
            : [];
      const sortedTiers = [...tiersRaw]
        .filter((t: any) => Number(t?.minAmount || 0) > 0)
        .sort((a: any, b: any) => Number(a.minAmount) - Number(b.minAmount));

      for (let i = 0; i < sortedTiers.length; i++) {
        const tierMin = Number(sortedTiers[i].minAmount || 0);
        if (tierMin > subtotalRupees) {
          const bumpedPts = evaluateLoyaltyRulePoints(r, {
            ...evalBaseParams,
            subtotalRupees: tierMin,
            billTotalRupees:
              args.billTotalPaise !== undefined
                ? Math.max(args.billTotalPaise / 100, tierMin)
                : tierMin,
            cartItems: undefined, // Test pure threshold reachability while respecting segment/schedule/caps
            ruleEarnOrderCount: usage.ruleOrderCounts.get(rKey) || 0,
            ruleEarnPointsSum: usage.rulePointsSums.get(rKey) || 0,
            customerRuleEarnCount: usage.custRuleTotalCounts.get(rKey) || 0,
            customerRuleEarnTodayCount:
              usage.custRuleTodayCounts.get(rKey) || 0,
          });
          if (bumpedPts > currentRulePts) {
            nextTier = {
              tierLabel: `Tier ${i + 1}`,
              amountNeededRupees:
                Math.round((tierMin - subtotalRupees) * 100) / 100,
              pointsReward: bumpedPts,
            };
          }
          break;
        }
      }
      if (nextTier) break;
    }

    // Resolve customer display name cleanly from loyalty_members or customers table
    let resolvedCustomerName = memberDoc?.customerName || "";
    if (
      hasValidPhone &&
      (!resolvedCustomerName || resolvedCustomerName === "Valued Diner")
    ) {
      const custMatches = await ctx.db
        .query("customers")
        .withIndex("by_phone", (q) => q.eq("phone", cleanPhone))
        .collect();
      const matchedCust =
        custMatches.find((c) => c.deletedAt === undefined) ||
        (cleanPhone.length === 10
          ? (
              await ctx.db
                .query("customers")
                .withIndex("by_phone", (q) => q.eq("phone", `91${cleanPhone}`))
                .collect()
            ).find((c) => c.deletedAt === undefined)
          : undefined);
      if (matchedCust) {
        resolvedCustomerName =
          `${matchedCust.firstName || ""} ${matchedCust.lastName || ""}`.trim();
      }
    }

    const loyaltyProgram = await ctx.db
      .query("loyalty_programs")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const programName =
      configSettings?.programName ||
      loyaltyProgram?.programName ||
      "Royal Rewards";
    const currencyName =
      (
        configSettings?.currencyName ||
        loyaltyProgram?.currencyName ||
        "Royal Points"
      ).trim() || "Royal Points";

    return {
      isLoyaltyActive: true,
      hasValidPhone,
      programName,
      currencyName,
      member: {
        phone: cleanPhone,
        customerName:
          resolvedCustomerName || (hasValidPhone ? "Valued Diner" : "Guest"),
        currentBalance,
        tier: memberDoc?.tier || null,
      },
      redemption: {
        isEligible,
        reasonIfNotEligible,
        currentBalance,
        pointValuation: pointConversionRate,
        pointsAmount,
        currencyValue,
        minPointsThreshold,
        minSpendAmount: 0,
        rupeeCeiling,
        maxDiscountPercent: maxPercent,
        allowWithGiftCards: Boolean(
          configSettings?.conditions?.allowWithGiftCards ??
            configSettings?.allowWithGiftCards ??
            true,
        ),
        maxRedeemablePoints,
        maxRedeemableDiscountRupees:
          Math.round(maxRedeemableDiscount * 100) / 100,
        maxRedeemableDiscountPaise: Math.round(maxRedeemableDiscount * 100),
      },
      earning: {
        estimatedPointsEarned,
        eligibleOrderRupees: (() => {
          const isTaxExcluded = activeRules.some(
            (r: any) =>
              r?.orderScope?.exclusions?.excludeTaxes === true ||
              r?.orderScope?.billCalcMode === "food_and_drink" ||
              r?.exclusions?.excludeTaxes === true ||
              r?.scope?.exclusions?.excludeTaxes === true ||
              r?.menuScope?.exclusions?.excludeTaxes === true ||
              r?.conditions?.exclusions?.excludeTaxes === true,
          );
          const taxR = args.taxPaise !== undefined ? args.taxPaise / 100 : 0;
          let baseEligible =
            args.billTotalPaise !== undefined
              ? args.billTotalPaise / 100
              : subtotalRupees;
          if (
            Array.isArray(resolvedCartItems) &&
            resolvedCartItems.length > 0 &&
            activeRules.some(
              (r: any) =>
                r?.orderScope?.menuScopeMode &&
                r.orderScope.menuScopeMode !== "all",
            )
          ) {
            let eligibleItemsPaise = 0;
            for (const it of resolvedCartItems) {
              const matches = activeRules.some((r: any) => {
                const mode = r?.orderScope?.menuScopeMode;
                if (!mode || mode === "all") return true;
                if (mode === "categories") {
                  const allowed = new Set(
                    (r?.orderScope?.selectedCategories || []).map((c: string) =>
                      c.trim().toLowerCase(),
                    ),
                  );
                  return (
                    it.categoryName &&
                    allowed.has(it.categoryName.trim().toLowerCase())
                  );
                }
                if (mode === "items") {
                  const allowed = new Set(
                    (r?.orderScope?.selectedItemIds || []).map((id: any) =>
                      String(id),
                    ),
                  );
                  return allowed.has(String(it.itemId));
                }
                return true;
              });
              if (matches) eligibleItemsPaise += it.lineTotalPaise || 0;
            }
            baseEligible =
              eligibleItemsPaise / 100 + (isTaxExcluded ? 0 : taxR);
          } else if (isTaxExcluded) {
            baseEligible = Math.max(0, baseEligible - taxR);
          }
          return Math.round(Math.max(0, baseEligible) * 100) / 100;
        })(),
        taxesExcluded: activeRules.some(
          (r: any) =>
            r?.orderScope?.exclusions?.excludeTaxes === true ||
            r?.orderScope?.billCalcMode === "food_and_drink" ||
            r?.exclusions?.excludeTaxes === true ||
            r?.scope?.exclusions?.excludeTaxes === true ||
            r?.menuScope?.exclusions?.excludeTaxes === true ||
            r?.conditions?.exclusions?.excludeTaxes === true ||
            r?.scope?.billCalcMode === "food_and_drink" ||
            r?.menuScope?.billCalcMode === "food_and_drink",
        ),
        offerName,
        hasActiveEarningRule: activeRules.length > 0,
        hasEligibleItems:
          activeRules.length === 0 ||
          !Array.isArray(resolvedCartItems) ||
          resolvedCartItems.length === 0 ||
          activeRules.some((r: any) => {
            const mode = r?.orderScope?.menuScopeMode;
            if (!mode || mode === "all") return true;
            if (mode === "categories") {
              const allowed = new Set(
                (r?.orderScope?.selectedCategories || []).map((c: string) =>
                  c.trim().toLowerCase(),
                ),
              );
              return resolvedCartItems.some(
                (it) =>
                  it.categoryName &&
                  allowed.has(it.categoryName.trim().toLowerCase()),
              );
            }
            if (mode === "items") {
              const allowed = new Set(
                (r?.orderScope?.selectedItemIds || []).map((id: any) =>
                  String(id),
                ),
              );
              return resolvedCartItems.some((it) =>
                allowed.has(String(it.itemId)),
              );
            }
            return true;
          }),
        ruleId: matchedRuleId,
        earnedBreakdown,
        nextTier,
      },
      burnRewards: orgBurnEval.burnRewards,
      claimedVouchers: orgBurnEval.claimedVouchers,
    };
  },
});

export const recordLoyaltyCheckoutTransaction = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    orderId: v.optional(v.id("orders")),
    orderNumber: v.optional(v.string()),
    phone: v.string(),
    customerName: v.optional(v.string()),
    pointsRedeemed: v.number(),
    discountAmountPaise: v.number(),
    pointsEarned: v.number(),
    orderTotalPaise: v.number(),
    ruleId: v.optional(v.id("loyalty_rules")),
    ruleName: v.optional(v.string()),
    burnRewardId: v.optional(v.id("loyalty_burn_rewards")),
    burnRewardTitle: v.optional(v.string()),
    burnCategory: v.optional(v.string()),
    burnVoucherId: v.optional(v.id("loyalty_burn_vouchers")),
    otpVerificationId: v.optional(v.id("customerPhoneVerifications")),
    earnedBreakdown: v.optional(
      v.array(
        v.object({
          ruleId: v.id("loyalty_rules"),
          ruleName: v.optional(v.string()),
          points: v.number(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = normalizePhoneKey(args.phone);
    const now = Date.now();

    // Idempotency guard per orderId so POS retries cannot double-earn or double-burn
    if (args.orderId) {
      const existingOrderLedger = await ctx.db
        .query("loyalty_ledger")
        .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
        .first();
      if (existingOrderLedger) {
        const existingMember = await ctx.db
          .query("loyalty_members")
          .withIndex("by_org_and_phone", (q) =>
            q.eq("organizationId", org._id).eq("phone", cleanPhone),
          )
          .first();
        return {
          success: true,
          idempotent: true,
          previousBalance: existingMember ? existingMember.currentBalance : 0,
          pointsRedeemed: 0,
          pointsEarned: 0,
          newBalance: existingMember ? existingMember.currentBalance : 0,
        };
      }
    }

    const clampLoyaltyPoints = (val: number | undefined): number =>
      typeof val === "number" && Number.isFinite(val)
        ? Math.max(0, Math.floor(val))
        : 0;

    const safeSingleEarn = clampLoyaltyPoints(args.pointsEarned);
    const earnEntries: Array<{
      ruleId?: any;
      ruleName?: string;
      points: number;
    }> =
      Array.isArray(args.earnedBreakdown) && args.earnedBreakdown.length > 0
        ? args.earnedBreakdown
            .map((b) => ({
              ruleId: b.ruleId,
              ruleName: b.ruleName,
              points: clampLoyaltyPoints(b.points),
            }))
            .filter((b) => b.points > 0)
        : safeSingleEarn > 0
          ? [
              {
                ruleId: args.ruleId,
                ruleName: args.ruleName,
                points: safeSingleEarn,
              },
            ]
          : [];

    const orderDoc: any = args.orderId ? await ctx.db.get(args.orderId) : null;
    if (
      orderDoc?.isRejected ||
      orderDoc?.paymentStatus === "Failed" ||
      orderDoc?.paymentStatus === "Refunded" ||
      orderDoc?.orderStatusName === "Cancelled"
    ) {
      const existingMember = await ctx.db
        .query("loyalty_members")
        .withIndex("by_org_and_phone", (q) =>
          q.eq("organizationId", org._id).eq("phone", cleanPhone),
        )
        .first();
      return {
        success: true,
        previousBalance: existingMember ? existingMember.currentBalance : 0,
        pointsRedeemed: 0,
        pointsEarned: 0,
        pendingPointsEarned: 0,
        newBalance: existingMember ? existingMember.currentBalance : 0,
      };
    }

    const immediateEarnEntries: typeof earnEntries = [];
    const deferredEarnEntries: typeof earnEntries = [];
    const ruleCache = new Map<string, any>();

    for (const entry of earnEntries) {
      let shouldDefer = false;
      if (orderDoc && orderDoc.paymentStatus !== "Paid") {
        let ruleDoc: any = null;
        if (entry.ruleId) {
          const rKey = String(entry.ruleId);
          if (ruleCache.has(rKey)) {
            ruleDoc = ruleCache.get(rKey);
          } else {
            ruleDoc = await ctx.db.get(entry.ruleId);
            ruleCache.set(rKey, ruleDoc);
          }
        }
        // Step 4 Guardrail: Orders That Count = Successful paid orders only (default true)
        if (ruleDoc?.conditions?.requireSuccessfulPayment !== false) {
          shouldDefer = true;
        }
      }
      if (shouldDefer) {
        deferredEarnEntries.push(entry);
      } else {
        immediateEarnEntries.push(entry);
      }
    }

    const totalEarn = immediateEarnEntries.reduce(
      (sum, e) => sum + e.points,
      0,
    );
    const totalDeferredEarn = deferredEarnEntries.reduce(
      (sum, e) => sum + e.points,
      0,
    );

    // 1. Get or create member record (starting balance 0 for new members)
    const member = await ctx.db
      .query("loyalty_members")
      .withIndex("by_org_and_phone", (q) =>
        q.eq("organizationId", org._id).eq("phone", cleanPhone),
      )
      .first();

    const startingBalance = member ? member.currentBalance : 0;
    const safePointsRedeemed = clampLoyaltyPoints(args.pointsRedeemed);
    const actualRedeemed = Math.min(safePointsRedeemed, startingBalance);
    const newBalance = Math.max(
      0,
      startingBalance - actualRedeemed + totalEarn,
    );

    if (member) {
      await ctx.db.patch(member._id, {
        customerName: args.customerName || member.customerName,
        currentBalance: newBalance,
        totalEarned: member.totalEarned + totalEarn,
        totalRedeemed: member.totalRedeemed + actualRedeemed,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("loyalty_members", {
        organizationId: org._id,
        phone: cleanPhone,
        customerName: args.customerName,
        currentBalance: newBalance,
        totalEarned: totalEarn,
        totalRedeemed: actualRedeemed,
        createdAt: now,
        updatedAt: now,
      });
    }

    let redeemedVoucherId: Id<"loyalty_burn_vouchers"> | undefined =
      args.burnVoucherId;

    if (args.burnVoucherId) {
      const preClaimedVoucher = await ctx.db.get(args.burnVoucherId);
      if (
        preClaimedVoucher &&
        String(preClaimedVoucher.organizationId) === String(org._id) &&
        preClaimedVoucher.status === "claimed" &&
        preClaimedVoucher.expiresAt >= now
      ) {
        await ctx.db.patch(preClaimedVoucher._id, {
          status: "redeemed",
          redeemedAt: now,
          redeemedOrderId: args.orderId,
          redeemedChannel: args.burnCategory === "qr" ? "qr" : "cashier",
          otpVerificationId:
            args.otpVerificationId ?? preClaimedVoucher.otpVerificationId,
          updatedAt: now,
        });
      }
    }

    // 2. Ledger entries
    if (actualRedeemed > 0) {
      const burnRewardDoc = args.burnRewardId
        ? await ctx.db.get(args.burnRewardId)
        : null;
      const validBurnReward =
        burnRewardDoc &&
        String(burnRewardDoc.organizationId) === String(org._id)
          ? burnRewardDoc
          : null;
      const resolvedBurnTitle =
        args.burnRewardTitle?.trim() || validBurnReward?.title;
      const resolvedBurnCategory =
        args.burnCategory?.trim() ||
        (validBurnReward
          ? deriveBurnCategoryFromReward(validBurnReward).key
          : undefined);

      if (validBurnReward && !args.burnVoucherId) {
        redeemedVoucherId = await ctx.db.insert("loyalty_burn_vouchers", {
          organizationId: org._id,
          rewardId: validBurnReward._id,
          phone: cleanPhone,
          customerName: args.customerName,
          voucherCode: generateSecureVoucherCode(),
          rewardTitle: resolvedBurnTitle || validBurnReward.title,
          rewardCategory: validBurnReward.rewardCategory,
          pointsBurned: actualRedeemed,
          claimChannel: args.burnCategory === "qr" ? "qr" : "cashier",
          status: "redeemed",
          claimedAt: now,
          expiresAt: now,
          redeemedAt: now,
          redeemedOrderId: args.orderId,
          redeemedChannel: args.burnCategory === "qr" ? "qr" : "cashier",
          otpVerificationId: args.otpVerificationId,
          createdAt: now,
          updatedAt: now,
        });
      }

      await ctx.db.insert("loyalty_ledger", {
        organizationId: org._id,
        orderId: args.orderId,
        phone: cleanPhone,
        type: "burn",
        points: actualRedeemed,
        currencyValue: args.discountAmountPaise,
        ruleId: args.ruleId,
        ruleName: args.ruleName,
        burnRewardId: validBurnReward?._id,
        burnRewardTitle: resolvedBurnTitle,
        burnCategory: resolvedBurnCategory,
        burnVoucherId: redeemedVoucherId,
        otpVerificationId: args.otpVerificationId,
        balanceAfter: startingBalance - actualRedeemed,
        notes: resolvedBurnTitle
          ? `Redeemed ${actualRedeemed} pts for "${resolvedBurnTitle}" at POS checkout for order ${args.orderNumber || ""}`
          : `Redeemed ${actualRedeemed} pts at POS checkout for order ${args.orderNumber || ""}`,
        createdAt: now,
      });

      if (validBurnReward) {
        await autoPauseBurnRewardIfDepleted(
          ctx,
          org._id,
          validBurnReward._id,
          now,
        );
      }
    }

    if (immediateEarnEntries.length > 0) {
      let runningBal = startingBalance - actualRedeemed;
      for (let idx = 0; idx < immediateEarnEntries.length; idx++) {
        const entry = immediateEarnEntries[idx];
        runningBal += entry.points;
        await ctx.db.insert("loyalty_ledger", {
          organizationId: org._id,
          orderId: args.orderId,
          phone: cleanPhone,
          type: "earn",
          points: entry.points,
          currencyValue: args.orderTotalPaise,
          ruleId: entry.ruleId,
          ruleName: entry.ruleName,
          balanceAfter: runningBal,
          notes: `Earned ${entry.points} pts${entry.ruleName ? ` (${entry.ruleName})` : ""} on dining order ${args.orderNumber || ""}`,
          createdAt: now + 1 + idx,
        });
      }

      const touchedRuleIds = Array.from(
        new Set(immediateEarnEntries.map((e) => e.ruleId).filter(Boolean)),
      );
      await autoPauseCappedRulesInternal(ctx, org._id, touchedRuleIds, now);
    }

    if (orderDoc && deferredEarnEntries.length > 0) {
      await ctx.db.patch(orderDoc._id, {
        pendingLoyaltyEarn: {
          phone: cleanPhone,
          customerName: args.customerName,
          orderNumber: args.orderNumber,
          orderTotalPaise: args.orderTotalPaise,
          entries: deferredEarnEntries.map((e) => ({
            ruleId: e.ruleId,
            ruleName: e.ruleName,
            points: e.points,
          })),
          createdAt: now,
        },
      } as any);
    }

    return {
      success: true,
      previousBalance: startingBalance,
      pointsRedeemed: actualRedeemed,
      pointsEarned: totalEarn,
      pendingPointsEarned: totalDeferredEarn,
      newBalance,
    };
  },
});

export const getLoyaltyRedemptionSettings = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);

    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();

    const config = installation?.configuration || {};
    const savedSettings = config.loyaltyRedemptionSettings || null;
    const auditLog = Array.isArray(config.loyaltyAuditLog)
      ? config.loyaltyAuditLog
      : [];

    const members = await ctx.db
      .query("loyalty_members")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const membersWithPoints = members.filter(
      (m) => (m.currentBalance || 0) > 0,
    );
    const totalOutstandingPoints = membersWithPoints.reduce(
      (sum, m) => sum + (m.currentBalance || 0),
      0,
    );

    return {
      isConfigured: Boolean(savedSettings),
      settings: savedSettings,
      auditLog,
      membersWithPointsCount: membersWithPoints.length,
      totalOutstandingPoints,
    };
  },
});

export const saveLoyaltyRedemptionSettings = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    settings: v.any(),
    resetCustomerPoints: v.optional(v.boolean()),
    actionType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();

    const existingInst = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards"),
      )
      .first();

    const existingConfig = existingInst?.configuration || {};
    const wasAlreadyConfigured = Boolean(
      existingConfig.loyaltyRedemptionSettings,
    );
    const shouldResetPoints = Boolean(
      wasAlreadyConfigured && args.resetCustomerPoints,
    );

    let resetCount = 0;
    let resetPointsTotal = 0;

    if (shouldResetPoints) {
      const members = await ctx.db
        .query("loyalty_members")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect();

      for (const member of members) {
        const prevBalance = member.currentBalance || 0;
        if (prevBalance > 0) {
          resetCount += 1;
          resetPointsTotal += prevBalance;
          await ctx.db.patch(member._id, {
            currentBalance: 0,
            updatedAt: now,
          });
          await ctx.db.insert("loyalty_ledger", {
            organizationId: org._id,
            phone: member.phone,
            type: "adjustment",
            points: prevBalance,
            balanceAfter: 0,
            notes: `Master Loyalty Settings ${args.actionType === "reset_defaults" ? "reset to defaults" : "updated"} — points reset to 0`,
            createdAt: now,
          });
        }
      }
    }

    const ratioPts = Number(args.settings?.ratio?.pointsAmount) || 10;
    const ratioVal = Number(args.settings?.ratio?.currencyValue) || 1;
    const sym = args.settings?.ratio?.currencySymbol || "₹";
    const existingAuditLog = Array.isArray(existingConfig.loyaltyAuditLog)
      ? existingConfig.loyaltyAuditLog
      : [];

    const newAuditEntry = {
      id: `audit-${now}`,
      title: !wasAlreadyConfigured
        ? "Master Loyalty Settings Configured"
        : args.actionType === "reset_defaults"
          ? "Master Settings Reset to Defaults"
          : "Master Loyalty Settings Updated",
      summary: !wasAlreadyConfigured
        ? `Initial valuation locked at ${ratioPts} Pts = ${sym}${ratioVal}.`
        : `Updated ratio to ${ratioPts} Pts = ${sym}${ratioVal}. ${
            shouldResetPoints
              ? `Reset ${resetCount} customer account(s) (${resetPointsTotal} pts) to 0.`
              : ""
          }`,
      createdAt: now,
    };

    const nextConfiguration = {
      ...existingConfig,
      setupMode: "configured",
      loyaltyRedemptionSettings: {
        ...args.settings,
        updatedAt: now,
      },
      loyaltyAuditLog: [newAuditEntry, ...existingAuditLog].slice(0, 50),
    };

    if (existingInst) {
      await ctx.db.patch(existingInst._id, {
        status: "live",
        statusText: "Active — Master Settings Locked",
        actionType: "configure",
        isPaid: true,
        configuration: nextConfiguration,
        updatedAt: now,
      });
    } else {
      const listing = await ctx.db
        .query("marketplaceListings")
        .withIndex("by_slug", (q) => q.eq("slug", "prest-loyalty-rewards"))
        .first();
      await ctx.db.insert("marketplaceInstallations", {
        organizationId: org._id,
        listingId: listing?._id as any,
        appSlug: "prest-loyalty-rewards",
        status: "live",
        statusText: "Active — Master Settings Locked",
        actionType: "configure",
        isPaid: true,
        licenseType: "subscription",
        installedAt: now,
        purchasedAt: now,
        installedByUserId: (org as any).adminUserId || "system",
        configuration: nextConfiguration,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Keep loyalty_programs synchronized
    const existingProgram = await ctx.db
      .query("loyalty_programs")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const maxCap =
      args.settings?.orderCap?.mode === "flat"
        ? Number(args.settings?.orderCap?.flatPercent || 20)
        : 35;

    if (existingProgram) {
      await ctx.db.patch(existingProgram._id, {
        redeemRatePoints: ratioPts,
        redeemValueRupees: ratioVal,
        maxDiscountPercent: maxCap,
        setupMode: "configured",
        status: "active",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("loyalty_programs", {
        organizationId: org._id,
        programName: `${org.name} Rewards`,
        currencyName: "Points",
        earnRateRupees: 100,
        earnPoints: 10,
        redeemRatePoints: ratioPts,
        redeemValueRupees: ratioVal,
        maxDiscountPercent: maxCap,
        pointsExpiryDays: 90,
        setupMode: "configured",
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
    }

    return {
      success: true,
      wasAlreadyConfigured,
      resetCount,
      resetPointsTotal,
    };
  },
});

export const listStoreCustomers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);

    const [members, orgOrders, allCustomers] = await Promise.all([
      ctx.db
        .query("loyalty_members")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db
        .query("orders")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
      ctx.db.query("customers").collect(),
    ]);

    const directoryMap = new Map<
      string,
      {
        phoneKey: string;
        phone: string;
        name: string;
        email?: string;
        ordersCount: number;
        pointsBalance: number;
      }
    >();

    const upsertEntry = (
      rawPhone: string | undefined,
      updates: {
        name?: string;
        email?: string;
        ordersDelta?: number;
        pointsBalance?: number;
      },
    ) => {
      const key = rawPhone ? normalizePhoneKey(rawPhone) : "";
      if (!key || key.length < 7) return;
      const existing = directoryMap.get(key);
      const cleanName = (updates.name || "").trim();
      const validName =
        cleanName &&
        cleanName.toLowerCase() !== "valued diner" &&
        cleanName.toLowerCase() !== "guest"
          ? cleanName
          : "";

      if (existing) {
        if (validName && existing.name === "Valued Guest") {
          existing.name = validName;
        } else if (
          validName &&
          existing.name.length < validName.length &&
          !existing.name.includes(" ")
        ) {
          existing.name = validName;
        }
        if (updates.email && !existing.email) {
          existing.email = updates.email;
        }
        if (updates.ordersDelta) {
          existing.ordersCount += updates.ordersDelta;
        }
        if (updates.pointsBalance !== undefined) {
          existing.pointsBalance = Math.max(
            existing.pointsBalance,
            updates.pointsBalance,
          );
        }
      } else {
        directoryMap.set(key, {
          phoneKey: key,
          phone: (rawPhone || key).trim(),
          name: validName || "Valued Guest",
          email: updates.email,
          ordersCount: updates.ordersDelta || 0,
          pointsBalance: updates.pointsBalance || 0,
        });
      }
    };

    for (const c of allCustomers) {
      if (c.deletedAt !== undefined) continue;
      const fullName = `${c.firstName || ""} ${c.lastName || ""}`.trim();
      upsertEntry(c.phone, { name: fullName, email: c.email });
    }

    for (const m of members) {
      upsertEntry(m.phone, {
        name: m.customerName,
        pointsBalance: m.currentBalance || 0,
      });
    }

    for (const o of orgOrders) {
      if (o.isRejected) continue;
      if (!o.customerPhone) continue;
      upsertEntry(o.customerPhone, {
        name: o.customerName,
        email: o.customerEmail,
        ordersDelta: 1,
      });
    }

    return Array.from(directoryMap.values()).sort((a, b) => {
      if (a.name === "Valued Guest" && b.name !== "Valued Guest") return 1;
      if (b.name === "Valued Guest" && a.name !== "Valued Guest") return -1;
      return (
        a.name.localeCompare(b.name) || a.phoneKey.localeCompare(b.phoneKey)
      );
    });
  },
});

async function autoPauseCappedRulesInternal(
  ctx: MutationCtx,
  organizationId: any,
  ruleIds: any[],
  now: number,
) {
  if (!ruleIds.length) return;
  const orgLedger = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_org", (q) => q.eq("organizationId", organizationId))
    .collect();

  for (const tRuleId of ruleIds) {
    if (!tRuleId) continue;
    const ruleDoc: any = await ctx.db.get(tRuleId);
    const limits = ruleDoc?.limits;
    if (ruleDoc && ruleDoc.status === "active" && limits) {
      const capOrders =
        limits.unlimitedOrders === false &&
        limits.maxTotalOrders !== undefined &&
        limits.maxTotalOrders !== ""
          ? Number(limits.maxTotalOrders)
          : null;
      const capPts =
        limits.unlimitedPoints === false &&
        limits.maxTotalPoints !== undefined &&
        limits.maxTotalPoints !== ""
          ? Number(limits.maxTotalPoints)
          : null;
      if (capOrders !== null || capPts !== null) {
        let earnOrders = 0;
        let earnPtsSum = 0;
        for (const entry of orgLedger) {
          if (String(entry.ruleId || "") !== String(tRuleId)) continue;
          if (entry.type === "earn") {
            earnOrders += 1;
            earnPtsSum += entry.points || 0;
          } else if (
            entry.type === "adjustment" &&
            entry.orderId &&
            (entry.points || 0) < 0
          ) {
            earnPtsSum = Math.max(0, earnPtsSum + (entry.points || 0));
          }
        }
        if (
          (capOrders !== null && earnOrders >= capOrders) ||
          (capPts !== null && earnPtsSum >= capPts)
        ) {
          await ctx.db.patch(ruleDoc._id, {
            status: "paused",
            updatedAt: now,
          });
        }
      }
    }
  }
}

/** Settles deferred loyalty points when a Pay Later / Pending order is marked Paid. */
export async function settlePendingLoyaltyEarnForOrderInternal(
  ctx: MutationCtx,
  orderId: any,
) {
  const orderDoc: any = await ctx.db.get(orderId);
  if (!orderDoc || orderDoc.isRejected || orderDoc.paymentStatus !== "Paid") {
    return { settled: false, pointsEarned: 0 };
  }

  const existingOrderLedger = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_order", (q) => q.eq("orderId", orderId))
    .collect();

  const pending = orderDoc.pendingLoyaltyEarn;
  if (
    !pending ||
    !Array.isArray(pending.entries) ||
    pending.entries.length === 0
  ) {
    const summary = summarizeOrderLoyaltyLedger(existingOrderLedger);
    const restoreBuckets = summary.buckets.filter(
      (b) => b.grossEarned > 0 && b.alreadyReversed > 0,
    );
    const cleanRestorePhone = normalizePhoneKey(
      orderDoc.customerPhone || summary.phone || "",
    );
    if (restoreBuckets.length === 0 || !cleanRestorePhone) {
      return { settled: false, pointsEarned: 0 };
    }
    const totalRestore = restoreBuckets.reduce(
      (sum, b) => sum + b.alreadyReversed,
      0,
    );
    const member = await ctx.db
      .query("loyalty_members")
      .withIndex("by_org_and_phone", (q) =>
        q
          .eq("organizationId", orderDoc.organizationId)
          .eq("phone", cleanRestorePhone),
      )
      .first();
    if (!member || totalRestore <= 0) {
      return { settled: false, pointsEarned: 0 };
    }
    const now = Date.now();
    let runningBal = member.currentBalance || 0;
    for (let idx = 0; idx < restoreBuckets.length; idx++) {
      const b = restoreBuckets[idx];
      runningBal += b.alreadyReversed;
      await ctx.db.insert("loyalty_ledger", {
        organizationId: orderDoc.organizationId,
        orderId,
        phone: cleanRestorePhone,
        type: "adjustment",
        points: b.alreadyReversed,
        ruleId: b.ruleId,
        ruleName: b.ruleName,
        balanceAfter: runningBal,
        notes: `Re-awarded ${b.alreadyReversed} pts${b.ruleName ? ` (${b.ruleName})` : ""} after order ${orderDoc.orderNumber || ""} was re-paid`,
        createdAt: now + idx,
      });
    }
    await ctx.db.patch(member._id, {
      currentBalance: runningBal,
      totalEarned: (member.totalEarned || 0) + totalRestore,
      updatedAt: now,
    });
    return {
      settled: true,
      pointsEarned: totalRestore,
      newBalance: runningBal,
    };
  }

  const alreadyEarnedRuleKeys = new Set(
    existingOrderLedger
      .filter((e) => e.type === "earn")
      .map(
        (e) => `${e.ruleId ? String(e.ruleId) : "none"}::${e.ruleName || ""}`,
      ),
  );

  const cleanPhone = normalizePhoneKey(
    pending.phone || orderDoc.customerPhone || "",
  );
  if (!cleanPhone) {
    await ctx.db.patch(orderId, { pendingLoyaltyEarn: undefined } as any);
    return { settled: false, pointsEarned: 0 };
  }

  const validEntries = pending.entries
    .map((e: any) => ({
      ruleId: e.ruleId,
      ruleName: e.ruleName,
      points: Math.max(0, Math.floor(e.points || 0)),
    }))
    .filter(
      (e: any) =>
        e.points > 0 &&
        !alreadyEarnedRuleKeys.has(
          `${e.ruleId ? String(e.ruleId) : "none"}::${e.ruleName || ""}`,
        ),
    );

  const totalEarn = validEntries.reduce(
    (sum: number, e: any) => sum + e.points,
    0,
  );
  if (totalEarn <= 0) {
    await ctx.db.patch(orderId, { pendingLoyaltyEarn: undefined } as any);
    return { settled: false, pointsEarned: 0 };
  }

  const now = Date.now();
  const member = await ctx.db
    .query("loyalty_members")
    .withIndex("by_org_and_phone", (q) =>
      q.eq("organizationId", orderDoc.organizationId).eq("phone", cleanPhone),
    )
    .first();

  const startingBalance = member ? member.currentBalance : 0;
  const newBalance = startingBalance + totalEarn;

  if (member) {
    await ctx.db.patch(member._id, {
      customerName:
        pending.customerName || orderDoc.customerName || member.customerName,
      currentBalance: newBalance,
      totalEarned: (member.totalEarned || 0) + totalEarn,
      updatedAt: now,
    });
  } else {
    await ctx.db.insert("loyalty_members", {
      organizationId: orderDoc.organizationId,
      phone: cleanPhone,
      customerName: pending.customerName || orderDoc.customerName,
      currentBalance: newBalance,
      totalEarned: totalEarn,
      totalRedeemed: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  let runningBal = startingBalance;
  for (let idx = 0; idx < validEntries.length; idx++) {
    const entry = validEntries[idx];
    runningBal += entry.points;
    await ctx.db.insert("loyalty_ledger", {
      organizationId: orderDoc.organizationId,
      orderId,
      phone: cleanPhone,
      type: "earn",
      points: entry.points,
      currencyValue: pending.orderTotalPaise ?? orderDoc.totalAmount,
      ruleId: entry.ruleId,
      ruleName: entry.ruleName,
      balanceAfter: runningBal,
      notes: `Earned ${entry.points} pts${entry.ruleName ? ` (${entry.ruleName})` : ""} upon payment of order ${pending.orderNumber || orderDoc.orderNumber || ""}`,
      createdAt: now + 1 + idx,
    });
  }

  await ctx.db.patch(orderId, { pendingLoyaltyEarn: undefined } as any);

  const touchedRuleIds = Array.from(
    new Set(validEntries.map((e: any) => e.ruleId).filter(Boolean)),
  );
  await autoPauseCappedRulesInternal(
    ctx,
    orderDoc.organizationId,
    touchedRuleIds,
    now,
  );

  return { settled: true, pointsEarned: totalEarn, newBalance };
}

interface RuleEarnBucket {
  key: string;
  ruleId?: any;
  ruleName?: string;
  grossEarned: number;
  alreadyReversed: number;
}

function summarizeOrderLoyaltyLedger(orderLedger: any[]) {
  const buckets = new Map<string, RuleEarnBucket>();
  let grossBurned = 0;
  let alreadyRestoredBurn = 0;
  let phone = "";

  for (const entry of orderLedger) {
    if (!phone && entry.phone) phone = entry.phone;
    if (entry.type === "earn") {
      const key = `${entry.ruleId ? String(entry.ruleId) : "none"}::${entry.ruleName || ""}`;
      const prev = buckets.get(key) || {
        key,
        ruleId: entry.ruleId,
        ruleName: entry.ruleName,
        grossEarned: 0,
        alreadyReversed: 0,
      };
      prev.grossEarned += Math.max(0, entry.points || 0);
      buckets.set(key, prev);
    } else if (entry.type === "adjustment") {
      const pts = entry.points || 0;
      if (pts < 0) {
        const key = `${entry.ruleId ? String(entry.ruleId) : "none"}::${entry.ruleName || ""}`;
        const prev = buckets.get(key) || {
          key,
          ruleId: entry.ruleId,
          ruleName: entry.ruleName,
          grossEarned: 0,
          alreadyReversed: 0,
        };
        prev.alreadyReversed += Math.abs(pts);
        buckets.set(key, prev);
      } else if (pts > 0) {
        if (entry.ruleId || entry.ruleName) {
          const key = `${entry.ruleId ? String(entry.ruleId) : "none"}::${entry.ruleName || ""}`;
          const prev = buckets.get(key);
          if (prev) {
            prev.alreadyReversed = Math.max(0, prev.alreadyReversed - pts);
          }
        } else {
          alreadyRestoredBurn += pts;
        }
      }
    } else if (entry.type === "burn") {
      grossBurned += Math.max(0, entry.points || 0);
    }
  }

  return {
    buckets: Array.from(buckets.values()),
    grossBurned,
    alreadyRestoredBurn,
    burnToRestore: Math.max(0, grossBurned - alreadyRestoredBurn),
    phone,
  };
}

async function applyOrderReversalAdjustments(
  ctx: MutationCtx,
  params: {
    orderDoc: any;
    cleanPhone: string;
    burnToRestore: number;
    deductions: Array<{ ruleId?: any; ruleName?: string; points: number }>;
    restoreNote: string;
    deductNotePrefix: string;
  },
) {
  const {
    orderDoc,
    cleanPhone,
    burnToRestore,
    deductions,
    restoreNote,
    deductNotePrefix,
  } = params;
  const positiveDeductions = deductions.filter((d) => d.points > 0);
  if (burnToRestore <= 0 && positiveDeductions.length === 0) {
    return { restoredBurn: 0, deductedEarn: 0 };
  }

  const member = await ctx.db
    .query("loyalty_members")
    .withIndex("by_org_and_phone", (q) =>
      q.eq("organizationId", orderDoc.organizationId).eq("phone", cleanPhone),
    )
    .first();

  if (!member) {
    return { restoredBurn: 0, deductedEarn: 0 };
  }

  const now = Date.now();
  let runningBal = member.currentBalance || 0;
  let actualRestoredBurn = 0;

  if (burnToRestore > 0) {
    actualRestoredBurn = burnToRestore;
    runningBal += actualRestoredBurn;
    await ctx.db.insert("loyalty_ledger", {
      organizationId: orderDoc.organizationId,
      orderId: orderDoc._id,
      phone: cleanPhone,
      type: "adjustment",
      points: actualRestoredBurn,
      balanceAfter: runningBal,
      notes: restoreNote,
      createdAt: now,
    });
  }

  let totalDeductedEarn = 0;
  for (let idx = 0; idx < positiveDeductions.length; idx++) {
    const d = positiveDeductions[idx];
    const actualDeduct = Math.min(runningBal, d.points);
    if (actualDeduct <= 0) continue;
    runningBal -= actualDeduct;
    totalDeductedEarn += actualDeduct;
    await ctx.db.insert("loyalty_ledger", {
      organizationId: orderDoc.organizationId,
      orderId: orderDoc._id,
      phone: cleanPhone,
      type: "adjustment",
      points: -actualDeduct,
      ruleId: d.ruleId,
      ruleName: d.ruleName,
      balanceAfter: runningBal,
      notes: `${deductNotePrefix}${d.ruleName ? ` (${d.ruleName})` : ""}`,
      createdAt: now + 1 + idx,
    });
  }

  if (actualRestoredBurn > 0 || totalDeductedEarn > 0) {
    await ctx.db.patch(member._id, {
      currentBalance: Math.max(0, runningBal),
      totalEarned: Math.max(0, (member.totalEarned || 0) - totalDeductedEarn),
      totalRedeemed: Math.max(
        0,
        (member.totalRedeemed || 0) - actualRestoredBurn,
      ),
      updatedAt: now,
    });
  }

  return { restoredBurn: actualRestoredBurn, deductedEarn: totalDeductedEarn };
}

/**
 * Reconciles loyalty points when an order is cancelled/rejected or when items are removed/reduced
 * (Step 4 Guardrail: Do Not Give Points on Cancelled Orders).
 */
export async function reconcileOrderLoyaltyOnCancelOrItemChangeInternal(
  ctx: MutationCtx,
  params: {
    orderId: any;
    mode: "cancel" | "items_modified";
    reason?: string;
  },
) {
  const orderDoc: any = await ctx.db.get(params.orderId);
  if (!orderDoc) return { reversed: 0, restored: 0 };

  const orderItems =
    params.mode === "items_modified"
      ? await ctx.db
          .query("orderItems")
          .withIndex("by_order", (q) => q.eq("orderId", orderDoc._id))
          .collect()
      : [];

  const effectiveMode: "cancel" | "items_modified" =
    params.mode === "items_modified" && orderItems.length === 0
      ? "cancel"
      : params.mode;

  const orderLedger = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_order", (q) => q.eq("orderId", orderDoc._id))
    .collect();

  const summary = summarizeOrderLoyaltyLedger(orderLedger);
  const cleanPhone = normalizePhoneKey(
    orderDoc.customerPhone ||
      orderDoc.pendingLoyaltyEarn?.phone ||
      summary.phone ||
      "",
  );

  // Full cancellation/rejection: clear deferred pending earn & reverse all eligible rules + restore burn
  if (effectiveMode === "cancel") {
    if (orderDoc.pendingLoyaltyEarn) {
      const pendingEntries = Array.isArray(orderDoc.pendingLoyaltyEarn.entries)
        ? orderDoc.pendingLoyaltyEarn.entries
        : [];
      const keptPending: any[] = [];
      for (const pe of pendingEntries) {
        const rDoc: any = pe.ruleId ? await ctx.db.get(pe.ruleId) : null;
        if (rDoc?.conditions?.excludeCancelledOrders === false) {
          keptPending.push(pe);
        }
      }
      await ctx.db.patch(orderDoc._id, {
        pendingLoyaltyEarn:
          keptPending.length > 0
            ? { ...orderDoc.pendingLoyaltyEarn, entries: keptPending }
            : undefined,
      } as any);
    }

    if (!cleanPhone) return { reversed: 0, restored: 0 };

    const deductions: Array<{
      ruleId?: any;
      ruleName?: string;
      points: number;
    }> = [];
    for (const bucket of summary.buckets) {
      const remaining = Math.max(
        0,
        bucket.grossEarned - bucket.alreadyReversed,
      );
      if (remaining <= 0) continue;
      const ruleDoc: any = bucket.ruleId
        ? await ctx.db.get(bucket.ruleId)
        : null;
      if (ruleDoc?.conditions?.excludeCancelledOrders !== false) {
        deductions.push({
          ruleId: bucket.ruleId,
          ruleName: bucket.ruleName,
          points: remaining,
        });
      }
    }

    const res = await applyOrderReversalAdjustments(ctx, {
      orderDoc,
      cleanPhone,
      burnToRestore: summary.burnToRestore,
      deductions,
      restoreNote: `Restored ${summary.burnToRestore} redeemed pts on cancelled order ${orderDoc.orderNumber || ""}${params.reason ? ` (${params.reason})` : ""}`,
      deductNotePrefix: `Reversed earned pts on cancelled order ${orderDoc.orderNumber || ""}`,
    });
    return { reversed: res.deductedEarn, restored: res.restoredBurn };
  }

  // Partial item deletion / quantity reduction: recalculate points against remaining orderItems
  if (!cleanPhone) return { reversed: 0, restored: 0 };

  const org = await ctx.db.get(orderDoc.organizationId);
  const member = await ctx.db
    .query("loyalty_members")
    .withIndex("by_org_and_phone", (q) =>
      q.eq("organizationId", orderDoc.organizationId).eq("phone", cleanPhone),
    )
    .first();

  const resolvedCartItems = await resolveCartItemsCategories(
    ctx,
    orderItems.map((it: any) => ({
      itemId: String(it.itemId),
      lineTotalPaise: it.totalPrice || 0,
    })),
  );

  // Check if customer had earned orders BEFORE this order (excluding this orderId)
  const phoneLedger = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_org_and_phone", (q) =>
      q.eq("organizationId", orderDoc.organizationId).eq("phone", cleanPhone),
    )
    .collect();
  const hasPriorEarnedExcludingThisOrder = phoneLedger.some(
    (e) =>
      e.type === "earn" && String(e.orderId || "") !== String(orderDoc._id),
  );

  const evalCtx: LoyaltyCheckoutEvalContext = {
    subtotalRupees: (orderDoc.subTotal || 0) / 100,
    billTotalRupees: (orderDoc.totalAmount || 0) / 100,
    discountRupees: (orderDoc.discountAmount || 0) / 100,
    taxRupees: (orderDoc.taxTotal || 0) / 100,
    hasExistingMember: Boolean(member),
    hasPriorEarnedOrders: hasPriorEarnedExcludingThisOrder,
    customerPhone: cleanPhone,
    orderType: orderDoc.orderType,
    channel: orderDoc.orderSource === "qr" ? "qr" : "cashier",
    hasDiscountApplied: (orderDoc.discountAmount || 0) > 0,
    cartItems: resolvedCartItems,
    nowMs: orderDoc.createdAt || Date.now(),
    orgTimeZone: (org as any)?.organizationTimeZone,
  };

  // Re-evaluate deferred pendingLoyaltyEarn entries if still pending payment
  if (
    orderDoc.pendingLoyaltyEarn &&
    Array.isArray(orderDoc.pendingLoyaltyEarn.entries)
  ) {
    const updatedPending: any[] = [];
    for (const pe of orderDoc.pendingLoyaltyEarn.entries) {
      const ruleDoc: any = pe.ruleId ? await ctx.db.get(pe.ruleId) : null;
      if (!ruleDoc || ruleDoc.conditions?.excludeCancelledOrders === false) {
        if ((pe.points || 0) > 0) updatedPending.push(pe);
        continue;
      }
      const recalculated = evaluateLoyaltyRulePoints(ruleDoc, evalCtx);
      const nextPts = Math.min(pe.points || 0, Math.max(0, recalculated));
      if (nextPts > 0) {
        updatedPending.push({ ...pe, points: nextPts });
      }
    }
    await ctx.db.patch(orderDoc._id, {
      pendingLoyaltyEarn:
        updatedPending.length > 0
          ? {
              ...orderDoc.pendingLoyaltyEarn,
              orderTotalPaise: orderDoc.totalAmount,
              entries: updatedPending,
            }
          : undefined,
    } as any);
  }

  // Re-evaluate already credited earn buckets
  const deductions: Array<{ ruleId?: any; ruleName?: string; points: number }> =
    [];
  for (const bucket of summary.buckets) {
    const netSoFar = Math.max(0, bucket.grossEarned - bucket.alreadyReversed);
    if (netSoFar <= 0) continue;
    const ruleDoc: any = bucket.ruleId ? await ctx.db.get(bucket.ruleId) : null;
    if (!ruleDoc || ruleDoc.conditions?.excludeCancelledOrders === false)
      continue;

    const recalculated = evaluateLoyaltyRulePoints(ruleDoc, evalCtx);
    const diff = Math.max(0, netSoFar - Math.max(0, recalculated));
    if (diff > 0) {
      deductions.push({
        ruleId: bucket.ruleId,
        ruleName: bucket.ruleName,
        points: diff,
      });
    }
  }

  const res = await applyOrderReversalAdjustments(ctx, {
    orderDoc,
    cleanPhone,
    burnToRestore: 0,
    deductions,
    restoreNote: "",
    deductNotePrefix: `Adjusted pts after item cancellation on order ${orderDoc.orderNumber || ""}`,
  });

  return { reversed: res.deductedEarn, restored: 0 };
}

/**
 * Reconciles loyalty points when a payment refund is recorded
 * (Step 4 Guardrail: Take Back Points If an Order Is Refunded).
 */
export async function reconcileOrderLoyaltyOnRefundInternal(
  ctx: MutationCtx,
  params: {
    orderId: any;
    totalCredit: number;
    totalDebit: number;
    nextPaymentStatus: string;
  },
) {
  if (
    params.nextPaymentStatus !== "Refunded" &&
    params.nextPaymentStatus !== "Partially Refunded"
  ) {
    return { reversed: 0, restored: 0 };
  }

  const orderDoc: any = await ctx.db.get(params.orderId);
  if (!orderDoc) return { reversed: 0, restored: 0 };

  const isFullRefund =
    params.nextPaymentStatus === "Refunded" ||
    params.totalCredit <= 0 ||
    params.totalDebit >= params.totalCredit;

  if (isFullRefund && orderDoc.pendingLoyaltyEarn) {
    await ctx.db.patch(orderDoc._id, { pendingLoyaltyEarn: undefined } as any);
  }

  const orderLedger = await ctx.db
    .query("loyalty_ledger")
    .withIndex("by_order", (q) => q.eq("orderId", orderDoc._id))
    .collect();

  const summary = summarizeOrderLoyaltyLedger(orderLedger);
  const cleanPhone = normalizePhoneKey(
    orderDoc.customerPhone ||
      orderDoc.pendingLoyaltyEarn?.phone ||
      summary.phone ||
      "",
  );
  if (!cleanPhone) return { reversed: 0, restored: 0 };

  const netPaid = Math.max(0, params.totalCredit - params.totalDebit);
  const orderTotal = Math.max(0, orderDoc.totalAmount || 0);
  const refundRatio = isFullRefund
    ? 1
    : orderTotal > 0
      ? Math.min(1, Math.max(0, (orderTotal - netPaid) / orderTotal))
      : Math.min(1, Math.max(0, params.totalDebit / params.totalCredit));
  const paidRatio = Math.max(0, 1 - refundRatio);
  const org = paidRatio > 0 && paidRatio < 1 ? await ctx.db.get(orderDoc.organizationId) : null;
  let cachedScaledCartItems: any[] | undefined = undefined;

  const deductions: Array<{ ruleId?: any; ruleName?: string; points: number }> =
    [];
  for (const bucket of summary.buckets) {
    if (bucket.grossEarned <= 0) continue;
    const ruleDoc: any = bucket.ruleId ? await ctx.db.get(bucket.ruleId) : null;
    if (ruleDoc?.conditions?.refundDeduction === false) continue;

    const isTieredOrThresholdRule = Boolean(
      ruleDoc &&
        (ruleDoc.actionType === "first-order" ||
          ruleDoc.actionType === "special-days" ||
          (ruleDoc.actionType === "amount" &&
            ruleDoc.actionConfig?.spendingMode !== "single")),
    );

    let targetTotalClawback: number;
    if (refundRatio >= 1) {
      targetTotalClawback = bucket.grossEarned;
    } else if (isTieredOrThresholdRule) {
      if (
        cachedScaledCartItems === undefined &&
        ruleDoc.orderScope?.menuScopeMode &&
        ruleDoc.orderScope.menuScopeMode !== "all"
      ) {
        const orderItems = await ctx.db
          .query("orderItems")
          .withIndex("by_order", (q) => q.eq("orderId", orderDoc._id))
          .collect();
        cachedScaledCartItems = await resolveCartItemsCategories(
          ctx,
          orderItems.map((it: any) => ({
            itemId: String(it.itemId),
            lineTotalPaise: Math.round((it.totalPrice || 0) * paidRatio),
          })),
        );
      }
      const recalculatedPts = evaluateLoyaltyRulePoints(ruleDoc, {
        subtotalRupees: ((orderDoc.subTotal || 0) / 100) * paidRatio,
        billTotalRupees: netPaid / 100,
        discountRupees: 0,
        taxRupees: ((orderDoc.taxTotal || 0) / 100) * paidRatio,
        hasExistingMember: true,
        hasPriorEarnedOrders:
          ruleDoc.customerSegment === "first_time" ? false : true,
        customerPhone: cleanPhone,
        orderType: orderDoc.orderType,
        channel: orderDoc.orderSource === "qr" ? "qr" : "cashier",
        hasDiscountApplied: (orderDoc.discountAmount || 0) > 0,
        cartItems: cachedScaledCartItems,
        nowMs: orderDoc.createdAt || Date.now(),
        orgTimeZone: (org as any)?.organizationTimeZone,
      });
      const keptPts = Math.min(bucket.grossEarned, Math.max(0, recalculatedPts));
      targetTotalClawback = Math.max(0, bucket.grossEarned - keptPts);
    } else {
      targetTotalClawback = Math.floor(bucket.grossEarned * refundRatio);
    }
    const additionalDeduct = Math.max(
      0,
      targetTotalClawback - bucket.alreadyReversed,
    );
    if (additionalDeduct > 0) {
      deductions.push({
        ruleId: bucket.ruleId,
        ruleName: bucket.ruleName,
        points: additionalDeduct,
      });
    }
  }

  const burnRestore = isFullRefund ? summary.burnToRestore : 0;
  const res = await applyOrderReversalAdjustments(ctx, {
    orderDoc,
    cleanPhone,
    burnToRestore: burnRestore,
    deductions,
    restoreNote: `Restored ${burnRestore} redeemed pts on refunded order ${orderDoc.orderNumber || ""}`,
    deductNotePrefix: `${isFullRefund ? "Refunded" : "Partially refunded"} pts clawback on order ${orderDoc.orderNumber || ""}`,
  });

  return { reversed: res.deductedEarn, restored: res.restoredBurn };
}

// ============================================================================
// LOYALTY BURNING DOMAIN (REWARDS CATALOG, LIFECYCLE & ANALYTICS)
// ============================================================================

const passThemeValidator = v.union(
  v.literal("noir"),
  v.literal("amber"),
  v.literal("emerald"),
  v.literal("navy"),
);

const burnRewardCategoryValidator = v.union(
  v.literal("item_redemption"),
  v.literal("discount_reward"),
);

const itemSelectionModeValidator = v.union(
  v.literal("specific_item"),
  v.literal("from_category"),
  v.literal("multi_choice_bundle"),
);

const visualAssetSourceValidator = v.union(
  v.literal("pos_item_photo"),
  v.literal("custom_banner"),
);

const discountModeValidator = v.union(
  v.literal("percentage"),
  v.literal("flat"),
);

const discountScopeValidator = v.union(
  v.literal("entire_folio"),
  v.literal("specific_categories"),
);

const burnStatusValidator = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("scheduled"),
  v.literal("paused"),
  v.literal("ended"),
  v.literal("archived"),
);

const burnStatusFilterValidator = v.union(
  v.literal("all"),
  v.literal("active"),
  v.literal("scheduled"),
  v.literal("paused"),
  v.literal("draft"),
  v.literal("ended"),
);

const burnRewardDocFields = {
  _id: v.id("loyalty_burn_rewards"),
  _creationTime: v.number(),
  organizationId: v.id("organizations"),
  title: v.string(),
  description: v.optional(v.string()),
  badgeLabel: v.optional(v.string()),
  passTheme: v.optional(passThemeValidator),
  rewardCategory: burnRewardCategoryValidator,
  itemSelectionMode: v.optional(itemSelectionModeValidator),
  selectedItemIds: v.optional(v.array(v.string())),
  selectedCategoryNames: v.optional(v.array(v.string())),
  bundlePickCount: v.optional(v.number()),
  visualAssetSource: v.optional(visualAssetSourceValidator),
  customAssetUrl: v.optional(v.string()),
  discountMode: v.optional(discountModeValidator),
  discountValue: v.optional(v.number()),
  hasMaxCap: v.optional(v.boolean()),
  maxDiscountCap: v.optional(v.number()),
  minSpendAmount: v.optional(v.number()),
  discountScope: v.optional(discountScopeValidator),
  eligibleCategories: v.optional(v.array(v.string())),
  pointsCost: v.optional(v.number()),
  currentStep: v.number(),
  status: burnStatusValidator,
  unlimitedClaims: v.optional(v.boolean()),
  maxTotalClaims: v.optional(v.number()),
  resetCadence: v.optional(v.string()),
  scheduledStartAt: v.optional(v.number()),
  scheduledEndAt: v.optional(v.number()),
  audienceSegment: v.optional(v.string()),
  limits: v.optional(v.any()),
  createdAt: v.number(),
  updatedAt: v.number(),
  archivedAt: v.optional(v.number()),
};

const burnRewardDocValidator = v.object(burnRewardDocFields);

type BurnRewardStatus = Doc<"loyalty_burn_rewards">["status"];

function resolveEffectiveBurnRewardStatus(
  reward: Doc<"loyalty_burn_rewards">,
  nowMs: number,
): BurnRewardStatus {
  if (reward.status === "archived") return "archived";
  if (reward.status === "scheduled") {
    if (reward.scheduledEndAt !== undefined && reward.scheduledEndAt < nowMs) {
      return "ended";
    }
    if (
      reward.scheduledStartAt === undefined ||
      reward.scheduledStartAt <= nowMs
    ) {
      return "active";
    }
    return "scheduled";
  }
  if (
    reward.status === "active" &&
    reward.scheduledEndAt !== undefined &&
    reward.scheduledEndAt < nowMs
  ) {
    return "ended";
  }
  return reward.status;
}

function deriveBurnCategoryFromReward(
  reward: Pick<
    Doc<"loyalty_burn_rewards">,
    "rewardCategory" | "itemSelectionMode"
  >,
): { key: string; label: string } {
  if (reward.rewardCategory === "item_redemption") {
    const mode = reward.itemSelectionMode as string | undefined;
    if (mode === "multi_choice_bundle" || mode === "bundle") {
      return { key: "multi_choice_bundle", label: "Multi-Choice Bundle" };
    }
    if (mode === "from_category") {
      return { key: "from_category", label: "From Category" };
    }
    return { key: "item_redemption", label: "Item Redemption" };
  }
  return { key: "discount_reward", label: "Discount Reward" };
}

function resolveBurnCategoryMeta(
  entry: Doc<"loyalty_ledger">,
  reward?: Doc<"loyalty_burn_rewards">,
): { key: string; label: string } {
  const rawCat = (entry.burnCategory || "").trim();
  const normalized = rawCat.toLowerCase();

  if (normalized) {
    if (normalized === "item_redemption") {
      return { key: "item_redemption", label: "Item Redemption" };
    }
    if (normalized === "discount_reward") {
      return { key: "discount_reward", label: "Discount Reward" };
    }
    if (normalized === "specific_item") {
      return { key: "specific_item", label: "Specific Menu Item" };
    }
    if (normalized === "from_category" || normalized === "category") {
      return { key: "from_category", label: "From Category" };
    }
    if (normalized === "multi_choice_bundle" || normalized === "bundle") {
      return { key: "multi_choice_bundle", label: "Multi-Choice Bundle" };
    }
    if (normalized === "flat" || normalized === "flat_amount") {
      return { key: "flat_discount", label: "Flat Discount" };
    }
    if (normalized === "percentage") {
      return { key: "percentage_discount", label: "Percentage Discount" };
    }
    const slugKey = normalized
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    return {
      key: slugKey || "custom_category",
      label: rawCat,
    };
  }

  if (reward) {
    return deriveBurnCategoryFromReward(reward);
  }

  return { key: "pos_points_redemption", label: "POS Bill Points Redemption" };
}

function getZonedDateParts(
  tsMs: number,
  timeZone: string,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatWithTz = (tz: string) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(tsMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: Number(map.hour || 0) % 24,
      minute: Number(map.minute || 0),
      second: Number(map.second || 0),
    };
  };

  try {
    return formatWithTz(timeZone);
  } catch {
    return formatWithTz("UTC");
  }
}

function resolveZonedMidnightMs(
  year: number,
  month1Based: number,
  day: number,
  timeZone: string,
): number {
  const utcGuess = Date.UTC(year, month1Based - 1, day, 0, 0, 0);
  const targetDayKey = year * 10000 + month1Based * 100 + day;
  const toDayKey = (p: { year: number; month: number; day: number }) =>
    p.year * 10000 + p.month * 100 + p.day;

  const computeOffsetMs = (probeMs: number): number => {
    const flooredProbe = Math.floor(probeMs / 1000) * 1000;
    const parts = getZonedDateParts(flooredProbe, timeZone);
    const zonedAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    return zonedAsUtc - flooredProbe;
  };

  const pass1Offset = computeOffsetMs(utcGuess);
  const candidate = utcGuess - pass1Offset;
  const pass2Offset = computeOffsetMs(candidate);
  const result = utcGuess - pass2Offset;

  const resultParts = getZonedDateParts(result, timeZone);
  if (
    toDayKey(resultParts) === targetDayKey &&
    resultParts.hour === 0 &&
    resultParts.minute === 0 &&
    resultParts.second === 0 &&
    toDayKey(getZonedDateParts(result - 1, timeZone)) < targetDayKey
  ) {
    return result;
  }

  // Handle DST transitions occurring at or across midnight (e.g., America/Havana 00:00 -> 01:00)
  // by finding the exact first instant whose local date reaches targetDayKey.
  const HOUR_MS = 60 * 60 * 1000;
  let lo = result - 2 * HOUR_MS;
  let hi = result + 3 * HOUR_MS;
  for (
    let i = 0;
    i < 24 && toDayKey(getZonedDateParts(lo, timeZone)) >= targetDayKey;
    i++
  ) {
    lo -= HOUR_MS;
  }
  for (
    let i = 0;
    i < 24 && toDayKey(getZonedDateParts(hi, timeZone)) < targetDayKey;
    i++
  ) {
    hi += HOUR_MS;
  }
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (toDayKey(getZonedDateParts(mid, timeZone)) >= targetDayKey) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return hi;
}

type NetBurnLedgerEntry = {
  entry: Doc<"loyalty_ledger">;
  origPoints: number;
  netPoints: number;
  netCurrencyValuePaise: number | undefined;
};

async function computeNetBurnEntries(
  ctx: QueryCtx | MutationCtx,
  ledgerEntries: Doc<"loyalty_ledger">[],
  orderCache: Map<string, Doc<"orders"> | null> = new Map(),
): Promise<NetBurnLedgerEntry[]> {
  const rawBurns = ledgerEntries
    .filter((e) => e.type === "burn" && (e.points || 0) > 0)
    .sort(
      (a, b) => a.createdAt - b.createdAt || a._creationTime - b._creationTime,
    );

  if (rawBurns.length === 0) return [];

  // Positive order-linked adjustments with no ruleId represent burn restorations
  // created by reconcileOrderLoyaltyOnCancelOrItemChangeInternal / reconcileOrderLoyaltyOnRefundInternal.
  const restoredByOrderId = new Map<string, number>();
  for (const entry of ledgerEntries) {
    if (
      entry.type === "adjustment" &&
      entry.orderId !== undefined &&
      entry.ruleId === undefined &&
      (entry.points || 0) > 0
    ) {
      const orderKey = String(entry.orderId);
      restoredByOrderId.set(
        orderKey,
        (restoredByOrderId.get(orderKey) || 0) + entry.points,
      );
    }
  }

  const orderIdsToFetch = new Map<string, Id<"orders">>();
  for (const b of rawBurns) {
    if (b.orderId !== undefined) {
      const key = String(b.orderId);
      if (!orderCache.has(key) && !orderIdsToFetch.has(key)) {
        orderIdsToFetch.set(key, b.orderId);
      }
    }
  }
  if (orderIdsToFetch.size > 0) {
    await Promise.all(
      Array.from(orderIdsToFetch.entries()).map(async ([key, orderId]) => {
        const orderDoc = await ctx.db.get(orderId);
        orderCache.set(key, orderDoc);
      }),
    );
  }

  const netBurns: NetBurnLedgerEntry[] = [];
  for (const entry of rawBurns) {
    const origPoints = Math.max(0, entry.points || 0);
    if (origPoints <= 0) continue;

    if (entry.orderId !== undefined) {
      const orderKey = String(entry.orderId);
      const orderDoc = orderCache.get(orderKey) ?? null;
      if (orderDoc?.isRejected === true) {
        continue;
      }

      const availRestore = restoredByOrderId.get(orderKey) || 0;
      const usedRestore = Math.min(origPoints, availRestore);
      restoredByOrderId.set(orderKey, Math.max(0, availRestore - usedRestore));

      const netPoints = Math.max(0, origPoints - usedRestore);
      if (netPoints <= 0) {
        continue;
      }

      const ratio = netPoints / origPoints;
      const netCurrencyValuePaise =
        typeof entry.currencyValue === "number"
          ? entry.currencyValue * ratio
          : undefined;

      netBurns.push({
        entry,
        origPoints,
        netPoints,
        netCurrencyValuePaise,
      });
    } else {
      netBurns.push({
        entry,
        origPoints,
        netPoints: origPoints,
        netCurrencyValuePaise: entry.currencyValue,
      });
    }
  }

  return netBurns;
}

async function markLoyaltyLiveForBurnActivation(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  now: number,
) {
  const existingInst = await ctx.db
    .query("marketplaceInstallations")
    .withIndex("by_org_and_app", (q) =>
      q
        .eq("organizationId", organizationId)
        .eq("appSlug", "prest-loyalty-rewards"),
    )
    .first();

  if (existingInst && existingInst.status !== "uninstalled") {
    await ctx.db.patch(existingInst._id, {
      status: "live",
      statusText: "Installed & Active",
      actionType: "open",
      configuration: {
        ...(existingInst.configuration || {}),
        setupMode: "configured",
      },
      updatedAt: now,
    });
  }

  const existingProgram = await ctx.db
    .query("loyalty_programs")
    .withIndex("by_org", (q) => q.eq("organizationId", organizationId))
    .first();

  if (existingProgram) {
    await ctx.db.patch(existingProgram._id, {
      setupMode: "configured",
      status: "active",
      updatedAt: now,
    });
  }
}

export const listLoyaltyBurnRewards = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(burnStatusFilterValidator),
    nowMs: v.optional(v.number()),
  },
  returns: v.array(
    v.object({
      ...burnRewardDocFields,
      totalClaims: v.number(),
      recentClaims: v.number(),
      totalPointsBurned: v.number(),
    }),
  ),
  handler: async (ctx: QueryCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = args.nowMs ?? Date.now();
    const weekAgoMs = now - 7 * 24 * 60 * 60 * 1000;

    const [rewards, ledgerEntries] = await Promise.all([
      ctx.db
        .query("loyalty_burn_rewards")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .order("desc")
        .collect(),
      ctx.db
        .query("loyalty_ledger")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect(),
    ]);

    const netBurnEntries = await computeNetBurnEntries(ctx, ledgerEntries);

    const activeRewardIdSet = new Set<string>();
    const newestRewardByTitle = new Map<string, Doc<"loyalty_burn_rewards">>();
    for (const reward of rewards) {
      if (reward.status === "archived") continue;
      activeRewardIdSet.add(String(reward._id));
      const normTitle = reward.title.trim().toLowerCase();
      if (!normTitle) continue;
      const existingBest = newestRewardByTitle.get(normTitle);
      if (
        !existingBest ||
        reward.createdAt > existingBest.createdAt ||
        (reward.createdAt === existingBest.createdAt &&
          reward._creationTime > existingBest._creationTime)
      ) {
        newestRewardByTitle.set(normTitle, reward);
      }
    }

    const statsByRewardId = new Map<
      string,
      { totalClaims: number; recentClaims: number; totalPointsBurned: number }
    >();
    for (const { entry, netPoints } of netBurnEntries) {
      let targetRewardId: string | undefined;
      if (entry.burnRewardId !== undefined) {
        targetRewardId = String(entry.burnRewardId);
      } else if (entry.burnRewardTitle) {
        const normEntryTitle = entry.burnRewardTitle.trim().toLowerCase();
        const owner = newestRewardByTitle.get(normEntryTitle);
        if (owner) {
          targetRewardId = String(owner._id);
        }
      }

      if (!targetRewardId || !activeRewardIdSet.has(targetRewardId)) continue;

      const stats = statsByRewardId.get(targetRewardId) ?? {
        totalClaims: 0,
        recentClaims: 0,
        totalPointsBurned: 0,
      };
      stats.totalClaims += 1;
      if (entry.createdAt >= weekAgoMs && entry.createdAt <= now) {
        stats.recentClaims += 1;
      }
      stats.totalPointsBurned += netPoints;
      statsByRewardId.set(targetRewardId, stats);
    }

    const enriched: Array<
      Doc<"loyalty_burn_rewards"> & {
        totalClaims: number;
        recentClaims: number;
        totalPointsBurned: number;
      }
    > = [];

    for (const reward of rewards) {
      if (reward.status === "archived") continue;

      const effectiveStatus = resolveEffectiveBurnRewardStatus(reward, now);
      if (
        args.status &&
        args.status !== "all" &&
        effectiveStatus !== args.status
      ) {
        continue;
      }

      const stats = statsByRewardId.get(String(reward._id)) ?? {
        totalClaims: 0,
        recentClaims: 0,
        totalPointsBurned: 0,
      };

      enriched.push({
        ...reward,
        status: effectiveStatus,
        totalClaims: stats.totalClaims,
        recentClaims: stats.recentClaims,
        totalPointsBurned: stats.totalPointsBurned,
      });
    }

    return enriched;
  },
});

export const getBurnRewardById = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
  },
  returns: v.union(
    v.object({
      ...burnRewardDocFields,
      totalClaimsUsed: v.optional(v.number()),
    }),
    v.null(),
  ),
  handler: async (ctx: QueryCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const doc = await ctx.db.get(args.rewardId);
    if (!doc || String(doc.organizationId) !== String(org._id)) {
      return null;
    }
    const ledgerEntries = await ctx.db
      .query("loyalty_ledger")
      .withIndex("by_burn_reward", (q) => q.eq("burnRewardId", args.rewardId))
      .collect();
    const netBurns = await computeNetBurnEntries(ctx, ledgerEntries);
    return {
      ...doc,
      totalClaimsUsed: netBurns.length,
    };
  },
});

function validateBurnNumericArg(val: number | undefined, fieldLabel: string) {
  if (val !== undefined && (!Number.isFinite(val) || val < 0)) {
    throw new Error(`${fieldLabel} must be a non-negative finite number`);
  }
}

export const saveDraftBurnReward = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.optional(v.id("loyalty_burn_rewards")),
    title: v.string(),
    description: v.optional(v.string()),
    badgeLabel: v.optional(v.string()),
    passTheme: v.optional(passThemeValidator),
    rewardCategory: burnRewardCategoryValidator,
    itemSelectionMode: v.optional(itemSelectionModeValidator),
    selectedItemIds: v.optional(v.array(v.string())),
    selectedCategoryNames: v.optional(v.array(v.string())),
    bundlePickCount: v.optional(v.number()),
    visualAssetSource: v.optional(visualAssetSourceValidator),
    customAssetUrl: v.optional(v.string()),
    discountMode: v.optional(discountModeValidator),
    discountValue: v.optional(v.number()),
    hasMaxCap: v.optional(v.boolean()),
    maxDiscountCap: v.optional(v.number()),
    minSpendAmount: v.optional(v.number()),
    discountScope: v.optional(discountScopeValidator),
    eligibleCategories: v.optional(v.array(v.string())),
    pointsCost: v.optional(v.number()),
    currentStep: v.optional(v.number()),
    unlimitedClaims: v.optional(v.boolean()),
    maxTotalClaims: v.optional(v.number()),
    resetCadence: v.optional(v.string()),
    scheduledStartAt: v.optional(v.number()),
    scheduledEndAt: v.optional(v.number()),
    audienceSegment: v.optional(v.string()),
    limits: v.optional(v.any()),
  },
  returns: v.id("loyalty_burn_rewards"),
  handler: async (
    ctx: MutationCtx,
    args,
  ): Promise<Id<"loyalty_burn_rewards">> => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();
    const cleanTitle = args.title.trim() || "Untitled Burn Reward";

    validateBurnNumericArg(args.pointsCost, "Points cost");
    validateBurnNumericArg(args.discountValue, "Discount value");
    validateBurnNumericArg(args.maxDiscountCap, "Max discount cap");
    validateBurnNumericArg(args.minSpendAmount, "Minimum spend amount");
    validateBurnNumericArg(args.bundlePickCount, "Bundle pick count");
    validateBurnNumericArg(args.maxTotalClaims, "Max total claims");

    const cleanOptionalText = (val: string | undefined): string | undefined => {
      if (val === undefined) return undefined;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    };

    if (args.rewardId) {
      const existing = await ctx.db.get(args.rewardId);
      if (!existing || String(existing.organizationId) !== String(org._id)) {
        throw new Error("Burn reward not found");
      }
      if (existing.status === "archived") {
        throw new Error("Cannot edit an archived reward");
      }

      const patchPayload: Partial<Doc<"loyalty_burn_rewards">> = {
        title: cleanTitle,
        rewardCategory: args.rewardCategory,
        currentStep: args.currentStep ?? existing.currentStep ?? 1,
        updatedAt: now,
      };

      if (args.description !== undefined) {
        patchPayload.description = cleanOptionalText(args.description);
      }
      if (args.badgeLabel !== undefined) {
        patchPayload.badgeLabel = cleanOptionalText(args.badgeLabel);
      }
      if (args.passTheme !== undefined) patchPayload.passTheme = args.passTheme;

      if (args.rewardCategory === "discount_reward") {
        // Explicitly unset all item-redemption fields on category switch or discount edit
        patchPayload.itemSelectionMode = undefined;
        patchPayload.selectedItemIds = undefined;
        patchPayload.selectedCategoryNames = undefined;
        patchPayload.bundlePickCount = undefined;
        patchPayload.visualAssetSource = undefined;
        patchPayload.customAssetUrl = undefined;

        if (args.discountMode !== undefined)
          patchPayload.discountMode = args.discountMode;
        if (args.discountValue !== undefined)
          patchPayload.discountValue = args.discountValue;
        if (args.hasMaxCap !== undefined)
          patchPayload.hasMaxCap = args.hasMaxCap;
        if (args.maxDiscountCap !== undefined) {
          patchPayload.maxDiscountCap = args.maxDiscountCap;
        }
        if (args.minSpendAmount !== undefined) {
          patchPayload.minSpendAmount = args.minSpendAmount;
        }
        if (args.discountScope !== undefined) {
          patchPayload.discountScope = args.discountScope;
        }
        if (args.eligibleCategories !== undefined) {
          patchPayload.eligibleCategories = args.eligibleCategories;
        }

        if (args.hasMaxCap === false || args.discountMode === "flat") {
          patchPayload.maxDiscountCap = undefined;
        }
        if (args.discountScope === "entire_folio") {
          patchPayload.eligibleCategories = undefined;
        }
      } else {
        // Explicitly unset all discount-reward fields on category switch or item edit
        patchPayload.discountMode = undefined;
        patchPayload.discountValue = undefined;
        patchPayload.hasMaxCap = undefined;
        patchPayload.maxDiscountCap = undefined;
        patchPayload.minSpendAmount = undefined;
        patchPayload.discountScope = undefined;
        patchPayload.eligibleCategories = undefined;

        if (args.itemSelectionMode !== undefined) {
          patchPayload.itemSelectionMode = args.itemSelectionMode;
        }
        if (args.selectedItemIds !== undefined) {
          patchPayload.selectedItemIds = args.selectedItemIds;
        }
        if (args.selectedCategoryNames !== undefined) {
          patchPayload.selectedCategoryNames = args.selectedCategoryNames;
        }
        if (args.bundlePickCount !== undefined) {
          patchPayload.bundlePickCount = args.bundlePickCount;
        }
        if (args.visualAssetSource !== undefined) {
          patchPayload.visualAssetSource = args.visualAssetSource;
        }
        if (args.customAssetUrl !== undefined) {
          patchPayload.customAssetUrl = cleanOptionalText(args.customAssetUrl);
        }

        if (args.itemSelectionMode === "specific_item") {
          patchPayload.bundlePickCount = undefined;
        } else if (args.itemSelectionMode === "from_category") {
          patchPayload.selectedItemIds = undefined;
          patchPayload.bundlePickCount = undefined;
        }
      }

      if (args.pointsCost !== undefined)
        patchPayload.pointsCost = args.pointsCost;
      if (args.unlimitedClaims !== undefined) {
        patchPayload.unlimitedClaims = args.unlimitedClaims;
      }
      if (args.maxTotalClaims !== undefined) {
        patchPayload.maxTotalClaims = args.maxTotalClaims;
      }
      if (args.resetCadence !== undefined)
        patchPayload.resetCadence = args.resetCadence;
      if (args.scheduledStartAt !== undefined) {
        patchPayload.scheduledStartAt = args.scheduledStartAt;
      }
      if (args.scheduledEndAt !== undefined) {
        patchPayload.scheduledEndAt = args.scheduledEndAt;
      }
      if (args.audienceSegment !== undefined) {
        patchPayload.audienceSegment = args.audienceSegment;
      }
      if (args.limits !== undefined) patchPayload.limits = args.limits;

      await ctx.db.patch(args.rewardId, patchPayload);
      return args.rewardId;
    }

    const isDiscount = args.rewardCategory === "discount_reward";
    const insertedId = await ctx.db.insert("loyalty_burn_rewards", {
      organizationId: org._id,
      title: cleanTitle,
      description: cleanOptionalText(args.description),
      badgeLabel: cleanOptionalText(args.badgeLabel),
      passTheme: args.passTheme,
      rewardCategory: args.rewardCategory,
      itemSelectionMode: isDiscount ? undefined : args.itemSelectionMode,
      selectedItemIds:
        isDiscount || args.itemSelectionMode === "from_category"
          ? undefined
          : args.selectedItemIds,
      selectedCategoryNames: isDiscount
        ? undefined
        : args.selectedCategoryNames,
      bundlePickCount:
        isDiscount ||
        args.itemSelectionMode === "specific_item" ||
        args.itemSelectionMode === "from_category"
          ? undefined
          : args.bundlePickCount,
      visualAssetSource: isDiscount ? undefined : args.visualAssetSource,
      customAssetUrl: isDiscount
        ? undefined
        : cleanOptionalText(args.customAssetUrl),
      discountMode: isDiscount ? args.discountMode : undefined,
      discountValue: isDiscount ? args.discountValue : undefined,
      hasMaxCap: isDiscount ? args.hasMaxCap : undefined,
      maxDiscountCap:
        isDiscount && args.hasMaxCap !== false && args.discountMode !== "flat"
          ? args.maxDiscountCap
          : undefined,
      minSpendAmount: isDiscount ? args.minSpendAmount : undefined,
      discountScope: isDiscount ? args.discountScope : undefined,
      eligibleCategories:
        isDiscount && args.discountScope !== "entire_folio"
          ? args.eligibleCategories
          : undefined,
      pointsCost: args.pointsCost,
      currentStep: args.currentStep ?? 1,
      status: "draft",
      unlimitedClaims: args.unlimitedClaims,
      maxTotalClaims: args.maxTotalClaims,
      resetCadence: args.resetCadence,
      scheduledStartAt: args.scheduledStartAt,
      scheduledEndAt: args.scheduledEndAt,
      audienceSegment: args.audienceSegment,
      limits: args.limits,
      createdAt: now,
      updatedAt: now,
    });

    return insertedId;
  },
});

export const activateBurnReward = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
    pointsCost: v.optional(v.number()),
  },
  returns: v.object({
    success: v.boolean(),
    rewardId: v.id("loyalty_burn_rewards"),
    status: v.union(v.literal("active"), v.literal("scheduled")),
  }),
  handler: async (ctx: MutationCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const now = Date.now();
    const existing = await ctx.db.get(args.rewardId);
    if (!existing || String(existing.organizationId) !== String(org._id)) {
      throw new Error("Burn reward not found");
    }
    if (existing.status === "archived") {
      throw new Error("Cannot activate an archived reward");
    }
    if (
      args.pointsCost !== undefined &&
      (!Number.isFinite(args.pointsCost) || args.pointsCost <= 0)
    ) {
      throw new Error("Points cost must be greater than 0");
    }
    const effectivePointsCost = args.pointsCost ?? existing.pointsCost;
    if (
      typeof effectivePointsCost !== "number" ||
      !Number.isFinite(effectivePointsCost) ||
      effectivePointsCost <= 0
    ) {
      throw new Error("Points cost must be greater than 0");
    }
    if (
      existing.scheduledEndAt !== undefined &&
      existing.scheduledEndAt <= now
    ) {
      throw new Error(
        "Cannot activate a reward whose scheduled end date is in the past",
      );
    }

    const nextStatus: "active" | "scheduled" =
      existing.scheduledStartAt !== undefined && existing.scheduledStartAt > now
        ? "scheduled"
        : "active";

    await ctx.db.patch(args.rewardId, {
      status: nextStatus,
      currentStep: 6,
      updatedAt: now,
      ...(args.pointsCost !== undefined ? { pointsCost: args.pointsCost } : {}),
    });

    await markLoyaltyLiveForBurnActivation(ctx, org._id, now);

    return {
      success: true,
      rewardId: args.rewardId,
      status: nextStatus,
    };
  },
});

export const toggleBurnRewardStatus = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
    status: v.union(
      v.literal("active"),
      v.literal("paused"),
      v.literal("ended"),
    ),
  },
  returns: v.object({
    success: v.boolean(),
    rewardId: v.id("loyalty_burn_rewards"),
    status: v.union(
      v.literal("active"),
      v.literal("paused"),
      v.literal("ended"),
    ),
  }),
  handler: async (ctx: MutationCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const existing = await ctx.db.get(args.rewardId);
    if (!existing || String(existing.organizationId) !== String(org._id)) {
      throw new Error("Burn reward not found");
    }
    if (existing.status === "archived") {
      throw new Error("Cannot change status of an archived reward");
    }
    if (existing.status === "draft") {
      throw new Error(
        "Cannot toggle status of a draft reward; activate it first",
      );
    }
    if (
      args.status === "active" &&
      (typeof existing.pointsCost !== "number" ||
        !Number.isFinite(existing.pointsCost) ||
        existing.pointsCost <= 0)
    ) {
      throw new Error("Points cost must be greater than 0");
    }

    await ctx.db.patch(args.rewardId, {
      status: args.status,
      updatedAt: Date.now(),
    });

    return {
      success: true,
      rewardId: args.rewardId,
      status: args.status,
    };
  },
});

export const duplicateBurnReward = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
  },
  returns: v.object({
    success: v.boolean(),
    rewardId: v.id("loyalty_burn_rewards"),
  }),
  handler: async (ctx: MutationCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const existing = await ctx.db.get(args.rewardId);
    if (!existing || String(existing.organizationId) !== String(org._id)) {
      throw new Error("Burn reward not found");
    }
    if (existing.status === "archived") {
      throw new Error("Cannot duplicate an archived reward");
    }

    const now = Date.now();
    const newId = await ctx.db.insert("loyalty_burn_rewards", {
      organizationId: org._id,
      title: `${existing.title} (Copy)`,
      description: existing.description,
      badgeLabel: existing.badgeLabel,
      passTheme: existing.passTheme,
      rewardCategory: existing.rewardCategory,
      itemSelectionMode: existing.itemSelectionMode,
      selectedItemIds: existing.selectedItemIds,
      selectedCategoryNames: existing.selectedCategoryNames,
      bundlePickCount: existing.bundlePickCount,
      visualAssetSource: existing.visualAssetSource,
      customAssetUrl: existing.customAssetUrl,
      discountMode: existing.discountMode,
      discountValue: existing.discountValue,
      hasMaxCap: existing.hasMaxCap,
      maxDiscountCap: existing.maxDiscountCap,
      minSpendAmount: existing.minSpendAmount,
      discountScope: existing.discountScope,
      eligibleCategories: existing.eligibleCategories,
      pointsCost: existing.pointsCost,
      currentStep: 1,
      status: "draft",
      unlimitedClaims: existing.unlimitedClaims,
      maxTotalClaims: existing.maxTotalClaims,
      resetCadence: existing.resetCadence,
      scheduledStartAt: existing.scheduledStartAt,
      scheduledEndAt: existing.scheduledEndAt,
      audienceSegment: existing.audienceSegment,
      limits: existing.limits,
      createdAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      rewardId: newId,
    };
  },
});

export const archiveBurnReward = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
  },
  returns: v.object({
    success: v.boolean(),
    rewardId: v.id("loyalty_burn_rewards"),
    status: v.literal("archived"),
  }),
  handler: async (ctx: MutationCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const existing = await ctx.db.get(args.rewardId);
    if (!existing || String(existing.organizationId) !== String(org._id)) {
      throw new Error("Burn reward not found");
    }

    const now = Date.now();
    await ctx.db.patch(args.rewardId, {
      status: "archived",
      archivedAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      rewardId: args.rewardId,
      status: "archived" as const,
    };
  },
});

function resolveOrgBurnPointRatio(
  installation: Doc<"marketplaceInstallations"> | null,
  program: Doc<"loyalty_programs"> | null,
): number {
  const ratioCfg =
    installation?.configuration?.loyaltyRedemptionSettings?.ratio;
  const ratioPts =
    Number(ratioCfg?.pointsAmount) > 0
      ? Number(ratioCfg.pointsAmount)
      : program?.redeemRatePoints && program.redeemRatePoints > 0
        ? program.redeemRatePoints
        : 10;
  const ratioVal =
    Number(ratioCfg?.currencyValue) > 0
      ? Number(ratioCfg.currencyValue)
      : program?.redeemValueRupees && program.redeemValueRupees > 0
        ? program.redeemValueRupees
        : 1;
  return ratioPts > 0 ? ratioVal / ratioPts : 0.1;
}

type EnrichedBurnRedemption = {
  id: string;
  rewardId?: string;
  rewardTitle: string;
  categoryLabel: string;
  pointsBurned: number;
  currencyValue: number;
  customerLabel: string;
  customerPhone: string;
  sourceLabel: string;
  channelKey: "qr" | "cashier";
  orderNumber: string;
  orderTotal: number;
  createdAt: number;
};

async function enrichBurnRedemptions(
  ctx: QueryCtx,
  sourceBurns: NetBurnLedgerEntry[],
  opts: {
    rewardById: Map<string, Doc<"loyalty_burn_rewards">>;
    memberByPhone: Map<string, Doc<"loyalty_members">>;
    pointRatio: number;
    orderCache: Map<string, Doc<"orders"> | null>;
  },
): Promise<EnrichedBurnRedemption[]> {
  const tableCache = new Map<string, Doc<"organizationTables"> | null>();
  const customerNameCache = new Map<string, string>();

  const isUsableCustomerName = (raw?: string | null): string => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    const lower = trimmed.toLowerCase();
    if (
      lower === "guest" ||
      lower === "valued diner" ||
      lower === "valued guest"
    ) {
      return "";
    }
    return trimmed;
  };

  return Promise.all(
    sourceBurns.map(async ({ entry, netPoints, netCurrencyValuePaise }) => {
      let orderDoc: Doc<"orders"> | null = null;
      if (entry.orderId) {
        const orderKey = String(entry.orderId);
        if (opts.orderCache.has(orderKey)) {
          orderDoc = opts.orderCache.get(orderKey) ?? null;
        } else {
          orderDoc = await ctx.db.get(entry.orderId);
          opts.orderCache.set(orderKey, orderDoc);
        }
      }

      let tableDoc: Doc<"organizationTables"> | null = null;
      if (orderDoc?.tableId) {
        const tableKey = String(orderDoc.tableId);
        if (tableCache.has(tableKey)) {
          tableDoc = tableCache.get(tableKey) ?? null;
        } else {
          tableDoc = await ctx.db.get(orderDoc.tableId);
          tableCache.set(tableKey, tableDoc);
        }
      }

      const reward = entry.burnRewardId
        ? opts.rewardById.get(String(entry.burnRewardId))
        : undefined;
      const catMeta = resolveBurnCategoryMeta(entry, reward);
      const rewardTitle =
        entry.burnRewardTitle?.trim() ||
        reward?.title ||
        "Points Bill Redemption";

      const entryCurrencyValue =
        Math.round(
          (typeof netCurrencyValuePaise === "number"
            ? netCurrencyValuePaise / 100
            : netPoints * opts.pointRatio) * 100,
        ) / 100;

      const phoneKey = normalizePhoneKey(
        entry.phone || orderDoc?.customerPhone || "",
      );
      const member = phoneKey ? opts.memberByPhone.get(phoneKey) : undefined;
      let resolvedName =
        isUsableCustomerName(member?.customerName) ||
        isUsableCustomerName(orderDoc?.customerName);

      if (!resolvedName && orderDoc?.customerId) {
        const custDoc = await ctx.db.get(orderDoc.customerId);
        if (custDoc && custDoc.deletedAt === undefined) {
          resolvedName = isUsableCustomerName(
            `${custDoc.firstName || ""} ${custDoc.lastName || ""}`,
          );
        }
      }

      if (!resolvedName && phoneKey) {
        if (customerNameCache.has(phoneKey)) {
          resolvedName = customerNameCache.get(phoneKey) || "";
        } else {
          const candidatePhones = Array.from(
            new Set([
              phoneKey,
              `+91${phoneKey}`,
              `91${phoneKey}`,
              entry.phone.trim(),
            ]),
          ).filter(Boolean);
          let foundName = "";
          for (const candidate of candidatePhones) {
            const cust = await ctx.db
              .query("customers")
              .withIndex("by_phone", (q) => q.eq("phone", candidate))
              .first();
            if (cust && cust.deletedAt === undefined) {
              foundName = isUsableCustomerName(
                `${cust.firstName || ""} ${cust.lastName || ""}`,
              );
              if (foundName) break;
            }
          }
          customerNameCache.set(phoneKey, foundName);
          resolvedName = foundName;
        }
      }

      const customerLabel = resolvedName
        ? member?.tier
          ? `${resolvedName} (${member.tier})`
          : resolvedName
        : phoneKey.length >= 4
          ? `Guest ••••${phoneKey.slice(-4)}`
          : "Guest";

      const rawSource = String(orderDoc?.orderSource || "").toLowerCase();
      const channelKey: "qr" | "cashier" =
        rawSource.includes("qr") || orderDoc?.qrId !== undefined
          ? "qr"
          : "cashier";

      let sourceLabel = "POS Checkout";
      if (orderDoc) {
        const orderSuffix = orderDoc.orderNumber
          ? ` • #${orderDoc.orderNumber}`
          : "";
        if (tableDoc?.tableNumber) {
          sourceLabel = `Table #${tableDoc.tableNumber}${orderSuffix}`;
        } else {
          const channelLabel =
            orderDoc.orderSource || orderDoc.orderType || "POS";
          sourceLabel = `${channelLabel}${orderSuffix}`;
        }
      }

      return {
        id: String(entry._id),
        ...(entry.burnRewardId ? { rewardId: String(entry.burnRewardId) } : {}),
        rewardTitle,
        categoryLabel: catMeta.label,
        pointsBurned: netPoints,
        currencyValue: entryCurrencyValue,
        customerLabel,
        customerPhone: entry.phone || orderDoc?.customerPhone || "",
        sourceLabel,
        channelKey,
        orderNumber: orderDoc?.orderNumber || "",
        orderTotal:
          typeof orderDoc?.totalAmount === "number"
            ? Math.round((orderDoc.totalAmount / 100) * 100) / 100
            : 0,
        createdAt: entry.createdAt,
      };
    }),
  );
}

export const getBurnDashboardMetrics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    range: v.optional(
      v.union(
        v.literal("today"),
        v.literal("7d"),
        v.literal("30d"),
        v.literal("month"),
        v.literal("custom"),
      ),
    ),
    customStartDate: v.optional(v.string()),
    customEndDate: v.optional(v.string()),
    nowMs: v.optional(v.number()),
  },
  returns: v.object({
    activeCount: v.number(),
    scheduledCount: v.number(),
    draftCount: v.number(),
    pausedCount: v.number(),
    endedCount: v.number(),
    totalRewardsCount: v.number(),
    totalClaimed: v.number(),
    previousPeriodClaimed: v.number(),
    claimGrowthPercent: v.number(),
    avgDailyClaims: v.number(),
    totalPointsBurned: v.number(),
    totalReliefCurrencyValue: v.number(),
    categoryBreakdown: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        pointsBurned: v.number(),
        claims: v.number(),
        percentage: v.number(),
      }),
    ),
    recentRedemptions: v.array(
      v.object({
        id: v.string(),
        rewardId: v.optional(v.string()),
        rewardTitle: v.string(),
        categoryLabel: v.string(),
        pointsBurned: v.number(),
        currencyValue: v.number(),
        customerLabel: v.string(),
        sourceLabel: v.string(),
        createdAt: v.number(),
      }),
    ),
    dominantCategory: v.union(
      v.object({
        label: v.string(),
        sharePercent: v.number(),
      }),
      v.null(),
    ),
  }),
  handler: async (ctx: QueryCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const nowMs = args.nowMs ?? Date.now();
    const range = args.range ?? "30d";
    const orgCountry =
      (org as any)?.country || (org as any)?.billingAddress?.country || "";
    const orgTz = resolveIanaTimeZone(
      orgCountry ? getTimezoneForCountry(orgCountry) : undefined,
      org.organizationTimeZone,
    );
    const { windowStartMs, windowEndMs, windowDays, prevWindowStartMs } =
      resolveDashboardDateWindow({
        period: range,
        nowMs,
        orgTz,
        customStartDate: args.customStartDate,
        customEndDate: args.customEndDate,
      });

    const [rewards, ledgerEntries, members, installation, program] =
      await Promise.all([
        ctx.db
          .query("loyalty_burn_rewards")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("loyalty_ledger")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("loyalty_members")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("marketplaceInstallations")
          .withIndex("by_org_and_app", (q) =>
            q
              .eq("organizationId", org._id)
              .eq("appSlug", "prest-loyalty-rewards"),
          )
          .first(),
        ctx.db
          .query("loyalty_programs")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .first(),
      ]);

    let activeCount = 0;
    let scheduledCount = 0;
    let draftCount = 0;
    let pausedCount = 0;
    let endedCount = 0;

    const rewardById = new Map<string, Doc<"loyalty_burn_rewards">>();
    for (const r of rewards) {
      rewardById.set(String(r._id), r);
      if (r.status === "archived") continue;
      const effectiveStatus = resolveEffectiveBurnRewardStatus(r, nowMs);
      if (effectiveStatus === "active") activeCount += 1;
      else if (effectiveStatus === "scheduled") scheduledCount += 1;
      else if (effectiveStatus === "draft") draftCount += 1;
      else if (effectiveStatus === "paused") pausedCount += 1;
      else if (effectiveStatus === "ended") endedCount += 1;
    }
    const totalRewardsCount =
      activeCount + scheduledCount + draftCount + pausedCount + endedCount;

    const pointRatio = resolveOrgBurnPointRatio(installation, program);

    const orderCache = new Map<string, Doc<"orders"> | null>();
    const allNetBurns = await computeNetBurnEntries(
      ctx,
      ledgerEntries,
      orderCache,
    );
    const currentBurns = allNetBurns.filter(
      (b) =>
        b.entry.createdAt >= windowStartMs && b.entry.createdAt <= windowEndMs,
    );
    const prevBurns = allNetBurns.filter(
      (b) =>
        b.entry.createdAt >= prevWindowStartMs &&
        b.entry.createdAt < windowStartMs,
    );

    const totalClaimed = currentBurns.length;
    const previousPeriodClaimed = prevBurns.length;
    const claimGrowthPercent =
      previousPeriodClaimed > 0
        ? Math.round(
            ((totalClaimed - previousPeriodClaimed) / previousPeriodClaimed) *
              1000,
          ) / 10
        : totalClaimed > 0
          ? 100
          : 0;
    const avgDailyClaims =
      totalClaimed > 0 ? Math.round((totalClaimed / windowDays) * 10) / 10 : 0;

    let totalPointsBurned = 0;
    let totalReliefMajorRaw = 0;
    const categoryBuckets = new Map<
      string,
      { key: string; label: string; pointsBurned: number; claims: number }
    >();

    for (const { entry, netPoints, netCurrencyValuePaise } of currentBurns) {
      totalPointsBurned += netPoints;

      const entryReliefMajor =
        typeof netCurrencyValuePaise === "number"
          ? netCurrencyValuePaise / 100
          : netPoints * pointRatio;
      totalReliefMajorRaw += entryReliefMajor;

      const reward = entry.burnRewardId
        ? rewardById.get(String(entry.burnRewardId))
        : undefined;
      const catMeta = resolveBurnCategoryMeta(entry, reward);

      const prevBucket = categoryBuckets.get(catMeta.key);
      if (prevBucket) {
        prevBucket.pointsBurned += netPoints;
        prevBucket.claims += 1;
      } else {
        categoryBuckets.set(catMeta.key, {
          key: catMeta.key,
          label: catMeta.label,
          pointsBurned: netPoints,
          claims: 1,
        });
      }
    }

    const totalReliefCurrencyValue =
      Math.round(totalReliefMajorRaw * 100) / 100;

    const categoryBreakdown = Array.from(categoryBuckets.values())
      .sort(
        (a, b) =>
          b.pointsBurned - a.pointsBurned ||
          b.claims - a.claims ||
          a.label.localeCompare(b.label),
      )
      .map((bucket) => ({
        ...bucket,
        percentage:
          totalPointsBurned > 0
            ? Math.round((bucket.pointsBurned / totalPointsBurned) * 1000) / 10
            : 0,
      }));

    const dominantCategory =
      categoryBreakdown.length > 0 && totalPointsBurned > 0
        ? {
            label: categoryBreakdown[0].label,
            sharePercent: categoryBreakdown[0].percentage,
          }
        : null;

    const memberByPhone = new Map<string, Doc<"loyalty_members">>();
    for (const m of members) {
      memberByPhone.set(normalizePhoneKey(m.phone), m);
    }

    const recentSourceBurns = [...currentBurns]
      .sort(
        (a, b) =>
          b.entry.createdAt - a.entry.createdAt ||
          b.entry._creationTime - a.entry._creationTime,
      )
      .slice(0, 20);

    const enrichedRecent = await enrichBurnRedemptions(ctx, recentSourceBurns, {
      rewardById,
      memberByPhone,
      pointRatio,
      orderCache,
    });
    const recentRedemptions = enrichedRecent.map((item) => ({
      id: item.id,
      ...(item.rewardId ? { rewardId: item.rewardId } : {}),
      rewardTitle: item.rewardTitle,
      categoryLabel: item.categoryLabel,
      pointsBurned: item.pointsBurned,
      currencyValue: item.currencyValue,
      customerLabel: item.customerLabel,
      sourceLabel: item.sourceLabel,
      createdAt: item.createdAt,
    }));

    return {
      activeCount,
      scheduledCount,
      draftCount,
      pausedCount,
      endedCount,
      totalRewardsCount,
      totalClaimed,
      previousPeriodClaimed,
      claimGrowthPercent,
      avgDailyClaims,
      totalPointsBurned,
      totalReliefCurrencyValue,
      categoryBreakdown,
      recentRedemptions,
      dominantCategory,
    };
  },
});

export const resolveBurnAssetUploadUrl = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    storageId: v.id("_storage"),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx: MutationCtx, args) => {
    await resolveStoreOrganization(ctx, args.explicitOrgId);
    return await ctx.storage.getUrl(args.storageId);
  },
});

export const getBurnRewardPerformance = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
    range: v.optional(
      v.union(
        v.literal("today"),
        v.literal("7d"),
        v.literal("30d"),
        v.literal("total"),
      ),
    ),
    nowMs: v.optional(v.number()),
  },
  returns: v.union(
    v.object({
      reward: burnRewardDocValidator,
      pointRatio: v.number(),
      metrics: v.object({
        totalClaims: v.number(),
        allTimeClaims: v.number(),
        uniqueCustomers: v.number(),
        totalPointsBurned: v.number(),
        totalReliefCurrencyValue: v.number(),
        totalLinkedOrderSales: v.number(),
        avgOrderTotal: v.number(),
        avgDailyClaims: v.number(),
      }),
      channelBreakdown: v.array(
        v.object({
          key: v.string(),
          label: v.string(),
          claims: v.number(),
          pointsBurned: v.number(),
          percentage: v.number(),
        }),
      ),
      dailySeries: v.array(
        v.object({
          date: v.string(),
          claims: v.number(),
          pointsBurned: v.number(),
        }),
      ),
      redemptions: v.array(
        v.object({
          id: v.string(),
          rewardTitle: v.string(),
          categoryLabel: v.string(),
          pointsBurned: v.number(),
          currencyValue: v.number(),
          customerLabel: v.string(),
          customerPhone: v.string(),
          sourceLabel: v.string(),
          channelKey: v.string(),
          orderNumber: v.string(),
          orderTotal: v.number(),
          createdAt: v.number(),
        }),
      ),
    }),
    v.null(),
  ),
  handler: async (ctx: QueryCtx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const rewardDoc = await ctx.db.get(args.rewardId);
    if (!rewardDoc || String(rewardDoc.organizationId) !== String(org._id)) {
      return null;
    }

    const nowMs = args.nowMs ?? Date.now();
    const range = args.range ?? "30d";
    const orgCountry =
      (org as any)?.country || (org as any)?.billingAddress?.country || "";
    const orgTz = resolveIanaTimeZone(
      orgCountry ? getTimezoneForCountry(orgCountry) : undefined,
      org.organizationTimeZone,
    );
    const DAY_MS = 24 * 60 * 60 * 1000;
    const zonedNow = getZonedDateParts(nowMs, orgTz);

    let windowStartMs = 0;
    let windowDays = 30;
    if (range === "today") {
      windowStartMs = resolveZonedMidnightMs(
        zonedNow.year,
        zonedNow.month,
        zonedNow.day,
        orgTz,
      );
      windowDays = 1;
    } else if (range === "7d") {
      windowStartMs = nowMs - 7 * DAY_MS;
      windowDays = 7;
    } else if (range === "30d") {
      windowStartMs = nowMs - 30 * DAY_MS;
      windowDays = 30;
    } else {
      windowStartMs = 0;
      windowDays = Math.max(
        1,
        Math.ceil((nowMs - rewardDoc.createdAt) / DAY_MS),
      );
    }

    const [allRewards, ledgerEntries, members, installation, program] =
      await Promise.all([
        ctx.db
          .query("loyalty_burn_rewards")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("loyalty_ledger")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("loyalty_members")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .collect(),
        ctx.db
          .query("marketplaceInstallations")
          .withIndex("by_org_and_app", (q) =>
            q
              .eq("organizationId", org._id)
              .eq("appSlug", "prest-loyalty-rewards"),
          )
          .first(),
        ctx.db
          .query("loyalty_programs")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .first(),
      ]);

    const pointRatio = resolveOrgBurnPointRatio(installation, program);
    const orderCache = new Map<string, Doc<"orders"> | null>();
    const allNetBurns = await computeNetBurnEntries(
      ctx,
      ledgerEntries,
      orderCache,
    );

    const targetIdStr = String(rewardDoc._id);
    const normTitle = rewardDoc.title.trim().toLowerCase();
    const isNewestOwnerOfTitle = !allRewards.some(
      (other) =>
        other.status !== "archived" &&
        String(other._id) !== targetIdStr &&
        other.title.trim().toLowerCase() === normTitle &&
        (other.createdAt > rewardDoc.createdAt ||
          (other.createdAt === rewardDoc.createdAt &&
            other._creationTime > rewardDoc._creationTime)),
    );

    const rewardBurnsAllTime = allNetBurns.filter(({ entry }) => {
      if (entry.burnRewardId !== undefined) {
        return String(entry.burnRewardId) === targetIdStr;
      }
      return (
        isNewestOwnerOfTitle &&
        Boolean(normTitle) &&
        (entry.burnRewardTitle || "").trim().toLowerCase() === normTitle
      );
    });

    const filteredBurns = rewardBurnsAllTime
      .filter(
        ({ entry }) =>
          entry.createdAt >= windowStartMs && entry.createdAt <= nowMs,
      )
      .sort(
        (a, b) =>
          b.entry.createdAt - a.entry.createdAt ||
          b.entry._creationTime - a.entry._creationTime,
      );

    const rewardById = new Map<string, Doc<"loyalty_burn_rewards">>();
    rewardById.set(targetIdStr, rewardDoc);
    const memberByPhone = new Map<string, Doc<"loyalty_members">>();
    for (const m of members) {
      memberByPhone.set(normalizePhoneKey(m.phone), m);
    }

    const enriched = await enrichBurnRedemptions(ctx, filteredBurns, {
      rewardById,
      memberByPhone,
      pointRatio,
      orderCache,
    });

    const uniquePhoneSet = new Set<string>();
    let totalPointsBurned = 0;
    let totalReliefRaw = 0;
    let totalOrderSalesRaw = 0;
    let ordersWithTotalCount = 0;
    let qrClaims = 0;
    let qrPoints = 0;
    let cashierClaims = 0;
    let cashierPoints = 0;
    const dailyBuckets = new Map<
      string,
      { claims: number; pointsBurned: number }
    >();

    for (const row of enriched) {
      totalPointsBurned += row.pointsBurned;
      totalReliefRaw += row.currencyValue;
      const pk = normalizePhoneKey(row.customerPhone);
      if (pk) uniquePhoneSet.add(pk);
      if (row.orderTotal > 0) {
        totalOrderSalesRaw += row.orderTotal;
        ordersWithTotalCount += 1;
      }
      if (row.channelKey === "qr") {
        qrClaims += 1;
        qrPoints += row.pointsBurned;
      } else {
        cashierClaims += 1;
        cashierPoints += row.pointsBurned;
      }

      const dp = getZonedDateParts(row.createdAt, orgTz);
      const dayStr = `${dp.year}-${String(dp.month).padStart(2, "0")}-${String(dp.day).padStart(2, "0")}`;
      const prev = dailyBuckets.get(dayStr) ?? { claims: 0, pointsBurned: 0 };
      prev.claims += 1;
      prev.pointsBurned += row.pointsBurned;
      dailyBuckets.set(dayStr, prev);
    }

    const totalClaims = enriched.length;
    const channelBreakdown = [
      {
        key: "qr",
        label: "Table QR Self-Order",
        claims: qrClaims,
        pointsBurned: qrPoints,
        percentage:
          totalClaims > 0
            ? Math.round((qrClaims / totalClaims) * 1000) / 10
            : 0,
      },
      {
        key: "cashier",
        label: "Cashier POS",
        claims: cashierClaims,
        pointsBurned: cashierPoints,
        percentage:
          totalClaims > 0
            ? Math.round((cashierClaims / totalClaims) * 1000) / 10
            : 0,
      },
    ];

    const dailySeries = Array.from(dailyBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, vals]) => ({
        date,
        claims: vals.claims,
        pointsBurned: vals.pointsBurned,
      }));

    return {
      reward: {
        ...rewardDoc,
        status: resolveEffectiveBurnRewardStatus(rewardDoc, nowMs),
      },
      pointRatio,
      metrics: {
        totalClaims,
        allTimeClaims: rewardBurnsAllTime.length,
        uniqueCustomers: uniquePhoneSet.size,
        totalPointsBurned,
        totalReliefCurrencyValue: Math.round(totalReliefRaw * 100) / 100,
        totalLinkedOrderSales: Math.round(totalOrderSalesRaw * 100) / 100,
        avgOrderTotal:
          ordersWithTotalCount > 0
            ? Math.round((totalOrderSalesRaw / ordersWithTotalCount) * 100) /
              100
            : 0,
        avgDailyClaims:
          totalClaims > 0
            ? Math.round((totalClaims / windowDays) * 10) / 10
            : 0,
      },
      channelBreakdown,
      dailySeries,
      redemptions: enriched.slice(0, 500).map((r) => ({
        id: r.id,
        rewardTitle: r.rewardTitle,
        categoryLabel: r.categoryLabel,
        pointsBurned: r.pointsBurned,
        currencyValue: r.currencyValue,
        customerLabel: r.customerLabel,
        customerPhone: r.customerPhone
          ? formatPhoneNumberWithCountryCode(r.customerPhone, orgCountry)
          : "",
        sourceLabel: r.sourceLabel,
        channelKey: r.channelKey,
        orderNumber: r.orderNumber,
        orderTotal: r.orderTotal,
        createdAt: r.createdAt,
      })),
    };
  },
});

export const claimBurnRewardVoucher = mutation({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    rewardId: v.id("loyalty_burn_rewards"),
    phone: v.string(),
    customerName: v.optional(v.string()),
    channel: v.union(v.literal("qr"), v.literal("cashier")),
    otpVerificationId: v.optional(v.id("customerPhoneVerifications")),
    nowMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = normalizePhoneKey(args.phone);
    if (!cleanPhone || cleanPhone.length < 7) {
      throw new Error(
        "Valid customer phone number is required to claim reward.",
      );
    }

    const nowMs = args.nowMs ?? Date.now();
    const orgTz = resolveIanaTimeZone(
      undefined,
      (org as any)?.organizationTimeZone,
    );

    if (args.otpVerificationId) {
      const otpDoc = await ctx.db.get(args.otpVerificationId);
      if (
        !otpDoc ||
        otpDoc.verifiedAt === undefined ||
        normalizePhoneKey(otpDoc.phone) !== cleanPhone
      ) {
        throw new Error("OTP verification record is invalid or unverified.");
      }
    }

    const reward = await ctx.db.get(args.rewardId);
    if (!reward || String(reward.organizationId) !== String(org._id)) {
      throw new Error("Reward not found.");
    }
    if (resolveEffectiveBurnRewardStatus(reward, nowMs) !== "active") {
      throw new Error("This reward is no longer active.");
    }
    if (!isBurnRewardChannelAndOrderEligible(reward, args.channel, undefined)) {
      throw new Error(`This reward cannot be claimed via ${args.channel}.`);
    }
    if (!isBurnRewardInScheduleAndShift(reward, nowMs, orgTz)) {
      throw new Error(
        "This reward is outside its valid day or dining shift window.",
      );
    }

    const memberDoc = await ctx.db
      .query("loyalty_members")
      .withIndex("by_org_and_phone", (q) =>
        q.eq("organizationId", org._id).eq("phone", cleanPhone),
      )
      .first();

    const usage = await collectRuleAndCustomerLedgerUsage(
      ctx,
      org._id,
      [],
      cleanPhone,
      nowMs,
      orgTz,
    );

    if (
      !isBurnRewardAudienceEligible(reward, {
        cleanPhone,
        memberTier: memberDoc?.tier,
        hasPriorEarnedOrders:
          usage.hasPriorEarnedLedger ||
          Boolean(memberDoc && memberDoc.totalEarned > 0),
      })
    ) {
      throw new Error(
        "Guest does not meet audience eligibility for this reward.",
      );
    }

    const lim = (reward.limits as Record<string, any>) || {};
    const { totalRewardClaims, customerPeriodClaims } =
      await countBurnRewardClaimsAndCustomerUsage(
        ctx,
        org._id,
        reward,
        cleanPhone,
        nowMs,
        orgTz,
      );

    if (
      reward.unlimitedClaims === false &&
      typeof reward.maxTotalClaims === "number" &&
      totalRewardClaims >= reward.maxTotalClaims
    ) {
      throw new Error("Reward supply limit has been reached.");
    }

    const perCust = lim.perCustomerLimit;
    if (
      perCust !== undefined &&
      perCust !== "unlimited" &&
      Number(perCust) > 0 &&
      customerPeriodClaims >= Number(perCust)
    ) {
      throw new Error("Customer claim limit reached for this reward.");
    }

    const pointsCost = Math.max(1, Math.floor(Number(reward.pointsCost) || 0));
    const startingBalance = memberDoc ? memberDoc.currentBalance : 0;
    if (startingBalance < pointsCost) {
      throw new Error(
        `Insufficient points balance. Needs ${pointsCost} pts, available ${startingBalance} pts.`,
      );
    }

    let voucherCode = generateSecureVoucherCode();
    for (let attempt = 0; attempt < 6; attempt++) {
      const conflict = await ctx.db
        .query("loyalty_burn_vouchers")
        .withIndex("by_org_and_code", (q) =>
          q.eq("organizationId", org._id).eq("voucherCode", voucherCode),
        )
        .first();
      if (!conflict) break;
      voucherCode = generateSecureVoucherCode();
    }

    const expiresAt = computeVoucherExpiryMs(
      lim.claimValidityDays,
      nowMs,
      orgTz,
    );
    const newBalance = startingBalance - pointsCost;

    if (memberDoc) {
      await ctx.db.patch(memberDoc._id, {
        customerName: args.customerName || memberDoc.customerName,
        currentBalance: newBalance,
        totalRedeemed: memberDoc.totalRedeemed + pointsCost,
        updatedAt: nowMs,
      });
    }

    const [installation, program] = await Promise.all([
      ctx.db
        .query("marketplaceInstallations")
        .withIndex("by_org_and_app", (q) =>
          q
            .eq("organizationId", org._id)
            .eq("appSlug", "prest-loyalty-rewards"),
        )
        .first(),
      ctx.db
        .query("loyalty_programs")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .first(),
    ]);
    const pointRatio = resolveOrgBurnPointRatio(installation, program);
    const benefit = await computeBurnRewardCartBenefit(ctx, reward, {
      subtotalRupees: 0,
    });
    const reliefPaise =
      benefit.estimatedDiscountPaise > 0
        ? benefit.estimatedDiscountPaise
        : Math.round(pointsCost * pointRatio * 100);

    const voucherId = await ctx.db.insert("loyalty_burn_vouchers", {
      organizationId: org._id,
      rewardId: reward._id,
      phone: cleanPhone,
      customerName: args.customerName || memberDoc?.customerName,
      voucherCode,
      rewardTitle: reward.title,
      rewardCategory: reward.rewardCategory,
      pointsBurned: pointsCost,
      claimChannel: args.channel,
      status: "claimed",
      claimedAt: nowMs,
      expiresAt,
      otpVerificationId: args.otpVerificationId,
      createdAt: nowMs,
      updatedAt: nowMs,
    });

    await ctx.db.insert("loyalty_ledger", {
      organizationId: org._id,
      phone: cleanPhone,
      type: "burn",
      points: pointsCost,
      currencyValue: reliefPaise,
      burnRewardId: reward._id,
      burnRewardTitle: reward.title,
      burnCategory: deriveBurnCategoryFromReward(reward).key,
      burnVoucherId: voucherId,
      otpVerificationId: args.otpVerificationId,
      balanceAfter: newBalance,
      notes: `Claimed "${reward.title}" voucher (${voucherCode}) using ${pointsCost} pts`,
      createdAt: nowMs,
    });

    await autoPauseBurnRewardIfDepleted(ctx, org._id, reward._id, nowMs);

    return {
      success: true,
      voucherId,
      voucherCode,
      rewardId: reward._id,
      rewardTitle: reward.title,
      pointsBurned: pointsCost,
      expiresAt,
      newBalance,
    };
  },
});

export const verifyBurnVoucherCode = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    voucherCode: v.string(),
    phone: v.optional(v.string()),
    subtotalPaise: v.optional(v.number()),
    cartItems: v.optional(
      v.array(
        v.object({
          itemId: v.string(),
          lineTotalPaise: v.number(),
          quantity: v.optional(v.number()),
          unitPricePaise: v.optional(v.number()),
        }),
      ),
    ),
    nowMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanCode = normalizeVoucherCode(args.voucherCode);
    if (!cleanCode) {
      return { valid: false, reason: "Enter a voucher code." };
    }
    const nowMs = args.nowMs ?? Date.now();

    const voucher = await ctx.db
      .query("loyalty_burn_vouchers")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", org._id).eq("voucherCode", cleanCode),
      )
      .first();

    if (!voucher) {
      return { valid: false, reason: "Voucher code not found." };
    }
    if (
      args.phone &&
      normalizePhoneKey(args.phone) !== normalizePhoneKey(voucher.phone)
    ) {
      return {
        valid: false,
        reason: "Voucher belongs to another mobile number.",
      };
    }
    if (voucher.status === "redeemed") {
      return { valid: false, reason: "Voucher has already been redeemed." };
    }
    if (voucher.status === "cancelled") {
      return { valid: false, reason: "Voucher has been cancelled." };
    }
    if (voucher.status === "expired" || nowMs > voucher.expiresAt) {
      return { valid: false, reason: "Voucher has expired." };
    }

    const reward = await ctx.db.get(voucher.rewardId);
    const resolvedCartItems =
      args.cartItems && args.cartItems.length > 0
        ? await resolveCartItemsCategories(ctx, args.cartItems)
        : undefined;
    const benefit = reward
      ? await computeBurnRewardCartBenefit(ctx, reward, {
          subtotalRupees: (args.subtotalPaise ?? 0) / 100,
          resolvedCartItems,
        })
      : {
          estimatedDiscountRupees: 0,
          estimatedDiscountPaise: 0,
          isCartSatisfied: true,
        };

    if (!benefit.isCartSatisfied) {
      return {
        valid: false,
        reason: benefit.cartHint || "Cart does not meet reward requirements.",
      };
    }

    return {
      valid: true,
      voucher: {
        voucherId: voucher._id,
        voucherCode: voucher.voucherCode,
        rewardId: voucher.rewardId,
        rewardTitle: voucher.rewardTitle,
        rewardCategory: voucher.rewardCategory,
        phone: voucher.phone,
        customerName: voucher.customerName,
        pointsBurned: voucher.pointsBurned,
        expiresAt: voucher.expiresAt,
        estimatedDiscountRupees: benefit.estimatedDiscountRupees,
        estimatedDiscountPaise: benefit.estimatedDiscountPaise,
        isCartSatisfied: benefit.isCartSatisfied,
        cartHint: benefit.cartHint,
        eligibleLabel: benefit.eligibleLabel,
      },
    };
  },
});

export const listCustomerLoyaltyHubSummary = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    phone: v.optional(v.string()),
    nowMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const cleanPhone = args.phone ? normalizePhoneKey(args.phone) : "";
    const hasValidPhone = cleanPhone.length >= 7;

    const nowMs = args.nowMs ?? Date.now();
    const orgTz = resolveIanaTimeZone(
      undefined,
      (org as any)?.organizationTimeZone,
    );

    const [installation, program, memberDoc, allRules, ledgerEntries] =
      await Promise.all([
        ctx.db
          .query("marketplaceInstallations")
          .withIndex("by_org_and_app", (q) =>
            q
              .eq("organizationId", org._id)
              .eq("appSlug", "prest-loyalty-rewards"),
          )
          .first(),
        ctx.db
          .query("loyalty_programs")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .first(),
        hasValidPhone
          ? ctx.db
              .query("loyalty_members")
              .withIndex("by_org_and_phone", (q) =>
                q.eq("organizationId", org._id).eq("phone", cleanPhone),
              )
              .first()
          : Promise.resolve(null),
        ctx.db
          .query("loyalty_rules")
          .withIndex("by_org", (q) => q.eq("organizationId", org._id))
          .order("desc")
          .collect(),
        hasValidPhone
          ? ctx.db
              .query("loyalty_ledger")
              .withIndex("by_org_and_phone", (q) =>
                q.eq("organizationId", org._id).eq("phone", cleanPhone),
              )
              .order("desc")
              .take(50)
          : Promise.resolve([]),
      ]);

    const isInstalled = Boolean(
      installation &&
      installation.status !== "uninstalled" &&
      (installation.status === "installed" ||
        installation.status === "active" ||
        installation.status === "live"),
    );

    const pointRatio = resolveOrgBurnPointRatio(installation, program);
    const configSettings =
      installation?.configuration?.loyaltyRedemptionSettings;
    const pointsAmount = configSettings?.ratio?.pointsAmount || 10;
    const currencyValue = configSettings?.ratio?.currencyValue || 1;
    const currentBalance = memberDoc ? memberDoc.currentBalance : 0;

    const activeRules = allRules
      .filter((r) => resolveEffectiveRuleStatus(r, nowMs, orgTz) === "active")
      .map((r) => ({
        ruleId: r._id,
        ruleName: r.ruleName,
        description: r.description || "",
        actionType: r.actionType,
        actionConfig: r.actionConfig,
      }));

    const isLoyaltyActive = isInstalled && activeRules.length > 0;

    const hasPriorEarnedOrders =
      Boolean(memberDoc && memberDoc.totalEarned > 0) ||
      ledgerEntries.some((e) => e.type === "earn" && e.points > 0);

    const burnEval = await evaluateOrgBurnRewardsForMember(ctx, {
      orgId: org._id,
      orgTz,
      cleanPhone,
      allowGuestPreview: !hasValidPhone,
      memberDoc,
      hasPriorEarnedOrders,
      currentBalance,
      subtotalRupees: 0,
      channel: "qr",
      nowMs,
    });

    const maxDiscountPercent =
      configSettings?.orderCap?.mode === "flat" &&
      typeof configSettings?.orderCap?.flatPercent === "number"
        ? configSettings.orderCap.flatPercent
        : typeof program?.maxDiscountPercent === "number"
          ? program.maxDiscountPercent
          : null;

    return {
      isLoyaltyActive,
      hasValidPhone,
      organizationName: org.name,
      programName:
        configSettings?.programName || program?.programName || "Royal Rewards",
      currencyName:
        (
          configSettings?.currencyName ||
          program?.currencyName ||
          "Royal Points"
        ).trim() || "Royal Points",
      pointsAmount,
      currencyValue,
      pointRatio,
      minPointsThreshold: configSettings?.minPointsThreshold || 100,
      maxDiscountPercent,
      pointsExpiryDays:
        typeof program?.pointsExpiryDays === "number"
          ? program.pointsExpiryDays
          : null,
      birthdayBonus:
        typeof program?.birthdayBonus === "number"
          ? program.birthdayBonus
          : null,
      allowWithGiftCards: Boolean(
        configSettings?.conditions?.allowWithGiftCards ??
          configSettings?.allowWithGiftCards ??
          true,
      ),
      member: {
        phone: cleanPhone,
        customerName: memberDoc?.customerName || "Guest",
        tier: memberDoc?.tier || null,
        currentBalance,
        pointsValueRupees: Math.round(currentBalance * pointRatio * 100) / 100,
        totalEarned: memberDoc?.totalEarned || 0,
        totalRedeemed: memberDoc?.totalRedeemed || 0,
      },
      activeBonusOffers: activeRules,
      burnRewards: burnEval.burnRewards,
      claimedVouchers: burnEval.claimedVouchers,
      recentActivity: ledgerEntries.slice(0, 50).map((e) => ({
        id: String(e._id),
        type: e.type,
        points: e.points,
        currencyValue: e.currencyValue ?? null,
        balanceAfter: e.balanceAfter,
        title: e.burnRewardTitle || e.ruleName || e.notes || e.type,
        ruleName: e.ruleName || null,
        burnRewardTitle: e.burnRewardTitle || null,
        orderId: e.orderId ? String(e.orderId) : null,
        notes: e.notes || "",
        createdAt: e.createdAt,
      })),
    };
  },
});
