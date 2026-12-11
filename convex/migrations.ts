import { v } from "convex/values";
import type { FunctionReference } from "convex/server";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";

/**
 * Post-deploy data migrations for a store deployment.
 *
 * scripts/deploy-all-stores.mjs runs `migrations:runPending` on every store right
 * after `convex deploy`. Each migration runs once per store: completed names are
 * recorded in the `appliedMigrations` table and skipped on later deploys.
 *
 * To add a migration:
 *   1. Write an internalMutation that processes ONE batch and returns
 *      `{ done: boolean }`. It must be idempotent (safe to re-run on the same rows),
 *      because a crash between batches resumes from the start of the batch.
 *   2. Append `{ name, batch: internal.<module>.<fn> }` to MIGRATIONS below.
 *      Never rename or reorder existing entries; names are the applied-record key.
 *
 * The runner calls `batch` repeatedly (each call is its own transaction) until it
 * returns `done: true`, then marks the migration applied.
 */
type MigrationBatch = FunctionReference<
  "mutation",
  "internal",
  Record<string, never>,
  { done: boolean }
>;

type Migration = { name: string; batch: MigrationBatch };

// Append new migrations at the end. Example:
//   { name: "2026-12-backfill-order-channel", batch: internal.orders.backfillChannelBatch },
export const MIGRATIONS: Migration[] = [];

// Safety cap so a migration that never reports done cannot loop forever.
const MAX_BATCHES_PER_MIGRATION = 10_000;

export const listApplied = internalQuery({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const rows = await ctx.db.query("appliedMigrations").take(1000);
    return rows.map((row) => row.name);
  },
});

export const markApplied = internalMutation({
  args: { name: v.string(), batches: v.number(), durationMs: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("appliedMigrations")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();
    if (existing) return null;
    await ctx.db.insert("appliedMigrations", {
      name: args.name,
      batches: args.batches,
      durationMs: args.durationMs,
      appliedAt: Date.now(),
    });
    return null;
  },
});

const migrationResult = v.object({
  name: v.string(),
  status: v.union(v.literal("applied"), v.literal("skipped"), v.literal("pending")),
  batches: v.number(),
});

export const runPending = internalAction({
  args: { dryRun: v.optional(v.boolean()) },
  returns: v.object({
    applied: v.number(),
    pending: v.number(),
    results: v.array(migrationResult),
  }),
  handler: async (ctx, args) => {
    const applied = new Set(await ctx.runQuery(internal.migrations.listApplied, {}));
    const results: { name: string; status: "applied" | "skipped" | "pending"; batches: number }[] = [];

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.name)) {
        results.push({ name: migration.name, status: "skipped", batches: 0 });
        continue;
      }
      if (args.dryRun) {
        results.push({ name: migration.name, status: "pending", batches: 0 });
        continue;
      }

      const startedAt = Date.now();
      let batches = 0;
      let done = false;
      while (!done) {
        if (batches >= MAX_BATCHES_PER_MIGRATION) {
          throw new Error(
            `Migration "${migration.name}" did not finish after ${MAX_BATCHES_PER_MIGRATION} batches.`
          );
        }
        const res = await ctx.runMutation(migration.batch, {});
        batches++;
        done = res.done;
      }
      await ctx.runMutation(internal.migrations.markApplied, {
        name: migration.name,
        batches,
        durationMs: Date.now() - startedAt,
      });
      results.push({ name: migration.name, status: "applied", batches });
    }

    return {
      applied: results.filter((r) => r.status === "applied").length,
      pending: results.filter((r) => r.status === "pending").length,
      results,
    };
  },
});
