import { query, mutation, internalMutation, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import {
  requireAdmin,
  requireMember,
  resolveStoreOrganization,
} from "./organizationUsers";
import { resolveOrganizationCurrency } from "../lib/constants/countries";
import { logVoucherActivity } from "./voucherAudit";
import {
  validateOfferConfig,
  getEffectiveOfferStatus,
  normalizeSalesChannels,
  ALLOWED_OFFER_CATEGORIES,
  ALLOWED_SALES_CHANNELS,
  ALLOWED_CUSTOMER_ELIGIBILITY,
} from "./voucherValidation";

// -------------------------------------------------------------------------
// REUSABLE ARGUMENT VALIDATORS
// -------------------------------------------------------------------------

const redemptionConfigValidator = v.object({
  partialRedemption: v.boolean(),
  multipleRedemptions: v.boolean(),
  minimumOrderValue: v.optional(v.number()),
  minimumRedemptionAmount: v.optional(v.number()),
  maximumRedemptionAmountPerOrder: v.optional(v.number()),
  multipleVouchersPerOrder: v.boolean(),
  allowWithOtherPromotions: v.boolean(),
  allowWithCoupons: v.boolean(),
  entireStoreEligible: v.boolean(),
  applicableBranches: v.array(v.string()),
  applicableSalesChannels: v.array(v.string()),
  selectedCategoryIds: v.optional(v.array(v.id("categories"))),
  selectedItemIds: v.optional(v.array(v.id("items"))),
  excludedCategoryIds: v.optional(v.array(v.id("categories"))),
  excludedItemIds: v.optional(v.array(v.id("items"))),
});

const validityConfigValidator = v.object({
  offerStartDate: v.number(),
  offerEndDate: v.optional(v.number()),
  offerStartTime: v.optional(v.string()),
  offerEndTime: v.optional(v.string()),
  validityType: v.union(
    v.literal("relative"),
    v.literal("fixed"),
    v.literal("no_expiry")
  ),
  validityDurationDays: v.optional(v.number()),
  fixedExpiryDate: v.optional(v.number()),
  totalIssueLimit: v.optional(v.number()),
  maxPurchasesPerCustomer: v.optional(v.number()),
  maxVouchersPerOrder: v.optional(v.number()),
  customerEligibility: v.string(),
});

const giftingConfigValidator = v.object({
  selfPurchaseEnabled: v.boolean(),
  giftingEnabled: v.boolean(),
  bothEnabled: v.boolean(),
  recipientRestrictions: v.optional(v.string()),
});

// -------------------------------------------------------------------------
// INTERNAL HELPERS
// -------------------------------------------------------------------------

/**
 * Resolves an offer document by either unique offerId string or Convex Id<"voucherOffers">
 */
async function resolveOfferDoc(
  ctx: QueryCtx | MutationCtx,
  orgId: Id<"organizations">,
  offerIdOrDocId: string
): Promise<Doc<"voucherOffers">> {
  // Try by offerId index
  const byOfferId = await ctx.db
    .query("voucherOffers")
    .withIndex("by_org_and_offer_id", (q) =>
      q.eq("organizationId", orgId).eq("offerId", offerIdOrDocId)
    )
    .first();

  if (byOfferId) {
    return byOfferId;
  }

  // Try by direct doc ID
  try {
    const byDoc = await ctx.db.get(offerIdOrDocId as Id<"voucherOffers">);
    if (byDoc && byDoc.organizationId === orgId) {
      return byDoc;
    }
  } catch {
    // not valid convex ID
  }

  throw new Error(`Voucher offer '${offerIdOrDocId}' not found in this organization.`);
}

/**
 * Verifies that the Vouchers & Gift Cards module is active for the organization.
 */
async function requireVoucherModuleActive(
  ctx: QueryCtx | MutationCtx,
  orgId: Id<"organizations">
) {
  const settings = await ctx.db
    .query("voucherModuleSettings")
    .withIndex("by_org", (q) => q.eq("organizationId", orgId))
    .first();

  if (!settings || settings.status !== "active") {
    throw new Error(
      "Vouchers & Gift Cards module is not activated for this organization. Please purchase and activate the module from Marketplace."
    );
  }
  return settings;
}

// -------------------------------------------------------------------------
// PUBLIC QUERIES
// -------------------------------------------------------------------------

/**
 * Validates an offer configuration without persisting it.
 */
export const validateVoucherOffer = query({
  args: {
    internalName: v.optional(v.string()),
    customerDisplayName: v.optional(v.string()),
    internalDescription: v.optional(v.string()),
    customerDescription: v.optional(v.string()),
    category: v.optional(v.string()),
    purchasePrice: v.optional(v.number()),
    baseVoucherValue: v.optional(v.number()),
    bonusValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    redemptionConfig: v.optional(redemptionConfigValidator),
    validityConfig: v.optional(validityConfigValidator),
    giftingConfig: v.optional(giftingConfigValidator),
    isPublishing: v.optional(v.boolean()),
  },
  handler: async (_ctx, args) => {
    const normalizedArgs = args.redemptionConfig
      ? {
          ...args,
          redemptionConfig: {
            ...args.redemptionConfig,
            applicableSalesChannels: normalizeSalesChannels(
              args.redemptionConfig.applicableSalesChannels
            ),
          },
        }
      : args;
    const result = validateOfferConfig(normalizedArgs, args.isPublishing ?? false);
    return result;
  },
});

/**
 * Retrieves a single voucher offer by offerId or document ID,
 * returning its real-time effective status and current published version snapshot.
 */
export const getVoucherOffer = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    const now = Date.now();
    const effectiveStatus = getEffectiveOfferStatus(offer, now);

    let publishedVersionSnapshot: Doc<"voucherOfferVersions"> | null = null;
    if (offer.currentPublishedVersionId) {
      publishedVersionSnapshot = await ctx.db.get(offer.currentPublishedVersionId);
    }

    return {
      offer,
      effectiveStatus,
      publishedVersionSnapshot,
    };
  },
});

