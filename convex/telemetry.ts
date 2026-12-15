/**
 * Centralized Convex Backend Observability & PostHog Telemetry Engine
 *
 * Implements OpenTelemetry OTLP HTTP log streaming and PostHog Error Tracking
 * for Convex backends without requiring Convex Pro (Log Streams / Native Error Reporting).
 *
 * Supports:
 * - OTLP JSON Log Exporter to PostHog regional endpoints (/i/v1/logs)
 * - Native PostHog Error Tracking capture ($exception with $exception_list)
 * - Safe mutation scheduling via ctx.scheduler.runAfter(0, ...)
 * - Direct execution in Convex Actions with bounded timeouts
 * - Recursive sensitive data redaction
 */

import { internalAction, MutationCtx, ActionCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";

// Sensitive key patterns for recursive sanitization
const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /authorization/i,
  /cookie/i,
  /credential/i,
  /signature/i,
  /cvv/i,
  /pan/i,
  /pin/i,
  /(credit|debit)?card[_-]?(number|num|no)/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /deploy[_-]?key/i,
  /access[_-]?key/i,
  /auth[_-]?token/i,
  /otp/i,
  /clerk/i,
];

const SENSITIVE_VALUE_REGEXES = [
  /Bearer\s+[A-Za-z0-9\-_.]+/gi,
  /(sk_test_[A-Za-z0-9_-]+|sk_live_[A-Za-z0-9_-]+|rzp_test_[A-Za-z0-9_-]+|rzp_live_[A-Za-z0-9_-]+|phc_[A-Za-z0-9_-]+|phx_[A-Za-z0-9_-]+)/g,
  /prod:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+/g,
];

const REDACTED = "[REDACTED]";

/**
 * Sanitizes arbitrary values, objects, and strings before external transmission.
 */
export function sanitizeTelemetryData<T>(input: T, maxDepth = 5, currentDepth = 0): T {
  if (currentDepth > maxDepth || input === null || input === undefined) {
    return input;
  }

  if (typeof input === "string") {
    let sanitized: string = input;
    for (const regex of SENSITIVE_VALUE_REGEXES) {
      sanitized = sanitized.replace(regex, REDACTED);
    }
    return sanitized as unknown as T;
  }

  if (typeof input !== "object") {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) =>
      sanitizeTelemetryData(item, maxDepth, currentDepth + 1)
    ) as unknown as T;
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key))) {
      result[key] = REDACTED;
    } else {
      result[key] = sanitizeTelemetryData(value, maxDepth, currentDepth + 1);
    }
  }

  return result as unknown as T;
}

/**
 * Maps severity text to OpenTelemetry severity number.
 */
export function getSeverityNumber(severityText: string): number {
  switch (severityText.toUpperCase()) {
    case "DEBUG":
      return 5;
    case "INFO":
      return 9;
    case "WARN":
    case "WARNING":
      return 13;
    case "ERROR":
    case "FATAL":
      return 17;
    default:
      return 9;
  }
}

/**
 * Resolves the PostHog OTLP logs endpoint based on host configuration.
 */
export function getPostHogLogsUrl(rawHost?: string): string {
  const host = (
    rawHost ||
    process.env.POSTHOG_HOST ||
    process.env.NEXT_PUBLIC_POSTHOG_HOST ||
    "https://us.i.posthog.com"
  ).trim();
  const cleanHost = host.replace(/\/+$/, "");

  if (cleanHost.includes("eu.") || cleanHost.includes("eu-") || cleanHost.includes("posthog.eu")) {
    return "https://eu.i.posthog.com/i/v1/logs";
  }
  if (cleanHost === "https://us.i.posthog.com" || cleanHost === "https://app.posthog.com") {
    return "https://us.i.posthog.com/i/v1/logs";
  }
  if (cleanHost.endsWith("/i/v1/logs")) {
    return cleanHost;
  }
  return `${cleanHost}/i/v1/logs`;
}

/**
 * Resolves the PostHog capture endpoint for error tracking ($exception events).
 */
export function getPostHogCaptureUrl(rawHost?: string): string {
  const host = (
    rawHost ||
    process.env.POSTHOG_HOST ||
    process.env.NEXT_PUBLIC_POSTHOG_HOST ||
    "https://us.i.posthog.com"
  ).trim();
  const cleanHost = host.replace(/\/+$/, "");

  if (cleanHost.includes("eu.") || cleanHost.includes("eu-") || cleanHost.includes("posthog.eu")) {
    return "https://eu.i.posthog.com/batch/";
  }
  return `${cleanHost}/batch/`;
}

