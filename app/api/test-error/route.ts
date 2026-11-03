import { NextRequest, NextResponse } from "next/server";
import { log } from "@/lib/logger";
import { captureServerException, scheduleLogFlush } from "@/lib/posthog-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  scheduleLogFlush();

  const url = new URL(req.url);
  const shouldThrowUnhandled = url.searchParams.get("throw") === "true";
  const timestamp = new Date().toISOString();

  // If ?throw=true, throw an unhandled error to trigger Next.js instrumentation.ts onRequestError
  if (shouldThrowUnhandled) {
    const unhandledErr = new Error(`Unhandled Next.js Server Error Triggered via /api/test-error [${timestamp}]`);
    unhandledErr.name = "UnhandledServerTestError";
    throw unhandledErr;
  }

  // 1. Emit an OpenTelemetry ERROR log
  log.error("Manual Test Error Log: Triggered via /api/test-error", new Error("Simulated transient service failure"), {
    endpoint: "/api/test-error",
    method: "GET",
    timestamp,
    testId: `test_${Date.now()}`,
    apiKey: "sample_secret_key_to_verify_redaction",
  });

  // 2. Explicitly capture an exception with distinct ID
  const testException = new Error(`Explicit Test Exception Triggered via /api/test-error [${timestamp}]`);
  testException.name = "ExplicitServerTestError";

  await captureServerException(testException, {
    distinctId: url.searchParams.get("userId") || "manual_test_user",
    request: {
      path: "/api/test-error",
      method: "GET",
    },
    properties: {
      triggeredAt: timestamp,
      clientIp: req.headers.get("x-forwarded-for") || "127.0.0.1",
      token: "secret_token_redacted_check",
    },
  });

  return NextResponse.json({
    success: true,
    message: "Test error log and exception successfully emitted and scheduled for flush to PostHog.",
    timestamp,
    instructions: {
      posthogLogs: "Check PostHog > Logs for '[ERROR] [pos-default] Manual Test Error Log'",
      posthogErrorTracking: "Check PostHog > Error Tracking for 'ExplicitServerTestError'",
      testUnhandledHook: "Visit /api/test-error?throw=true to test Next.js onRequestError hook",
    },
  });
}