/**
 * Lists voucher offers for the organization with filtering, searching, sorting, and pagination.
 */
export const listVoucherOffers = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("scheduled"),
        v.literal("active"),
        v.literal("paused"),
        v.literal("expired"),
        v.literal("archived"),
        v.literal("all")
      )
    ),
    category: v.optional(v.string()),
    searchQuery: v.optional(v.string()),
    dateRange: v.optional(
      v.object({
        from: v.optional(v.number()),
        to: v.optional(v.number()),
      })
    ),
    sortBy: v.optional(
      v.union(
        v.literal("created_desc"),
        v.literal("created_asc"),
        v.literal("name_asc"),
        v.literal("name_desc"),
        v.literal("price_asc"),
        v.literal("price_desc")
      )
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    let offersQuery = ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id));

    const rawOffers = await offersQuery.collect();
    const now = Date.now();

    // Attach effective status and filter
    let processed = rawOffers.map((o) => ({
      ...o,
      effectiveStatus: getEffectiveOfferStatus(o, now),
    }));

    // Status filter
    if (args.status && args.status !== "all") {
      processed = processed.filter(
        (o) => o.status === args.status || o.effectiveStatus === args.status
      );
    }

    // Category filter
    if (args.category) {
      const catLower = args.category.toLowerCase().trim();
      processed = processed.filter((o) => o.category.toLowerCase() === catLower);
    }

    // Search query
    if (args.searchQuery) {
      const q = args.searchQuery.toLowerCase().trim();
      processed = processed.filter(
        (o) =>
          o.internalName.toLowerCase().includes(q) ||
          o.customerDisplayName.toLowerCase().includes(q) ||
          o.offerId.toLowerCase().includes(q) ||
          (o.internalDescription && o.internalDescription.toLowerCase().includes(q))
      );
    }

    // Date range filter (against offerStartDate or createdAt)
    if (args.dateRange) {
      if (args.dateRange.from !== undefined) {
        processed = processed.filter(
          (o) => o.validityConfig.offerStartDate >= args.dateRange!.from!
        );
      }
      if (args.dateRange.to !== undefined) {
        processed = processed.filter(
          (o) => o.validityConfig.offerStartDate <= args.dateRange!.to!
        );
      }
    }

    // Sorting
    const sort = args.sortBy || "created_desc";
    processed.sort((a, b) => {
      switch (sort) {
        case "created_asc":
          return a.createdAt - b.createdAt;
        case "name_asc":
          return a.internalName.localeCompare(b.internalName);
        case "name_desc":
          return b.internalName.localeCompare(a.internalName);
        case "price_asc":
          return a.purchasePrice - b.purchasePrice;
        case "price_desc":
          return b.purchasePrice - a.purchasePrice;
        case "created_desc":
        default:
          return b.createdAt - a.createdAt;
      }
    });

    // Pagination
    const page = Math.max(1, args.page || 1);
    const pageSize = Math.min(100, Math.max(1, args.pageSize || 20));
    const total = processed.length;
    const totalPages = Math.ceil(total / pageSize);
    const offset = (page - 1) * pageSize;
    const paginatedOffers = processed.slice(offset, offset + pageSize);

    return {
      offers: paginatedOffers,
      total,
      page,
      pageSize,
      totalPages,
    };
  },
});

/**
 * Retrieves the complete immutable version history for a voucher offer.
 */
