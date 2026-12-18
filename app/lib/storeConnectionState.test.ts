import { describe, expect, it } from "vitest";
import {
  classifyStoreResolutionError,
  isSuperadminRoute,
} from "./storeConnectionState";

describe("isSuperadminRoute", () => {
  it("bypasses store connection guard for /superadmin routes", () => {
    expect(isSuperadminRoute("/superadmin")).toBe(true);
    expect(isSuperadminRoute("/superadmin/deployments")).toBe(true);
    expect(isSuperadminRoute("/superadmin/deployments/123")).toBe(true);
    expect(isSuperadminRoute("/dashboard")).toBe(false);
    expect(isSuperadminRoute("/cashier")).toBe(false);
    expect(isSuperadminRoute(null)).toBe(false);
  });
});

describe("classifyStoreResolutionError", () => {
  it("surfaces actual sanitized failure message and metadata for failed deployments (never provisioning)", () => {
    const res = classifyStoreResolutionError(503, {
      code: "DEPLOYMENT_FAILED",
      deploymentStatus: "failed",
      environment: "dev",
      organization: { id: "org_1", slug: "vedant-test", name: "Vedant-Test" },
      releaseTag: "deployment-pilot-v1.0.0",
      failedStage: "migrations",
      failedAt: 1734400000000,
      errorMessage: "[migrations] You do not have permission (deployment:functions:runInternalActions).",
      workflowRunUrl: "https://github.com/joshidhruv/pos-master/actions/runs/999",
    });

    expect(res.errorCode).toBe("DEPLOYMENT_FAILED");
    expect(res.errorMessage).toContain("deployment:functions:runInternalActions");
    expect(res.errorMessage).not.toContain("currently provisioning or deploying");
    expect(res.meta?.storeName).toBe("Vedant-Test");
    expect(res.meta?.failedStage).toBe("migrations");
    expect(res.meta?.releaseTag).toBe("deployment-pilot-v1.0.0");
    expect(res.meta?.workflowRunUrl).toContain("actions/runs/999");
  });

  it("distinguishes deploying, provisioning, and not_configured states", () => {
    expect(
      classifyStoreResolutionError(503, {
        code: "DEPLOYMENT_DEPLOYING",
        deploymentStatus: "deploying",
      }).errorCode
    ).toBe("DEPLOYMENT_DEPLOYING");

    expect(
      classifyStoreResolutionError(503, {
        code: "DEPLOYMENT_PROVISIONING",
        deploymentStatus: "provisioning",
      }).errorCode
    ).toBe("DEPLOYMENT_PROVISIONING");

    expect(
      classifyStoreResolutionError(503, {
        code: "DEPLOYMENT_NOT_CONFIGURED",
        deploymentStatus: "not_configured",
      }).errorCode
    ).toBe("DEPLOYMENT_NOT_CONFIGURED");
  });
});
