import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  sanitizeTelemetryData,
  getSeverityNumber,
  getPostHogLogsUrl,
  getPostHogCaptureUrl,
  resolveDeploymentEnvironment,
  sendOtlpLog,
  sendPostHogException,
} from "./telemetry";

describe("Convex Telemetry Engine - pos-default", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("sanitizeTelemetryData", () => {
    it("redacts sensitive keys regardless of case", () => {
      const input = {
        storeId: "store_123",
        orderNumber: "ORD-999",
        password: "SuperSecretPassword123!",
        userToken: "tok_abcdef12345",
        CLERK_SECRET: "sk_test_123456789",
        razorpaySignature: "sig_abc123xyz",
        otpCode: "847291",
        creditCardNumber: "4111222233334444",
      };

      const sanitized = sanitizeTelemetryData(input);

      expect(sanitized.storeId).toBe("store_123");
      expect(sanitized.orderNumber).toBe("ORD-999");
      expect(sanitized.password).toBe("[REDACTED]");
      expect(sanitized.userToken).toBe("[REDACTED]");
      expect(sanitized.CLERK_SECRET).toBe("[REDACTED]");
      expect(sanitized.razorpaySignature).toBe("[REDACTED]");
      expect(sanitized.otpCode).toBe("[REDACTED]");
      expect(sanitized.creditCardNumber).toBe("[REDACTED]");
    });

    it("redacts sensitive string patterns inside values", () => {
      const input = {
        header: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy",
        phKey: "phc_AbCdEf1234567890SecretKey",
        rzpKey: "rzp_test_1234567890abcdef",
        safeText: "Payment completed successfully",
      };

      const sanitized = sanitizeTelemetryData(input);

      expect(sanitized.header).toBe("[REDACTED]");
      expect(sanitized.phKey).toBe("[REDACTED]");
      expect(sanitized.rzpKey).toBe("[REDACTED]");
      expect(sanitized.safeText).toBe("Payment completed successfully");
    });

    it("recursively sanitizes nested objects and arrays", () => {
      const input = {
        metadata: {
          items: [
            { id: "item_1", name: "Pizza", price: 500 },
            { id: "item_2", secretDiscountCode: "DISCOUNT_50" },
          ],
          client: {
            phone: "9876543210",
            authToken: "secret_token_val",
          },
        },
      };

      const sanitized = sanitizeTelemetryData(input);

      expect(sanitized.metadata.items[0].name).toBe("Pizza");
      expect(sanitized.metadata.items[1].secretDiscountCode).toBe("[REDACTED]");
      expect(sanitized.metadata.client.phone).toBe("9876543210");
      expect(sanitized.metadata.client.authToken).toBe("[REDACTED]");
    });
  });

  describe("getSeverityNumber", () => {
    it("correctly maps standard severity levels to OpenTelemetry numbers", () => {
      expect(getSeverityNumber("DEBUG")).toBe(5);
      expect(getSeverityNumber("debug")).toBe(5);
      expect(getSeverityNumber("INFO")).toBe(9);
      expect(getSeverityNumber("info")).toBe(9);
      expect(getSeverityNumber("WARN")).toBe(13);
      expect(getSeverityNumber("WARNING")).toBe(13);
      expect(getSeverityNumber("ERROR")).toBe(17);
      expect(getSeverityNumber("FATAL")).toBe(17);
      expect(getSeverityNumber("UNKNOWN")).toBe(9);
    });
  });

  describe("Endpoint resolution", () => {
    it("resolves US regional logs endpoint", () => {
      expect(getPostHogLogsUrl("https://us.i.posthog.com")).toBe("https://us.i.posthog.com/i/v1/logs");
      expect(getPostHogLogsUrl("https://app.posthog.com")).toBe("https://us.i.posthog.com/i/v1/logs");
    });

    it("resolves EU regional logs endpoint", () => {
      expect(getPostHogLogsUrl("https://eu.i.posthog.com")).toBe("https://eu.i.posthog.com/i/v1/logs");
      expect(getPostHogLogsUrl("https://eu.posthog.com")).toBe("https://eu.i.posthog.com/i/v1/logs");
    });

    it("resolves capture endpoints for error tracking", () => {
      expect(getPostHogCaptureUrl("https://us.i.posthog.com")).toBe("https://us.i.posthog.com/batch/");
      expect(getPostHogCaptureUrl("https://eu.i.posthog.com")).toBe("https://eu.i.posthog.com/batch/");
    });
  });

  describe("resolveDeploymentEnvironment", () => {
    it("prefers DEFX_ENVIRONMENT when present", () => {
      process.env.DEFX_ENVIRONMENT = "production";
      process.env.CONVEX_DEPLOYMENT = "dev:agreeable-turtle-697";
      expect(resolveDeploymentEnvironment()).toBe("production");
      delete process.env.DEFX_ENVIRONMENT;
      delete process.env.CONVEX_DEPLOYMENT;
    });

    it("treats a non-production VERCEL_ENV as development", () => {
      process.env.VERCEL_ENV = "preview";
      expect(resolveDeploymentEnvironment()).toBe("development");
    });

    it("infers production from CONVEX_DEPLOYMENT", () => {
      delete process.env.VERCEL_ENV;
      process.env.CONVEX_DEPLOYMENT = "prod:agreeable-turtle-697";
      expect(resolveDeploymentEnvironment()).toBe("production");
    });

    it("infers development from CONVEX_DEPLOYMENT", () => {
      delete process.env.VERCEL_ENV;
      process.env.CONVEX_DEPLOYMENT = "dev:agreeable-turtle-697";
      expect(resolveDeploymentEnvironment()).toBe("development");
    });
  });

  describe("sendOtlpLog", () => {
    it("gracefully ignores emission if POSTHOG_PROJECT_TOKEN is not configured", async () => {
      delete process.env.POSTHOG_PROJECT_TOKEN;
      delete process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      await sendOtlpLog({
        functionName: "testFn",
        functionType: "mutation",
        severityText: "INFO",
        message: "Test message",
      });

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("constructs valid OTLP ExportLogsServiceRequest and sends HTTP POST", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_test_token_12345";
      process.env.POSTHOG_HOST = "https://us.i.posthog.com";

      let capturedUrl = "";
      let capturedOptions: any = null;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, opts) => {
        capturedUrl = String(url);
        capturedOptions = opts;
        return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      });

      await sendOtlpLog({
        application: "pos-default",
        functionName: "orders:createOrder",
        functionType: "mutation",
        operation: "order_create",
        severityText: "INFO",
        message: "Order #1001 created",
        storeId: "store_abc",
        organizationId: "org_xyz",
        attributes: {
          totalAmount: 1250,
          paymentMethod: "upi",
          secretToken: "sk_test_dummy",
        },
      });

      expect(capturedUrl).toBe("https://us.i.posthog.com/i/v1/logs");
      expect(capturedOptions.method).toBe("POST");
      expect(capturedOptions.headers["Authorization"]).toBe("Bearer phc_test_token_12345");

      const body = JSON.parse(capturedOptions.body);
      expect(body.resourceLogs).toHaveLength(1);

      const resource = body.resourceLogs[0].resource;
      const serviceNameAttr = resource.attributes.find((a: any) => a.key === "service.name");
      expect(serviceNameAttr.value.stringValue).toBe("pos-default");

      const logRecord = body.resourceLogs[0].scopeLogs[0].logRecords[0];
      expect(logRecord.severityNumber).toBe(9);
      expect(logRecord.severityText).toBe("INFO");
      expect(logRecord.body.stringValue).toBe("Order #1001 created");

      // Verify sensitive data inside attributes was redacted
      const secretAttr = logRecord.attributes.find((a: any) => a.key === "secretToken");
      expect(secretAttr.value.stringValue).toBe("[REDACTED]");
    });
  });

  describe("sendPostHogException", () => {
    it("constructs valid PostHog $exception event and sends to /capture/", async () => {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_test_token_12345";
      process.env.POSTHOG_HOST = "https://us.i.posthog.com";

      let capturedUrl = "";
      let capturedOptions: any = null;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, opts) => {
        capturedUrl = String(url);
        capturedOptions = opts;
        return new Response(JSON.stringify({ status: 1 }), { status: 200 });
      });

      const testError = new TypeError("Invalid delivery address coordinates");
      testError.stack = "TypeError: Invalid delivery address coordinates\n    at createPorterDispatch (orderDelivers.ts:50)";

      await sendPostHogException({
        application: "pos-default",
        functionName: "orderDelivers:createPorterDispatch",
        functionType: "action",
        operation: "create_porter_dispatch",
        error: testError,
        distinctId: "user_cashier_1",
        storeId: "store_abc",
        organizationId: "org_xyz",
        attributes: {
          deliveryId: "del_123",
          apiToken: "sk_live_dummytoken",
        },
      });

      expect(capturedUrl).toBe("https://us.i.posthog.com/batch/");
      expect(capturedOptions.method).toBe("POST");

      const body = JSON.parse(capturedOptions.body);
      expect(body.api_key).toBe("phc_test_token_12345");
      expect(body.batch).toHaveLength(1);

      const event = body.batch[0];
      expect(event.event).toBe("$exception");
      expect(event.distinct_id).toBe("user_cashier_1");

      const props = event.properties;
      expect(props.$lib).toBe("posthog-node");
      expect(props.$exception_level).toBe("error");
      expect(props.$exception_list).toBeDefined();
      expect(props.$exception_list[0].type).toBe("TypeError");
      expect(props.$exception_list[0].value).toBe("Invalid delivery address coordinates");
      expect(props.$exception_list[0].stacktrace.type).toBe("raw");
      expect(props.$exception_list[0].stacktrace.frames.length).toBeGreaterThan(0);
      expect(props.$exception_list[0].stacktrace.frames[0].in_app).toBe(true);

      expect(props.application).toBe("pos-default");
      expect(props.store_id).toBe("store_abc");
      expect(props.apiToken).toBe("[REDACTED]");
    });
  });
});