export const getVoucherOfferVersionHistory = query({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    const versions = await ctx.db
      .query("voucherOfferVersions")
      .withIndex("by_offer_doc", (q) => q.eq("offerDocId", offer._id))
      .collect();

    versions.sort((a, b) => b.version - a.version);
    return versions;
  },
});

/**
 * Derives accurate real-time overview analytics from real voucher records.
 * Zero fabricated numbers.
 */
export const getVoucherOverviewAnalytics = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const offers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const now = Date.now();
    let activeOffersCount = 0;
    let draftOffersCount = 0;
    let scheduledOffersCount = 0;
    let pausedOffersCount = 0;
    let expiredOffersCount = 0;
    let archivedOffersCount = 0;

    let totalVouchersSold = 0;
    let moneyCollected = 0;
    let totalValueIssued = 0;
    let totalValueRedeemed = 0;

    const categoryBreakdown: Record<string, number> = {};
    const branchBreakdown: Record<string, number> = {};

    for (const o of offers) {
      const effective = getEffectiveOfferStatus(o, now);

      switch (effective) {
        case "active":
          activeOffersCount++;
          break;
        case "draft":
          draftOffersCount++;
          break;
        case "scheduled":
          scheduledOffersCount++;
          break;
        case "paused":
          pausedOffersCount++;
          break;
        case "expired":
          expiredOffersCount++;
          break;
        case "archived":
          archivedOffersCount++;
          break;
      }

      // Aggregate real stats
      totalVouchersSold += o.stats.totalIssued;
      totalValueIssued += o.stats.totalValueIssued;
      totalValueRedeemed += o.stats.totalValueRedeemed;

      // Category breakdown
      categoryBreakdown[o.category] = (categoryBreakdown[o.category] || 0) + 1;

      // Branch breakdown
      for (const b of o.redemptionConfig.applicableBranches) {
        branchBreakdown[b] = (branchBreakdown[b] || 0) + 1;
      }
    }

    const remainingVoucherBalance = Math.max(0, totalValueIssued - totalValueRedeemed);

    return {
      activeOffersCount,
      draftOffersCount,
      scheduledOffersCount,
      pausedOffersCount,
      expiredOffersCount,
      archivedOffersCount,
      totalOffersCount: offers.length,
      totalVouchersSold,
      moneyCollected,
      totalValueIssued,
      totalValueRedeemed,
      remainingVoucherBalance,
      categoryBreakdown,
      branchBreakdown,
    };
  },
});

// -------------------------------------------------------------------------
// PUBLIC MUTATIONS
// -------------------------------------------------------------------------

/**
 * Creates a new voucher offer in DRAFT status.
 * Requires active Voucher Module for the organization.
 */
export const createVoucherOffer = mutation({
  args: {
    internalName: v.string(),
    customerDisplayName: v.string(),
    internalDescription: v.optional(v.string()),
    customerDescription: v.optional(v.string()),
    voucherImageUrl: v.optional(v.string()),
    voucherImageAssetId: v.optional(v.id("organization_assets")),
    voucherImageStorageId: v.optional(v.id("_storage")),
    visualTheme: v.optional(v.string()),
    artworkPresetId: v.optional(v.string()),
    category: v.string(),
    purchasePrice: v.number(),
    baseVoucherValue: v.number(),
    bonusValue: v.number(),
    currency: v.optional(v.string()),
    redemptionConfig: redemptionConfigValidator,
    validityConfig: validityConfigValidator,
    giftingConfig: giftingConfigValidator,
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    await requireVoucherModuleActive(ctx, org._id);

    const currencyInfo = resolveOrganizationCurrency(org);
    const currency = (args.currency || currencyInfo.currencyCode).trim().toUpperCase();

    const normalizedRedemptionConfig = {
      ...args.redemptionConfig,
      applicableSalesChannels: normalizeSalesChannels(
        args.redemptionConfig.applicableSalesChannels
      ),
    };

    // Centralized validation
    const validation = validateOfferConfig(
      {
        ...args,
        redemptionConfig: normalizedRedemptionConfig,
        currency,
      },
      false
    );

    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join("; ")}`);
    }

    // Backend calculates total voucher value: base + bonus
    const totalVoucherValue = validation.calculatedTotalValue;
    const now = Date.now();
    const offerId = `VO-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    const offerDocId = await ctx.db.insert("voucherOffers", {
      organizationId: org._id,
      offerId,
      internalName: args.internalName.trim(),
      customerDisplayName: args.customerDisplayName.trim(),
      internalDescription: args.internalDescription?.trim(),
      customerDescription: args.customerDescription?.trim(),
      voucherImageUrl: args.voucherImageUrl,
      voucherImageAssetId: args.voucherImageAssetId,
      voucherImageStorageId: args.voucherImageStorageId,
      visualTheme: args.visualTheme,
      artworkPresetId: args.artworkPresetId,
      category: args.category.toLowerCase().trim(),
      status: "draft",
      latestDraftVersion: 1,

      purchasePrice: Math.round(args.purchasePrice),
      baseVoucherValue: Math.round(args.baseVoucherValue),
      bonusValue: Math.round(args.bonusValue),
      totalVoucherValue,
      currency,

      redemptionConfig: normalizedRedemptionConfig,
      validityConfig: args.validityConfig,
      giftingConfig: args.giftingConfig,

      stats: {
        totalIssued: 0,
        totalRedeemed: 0,
        totalValueIssued: 0,
        totalValueRedeemed: 0,
      },

      createdBy: identity.subject,
      updatedBy: identity.subject,
      createdAt: now,
      updatedAt: now,
    });

    // Audit log
    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_created",
      entityType: "offer",
      entityId: offerId,
      newState: { status: "draft", totalVoucherValue, purchasePrice: args.purchasePrice },
    });

    return {
      success: true,
      offerId,
      offerDocId,
    };
  },
});