/**
 * Resolves deployment environment for Convex.
 */
export function resolveDeploymentEnvironment(): string {
  // DEFX_ENVIRONMENT is set on each Convex deployment (npx convex env set) and
  // decides whether errors alert the dev or prod Slack channel.
  const explicit = (process.env.DEFX_ENVIRONMENT || process.env.VERCEL_ENV || "").trim().toLowerCase();
  if (explicit) {
    return explicit === "production" || explicit === "prod" ? "production" : "development";
  }
  const deployment = process.env.CONVEX_DEPLOYMENT || "";
  if (deployment.startsWith("prod:") || deployment.includes("-prod")) {
    return "production";
  }
  if (deployment.startsWith("dev:") || deployment.includes("-dev")) {
    return "development";
  }
  return process.env.NODE_ENV || "development";
}

export interface BackendLogOptions {
  application?: string;
  environment?: string;
  deployment_type?: string;
  storeId?: string;
  organizationId?: string;
  functionName: string;
  functionType: "mutation" | "action" | "httpAction" | "query" | "internalAction" | "internalMutation";
  operation?: string;
  requestId?: string;
  severityText: "DEBUG" | "INFO" | "WARN" | "ERROR";
  message: string;
  errorCode?: string;
  attributes?: Record<string, any>;
  timestamp?: number;
}

/**
 * Sends an OpenTelemetry OTLP HTTP log to PostHog's regional logs endpoint.
 */
export async function sendOtlpLog(options: BackendLogOptions): Promise<void> {
  const token = (
    process.env.POSTHOG_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
    ""
  ).trim();

  if (!token) {
    // Missing configuration produces safe diagnostic without throwing
    return;
  }

  const application = options.application || "pos-default";
  const environment = options.environment || resolveDeploymentEnvironment();
  const deploymentType = options.deployment_type || "store_instance";
  const timestamp = options.timestamp || Date.now();
  const timeUnixNano = `${timestamp}000000`;
  const severityNumber = getSeverityNumber(options.severityText);
  const logsEndpoint = getPostHogLogsUrl();

  const sanitizedAttributes = options.attributes ? sanitizeTelemetryData(options.attributes) : {};

  // Build OTLP LogRecord attributes array
  const logAttributes: Array<{ key: string; value: { stringValue?: string; intValue?: number; boolValue?: boolean } }> = [
    { key: "function_name", value: { stringValue: options.functionName } },
    { key: "function_type", value: { stringValue: options.functionType } },
    { key: "app_name", value: { stringValue: application } },
  ];

  if (options.operation) {
    logAttributes.push({ key: "operation", value: { stringValue: options.operation } });
  }
  if (options.storeId) {
    logAttributes.push({ key: "store_id", value: { stringValue: options.storeId } });
  }
  if (options.organizationId) {
    logAttributes.push({ key: "organization_id", value: { stringValue: options.organizationId } });
  }
  if (options.requestId) {
    logAttributes.push({ key: "request_id", value: { stringValue: options.requestId } });
  }
  if (options.errorCode) {
    logAttributes.push({ key: "error_code", value: { stringValue: options.errorCode } });
  }

  for (const [key, val] of Object.entries(sanitizedAttributes)) {
    if (val === null || val === undefined) continue;
    if (typeof val === "number") {
      logAttributes.push({ key, value: { intValue: Math.round(val) } });
    } else if (typeof val === "boolean") {
      logAttributes.push({ key, value: { boolValue: val } });
    } else {
      logAttributes.push({
        key,
        value: { stringValue: typeof val === "object" ? JSON.stringify(val) : String(val) },
      });
    }
  }

  // Construct ExportLogsServiceRequest OTLP JSON structure
  const otlpPayload = {
    resourceLogs: [
      {
        resource: {
          attributes: [
            { key: "service.name", value: { stringValue: application } },
            { key: "app_name", value: { stringValue: application } },
            { key: "application", value: { stringValue: application } },
            { key: "deployment.environment", value: { stringValue: environment } },
            { key: "deployment_type", value: { stringValue: deploymentType } },
            ...(options.storeId ? [{ key: "store_id", value: { stringValue: options.storeId } }] : []),
            ...(options.organizationId ? [{ key: "organization_id", value: { stringValue: options.organizationId } }] : []),
          ],
        },
        scopeLogs: [
          {
            scope: {
              name: "convex-backend",
              version: "1.0.0",
            },
            logRecords: [
              {
                timeUnixNano,
                severityNumber,
                severityText: options.severityText,
                body: { stringValue: options.message },
                attributes: logAttributes,
              },
            ],
          },
        ],
      },
    ],
  };

  try {
    const res = await fetch(logsEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(otlpPayload),
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok && process.env.NODE_ENV === "development") {
      const errText = await res.text().catch(() => "");
      console.warn(`[Convex OTLP Logs] PostHog rejected log (${res.status}): ${errText}`);
    }
  } catch (err) {
    // Telemetry errors must never crash or block business operations
    if (process.env.NODE_ENV === "development") {
      console.warn("[Convex OTLP Logs] Failed to export log:", err);
    }
  }
}

