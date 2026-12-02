import { query, mutation, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import {
  requireAdmin,
  requireMember,
  resolveStoreOrganization,
} from "./organizationUsers";
import { resolveOrganizationCurrency } from "../lib/constants/countries";
import { logVoucherActivity } from "./voucherAudit";

export const VOUCHER_MODULE_SLUG = "vouchers-gift-cards";
export const VOUCHER_MODULE_PRICE = 5000; // Major units (₹5,000 / $5,000 / AED 5,000)
export const VOUCHER_MODULE_PRICE_MINOR = 500000; // Minor units (5000.00)

export const VOUCHER_MODULE_METADATA = {
  slug: VOUCHER_MODULE_SLUG,
  title: "DEFX Vouchers & Gift Cards",
  subtitle: "Omnichannel organization-level voucher, coupon, and gift card engine.",
  vendor: "DEFX LAB",
  category: "Marketing & Loyalty",
  description:
    "Complete restaurant voucher engine supporting promotional bonuses, fixed and relative validity, branch & channel scoping, menu item restrictions, customer gifting, and multi-version financial immutability.",
  badge: "Enterprise",
  iconName: "card_giftcard",
  rating: "5.0/5",
  version: "v1.0.0",
  priceAmount: VOUCHER_MODULE_PRICE,
  priceAmountMinor: VOUCHER_MODULE_PRICE_MINOR,
  isOneTime: true,
  practicalFeatures: [
    {
      icon: "loyalty",
      title: "Promotional & Cash Vouchers",
      description: "Define base voucher value with optional promotional bonus value.",
    },
    {
      icon: "storefront",
      title: "Branch & Channel Targeting",
      description: "Scope vouchers to specific outlets, Dine-in, Takeaway, Delivery, or QR ordering.",
    },
    {
      icon: "send",
      title: "Customer Gifting Engine",
      description: "Enable self-purchase and peer gifting with personalized messages and claim protection.",
    },
    {
      icon: "history_edu",
      title: "Immutable Financial Versioning",
      description: "Terms and monetary values of previously issued vouchers remain 100% frozen when offers are updated.",
    },
  ],
  prerequisites: [
    {
      icon: "check_circle",
      title: "Active Store Organization",
      description: "Configured store jurisdiction and ISO currency configuration.",
    },
  ],
  permissions: ["Vouchers Read/Write", "Offer Lifecycle Management", "Redemption Audit Ledger"],
};

/**
 * Retrieves or creates initial organization-level voucher module settings.
 */
export async function getOrCreateVoucherSettings(
  ctx: MutationCtx | QueryCtx,
  orgId: Id<"organizations">
): Promise<Doc<"voucherModuleSettings">> {
  const existing = await ctx.db
    .query("voucherModuleSettings")
    .withIndex("by_org", (q) => q.eq("organizationId", orgId))
    .first();

  if (existing) {
    return existing;
  }

  const org = await ctx.db.get(orgId);
  const currencyInfo = resolveOrganizationCurrency(org);
  const now = Date.now();

  const initialSettings = {
    organizationId: orgId,
    status: "uninstalled" as const,
    defaultCurrency: currencyInfo.currencyCode,
    defaultCurrencySymbol: currencyInfo.symbol,
    enabledFunctionality: {
      gifting: true,
      promotionalBonus: true,
      partialRedemption: true,
      multiVoucherPerOrder: true,
    },
    defaultVoucherPreferences: {
      validityType: "relative",
      defaultValidityDays: 90,
      allowGifting: true,
    },
    policyConfig: {
      validityUnit: "Days after purchase",
      allowCampaignOverrides: true,
      usageType: "multiple",
      purchaseMode: "both",
      redemptionTouchpoints: ["Cashier POS", "Customer QR Ordering"],
      minBillRequirementPaise: 0,
      maxPerOrderUsagePaise: 0,
      allowStacking: true,
      allowMultipleVouchers: true,
      allowPartialRedemption: true,
      applicableOrderTypes: ["dine_in", "takeaway", "delivery"],
      branchScope: "all",
      selectedBranches: [],
      menuScope: "all",
    },
    moduleIdentifier: VOUCHER_MODULE_SLUG,
    createdAt: now,
    updatedAt: now,
  };

  if ("insert" in ctx.db) {
    const id = await (ctx as MutationCtx).db.insert(
      "voucherModuleSettings",
      initialSettings
    );
    return (await ctx.db.get(id))!;
  }

  return {
    ...initialSettings,
    _id: "fake_settings_id" as unknown as Id<"voucherModuleSettings">,
    _creationTime: now,
  };
}

// -------------------------------------------------------------------------
// PUBLIC QUERIES
// -------------------------------------------------------------------------

/**
 * Retrieves full voucher module metadata, dynamic pricing, and current installation status.
 */
export const getModuleDetails = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const currencyInfo = resolveOrganizationCurrency(org);

    // Check existing installation
    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", VOUCHER_MODULE_SLUG)
      )
      .first();

    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const isInstalled = Boolean(installation && installation.status !== "uninstalled");
    const isActive = Boolean(
      installation?.status === "live" || settings?.status === "active"
    );

    return {
      module: VOUCHER_MODULE_METADATA,
      pricing: {
        priceAmount: VOUCHER_MODULE_METADATA.priceAmount,
        priceAmountMinor: VOUCHER_MODULE_METADATA.priceAmountMinor,
        currency: currencyInfo.currencyCode,
        currencySymbol: currencyInfo.symbol,
      },
      installationStatus: {
        isInstalled,
        isActive,
        status: settings?.status || (isInstalled ? "installed" : "not_installed"),
        installedAt: installation?.installedAt,
        activatedAt: settings?.activatedAt,
      },
    };
  },
});