/**
 * Saves modifications to an existing DRAFT voucher offer.
 * Rejects modifications if the offer is not in draft status.
 */
export const saveVoucherOfferDraft = mutation({
  args: {
    offerIdOrDocId: v.string(),
    internalName: v.optional(v.string()),
    customerDisplayName: v.optional(v.string()),
    internalDescription: v.optional(v.string()),
    customerDescription: v.optional(v.string()),
    voucherImageUrl: v.optional(v.string()),
    voucherImageAssetId: v.optional(v.id("organization_assets")),
    visualTheme: v.optional(v.string()),
    artworkPresetId: v.optional(v.string()),
    category: v.optional(v.string()),
    purchasePrice: v.optional(v.number()),
    baseVoucherValue: v.optional(v.number()),
    bonusValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    redemptionConfig: v.optional(redemptionConfigValidator),
    validityConfig: v.optional(validityConfigValidator),
    giftingConfig: v.optional(giftingConfigValidator),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status !== "draft") {
      throw new Error(
        `Cannot save draft: Offer '${offer.offerId}' is in '${offer.status}' status. Only draft offers can be saved as drafts.`
      );
    }

    const rawRedemptionConfig = args.redemptionConfig ?? offer.redemptionConfig;
    const normalizedRedemptionConfig = {
      ...rawRedemptionConfig,
      applicableSalesChannels: normalizeSalesChannels(
        rawRedemptionConfig.applicableSalesChannels
      ),
    };

    const merged = {
      internalName: args.internalName ?? offer.internalName,
      customerDisplayName: args.customerDisplayName ?? offer.customerDisplayName,
      internalDescription: args.internalDescription ?? offer.internalDescription,
      customerDescription: args.customerDescription ?? offer.customerDescription,
      voucherImageUrl: args.voucherImageUrl ?? offer.voucherImageUrl,
      voucherImageAssetId: args.voucherImageAssetId ?? offer.voucherImageAssetId,
      visualTheme: args.visualTheme ?? offer.visualTheme,
      artworkPresetId: args.artworkPresetId ?? offer.artworkPresetId,
      category: args.category ?? offer.category,
      purchasePrice: args.purchasePrice ?? offer.purchasePrice,
      baseVoucherValue: args.baseVoucherValue ?? offer.baseVoucherValue,
      bonusValue: args.bonusValue ?? offer.bonusValue,
      currency: args.currency ?? offer.currency,
      redemptionConfig: normalizedRedemptionConfig,
      validityConfig: args.validityConfig ?? offer.validityConfig,
      giftingConfig: args.giftingConfig ?? offer.giftingConfig,
    };

    const validation = validateOfferConfig(merged, false);
    if (!validation.isValid) {
      throw new Error(`Draft validation failed: ${validation.errors.join("; ")}`);
    }

    const now = Date.now();
    const totalVoucherValue = validation.calculatedTotalValue;

    await ctx.db.patch(offer._id, {
      ...merged,
      totalVoucherValue,
      latestDraftVersion: offer.latestDraftVersion + 1,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "draft_saved",
      entityType: "offer",
      entityId: offer.offerId,
      newState: { latestDraftVersion: offer.latestDraftVersion + 1, totalVoucherValue },
    });

    return {
      success: true,
      offerId: offer.offerId,
    };
  },
});

/**
 * Updates an offer.
 * If the offer is in draft status, updates the draft.
 * If the offer is currently active or scheduled, creating an edit generates a brand-new immutable
 * version snapshot in `voucherOfferVersions`, ensuring previously issued vouchers retain their exact original terms!
 */