export interface BackendExceptionOptions {
  application?: string;
  environment?: string;
  deployment_type?: string;
  error: unknown;
  distinctId?: string;
  storeId?: string;
  organizationId?: string;
  functionName: string;
  functionType: "action" | "httpAction" | "internalAction";
  operation?: string;
  attributes?: Record<string, any>;
}

/**
 * Sends a PostHog Error Tracking event ($exception with $exception_list)
 * directly to PostHog's capture API from a Convex action.
 */
export async function sendPostHogException(options: BackendExceptionOptions): Promise<void> {
  const token = (
    process.env.POSTHOG_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
    ""
  ).trim();

  if (!token) {
    return;
  }

  const application = options.application || "pos-default";
  const environment = options.environment || resolveDeploymentEnvironment();
  const deploymentType = options.deployment_type || "store_instance";
  const distinctId = options.distinctId || "anonymous-convex-user";
  const captureEndpoint = getPostHogCaptureUrl();

  const err = options.error;
  const errorName = err instanceof Error ? err.name : "ConvexBackendError";
  const errorMessage = err instanceof Error ? err.message : String(err);
  const errorStack = err instanceof Error && err.stack ? err.stack : undefined;

  // Format stack trace into frames if stack exists
  const frames: Array<{ filename: string; function: string; lineno?: number; colno?: number; in_app: boolean }> = [];
  if (errorStack) {
    const lines = errorStack.split("\n").slice(1);
    for (const line of lines) {
      const match = line.match(/^\s*at\s+(?:([^\s(]+)\s+\((.+?)(?::(\d+))?(?::(\d+))?\)|(.+?)(?::(\d+))?(?::(\d+))?)$/);
      if (match) {
        frames.push({
          function: match[1] || "anonymous",
          filename: match[2] || match[5] || "unknown",
          lineno: match[3] || match[6] ? parseInt(match[3] || match[6], 10) : undefined,
          colno: match[4] || match[7] ? parseInt(match[4] || match[7], 10) : undefined,
          in_app: true,
        });
      } else if (line.trim()) {
        frames.push({
          function: line.trim(),
          filename: "unknown",
          in_app: true,
        });
      }
    }
  }

  const sanitizedAttributes = options.attributes ? sanitizeTelemetryData(options.attributes) : {};
  const now = new Date().toISOString();

  const payload = {
    api_key: token,
    batch: [
      {
        event: "$exception",
        distinct_id: distinctId,
        timestamp: now,
        properties: {
          distinct_id: distinctId,
          $lib: "posthog-node",
          $lib_version: "5.21.2",
          $exception_level: "error",
          $exception_type: errorName,
          $exception_message: errorMessage,
          $exception_list: [
            {
              type: errorName,
              value: errorMessage,
              mechanism: { handled: true, synthetic: false, type: "generic" },
              stacktrace: {
                type: "raw",
                frames: frames.length > 0 ? frames : [{ function: "anonymous", filename: "unknown", in_app: true }],
              },
            },
          ],
          service: application,
          app_name: application,
          application,
          "deployment.environment": environment,
          environment,
          surface: "backend",
          deployment_type: deploymentType,
          function_name: options.functionName,
          function_type: options.functionType,
          operation: options.operation,
          store_id: options.storeId,
          organization_id: options.organizationId,
          ...sanitizedAttributes,
        },
      },
    ],
    sent_at: now,
  };

  try {
    const res = await fetch(captureEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok && process.env.NODE_ENV === "development") {
      const errText = await res.text().catch(() => "");
      console.warn(`[Convex Exception Capture] PostHog rejected exception (${res.status}): ${errText}`);
    }
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[Convex Exception Capture] Failed to export exception:", err);
    }
  }
}

// ----------------------------------------------------
// CONVEX INTERNAL ACTIONS
// ----------------------------------------------------

/**
 * Internal action to asynchronously export an OTLP log record.
 * Scheduled transactionally by successful mutations or called by background jobs.
 */
