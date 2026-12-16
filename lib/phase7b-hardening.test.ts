import { describe, it, expect } from "vitest";
import { resolveWorkerNameFromBranch } from "../scripts/cf-run.mjs";
import { buildChildAuthConfig } from "../convex/authConfigHelper";

describe("Phase 7B-1 — pos-default Worker naming and Clerk issuer isolation", () => {
  it("1. Resolves Worker names cleanly and fails closed on detached HEAD", () => {
    expect(resolveWorkerNameFromBranch("pos-default", "main", "")).toBe("pos-default");
    expect(resolveWorkerNameFromBranch("pos-default", "master", "")).toBe("pos-default");
    expect(resolveWorkerNameFromBranch("pos-default", "development", "")).toBe("pos-default-dev");
    expect(resolveWorkerNameFromBranch("pos-default", "feat/ui-fix", "")).toBe("pos-default-dev");
    expect(() => resolveWorkerNameFromBranch("pos-default", "HEAD", "")).toThrow(/Detached HEAD/);
    expect(resolveWorkerNameFromBranch("pos-default", "HEAD", "dev")).toBe("pos-default-dev");
    expect(resolveWorkerNameFromBranch("pos-default", "HEAD", "prod")).toBe("pos-default");
  });

  it("2. Production child auth config accepts only Production Clerk issuer(s) and rejects Dev issuers", () => {
    const prodCfg = buildChildAuthConfig({
      CLERK_JWT_ISSUER_DOMAIN: "https://clerk.app.get-prest.com",
      MASTER_CLERK_JWT_ISSUER_DOMAIN: "https://clerk.new-app.get-prest.com",
      DEFX_ENVIRONMENT: "production",
    });
    expect(prodCfg.providers.map((p) => p.domain)).toEqual([
      "https://clerk.app.get-prest.com",
      "https://clerk.new-app.get-prest.com",
    ]);

    expect(() =>
      buildChildAuthConfig({
        CLERK_JWT_ISSUER_DOMAIN: "https://modest-raptor-18.clerk.accounts.dev",
        DEFX_ENVIRONMENT: "production",
      })
    ).toThrow(/forbidden in Production/);
  });

  it("3. Development child auth config accepts only Development Clerk issuer(s) and rejects Prod issuers", () => {
    const devCfg = buildChildAuthConfig({
      CLERK_JWT_ISSUER_DOMAIN: "https://modest-raptor-18.clerk.accounts.dev",
      MASTER_CLERK_JWT_ISSUER_DOMAIN: "https://neat-oyster-3072.clerk.accounts.dev",
      DEFX_ENVIRONMENT: "development",
    });
    expect(devCfg.providers.map((p) => p.domain)).toEqual([
      "https://modest-raptor-18.clerk.accounts.dev",
      "https://neat-oyster-3072.clerk.accounts.dev",
    ]);

    expect(() =>
      buildChildAuthConfig({
        CLERK_JWT_ISSUER_DOMAIN: "https://clerk.app.get-prest.com",
        DEFX_ENVIRONMENT: "development",
      })
    ).toThrow(/forbidden in Development/);
  });

  it("4. Fails closed when CLERK_JWT_ISSUER_DOMAIN is missing", () => {
    expect(() => buildChildAuthConfig({})).toThrow(/CLERK_JWT_ISSUER_DOMAIN must be configured/);
  });
});