export const updateVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    internalName: v.optional(v.string()),
    customerDisplayName: v.optional(v.string()),
    internalDescription: v.optional(v.string()),
    customerDescription: v.optional(v.string()),
    voucherImageUrl: v.optional(v.string()),
    voucherImageAssetId: v.optional(v.id("organization_assets")),
    visualTheme: v.optional(v.string()),
    artworkPresetId: v.optional(v.string()),
    category: v.optional(v.string()),
    purchasePrice: v.optional(v.number()),
    baseVoucherValue: v.optional(v.number()),
    bonusValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    redemptionConfig: v.optional(redemptionConfigValidator),
    validityConfig: v.optional(validityConfigValidator),
    giftingConfig: v.optional(giftingConfigValidator),
    changeSummary: v.optional(v.string()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status === "archived") {
      throw new Error("Cannot update an archived offer.");
    }
    if (offer.status === "expired") {
      throw new Error("Cannot update an expired offer.");
    }

    const isPublishedOffer = offer.status === "active" || offer.status === "scheduled" || offer.status === "paused";

    const rawRedemptionConfig = args.redemptionConfig ?? offer.redemptionConfig;
    const normalizedRedemptionConfig = {
      ...rawRedemptionConfig,
      applicableSalesChannels: normalizeSalesChannels(
        rawRedemptionConfig.applicableSalesChannels
      ),
    };

    const merged = {
      internalName: args.internalName ?? offer.internalName,
      customerDisplayName: args.customerDisplayName ?? offer.customerDisplayName,
      internalDescription: args.internalDescription ?? offer.internalDescription,
      customerDescription: args.customerDescription ?? offer.customerDescription,
      voucherImageUrl: args.voucherImageUrl ?? offer.voucherImageUrl,
      voucherImageAssetId: args.voucherImageAssetId ?? offer.voucherImageAssetId,
      visualTheme: args.visualTheme ?? offer.visualTheme,
      artworkPresetId: args.artworkPresetId ?? offer.artworkPresetId,
      category: args.category ?? offer.category,
      purchasePrice: args.purchasePrice ?? offer.purchasePrice,
      baseVoucherValue: args.baseVoucherValue ?? offer.baseVoucherValue,
      bonusValue: args.bonusValue ?? offer.bonusValue,
      currency: args.currency ?? offer.currency,
      redemptionConfig: normalizedRedemptionConfig,
      validityConfig: args.validityConfig ?? offer.validityConfig,
      giftingConfig: args.giftingConfig ?? offer.giftingConfig,
    };

    const validation = validateOfferConfig(merged, isPublishedOffer);
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join("; ")}`);
    }

    const totalVoucherValue = validation.calculatedTotalValue;
    const now = Date.now();

    // If offer is published, create an immutable version snapshot
    let newVersionNumber = offer.currentPublishedVersion;
    let newVersionId = offer.currentPublishedVersionId;

    if (isPublishedOffer) {
      newVersionNumber = (offer.currentPublishedVersion || 1) + 1;

      newVersionId = await ctx.db.insert("voucherOfferVersions", {
        organizationId: org._id,
        offerId: offer.offerId,
        offerDocId: offer._id,
        version: newVersionNumber,
        publishedAt: now,
        publishedBy: identity.subject,
        changeSummary: args.changeSummary || `Version ${newVersionNumber} update`,
        financialSnapshot: {
          purchasePrice: Math.round(merged.purchasePrice),
          baseVoucherValue: Math.round(merged.baseVoucherValue),
          bonusValue: Math.round(merged.bonusValue),
          totalVoucherValue,
          currency: merged.currency,
        },
        redemptionConfig: merged.redemptionConfig,
        validityConfig: merged.validityConfig,
        giftingConfig: merged.giftingConfig,
        metadataSnapshot: {
          internalName: merged.internalName,
          customerDisplayName: merged.customerDisplayName,
          category: merged.category,
          voucherImageUrl: merged.voucherImageUrl,
          visualTheme: merged.visualTheme,
          artworkPresetId: merged.artworkPresetId,
          internalDescription: merged.internalDescription,
          customerDescription: merged.customerDescription,
        },
        createdAt: now,
      });
    }

    await ctx.db.patch(offer._id, {
      ...merged,
      totalVoucherValue,
      currentPublishedVersion: newVersionNumber,
      currentPublishedVersionId: newVersionId,
      latestDraftVersion: offer.latestDraftVersion + 1,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_updated",
      entityType: "offer",
      entityId: offer.offerId,
      versionReference: newVersionNumber,
      newState: { version: newVersionNumber, totalVoucherValue },
    });

    return {
      success: true,
      offerId: offer.offerId,
      version: newVersionNumber,
    };
  },
});

/**
 * Publishes a voucher offer immediately or schedules it if start date is in the future.
 * Generates an immutable published version snapshot in `voucherOfferVersions`.
 */
export const publishVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    await requireVoucherModuleActive(ctx, org._id);

    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status === "archived") {
      throw new Error("Cannot publish an archived offer.");
    }
    if (offer.status === "expired") {
      throw new Error("Cannot publish an expired offer.");
    }

    // Full publication validation
    const validation = validateOfferConfig(offer, true);
    if (!validation.isValid) {
      throw new Error(`Cannot publish incomplete offer: ${validation.errors.join("; ")}`);
    }

    const now = Date.now();
    const isFutureStart = offer.validityConfig.offerStartDate > now;
    const targetStatus = isFutureStart ? "scheduled" : "active";
    const nextVersion = (offer.currentPublishedVersion || 0) + 1;

    // Create immutable version snapshot
    const versionId = await ctx.db.insert("voucherOfferVersions", {
      organizationId: org._id,
      offerId: offer.offerId,
      offerDocId: offer._id,
      version: nextVersion,
      publishedAt: now,
      publishedBy: identity.subject,
      changeSummary: `Published as ${targetStatus} (v${nextVersion})`,
      financialSnapshot: {
        purchasePrice: offer.purchasePrice,
        baseVoucherValue: offer.baseVoucherValue,
        bonusValue: offer.bonusValue,
        totalVoucherValue: offer.totalVoucherValue,
        currency: offer.currency,
      },
      redemptionConfig: offer.redemptionConfig,
      validityConfig: offer.validityConfig,
      giftingConfig: offer.giftingConfig,
      metadataSnapshot: {
        internalName: offer.internalName,
        customerDisplayName: offer.customerDisplayName,
        category: offer.category,
        voucherImageUrl: offer.voucherImageUrl,
        voucherImageAssetId: offer.voucherImageAssetId,
        voucherImageStorageId: offer.voucherImageStorageId,
        visualTheme: offer.visualTheme,
        artworkPresetId: offer.artworkPresetId,
        internalDescription: offer.internalDescription,
        customerDescription: offer.customerDescription,
      },
      createdAt: now,
    });

    await ctx.db.patch(offer._id, {
      status: targetStatus,
      currentPublishedVersion: nextVersion,
      currentPublishedVersionId: versionId,
      publishedAt: now,
      scheduledAt: isFutureStart ? now : offer.scheduledAt,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: isFutureStart ? "offer_scheduled" : "offer_published",
      entityType: "offer",
      entityId: offer.offerId,
      versionReference: nextVersion,
      newState: { status: targetStatus, version: nextVersion },
    });

    return {
      success: true,
      offerId: offer.offerId,
      status: targetStatus,
      version: nextVersion,
    };
  },
});

/**
 * Schedules an offer for publication at a future start date.
 */
export const scheduleVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    offerStartDate: v.optional(v.number()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    await requireVoucherModuleActive(ctx, org._id);

    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    const now = Date.now();
    const startDate = args.offerStartDate ?? offer.validityConfig.offerStartDate;

    if (startDate <= now) {
      throw new Error("Scheduled offers must have an offer start date in the future.");
    }

    if (args.offerStartDate) {
      await ctx.db.patch(offer._id, {
        validityConfig: {
          ...offer.validityConfig,
          offerStartDate: startDate,
        },
        updatedAt: now,
      });
    }

    // Refresh offer
    const updatedOffer = (await ctx.db.get(offer._id))!;

    // Validate
    const validation = validateOfferConfig(updatedOffer, true);
    if (!validation.isValid) {
      throw new Error(`Cannot schedule incomplete offer: ${validation.errors.join("; ")}`);
    }

    const nextVersion = (updatedOffer.currentPublishedVersion || 0) + 1;

    const versionId = await ctx.db.insert("voucherOfferVersions", {
      organizationId: org._id,
      offerId: updatedOffer.offerId,
      offerDocId: updatedOffer._id,
      version: nextVersion,
      publishedAt: now,
      publishedBy: identity.subject,
      changeSummary: `Scheduled for activation at ${new Date(startDate).toISOString()}`,
      financialSnapshot: {
        purchasePrice: updatedOffer.purchasePrice,
        baseVoucherValue: updatedOffer.baseVoucherValue,
        bonusValue: updatedOffer.bonusValue,
        totalVoucherValue: updatedOffer.totalVoucherValue,
        currency: updatedOffer.currency,
      },
      redemptionConfig: updatedOffer.redemptionConfig,
      validityConfig: updatedOffer.validityConfig,
      giftingConfig: updatedOffer.giftingConfig,
      metadataSnapshot: {
        internalName: updatedOffer.internalName,
        customerDisplayName: updatedOffer.customerDisplayName,
        category: updatedOffer.category,
        voucherImageUrl: updatedOffer.voucherImageUrl,
        internalDescription: updatedOffer.internalDescription,
        customerDescription: updatedOffer.customerDescription,
      },
      createdAt: now,
    });

    await ctx.db.patch(updatedOffer._id, {
      status: "scheduled",
      currentPublishedVersion: nextVersion,
      currentPublishedVersionId: versionId,
      scheduledAt: now,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_scheduled",
      entityType: "offer",
      entityId: updatedOffer.offerId,
      versionReference: nextVersion,
      newState: { status: "scheduled", startDate },
    });

    return {
      success: true,
      offerId: updatedOffer.offerId,
      status: "scheduled",
      version: nextVersion,
    };
  },
});

/**
 * Pauses an active or scheduled offer.
 * Paused offers cannot receive new purchases, but existing issued vouchers remain 100% valid.
 */
export const pauseVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status === "paused") {
      return { success: true, offerId: offer.offerId, status: "paused", idempotentReplay: true };
    }

    if (offer.status !== "active" && offer.status !== "scheduled") {
      throw new Error(
        `Cannot pause offer: Only active or scheduled offers can be paused (current status: '${offer.status}').`
      );
    }

    const now = Date.now();
    await ctx.db.patch(offer._id, {
      status: "paused",
      pausedAt: now,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_paused",
      entityType: "offer",
      entityId: offer.offerId,
      previousState: { status: offer.status },
      newState: { status: "paused", pausedAt: now },
    });

    return {
      success: true,
      offerId: offer.offerId,
      status: "paused",
    };
  },
});

/**
 * Resumes a paused voucher offer.
 * Validates the offer's current lifecycle eligibility against server time:
 * If the sales window has elapsed, transitions to 'expired'.
 * If the start date is in the future, transitions to 'scheduled'.
 * Otherwise transitions to 'active'.
 */
export const resumeVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status !== "paused") {
      throw new Error(
        `Cannot resume offer: Offer is not paused (current status: '${offer.status}').`
      );
    }

    const now = Date.now();
    let newStatus: "active" | "scheduled" | "expired" = "active";

    if (offer.validityConfig.offerEndDate && now > offer.validityConfig.offerEndDate) {
      newStatus = "expired";
    } else if (offer.validityConfig.offerStartDate > now) {
      newStatus = "scheduled";
    } else {
      newStatus = "active";
    }

    await ctx.db.patch(offer._id, {
      status: newStatus,
      pausedAt: undefined,
      expiredAt: newStatus === "expired" ? now : offer.expiredAt,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_resumed",
      entityType: "offer",
      entityId: offer.offerId,
      previousState: { status: "paused" },
      newState: { status: newStatus },
    });

    return {
      success: true,
      offerId: offer.offerId,
      status: newStatus,
    };
  },
});

/**
 * Duplicates an existing voucher offer into a brand-new DRAFT offer with a new unique identity.
 */
export const duplicateVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    newInternalName: v.optional(v.string()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    await requireVoucherModuleActive(ctx, org._id);

    const source = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);
    const now = Date.now();
    const newOfferId = `VO-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newName = (args.newInternalName || `${source.internalName} (Copy)`).trim();
    const newDisplayName = `${source.customerDisplayName} (Copy)`.trim();

    const newOfferDocId = await ctx.db.insert("voucherOffers", {
      organizationId: org._id,
      offerId: newOfferId,
      internalName: newName,
      customerDisplayName: newDisplayName,
      internalDescription: source.internalDescription,
      customerDescription: source.customerDescription,
      voucherImageUrl: source.voucherImageUrl,
      voucherImageAssetId: source.voucherImageAssetId,
      voucherImageStorageId: source.voucherImageStorageId,
      category: source.category,
      status: "draft",
      latestDraftVersion: 1,

      purchasePrice: source.purchasePrice,
      baseVoucherValue: source.baseVoucherValue,
      bonusValue: source.bonusValue,
      totalVoucherValue: source.totalVoucherValue,
      currency: source.currency,

      redemptionConfig: { ...source.redemptionConfig },
      validityConfig: { ...source.validityConfig },
      giftingConfig: { ...source.giftingConfig },

      stats: {
        totalIssued: 0,
        totalRedeemed: 0,
        totalValueIssued: 0,
        totalValueRedeemed: 0,
      },

      createdBy: identity.subject,
      updatedBy: identity.subject,
      createdAt: now,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_duplicated",
      entityType: "offer",
      entityId: newOfferId,
      metadata: { sourceOfferId: source.offerId },
    });

    return {
      success: true,
      offerId: newOfferId,
      offerDocId: newOfferDocId,
    };
  },
});

