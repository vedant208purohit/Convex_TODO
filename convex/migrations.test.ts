/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("post-deploy migrations", () => {
  it("records an applied migration only once", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.migrations.markApplied, { name: "m1", batches: 2, durationMs: 10 });
    await t.mutation(internal.migrations.markApplied, { name: "m1", batches: 5, durationMs: 99 });
    const applied = await t.query(internal.migrations.listApplied, {});
    expect(applied).toEqual(["m1"]);
  });

  it("runPending is a no-op when nothing is registered", async () => {
    const t = convexTest(schema, modules);
    const res = await t.action(internal.migrations.runPending, {});
    expect(res).toEqual({ applied: 0, pending: 0, results: [] });
    const dry = await t.action(internal.migrations.runPending, { dryRun: true });
    expect(dry.pending).toBe(0);
  });
});