export const emitLogAction = internalAction({
  args: {
    application: v.string(),
    environment: v.string(),
    deployment_type: v.optional(v.string()),
    severityText: v.string(),
    message: v.string(),
    functionName: v.string(),
    functionType: v.string(),
    operation: v.optional(v.string()),
    storeId: v.optional(v.string()),
    organizationId: v.optional(v.string()),
    requestId: v.optional(v.string()),
    errorCode: v.optional(v.string()),
    attributesJson: v.optional(v.string()),
    timestamp: v.optional(v.number()),
  },
  handler: async (_ctx, args) => {
    let attributes: Record<string, any> | undefined;
    if (args.attributesJson) {
      try {
        attributes = JSON.parse(args.attributesJson);
      } catch {
        attributes = {};
      }
    }

    await sendOtlpLog({
      application: args.application,
      environment: args.environment,
      deployment_type: args.deployment_type,
      severityText: args.severityText as "DEBUG" | "INFO" | "WARN" | "ERROR",
      message: args.message,
      functionName: args.functionName,
      functionType: args.functionType as any,
      operation: args.operation,
      storeId: args.storeId,
      organizationId: args.organizationId,
      requestId: args.requestId,
      errorCode: args.errorCode,
      attributes,
      timestamp: args.timestamp,
    });
  },
});

/**
 * Internal action to asynchronously export an exception event.
 */
export const emitExceptionAction = internalAction({
  args: {
    application: v.string(),
    environment: v.string(),
    deployment_type: v.optional(v.string()),
    errorName: v.string(),
    errorMessage: v.string(),
    errorStack: v.optional(v.string()),
    distinctId: v.optional(v.string()),
    functionName: v.string(),
    functionType: v.string(),
    operation: v.optional(v.string()),
    storeId: v.optional(v.string()),
    organizationId: v.optional(v.string()),
    attributesJson: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    let attributes: Record<string, any> | undefined;
    if (args.attributesJson) {
      try {
        attributes = JSON.parse(args.attributesJson);
      } catch {
        attributes = {};
      }
    }

    const syntheticError = new Error(args.errorMessage);
    syntheticError.name = args.errorName;
    if (args.errorStack) {
      syntheticError.stack = args.errorStack;
    }

    await sendPostHogException({
      application: args.application,
      environment: args.environment,
      deployment_type: args.deployment_type,
      error: syntheticError,
      distinctId: args.distinctId,
      functionName: args.functionName,
      functionType: args.functionType as any,
      operation: args.operation,
      storeId: args.storeId,
      organizationId: args.organizationId,
      attributes,
    });
  },
});

// ----------------------------------------------------
// CONVEX MUTATION & ACTION LOGGING HELPERS
// ----------------------------------------------------

export interface ScheduleMutationLogOptions {
  application?: string;
  severityText?: "DEBUG" | "INFO" | "WARN" | "ERROR";
  message: string;
  functionName: string;
  operation?: string;
  storeId?: string;
  organizationId?: string;
  requestId?: string;
  errorCode?: string;
  attributes?: Record<string, any>;
}

/**
 * Schedules transactional log export after a Convex mutation commits.
 * If the mutation throws or rolls back, the scheduled action is automatically discarded!
 */
export function scheduleMutationLog(
  ctx: MutationCtx,
  options: ScheduleMutationLogOptions
): void {
  try {
    const application = options.application || "pos-default";
    const environment = resolveDeploymentEnvironment();
    const sanitizedAttributes = options.attributes ? sanitizeTelemetryData(options.attributes) : {};

    ctx.scheduler.runAfter(0, internal.telemetry.emitLogAction, {
      application,
      environment,
      deployment_type: "store_instance",
      severityText: options.severityText || "INFO",
      message: options.message,
      functionName: options.functionName,
      functionType: "mutation",
      operation: options.operation,
      storeId: options.storeId,
      organizationId: options.organizationId,
      requestId: options.requestId,
      errorCode: options.errorCode,
      attributesJson: JSON.stringify(sanitizedAttributes),
      timestamp: Date.now(),
    });
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[Convex Telemetry] Failed to schedule mutation log:", err);
    }
  }
}

/**
 * Sends a structured log directly from a Convex Action.
 */
export async function logFromAction(
  options: Omit<BackendLogOptions, "functionType">
): Promise<void> {
  await sendOtlpLog({
    ...options,
    functionType: "action",
  });
}

/**
 * Captures an exception and reports it directly to PostHog Error Tracking from a Convex Action.
 */
export async function captureActionException(
  error: unknown,
  options: Omit<BackendExceptionOptions, "error" | "functionType">
): Promise<void> {
  await sendPostHogException({
    ...options,
    error,
    functionType: "action",
  });
}
