/**
 * Live Telemetry Test Script
 *
 * Sends a real test error log via OpenTelemetry to PostHog and captures
 * a real test exception via posthog-node.
 */

import { log, flushLogs } from "../lib/logger";
import { captureServerException, flushPostHogServerClient } from "../lib/posthog-server";

async function main() {
  console.log("--------------------------------------------------");
  console.log("🚀 Emitting Test Error & Exception to PostHog...");
  console.log("Token:", (process.env.POSTHOG_PROJECT_TOKEN || "").substring(0, 10) + "...");
  console.log("Host:", process.env.POSTHOG_HOST || "https://us.i.posthog.com");
  console.log("--------------------------------------------------");

  const timestamp = new Date().toISOString();

  // 1. Emit an OpenTelemetry ERROR level log
  log.error("Live Test ERROR: Verifying OpenTelemetry Log Ingestion in PostHog", new Error("Synthetic database connection timeout"), {
    testType: "manual_verification",
    environment: process.env.NODE_ENV || "development",
    timestamp,
    component: "test-runner",
    orderId: "order_test_9999",
    // Ensure sensitive fields are safely redacted in the test
    apiKey: "rzp_test_secret_sample_key",
  });

  console.log("✅ Log emitted to OpenTelemetry logger.");

  // 2. Capture a Server Exception in PostHog Error Tracking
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

  // 3. Flush both OpenTelemetry exporter and PostHog client
  console.log("⏳ Flushing logs and exceptions to PostHog ingestion endpoints...");
  await Promise.allSettled([
    flushLogs(),
    flushPostHogServerClient(),
  ]);

  console.log("🎉 Successfully flushed! Check your PostHog Dashboard:");
  console.log("   - Logs: In the PostHog 'Logs' tab, look for [ERROR] 'Live Test ERROR'");
  console.log("   - Error Tracking: In the 'Error Tracking' tab, look for 'PostHogVerificationError'");
  console.log("--------------------------------------------------");
}

main().catch((err) => {
  console.error("❌ Failed to emit test error:", err);
  process.exit(1);
});