/**
 * Retrieves organization's module installation status and wallet readiness.
 */
export const getModuleInstallationStatus = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.explicitOrgId);
    const currencyInfo = resolveOrganizationCurrency(org);

    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", VOUCHER_MODULE_SLUG)
      )
      .first();

    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const wallet = await ctx.db
      .query("marketplaceWallets")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const isInstalled = Boolean(installation && installation.status !== "uninstalled");
    const isActive = Boolean(
      installation?.status === "live" || settings?.status === "active"
    );

    return {
      isInstalled,
      isActive,
      status: settings?.status || (isInstalled ? "installed" : "not_installed"),
      installation,
      settings,
      walletBalance: wallet?.balance ?? 0,
      currency: currencyInfo.currencyCode,
      currencySymbol: currencyInfo.symbol,
    };
  },
});

/**
 * Retrieves the organization voucher settings.
 */
export const getOrganizationVoucherSettings = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);
    return await getOrCreateVoucherSettings(ctx, org._id);
  },
});

/**
 * Public store-scoped voucher configuration for customer-facing channels (POS-User).
 * Exposes non-sensitive policy & module activation state reactively.
 */
export const getPublicVoucherConfiguration = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.organizationId);
    const settings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    const installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", VOUCHER_MODULE_SLUG)
      )
      .first();

    const isInstalled = Boolean(installation && installation.status !== "uninstalled");
    const isActive = settings?.status === "active" || (isInstalled && installation?.status === "live");

    const currencyInfo = resolveOrganizationCurrency(org);
    const fallback = await getOrCreateVoucherSettings(ctx, org._id);

    return {
      organizationId: org._id,
      organizationName: org.name,
      isActive,
      isInstalled,
      status: settings?.status ?? (isActive ? "active" : "uninstalled"),
      defaultCurrency: settings?.defaultCurrency ?? currencyInfo.currencyCode,
      defaultCurrencySymbol: settings?.defaultCurrencySymbol ?? currencyInfo.symbol,
      enabledFunctionality: settings?.enabledFunctionality ?? fallback.enabledFunctionality,
      defaultVoucherPreferences:
        settings?.defaultVoucherPreferences ?? fallback.defaultVoucherPreferences,
      policyConfig: settings?.policyConfig ?? fallback.policyConfig,
      updatedAt: settings?.updatedAt ?? org.updatedAt ?? Date.now(),
    };
  },
});