/**
 * Archives an offer. Preserves all historical financial records and versions.
 */
export const archiveVoucherOffer = mutation({
  args: {
    offerIdOrDocId: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const offer = await resolveOfferDoc(ctx, org._id, args.offerIdOrDocId);

    if (offer.status === "archived") {
      return { success: true, offerId: offer.offerId, status: "archived", idempotentReplay: true };
    }

    const now = Date.now();
    await ctx.db.patch(offer._id, {
      status: "archived",
      archivedAt: now,
      updatedBy: identity.subject,
      updatedAt: now,
    });

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "offer_archived",
      entityType: "offer",
      entityId: offer.offerId,
      previousState: { status: offer.status },
      newState: { status: "archived", archivedAt: now },
    });

    return {
      success: true,
      offerId: offer.offerId,
      status: "archived",
    };
  },
});

// -------------------------------------------------------------------------
// CRON / INTERNAL LIFECYCLE ENGINE
// -------------------------------------------------------------------------

/**
 * Background automated lifecycle scheduler.
 * Automatically activates scheduled offers when their start time is reached,
 * and automatically expires active/scheduled offers when their end time passes.
 * Strictly idempotent. Never reactivates paused or archived offers.
 */
export const processScheduledOfferLifecycle = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let activatedCount = 0;
    let expiredCount = 0;

    // 1. Process scheduled offers ready for activation
    const scheduledOffers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_status", (q) => q.eq("status", "scheduled"))
      .collect();

    for (const offer of scheduledOffers) {
      if (offer.validityConfig.offerStartDate <= now) {
        // Check if already expired before even becoming active
        if (offer.validityConfig.offerEndDate && now > offer.validityConfig.offerEndDate) {
          await ctx.db.patch(offer._id, {
            status: "expired",
            expiredAt: now,
            updatedAt: now,
          });
          expiredCount++;
        } else {
          await ctx.db.patch(offer._id, {
            status: "active",
            updatedAt: now,
          });
          activatedCount++;

          await logVoucherActivity(ctx, {
            organizationId: offer.organizationId,
            actorUserId: "system:cron",
            actorName: "Voucher Lifecycle Scheduler",
            action: "offer_activated_by_schedule",
            entityType: "offer",
            entityId: offer.offerId,
            newState: { status: "active", activatedAt: now },
          });
        }
      }
    }

    // 2. Process active offers that reached their end date
    const activeOffers = await ctx.db
      .query("voucherOffers")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .collect();

    for (const offer of activeOffers) {
      if (offer.validityConfig.offerEndDate && now > offer.validityConfig.offerEndDate) {
        await ctx.db.patch(offer._id, {
          status: "expired",
          expiredAt: now,
          updatedAt: now,
        });
        expiredCount++;

        await logVoucherActivity(ctx, {
          organizationId: offer.organizationId,
          actorUserId: "system:cron",
          actorName: "Voucher Lifecycle Scheduler",
          action: "offer_expired_by_schedule",
          entityType: "offer",
          entityId: offer.offerId,
          newState: { status: "expired", expiredAt: now },
        });
      }
    }

    return {
      activatedCount,
      expiredCount,
      timestamp: now,
    };
  },
});

