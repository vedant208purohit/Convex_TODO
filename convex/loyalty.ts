import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { resolveStoreOrganization } from "./organizationUsers";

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
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards")
      )
      .first();

    const isInstalled = Boolean(
      installation &&
        installation.status !== "uninstalled" &&
        (installation.status === "installed" ||
          installation.status === "active" ||
          installation.status === "live")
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
      v.union(v.literal("pending_setup"), v.literal("configured"), v.literal("deferred"))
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
        q.eq("organizationId", org._id).eq("appSlug", "prest-loyalty-rewards")
      )
      .first();

    let installationId;
    if (existingInst) {
      await ctx.db.patch(existingInst._id, {
        status: mode === "deferred" ? "installed" : "active",
        statusText: mode === "deferred" ? "Installed — Setup Deferred" : "Active — Setup in Progress",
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
        statusText: mode === "deferred" ? "Installed — Setup Deferred" : "Active — Setup in Progress",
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
        earnPoints: 10,      // 10 pts (1 pt per ₹10)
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

    const existingDraft = await ctx.db
      .query("loyalty_rules")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .filter((q) => q.eq(q.field("status"), "draft"))
      .order("desc")
      .first();

    if (existingDraft) {
      await ctx.db.patch(existingDraft._id, {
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
      return { success: true, ruleId: existingDraft._id };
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


