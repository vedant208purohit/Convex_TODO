import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  redactSensitiveData,
  isSensitiveKey,
  sanitizeString,
} from "./redact";
import {
  getPostHogLogsEndpoint,
  getDeploymentEnvironment,
  getLoggerProvider,
  flushLogs,
  shutdownLogs,
  log,
} from "./logger";
import {
  getPostHogServerClient,
  extractDistinctIdFromHeaders,
  captureServerException,
  handleServerRequestError,
  shutdownPostHogServerClient,
} from "./posthog-server";
import { SeverityNumber } from "@opentelemetry/api-logs";

describe("Telemetry & Observability Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(async () => {
    await shutdownLogs();
    await shutdownPostHogServerClient();
    process.env = { ...originalEnv };
  });

  describe("Sensitive Data Redaction", () => {
    it("identifies sensitive keys accurately", () => {
      expect(isSensitiveKey("password")).toBe(true);
      expect(isSensitiveKey("userToken")).toBe(true);
      expect(isSensitiveKey("clerk_secret_key")).toBe(true);
      expect(isSensitiveKey("razorpay_signature")).toBe(true);
      expect(isSensitiveKey("creditCardNumber")).toBe(true);
      expect(isSensitiveKey("authorization")).toBe(true);
      expect(isSensitiveKey("cookie")).toBe(true);
      expect(isSensitiveKey("userName")).toBe(false);
      expect(isSensitiveKey("orderId")).toBe(false);
      expect(isSensitiveKey("amount")).toBe(false);
    });

    it("redacts sensitive keys in nested objects and arrays", () => {
      const payload = {
        user: {
          id: "usr_123",
          email: "test@example.com",
          password: "mySecretPassword123",
          authTokens: ["tok_abc", "tok_xyz"],
        },
        payment: {
          keySecret: "rzp_secret_xyz",
          amount: 5000,
          card: {
            cardNumber: "4111111111111111",
            cvv: "123",
          },
        },
        status: "ACTIVE",
      };

      const sanitized = redactSensitiveData(payload);

      expect(sanitized.user.id).toBe("usr_123");
      expect(sanitized.user.email).toBe("test@example.com");
      expect(sanitized.user.password).toBe("[REDACTED]");
      expect(sanitized.payment.keySecret).toBe("[REDACTED]");
      expect(sanitized.payment.amount).toBe(5000);
      expect(sanitized.payment.card.cardNumber).toBe("[REDACTED]");
      expect(sanitized.payment.card.cvv).toBe("[REDACTED]");
      expect(sanitized.status).toBe("ACTIVE");
    });

    it("sanitizes Bearer tokens and known API key strings inside string messages", () => {
      const msg = "Failed auth header Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 and sk_test_1234567890abcdef";
      const sanitized = sanitizeString(msg);
      expect(sanitized).not.toContain("eyJhbGci");
      expect(sanitized).not.toContain("sk_test_");
      expect(sanitized).toContain("[REDACTED]");
    });

    it("redacts Error properties cleanly", () => {
      const err = new Error("Payment failed with token sk_test_secret123");
      (err as any).keySecret = "super_secret";
      (err as any).statusCode = 402;

      const sanitized = redactSensitiveData(err) as any;
      expect(sanitized.name).toBe("Error");
      expect(sanitized.message).not.toContain("sk_test_secret123");
      expect(sanitized.keySecret).toBe("[REDACTED]");
      expect(sanitized.statusCode).toBe(402);
    });
  });

  describe("Regional Logs Endpoint Resolution", () => {
    it("resolves default US endpoint", () => {
      expect(getPostHogLogsEndpoint("https://us.i.posthog.com")).toBe(
        "https://us.i.posthog.com/i/v1/logs"
      );
      expect(getPostHogLogsEndpoint("https://app.posthog.com")).toBe(
        "https://us.i.posthog.com/i/v1/logs"
      );
    });

    it("resolves EU regional endpoint", () => {
      expect(getPostHogLogsEndpoint("https://eu.i.posthog.com")).toBe(
        "https://eu.i.posthog.com/i/v1/logs"
      );
      expect(getPostHogLogsEndpoint("https://eu.posthog.com")).toBe(
        "https://eu.i.posthog.com/i/v1/logs"
      );
    });

    it("handles trailing slashes and custom proxies", () => {
      expect(getPostHogLogsEndpoint("https://telemetry.my-domain.com/")).toBe(
        "https://telemetry.my-domain.com/i/v1/logs"
      );
      expect(getPostHogLogsEndpoint("https://proxy.domain.com/i/v1/logs")).toBe(
        "https://proxy.domain.com/i/v1/logs"
      );
    });
  });

  describe("Deployment Environment Identification", () => {
    afterEach(() => {
      delete process.env.DEFX_ENVIRONMENT;
      delete process.env.NEXT_PUBLIC_DEFX_ENVIRONMENT;
      delete process.env.VERCEL_ENV;
    });

    it("uses DEFX_ENVIRONMENT over NODE_ENV", () => {
      process.env.DEFX_ENVIRONMENT = "development";
      (process.env as any).NODE_ENV = "production";
      expect(getDeploymentEnvironment()).toBe("development");
    });

    it("accepts NEXT_PUBLIC_DEFX_ENVIRONMENT and normalises prod", () => {
      process.env.NEXT_PUBLIC_DEFX_ENVIRONMENT = "PROD";
      expect(getDeploymentEnvironment()).toBe("production");
    });

    it("treats a non-production VERCEL_ENV as development", () => {
      process.env.VERCEL_ENV = "preview";
      (process.env as any).NODE_ENV = "production";
      expect(getDeploymentEnvironment()).toBe("development");
    });

    it("falls back to production for an unlabelled production build", () => {
      (process.env as any).NODE_ENV = "production";
      expect(getDeploymentEnvironment()).toBe("production");
    });

    it("falls back to development otherwise", () => {
      (process.env as any).NODE_ENV = "test";
      expect(getDeploymentEnvironment()).toBe("development");
    });
  });

  describe("OpenTelemetry LoggerProvider & Structured Logging", () => {
    it("initializes LoggerProvider with service.name=pos-default and environment", () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_test_dummy_token";
      process.env.VERCEL_ENV = "production";

      const provider = getLoggerProvider();
      expect(provider).toBeDefined();

      const resource = (provider as any)._sharedState?.resource;
      expect(resource).toBeDefined();
      const attrs = resource?.attributes || resource?._rawAttributes || {};
      expect(attrs["service.name"]).toBe("pos-default");
      expect(attrs["deployment.environment"]).toBe("production");
    });

    it("handles missing token gracefully without crashing", () => {
      delete process.env.POSTHOG_PROJECT_TOKEN;
      delete process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

      const provider = getLoggerProvider();
      expect(provider).toBeDefined();

      // Emitting logs should not throw
      expect(() => {
        log.info("System health check during missing config test", { check: true });
        log.warn("Warning under missing config test");
        log.error("Error under missing config test", new Error("Sample test error"));
        log.debug("Debug under missing config test");
      }).not.toThrow();
    });

    it("structured log emits with all log levels without errors", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_test_token_logs";

      const emitSpy = vi.fn();
      const mockLogger = { emit: emitSpy };
      const provider = getLoggerProvider();
      vi.spyOn(provider, "getLogger").mockReturnValue(mockLogger as any);

      log.debug("Debug message", { debugVal: 123 });
      expect(emitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          severityNumber: SeverityNumber.DEBUG,
          severityText: "DEBUG",
          body: "Debug message",
        })
      );

      log.info("Info message", { infoVal: "success" });
      expect(emitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          severityNumber: SeverityNumber.INFO,
          severityText: "INFO",
          body: "Info message",
        })
      );

      log.warn("Warn message", { warnVal: true });
      expect(emitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          severityNumber: SeverityNumber.WARN,
          severityText: "WARN",
          body: "Warn message",
        })
      );

      const testErr = new Error("Sample error");
      log.error("Error message", testErr, { extraContext: "pos" });
      expect(emitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          severityNumber: SeverityNumber.ERROR,
          severityText: "ERROR",
          body: "Error message",
        })
      );
    });

    it("flushLogs invokes forceFlush on the LoggerProvider", async () => {
      const provider = getLoggerProvider();
      const forceFlushSpy = vi.spyOn(provider, "forceFlush").mockResolvedValue(undefined);

      await flushLogs();
      expect(forceFlushSpy).toHaveBeenCalled();
    });
  });

  describe("PostHog Server Client & Exception Tracking", () => {
    it("returns singleton PostHog instance when token is present", () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_server_token_123";
      process.env.POSTHOG_HOST = "https://us.i.posthog.com";

      const client1 = getPostHogServerClient();
      const client2 = getPostHogServerClient();
      expect(client1).toBeDefined();
      expect(client1).toBe(client2);
    });

    it("returns null when token is missing", () => {
      delete process.env.POSTHOG_PROJECT_TOKEN;
      delete process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

      const client = getPostHogServerClient();
      expect(client).toBeNull();
    });

    it("extracts distinct_id from explicit request headers", () => {
      const headers = { "x-distinct-id": "usr_captain_001" };
      expect(extractDistinctIdFromHeaders(headers)).toBe("usr_captain_001");
    });

    it("extracts distinct_id from PostHog client cookie", () => {
      const cookiePayload = encodeURIComponent(
        JSON.stringify({ distinct_id: "ph_user_abc_789" })
      );
      const headers = {
        cookie: `some_cookie=value; ph_phc_xyz_posthog=${cookiePayload}; other=1`,
      };
      expect(extractDistinctIdFromHeaders(headers)).toBe("ph_user_abc_789");
    });

    it("extracts distinct_id from standalone distinct_id cookie", () => {
      const headers = { cookie: "session=1; distinct_id=usr_staff_456; theme=dark" };
      expect(extractDistinctIdFromHeaders(headers)).toBe("usr_staff_456");
    });

    it("falls back to null when no distinct ID is available in headers", () => {
      expect(extractDistinctIdFromHeaders({})).toBeNull();
      expect(extractDistinctIdFromHeaders(undefined)).toBeNull();
      expect(extractDistinctIdFromHeaders({ cookie: "unrelated=cookie" })).toBeNull();
    });

    it("captures server exception and redacts sensitive properties", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_server_test_token";
      const client = getPostHogServerClient()!;
      expect(client).toBeDefined();

      const captureSpy = vi.spyOn(client, "captureException").mockImplementation(() => {});
      const flushSpy = vi.spyOn(client, "flush").mockResolvedValue(undefined);

      const testError = new Error("Database timeout on user lookup");
      await captureServerException(testError, {
        distinctId: "usr_cashier_10",
        properties: {
          storeId: "store_mumbai",
          passwordHash: "secret_hash_999",
          clientSecret: "sk_test_secret",
        },
      });

      expect(captureSpy).toHaveBeenCalledWith(
        testError,
        "usr_cashier_10",
        expect.objectContaining({
          storeId: "store_mumbai",
          passwordHash: "[REDACTED]",
          clientSecret: "[REDACTED]",
          service: "pos-default",
        })
      );
      expect(flushSpy).toHaveBeenCalled();
    });

    it("prevents duplicate exception events for the same error instance", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_server_test_token";
      const client = getPostHogServerClient()!;

      const captureSpy = vi.spyOn(client, "captureException").mockImplementation(() => {});
      vi.spyOn(client, "flush").mockResolvedValue(undefined);

      const err = new Error("Unique order processing error");

      // First capture
      await captureServerException(err, { distinctId: "usr_1" });
      expect(captureSpy).toHaveBeenCalledTimes(1);

      // Second capture with same object should be skipped
      await captureServerException(err, { distinctId: "usr_1" });
      expect(captureSpy).toHaveBeenCalledTimes(1);
    });

    it("handleServerRequestError associates distinct_id and route context", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_server_test_token";
      const client = getPostHogServerClient()!;

      const captureSpy = vi.spyOn(client, "captureException").mockImplementation(() => {});
      vi.spyOn(client, "flush").mockResolvedValue(undefined);

      const err = new Error("Unhandled route handler error");
      const request = {
        path: "/api/printers/print-direct",
        method: "POST",
        headers: {
          "x-distinct-id": "usr_printer_tech_42",
        },
      };
      const context = {
        routerKind: "App Router" as const,
        routePath: "/api/printers/print-direct",
        routeType: "route" as const,
      };

      await handleServerRequestError(err, request, context);

      expect(captureSpy).toHaveBeenCalledWith(
        err,
        "usr_printer_tech_42",
        expect.objectContaining({
          routerKind: "App Router",
          routePath: "/api/printers/print-direct",
          routeType: "route",
          path: "/api/printers/print-direct",
          method: "POST",
        })
      );
    });
  });
});
