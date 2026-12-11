import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./organizationUsers";
import {
  aggregatorSettingsValidator,
  deliveryChargeSettingsValidator,
  DEFAULT_DELIVERY_CHARGE_SETTINGS,
  getAggregatorPlatforms,
  sanitizeAggregatorSettings,
  sanitizeDeliveryChargeSettings,
} from "./orderChannels";

/**
 * Admin query: delivery fee rules and delivery platforms for the store (Settings screen).
 * The cashier reads the same values from the organization record.
 * Returns the defaults when the owner has not configured anything yet.
 */
export const getDeliverySettings = query({
  args: { organizationId: v.optional(v.id("organizations")) },
  handler: async (ctx, args) => {
    const { org } = await requireAdmin(ctx, args.organizationId);
    return {
      deliveryCharge: org.deliveryChargeSettings ?? DEFAULT_DELIVERY_CHARGE_SETTINGS,
      aggregatorPlatforms: getAggregatorPlatforms(org.aggregatorSettings),
      hasStoreLocation: org.latitude !== undefined && org.longitude !== undefined,
    };
  },
});

/** Admin mutation: sets how the delivery fee is charged on delivery orders. */
export const updateDeliveryChargeSettings = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
    settings: deliveryChargeSettingsValidator,
  },
  handler: async (ctx, args) => {
    const { org } = await requireAdmin(ctx, args.organizationId);
    const settings = sanitizeDeliveryChargeSettings(args.settings);
    await ctx.db.patch(org._id, { deliveryChargeSettings: settings, updatedAt: Date.now() });
    return settings;
  },
});

/** Admin mutation: sets which delivery platforms the cashier can record orders for. */
export const updateAggregatorSettings = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
    settings: aggregatorSettingsValidator,
  },
  handler: async (ctx, args) => {
    const { org } = await requireAdmin(ctx, args.organizationId);
    const settings = sanitizeAggregatorSettings(args.settings);
    await ctx.db.patch(org._id, {
      aggregatorSettings: settings,
      // Keep the legacy flag in step so older screens reflect the change.
      deliveryAggregator: settings.platforms.some((p) => p.enabled),
      updatedAt: Date.now(),
    });
    return settings;
  },
});