/**
 * Safely updates visualTheme / artworkPresetId / maximumRedemptionAmountPerOrder
 * on an existing offer and its published version without altering balances or transactions.
 */
export const internalBackfillOfferDesignAndLimit = internalMutation({
  args: {
    offerDocId: v.id("voucherOffers"),
    visualTheme: v.optional(v.string()),
    artworkPresetId: v.optional(v.string()),
    maximumRedemptionAmountPerOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerDocId);
    if (!offer) throw new Error("Offer not found");
    const now = Date.now();
    await ctx.db.patch(offer._id, {
      ...(args.visualTheme ? { visualTheme: args.visualTheme } : {}),
      ...(args.artworkPresetId ? { artworkPresetId: args.artworkPresetId } : {}),
      ...(args.maximumRedemptionAmountPerOrder !== undefined
        ? {
            redemptionConfig: {
              ...offer.redemptionConfig,
              maximumRedemptionAmountPerOrder: args.maximumRedemptionAmountPerOrder,
            },
          }
        : {}),
      updatedAt: now,
    });

    if (offer.currentPublishedVersionId) {
      const version = await ctx.db.get(offer.currentPublishedVersionId);
      if (version) {
        await ctx.db.patch(version._id, {
          metadataSnapshot: {
            ...version.metadataSnapshot,
            ...(args.visualTheme ? { visualTheme: args.visualTheme } : {}),
            ...(args.artworkPresetId ? { artworkPresetId: args.artworkPresetId } : {}),
          },
          ...(args.maximumRedemptionAmountPerOrder !== undefined
            ? {
                redemptionConfig: {
                  ...version.redemptionConfig,
                  maximumRedemptionAmountPerOrder: args.maximumRedemptionAmountPerOrder,
                },
              }
            : {}),
        });
      }
    }

    return { success: true, offerId: offer.offerId };
  },
});
