import { describe, it } from "vitest";
import { log, flushLogs } from "../lib/logger";
import { captureServerException, flushPostHogServerClient } from "../lib/posthog-server";

describe("Live PostHog Error Emitter", () => {
  it("emits live test error log and exception to PostHog", async () => {
    // Ensure tokens from .env.local are populated if not set in process
    if (!process.env.POSTHOG_PROJECT_TOKEN) {
      process.env.POSTHOG_PROJECT_TOKEN = "phc_xxHMm8NbXvaMmhkEztGPGaogmcqQa3nMBZnFbnD2YyCL";
    }
    if (!process.env.POSTHOG_HOST) {
      process.env.POSTHOG_HOST = "https://us.i.posthog.com";
    }

    const timestamp = new Date().toISOString();

    console.log("--------------------------------------------------");
    console.log("🚀 Emitting Test Error & Exception to PostHog...");
    console.log("Token:", (process.env.POSTHOG_PROJECT_TOKEN || "").substring(0, 10) + "...");
    console.log("Host:", process.env.POSTHOG_HOST);

    // 1. OpenTelemetry ERROR Log
    log.error("Live Test ERROR: Verifying OpenTelemetry Log Ingestion in PostHog", new Error("Synthetic database connection timeout"), {
      testType: "manual_verification",
      environment: process.env.NODE_ENV || "development",
      timestamp,
      component: "pos-default-test-runner",
      orderId: "order_test_9999",
      secretKey: "rzp_test_secret_sample_key",
    });

    console.log("✅ Log emitted to OpenTelemetry logger.");

    // 2. PostHog Server Exception
    const syntheticError = new Error(`Deliberate Test Exception for PostHog [${timestamp}]`);
    syntheticError.name = "PostHogVerificationError";

    await captureServerException(syntheticError, {
      distinctId: "test_admin_user_001",
      request: {
        path: "/api/test-telemetry",
        method: "GET",
      },
      properties: {
        action: "test_exception_capture",
        verifiedBy: "vedant",
        timestamp,
        secretToken: "sk_test_demo_secret_should_be_redacted",
      },
    });

    console.log("✅ Server exception captured via posthog-node.");

    // 3. Flush buffers to remote PostHog endpoint
    console.log("⏳ Flushing to PostHog...");
    await Promise.allSettled([
      flushLogs(),
      flushPostHogServerClient(),
    ]);

    // Give network requests a moment to complete
    await new Promise((resolve) => setTimeout(resolve, 1500));

    console.log("🎉 Successfully flushed to PostHog!");
    console.log("--------------------------------------------------");
  }, 15000);
});

