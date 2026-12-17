import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const DEPLOYMENT_PILOT_MARKER = "phase-9f-pilot-2026-12-17";

export const getDeploymentPilotStatus = query({
  args: {
    probeKey: v.optional(v.string()),
  },
  returns: v.object({
    schemaProbeTable: v.string(),
    pilotMarker: v.string(),
    probe: v.union(
      v.null(),
      v.object({
        probeKey: v.string(),
        pilotTag: v.optional(v.string()),
        note: v.optional(v.string()),
        verifiedAt: v.number(),
      })
    ),
  }),
  handler: async (ctx, args) => {
    const key = args.probeKey?.trim();
    const doc = key
      ? await ctx.db
          .query("deploymentPilotProbes")
          .withIndex("by_probe_key", (q) => q.eq("probeKey", key))
          .first()
      : null;

    return {
      schemaProbeTable: "deploymentPilotProbes",
      pilotMarker: DEPLOYMENT_PILOT_MARKER,
      probe: doc
        ? {
            probeKey: doc.probeKey,
            pilotTag: doc.pilotTag,
            note: doc.note,
            verifiedAt: doc.verifiedAt,
          }
        : null,
    };
  },
});

export const recordDeploymentPilotProbe = mutation({
  args: {
    probeKey: v.string(),
    pilotTag: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  returns: v.object({
    probeKey: v.string(),
    pilotMarker: v.string(),
    verifiedAt: v.number(),
  }),
  handler: async (ctx, args) => {
    const probeKey = args.probeKey.trim();
    const verifiedAt = Date.now();
    const existing = await ctx.db
      .query("deploymentPilotProbes")
      .withIndex("by_probe_key", (q) => q.eq("probeKey", probeKey))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        pilotTag: args.pilotTag,
        note: args.note,
        verifiedAt,
      });
    } else {
      await ctx.db.insert("deploymentPilotProbes", {
        probeKey,
        pilotTag: args.pilotTag,
        note: args.note,
        verifiedAt,
      });
    }

    return {
      probeKey,
      pilotMarker: DEPLOYMENT_PILOT_MARKER,
      verifiedAt,
    };
  },
});
