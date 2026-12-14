import { describe, expect, test } from "vitest";
import {
  DOMAIN_CONTRACT,
  classifyHostname,
  detectEnvironment,
  extractHostname,
  getAllowedOrigins,
  getDefaultAppUrl,
  getMasterAppUrl,
  sanitizeRedirectUrl,
  validateRedirectUrl,
} from "./domainConfig";

describe("domainConfig — centralized multi-environment domain architecture", () => {
  describe("hostname extraction & classification", () => {
    test("extracts hostnames from URLs, origins, host:port, and bare hosts", () => {
      expect(extractHostname("http://localhost:3000/dashboard")).toBe("localhost");
      expect(extractHostname("https://dev-app.get-prest.com")).toBe("dev-app.get-prest.com");
      expect(extractHostname("dev-default.get-prest.com:443")).toBe("dev-default.get-prest.com");
      expect(extractHostname("APP.GET-PREST.COM")).toBe("app.get-prest.com");
      expect(extractHostname("")).toBeNull();
      expect(extractHostname(null)).toBeNull();
    });

    test("classifies localhost, development (canonical + legacy), and production hosts", () => {
      expect(classifyHostname("localhost")).toBe("localhost");
      expect(classifyHostname("127.0.0.1")).toBe("localhost");
      expect(classifyHostname("dev-app.get-prest.com")).toBe("development");
      expect(classifyHostname("dev.get-prest.com")).toBe("development");
      expect(classifyHostname("dev-default.get-prest.com")).toBe("development");
      expect(classifyHostname("dev-new.get-prest.com")).toBe("development");
      expect(classifyHostname("app.get-prest.com")).toBe("production");
      expect(classifyHostname("get-prest.com")).toBe("production");
      expect(classifyHostname("evil.com")).toBeNull();
    });
  });

  describe("environment detection & canonical URL resolution", () => {
    test("resolves localhost URLs and respects custom local port / master override", () => {
      expect(detectEnvironment({ origin: "http://localhost:3000" })).toBe("localhost");
      expect(getDefaultAppUrl({ origin: "http://localhost:3000" })).toBe("http://localhost:3000");
      expect(getDefaultAppUrl({ origin: "http://localhost:3005" })).toBe("http://localhost:3005");
      expect(getMasterAppUrl({ origin: "http://localhost:3000", env: {} })).toBe(
        DOMAIN_CONTRACT.localhost.masterOrigin,
      );
      expect(
        getMasterAppUrl({
          origin: "http://localhost:3000",
          env: { NEXT_PUBLIC_MASTER_APP_URL: "http://localhost:3011" },
        }),
      ).toBe("http://localhost:3011");
    });

    test("resolves canonical development URLs for dev-app.get-prest.com and dev.get-prest.com", () => {
      expect(detectEnvironment({ hostname: "dev-app.get-prest.com" })).toBe("development");
      expect(detectEnvironment({ hostname: "dev.get-prest.com" })).toBe("development");
      expect(getDefaultAppUrl({ hostname: "dev-app.get-prest.com" })).toBe(
        "https://dev-app.get-prest.com",
      );
      expect(getMasterAppUrl({ hostname: "dev-app.get-prest.com", env: {} })).toBe(
        "https://dev.get-prest.com",
      );
    });

    test("recognizes legacy development aliases dev-default.get-prest.com and dev-new.get-prest.com", () => {
      expect(detectEnvironment({ hostname: "dev-default.get-prest.com" })).toBe("development");
      expect(detectEnvironment({ hostname: "dev-new.get-prest.com" })).toBe("development");
      expect(getDefaultAppUrl({ hostname: "dev-default.get-prest.com" })).toBe(
        "https://dev-app.get-prest.com",
      );
      expect(getMasterAppUrl({ hostname: "dev-default.get-prest.com", env: {} })).toBe(
        "https://dev.get-prest.com",
      );
      expect(
        getMasterAppUrl({
          hostname: "dev-default.get-prest.com",
          env: { MASTER_POS_URL: "https://dev-new.get-prest.com" },
        }),
      ).toBe("https://dev-new.get-prest.com");
    });

    test("resolves production URLs for app.get-prest.com and get-prest.com", () => {
      expect(detectEnvironment({ hostname: "app.get-prest.com" })).toBe("production");
      expect(detectEnvironment({ hostname: "get-prest.com" })).toBe("production");
      expect(getDefaultAppUrl({ hostname: "app.get-prest.com" })).toBe(
        "https://app.get-prest.com",
      );
      expect(getMasterAppUrl({ hostname: "app.get-prest.com", env: {} })).toBe(
        "https://get-prest.com",
      );
    });
  });

  describe("missing env vars & fallback behavior", () => {
    test("handles missing env vars deterministically without throwing", () => {
      expect(detectEnvironment({ env: {} })).toBe("localhost");
      expect(getDefaultAppUrl({ env: {} })).toBe("http://localhost:3000");
      expect(getMasterAppUrl({ env: {} })).toBe("http://localhost:3001");

      expect(detectEnvironment({ env: { NODE_ENV: "test" } })).toBe("localhost");
      expect(detectEnvironment({ env: { NODE_ENV: "production" } })).toBe("production");
      expect(getDefaultAppUrl({ env: { NODE_ENV: "production" } })).toBe(
        "https://app.get-prest.com",
      );
      expect(getMasterAppUrl({ env: { NODE_ENV: "production" } })).toBe(
        "https://get-prest.com",
      );

      expect(
        detectEnvironment({ env: { NODE_ENV: "production", VERCEL_ENV: "preview" } }),
      ).toBe("development");
      expect(
        detectEnvironment({ env: { NODE_ENV: "production", NEXTJS_ENV: "development" } }),
      ).toBe("development");
    });

    test("runtime hostname overrides missing or conflicting env vars", () => {
      expect(
        detectEnvironment({
          hostname: "dev-default.get-prest.com",
          env: { NODE_ENV: "production" },
        }),
      ).toBe("development");
      expect(
        getDefaultAppUrl({
          hostname: "dev-default.get-prest.com",
          env: { NODE_ENV: "production" },
        }),
      ).toBe("https://dev-app.get-prest.com");
    });
  });

  describe("no dev-to-prod or prod-to-dev leak", () => {
    test("prevents cross-environment MASTER_POS_URL leaks", () => {
      expect(
        getMasterAppUrl({
          hostname: "dev-app.get-prest.com",
          env: { MASTER_POS_URL: "https://get-prest.com" },
        }),
      ).toBe("https://dev.get-prest.com");

      expect(
        getMasterAppUrl({
          hostname: "app.get-prest.com",
          env: { MASTER_POS_URL: "https://dev.get-prest.com" },
        }),
      ).toBe("https://get-prest.com");

      expect(
        getMasterAppUrl({
          hostname: "app.get-prest.com",
          env: { MASTER_POS_URL: "https://dev-new.get-prest.com" },
        }),
      ).toBe("https://get-prest.com");
    });

    test("rejects production origins when running in development", () => {
      const prodTarget = validateRedirectUrl("https://app.get-prest.com/dashboard", {
        origin: "https://dev-app.get-prest.com",
      });
      expect(prodTarget.valid).toBe(false);
      expect(prodTarget.url).toBe("/dashboard");
      expect(prodTarget.reason).toBe("disallowed_origin");

      const prodMasterTarget = validateRedirectUrl("https://get-prest.com/dashboard", {
        origin: "https://dev-default.get-prest.com",
        allowCrossApp: true,
      });
      expect(prodMasterTarget.valid).toBe(false);
    });

    test("rejects development and localhost origins when running in production", () => {
      expect(
        validateRedirectUrl("https://dev-app.get-prest.com/dashboard", {
          origin: "https://app.get-prest.com",
        }).valid,
      ).toBe(false);

      expect(
        validateRedirectUrl("https://dev-default.get-prest.com/dashboard", {
          origin: "https://app.get-prest.com",
        }).valid,
      ).toBe(false);

      expect(
        validateRedirectUrl("http://localhost:3000/dashboard", {
          origin: "https://app.get-prest.com",
        }).valid,
      ).toBe(false);
    });
  });

  describe("redirect validation & open-redirect rejection", () => {
    test("allows safe relative paths and same-environment origins", () => {
      expect(
        validateRedirectUrl("/orders?status=open#top", {
          origin: "https://dev-app.get-prest.com",
        }),
      ).toEqual({
        valid: true,
        url: "/orders?status=open#top",
        environment: "development",
      });

      expect(
        validateRedirectUrl("https://dev-default.get-prest.com/kds", {
          origin: "https://dev-app.get-prest.com",
        }),
      ).toEqual({
        valid: true,
        url: "https://dev-default.get-prest.com/kds",
        environment: "development",
      });

      expect(
        validateRedirectUrl("https://app.get-prest.com/dashboard", {
          origin: "https://app.get-prest.com",
        }),
      ).toEqual({
        valid: true,
        url: "https://app.get-prest.com/dashboard",
        environment: "production",
      });

      expect(
        getAllowedOrigins("development", { allowCrossApp: true }),
      ).toEqual([
        "https://dev-app.get-prest.com",
        "https://dev-default.get-prest.com",
        "https://dev.get-prest.com",
        "https://dev-new.get-prest.com",
      ]);
    });

    test("rejects open redirects, protocol-relative URLs, non-https in prod/dev, and unsafe schemes", () => {
      const unsafeTargets = [
        "https://evil.com/phish",
        "//evil.com/phish",
        "/\\evil.com",
        "///evil.com",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "http://app.get-prest.com/dashboard",
        "https://user:pass@app.get-prest.com/dashboard",
        "https://app.get-prest.com\r\n/dashboard",
        "",
        null,
        undefined,
      ];

      for (const target of unsafeTargets) {
        const res = validateRedirectUrl(target, {
          origin: "https://app.get-prest.com",
          fallbackPath: "/onboarding",
        });
        expect(res.valid).toBe(false);
        expect(res.url).toBe("/onboarding");
      }

      expect(
        sanitizeRedirectUrl("https://evil.com", {
          origin: "http://localhost:3000",
          fallbackPath: "/dashboard",
        }),
      ).toBe("/dashboard");
    });
  });
});
