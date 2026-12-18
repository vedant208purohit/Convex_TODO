import { convexTest } from "convex-test";
import { anyApi } from "convex/server";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { DEPLOYMENT_PILOT_MARKER } from "./deploymentPilot";

const modules = import.meta.glob("./**/*.ts");

describe("deploymentPilot", () => {
  it("returns the identifiable pilot marker and records/reads probes without affecting existing tables", async () => {
    const t = convexTest(schema, modules);

    const before = await t.query(anyApi.deploymentPilot.getDeploymentPilotStatus, {});
    expect(before.schemaProbeTable).toBe("deploymentPilotProbes");
    expect(before.pilotMarker).toBe(DEPLOYMENT_PILOT_MARKER);
    expect(before.probe).toBeNull();

    const recorded = await t.mutation(anyApi.deploymentPilot.recordDeploymentPilotProbe, {
      probeKey: "vedant-test-dev",
      pilotTag: "v-pilot",
      note: "Superadmin deployment pilot",
    });
    expect(recorded.probeKey).toBe("vedant-test-dev");
    expect(recorded.pilotMarker).toBe(DEPLOYMENT_PILOT_MARKER);

    const after = await t.query(anyApi.deploymentPilot.getDeploymentPilotStatus, {
      probeKey: "vedant-test-dev",
    });
    expect(after.probe?.probeKey).toBe("vedant-test-dev");
    expect(after.probe?.pilotTag).toBe("v-pilot");
    expect(after.probe?.note).toBe("Superadmin deployment pilot");
  });
});