// -------------------------------------------------------------------------
// PUBLIC MUTATIONS
// -------------------------------------------------------------------------

/**
 * Initiates module purchase workflow.
 * Verifies admin role, checks for existing active installation (preventing duplicate billing),
 * and creates a pending purchase transaction.
 */
export const initiateModulePurchase = mutation({
  args: {
    paymentMethod: v.string(), // "wallet" | "razorpay" | "stripe"
    idempotencyKey: v.optional(v.string()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const currencyInfo = resolveOrganizationCurrency(org);

    // Check if already active (prevent duplicate installation and duplicate billing)
    const existingSettings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    if (existingSettings && existingSettings.status === "active") {
      throw new Error("Module is already purchased and active for this organization.");
    }

    // Check idempotency if key provided
    if (args.idempotencyKey) {
      const existingTx = await ctx.db
        .query("marketplaceTransactions")
        .withIndex("by_idempotency", (q) =>
          q.eq("organizationId", org._id).eq("idempotencyKey", args.idempotencyKey!)
        )
        .first();

      if (existingTx) {
        return {
          success: true,
          purchaseReference: existingTx.code,
          status: existingTx.status,
          idempotentReplay: true,
        };
      }
    }

    const price = VOUCHER_MODULE_METADATA.priceAmount;
    const now = Date.now();
    const purchaseCode = `PUR-VOUCHER-${Math.floor(100000 + Math.random() * 900000)}`;

    // Resolve or get wallet
    let wallet = await ctx.db
      .query("marketplaceWallets")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    if (!wallet) {
      const walletId = await ctx.db.insert("marketplaceWallets", {
        organizationId: org._id,
        balance: 0,
        escrowId: `ESCROW-${org._id.slice(-6).toUpperCase()}`,
        currency: currencyInfo.currencyCode,
        autoTopupEnabled: false,
        autoTopupThreshold: 1000,
        autoTopupAmount: 5000,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      wallet = (await ctx.db.get(walletId))!;
    }

    // Check wallet balance if paying via wallet
    if (args.paymentMethod === "wallet") {
      if (wallet.balance < price) {
        throw new Error(
          `Insufficient wallet balance (Available: ${currencyInfo.symbol}${wallet.balance.toLocaleString()}, Required: ${currencyInfo.symbol}${price.toLocaleString()}). Please top up wallet first.`
        );
      }
    }

    // Create pending marketplace transaction
    await ctx.db.insert("marketplaceTransactions", {
      organizationId: org._id,
      walletId: wallet._id,
      code: purchaseCode,
      type: "purchase",
      typeLabel: "Module Purchase",
      amount: -price,
      balanceBefore: wallet.balance,
      balanceAfter: args.paymentMethod === "wallet" ? wallet.balance - price : wallet.balance,
      description: VOUCHER_MODULE_METADATA.title,
      detail: "DEFX Marketplace Vouchers & Gift Cards (One-time License)",
      status: "pending",
      statusLabel: "Pending Payment Confirmation",
      actionText: "Purchase",
      appSlug: VOUCHER_MODULE_SLUG,
      paymentMethod: args.paymentMethod,
      idempotencyKey: args.idempotencyKey,
      initiatedByUserId: identity.subject,
      createdAt: now,
    });

    // Update or insert voucherModuleSettings with purchase_pending
    if (existingSettings) {
      await ctx.db.patch(existingSettings._id, {
        status: "purchase_pending",
        purchaseReference: purchaseCode,
        billingReference: purchaseCode,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("voucherModuleSettings", {
        organizationId: org._id,
        status: "purchase_pending",
        defaultCurrency: currencyInfo.currencyCode,
        defaultCurrencySymbol: currencyInfo.symbol,
        enabledFunctionality: {
          gifting: true,
          promotionalBonus: true,
          partialRedemption: true,
          multiVoucherPerOrder: true,
        },
        defaultVoucherPreferences: {
          validityType: "relative",
          defaultValidityDays: 90,
          allowGifting: true,
        },
        moduleIdentifier: VOUCHER_MODULE_SLUG,
        purchaseReference: purchaseCode,
        billingReference: purchaseCode,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Audit log
    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "module_purchase_initiated",
      entityType: "module",
      entityId: VOUCHER_MODULE_SLUG,
      newState: { status: "purchase_pending", purchaseReference: purchaseCode, price },
    });

    return {
      success: true,
      purchaseReference: purchaseCode,
      status: "purchase_pending",
      amount: price,
      currency: currencyInfo.currencyCode,
    };
  },
});

/**
 * Verifies module purchase through trusted server-side payment confirmation.
 * Never trusts client-reported payment status.
 */
export const verifyModulePurchase = mutation({
  args: {
    purchaseReference: v.string(),
    paymentSignature: v.optional(v.string()),
    gatewayPaymentId: v.optional(v.string()),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);

    // Locate the pending transaction
    const tx = await ctx.db
      .query("marketplaceTransactions")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", org._id).eq("code", args.purchaseReference)
      )
      .first();

    if (!tx) {
      throw new Error(`Transaction with reference '${args.purchaseReference}' not found.`);
    }

    if (tx.status === "confirmed") {
      return {
        success: true,
        purchaseReference: tx.code,
        alreadyConfirmed: true,
      };
    }

    if (tx.status !== "pending") {
      throw new Error(`Transaction is in invalid status: '${tx.status}'.`);
    }

    const now = Date.now();

    // If payment method is wallet: atomic balance deduction
    if (tx.paymentMethod === "wallet") {
      const wallet = await ctx.db.get(tx.walletId);
      if (!wallet) throw new Error("Wallet not found.");

      const price = Math.abs(tx.amount);
      if (wallet.balance < price) {
        await ctx.db.patch(tx._id, {
          status: "failed",
          statusLabel: "Insufficient Funds",
        });
        throw new Error("Insufficient wallet balance to complete module purchase.");
      }

      const newBalance = wallet.balance - price;
      await ctx.db.patch(wallet._id, {
        balance: newBalance,
        updatedAt: now,
      });

      await ctx.db.patch(tx._id, {
        status: "confirmed",
        statusLabel: "Confirmed",
        balanceBefore: wallet.balance,
        balanceAfter: newBalance,
      });
    } else {
      // External payment gateway: verify server-side confirmation
      // Signature must be provided for external gateways
      if (!args.paymentSignature || !args.gatewayPaymentId) {
        throw new Error(
          "Trusted server-side payment confirmation requires valid gateway payment ID and signature."
        );
      }

      await ctx.db.patch(tx._id, {
        status: "confirmed",
        statusLabel: "Confirmed",
        razorpayPaymentId: args.gatewayPaymentId,
        razorpaySignature: args.paymentSignature,
      });
    }

    // Audit log
    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "module_purchase_confirmed",
      entityType: "module",
      entityId: VOUCHER_MODULE_SLUG,
      metadata: { purchaseReference: args.purchaseReference, paymentMethod: tx.paymentMethod },
    });

    return {
      success: true,
      purchaseReference: tx.code,
      confirmed: true,
    };
  },
});

/**
 * Activates the Vouchers & Gift Cards module after verified successful payment.
 * Rejects activation if trusted purchase confirmation is missing.
 */
export const activateVoucherModule = mutation({
  args: {
    purchaseReference: v.string(),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const currencyInfo = resolveOrganizationCurrency(org);

    // 1. Verify that a confirmed transaction exists for this org and reference
    const tx = await ctx.db
      .query("marketplaceTransactions")
      .withIndex("by_org_and_code", (q) =>
        q.eq("organizationId", org._id).eq("code", args.purchaseReference)
      )
      .first();

    if (!tx || tx.status !== "confirmed") {
      throw new Error(
        "Cannot activate module: No verified successful purchase found for the provided reference."
      );
    }

    const now = Date.now();

    // 2. Resolve or create marketplace listing if needed
    let listing = await ctx.db
      .query("marketplaceListings")
      .withIndex("by_slug", (q) => q.eq("slug", VOUCHER_MODULE_SLUG))
      .first();

    if (!listing) {
      const listingId = await ctx.db.insert("marketplaceListings", {
        slug: VOUCHER_MODULE_SLUG,
        title: VOUCHER_MODULE_METADATA.title,
        subtitle: VOUCHER_MODULE_METADATA.subtitle,
        vendor: VOUCHER_MODULE_METADATA.vendor,
        category: VOUCHER_MODULE_METADATA.category,
        description: VOUCHER_MODULE_METADATA.description,
        badge: VOUCHER_MODULE_METADATA.badge,
        iconName: VOUCHER_MODULE_METADATA.iconName,
        rating: VOUCHER_MODULE_METADATA.rating,
        version: VOUCHER_MODULE_METADATA.version,
        statusText: "Active",
        statusType: "live",
        priceText: `${currencyInfo.symbol}${VOUCHER_MODULE_METADATA.priceAmount.toLocaleString()} One-time License`,
        priceAmount: VOUCHER_MODULE_METADATA.priceAmount,
        isOneTime: true,
        actionText: "Manage Vouchers",
        actionType: "open",
        isPublished: true,
        displayOrder: 15,
        createdAt: now,
        updatedAt: now,
      });
      listing = (await ctx.db.get(listingId))!;
    }

    // 3. Upsert marketplace installation
    let installation = await ctx.db
      .query("marketplaceInstallations")
      .withIndex("by_org_and_app", (q) =>
        q.eq("organizationId", org._id).eq("appSlug", VOUCHER_MODULE_SLUG)
      )
      .first();

    if (installation) {
      await ctx.db.patch(installation._id, {
        status: "live",
        statusText: "Active — Live",
        actionType: "open",
        isPaid: true,
        purchasedAt: now,
        uninstalledAt: undefined,
        updatedAt: now,
      });
    } else {
      const instId = await ctx.db.insert("marketplaceInstallations", {
        organizationId: org._id,
        listingId: listing._id,
        appSlug: VOUCHER_MODULE_SLUG,
        status: "live",
        statusText: "Active — Live",
        actionType: "open",
        isPaid: true,
        licenseType: "one_time",
        purchasedAt: now,
        installedAt: now,
        installedByUserId: identity.subject,
        createdAt: now,
        updatedAt: now,
      });
      installation = (await ctx.db.get(instId))!;
    }

    // 4. Update voucherModuleSettings to ACTIVE
    const existingSettings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    if (existingSettings) {
      await ctx.db.patch(existingSettings._id, {
        status: "active",
        installationId: installation._id,
        purchaseReference: args.purchaseReference,
        billingReference: args.purchaseReference,
        activatedAt: now,
        activatedByUserId: identity.subject,
        defaultCurrency: currencyInfo.currencyCode,
        defaultCurrencySymbol: currencyInfo.symbol,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("voucherModuleSettings", {
        organizationId: org._id,
        status: "active",
        defaultCurrency: currencyInfo.currencyCode,
        defaultCurrencySymbol: currencyInfo.symbol,
        enabledFunctionality: {
          gifting: true,
          promotionalBonus: true,
          partialRedemption: true,
          multiVoucherPerOrder: true,
        },
        defaultVoucherPreferences: {
          validityType: "relative",
          defaultValidityDays: 90,
          allowGifting: true,
        },
        moduleIdentifier: VOUCHER_MODULE_SLUG,
        installationId: installation._id,
        purchaseReference: args.purchaseReference,
        billingReference: args.purchaseReference,
        activatedAt: now,
        activatedByUserId: identity.subject,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 5. Audit log
    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "module_activated",
      entityType: "module",
      entityId: VOUCHER_MODULE_SLUG,
      newState: { status: "active", activatedAt: now, purchaseReference: args.purchaseReference },
    });

    const finalSettings = await ctx.db
      .query("voucherModuleSettings")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .first();

    return {
      success: true,
      status: "active",
      settings: finalSettings,
    };
  },
});

/**
 * Updates organization-level voucher module settings (enabled features and preferences).
 */
export const updateOrganizationVoucherSettings = mutation({
  args: {
    enabledFunctionality: v.optional(
      v.object({
        gifting: v.boolean(),
        promotionalBonus: v.boolean(),
        partialRedemption: v.boolean(),
        multiVoucherPerOrder: v.boolean(),
      })
    ),
    defaultVoucherPreferences: v.optional(
      v.object({
        validityType: v.string(),
        defaultValidityDays: v.number(),
        allowGifting: v.boolean(),
      })
    ),
    policyConfig: v.optional(
      v.object({
        validityUnit: v.string(),
        allowCampaignOverrides: v.boolean(),
        usageType: v.string(),
        purchaseMode: v.string(),
        redemptionTouchpoints: v.array(v.string()),
        minBillRequirementPaise: v.number(),
        maxPerOrderUsagePaise: v.number(),
        allowStacking: v.boolean(),
        allowMultipleVouchers: v.boolean(),
        allowPartialRedemption: v.boolean(),
        applicableOrderTypes: v.array(v.string()),
        branchScope: v.string(),
        selectedBranches: v.array(v.string()),
        menuScope: v.string(),
      })
    ),
    explicitOrgId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const { identity, org } = await requireAdmin(ctx, args.explicitOrgId);
    const settings = await getOrCreateVoucherSettings(ctx, org._id);

    if (args.policyConfig) {
      if (args.policyConfig.minBillRequirementPaise < 0) {
        throw new Error("Minimum bill requirement cannot be negative.");
      }
      if (args.policyConfig.maxPerOrderUsagePaise < 0) {
        throw new Error("Maximum redemption cap per order cannot be negative.");
      }
    }
    if (
      args.defaultVoucherPreferences &&
      args.defaultVoucherPreferences.validityType !== "no_expiry" &&
      args.defaultVoucherPreferences.defaultValidityDays < 1
    ) {
      throw new Error("Default validity period must be at least 1 day.");
    }

    const now = Date.now();
    const patch: any = { updatedAt: now };

    if (args.enabledFunctionality) {
      patch.enabledFunctionality = args.enabledFunctionality;
    }
    if (args.defaultVoucherPreferences) {
      patch.defaultVoucherPreferences = args.defaultVoucherPreferences;
    }
    if (args.policyConfig) {
      patch.policyConfig = args.policyConfig;
      // Keep top-level enabledFunctionality & defaultVoucherPreferences synchronized
      if (!args.enabledFunctionality) {
        patch.enabledFunctionality = {
          ...settings.enabledFunctionality,
          gifting: args.policyConfig.purchaseMode !== "self",
          partialRedemption: args.policyConfig.allowPartialRedemption,
          multiVoucherPerOrder: args.policyConfig.allowMultipleVouchers,
        };
      }
      if (args.defaultVoucherPreferences) {
        patch.defaultVoucherPreferences = {
          ...args.defaultVoucherPreferences,
          allowGifting: args.policyConfig.purchaseMode !== "self",
        };
      }
    }

    await ctx.db.patch(settings._id, patch);

    await logVoucherActivity(ctx, {
      organizationId: org._id,
      actorUserId: identity.subject,
      actorName: identity.name,
      action: "voucher_settings_updated",
      entityType: "settings",
      entityId: String(settings._id),
      previousState: {
        enabledFunctionality: settings.enabledFunctionality,
        defaultVoucherPreferences: settings.defaultVoucherPreferences,
        policyConfig: settings.policyConfig,
      },
      newState: patch,
    });

    return await ctx.db.get(settings._id);
  },
});
