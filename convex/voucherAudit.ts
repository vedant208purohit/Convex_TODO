import { MutationCtx, QueryCtx, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { resolveStoreOrganization, requireMember } from "./organizationUsers";

export interface LogVoucherActivityArgs {
  organizationId: Id<"organizations">;
  actorUserId: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: "module" | "offer" | "offer_version" | "settings" | "voucher" | "purchase" | "redemption";
  entityId: string;
  versionReference?: number;
  previousState?: any;
  newState?: any;
  metadata?: any;
}

/**
 * Persists an immutable audit log entry for voucher-related administrative and lifecycle actions.
 */
export async function logVoucherActivity(
  ctx: MutationCtx,
  args: LogVoucherActivityArgs
) {
  const now = Date.now();
  return await ctx.db.insert("voucherAuditLogs", {
    organizationId: args.organizationId,
    actorUserId: args.actorUserId,
    actorName: args.actorName,
    actorRole: args.actorRole,
    action: args.action,
    entityType: args.entityType,
    entityId: args.entityId,
    versionReference: args.versionReference,
    previousState: args.previousState,
    newState: args.newState,
    metadata: args.metadata,
    timestamp: now,
  });
}

/**
 * Backward compatibility alias for system / customer voucher audit logging
 */
export async function logVoucherAudit(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    entityType: "module" | "offer" | "offer_version" | "settings" | "voucher" | "purchase" | "redemption";
    entityId: string;
    action: string;
    actorRole?: string;
    actorPhone?: string;
    details?: any;
  }
) {
  return await logVoucherActivity(ctx, {
    organizationId: args.organizationId,
    actorUserId: args.actorPhone || "system",
    actorRole: args.actorRole || "system",
    action: args.action,
    entityType: args.entityType,
    entityId: args.entityId,
    metadata: args.details,
  });
}

/**
 * Query recent voucher audit logs for the organization.
 */
export const listVoucherAuditLogs = query({
  args: {
    explicitOrgId: v.optional(v.id("organizations")),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { org } = await requireMember(ctx, args.explicitOrgId);

    const logs = await ctx.db
      .query("voucherAuditLogs")
      .withIndex("by_timestamp", (q) => q.eq("organizationId", org._id))
      .order("desc")
      .collect();

    let filtered = logs;
    if (args.entityType) {
      filtered = filtered.filter((l) => l.entityType === args.entityType);
    }
    if (args.entityId) {
      filtered = filtered.filter((l) => l.entityId === args.entityId);
    }

    const max = args.limit && args.limit > 0 ? Math.min(args.limit, 100) : 50;
    return filtered.slice(0, max);
  },
});
