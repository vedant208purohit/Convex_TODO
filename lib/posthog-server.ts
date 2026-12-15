/**
 * PostHog Server-Side Client and Request Error Integration
 *
 * Implements a singleton PostHog node client, error deduplication,
 * distinct_id resolution from Next.js requests, sensitive data sanitization,
 * and reliable background flushing with Next.js after().
 */

import { PostHog } from 'posthog-node';
import { redactSensitiveData } from './redact';
import { flushLogs, getDeploymentEnvironment } from './logger';

let posthogServerInstance: PostHog | null = null;
let hasWarnedMissingToken = false;

// In-memory sliding window cache to prevent duplicate exception reporting
const recentErrorsCache = new Map<string, number>();
const DEDUPLICATION_WINDOW_MS = 2500;

function cleanupOldErrorEntries() {
  const now = Date.now();
  for (const [key, timestamp] of recentErrorsCache.entries()) {
    if (now - timestamp > DEDUPLICATION_WINDOW_MS) {
      recentErrorsCache.delete(key);
    }
  }
}

/**
 * Returns the singleton PostHog server client instance.
 * Returns null if authentication tokens are not configured.
 */
export function getPostHogServerClient(): PostHog | null {
  if (posthogServerInstance) {
    return posthogServerInstance;
  }

  const token = (
    process.env.POSTHOG_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
    ''
  ).trim();

  const host = (
    process.env.POSTHOG_HOST ||
    process.env.NEXT_PUBLIC_POSTHOG_HOST ||
    'https://us.i.posthog.com'
  ).trim();

  if (!token) {
    if (!hasWarnedMissingToken && process.env.NODE_ENV !== 'test') {
      console.warn(
        '[PostHog Server] POSTHOG_PROJECT_TOKEN is not configured. Server-side exception tracking is disabled.'
      );
      hasWarnedMissingToken = true;
    }
    return null;
  }

  posthogServerInstance = new PostHog(token, {
    host: host.replace(/\/+$/, ''),
    flushAt: 1,
    flushInterval: 0,
  });

  return posthogServerInstance;
}

/**
 * Extracts a distinct_id from incoming request headers and cookies if present.
 */
export function extractDistinctIdFromHeaders(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  if (!headers) return null;

  // 1. Direct explicit headers
  const explicitId =
    headers['x-distinct-id'] ||
    headers['x-user-id'] ||
    headers['x-consumer-id'];

  if (explicitId) {
    return Array.isArray(explicitId) ? explicitId[0] : explicitId;
  }

  // 2. Cookie inspection
  const rawCookie = headers['cookie'];
  if (rawCookie) {
    const cookieStr = Array.isArray(rawCookie) ? rawCookie.join('; ') : rawCookie;
    const cookies = cookieStr.split(';').map((c) => c.trim());

    for (const cookie of cookies) {
      // PostHog JS client cookie format: ph_<token>_posthog={"distinct_id":"..."}
      if (cookie.startsWith('ph_') && cookie.includes('_posthog=')) {
        try {
          const jsonVal = decodeURIComponent(cookie.substring(cookie.indexOf('=') + 1));
          const parsed = JSON.parse(jsonVal);
          if (parsed && typeof parsed.distinct_id === 'string' && parsed.distinct_id) {
            return parsed.distinct_id;
          }
        } catch {
          // ignore cookie parsing failure
        }
      }

      // Standalone distinct_id cookie
      if (cookie.startsWith('distinct_id=')) {
        const val = cookie.substring('distinct_id='.length);
        if (val) return decodeURIComponent(val);
      }
    }
  }

  return null;
}

/**
 * Flushes buffered PostHog events to the server.
 */
export async function flushPostHogServerClient(): Promise<void> {
  if (posthogServerInstance) {
    try {
      await posthogServerInstance.flush();
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.error('[PostHog Server] Error flushing events:', err);
      }
    }
  }
}

/**
 * Shuts down the PostHog server client and releases network sockets.
 */
export async function shutdownPostHogServerClient(): Promise<void> {
  if (posthogServerInstance) {
    try {
      await posthogServerInstance.shutdown();
      posthogServerInstance = null;
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.error('[PostHog Server] Error shutting down PostHog server client:', err);
      }
    }
  }
}

export interface CaptureServerExceptionOptions {
  distinctId?: string;
  properties?: Record<string, any>;
  request?: {
    path?: string;
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
  };
}

/**
 * Captures a server-side exception in PostHog with deduplication,
 * sensitive data redaction, and distinct_id resolution.
 */
export async function captureServerException(
  error: unknown,
  options?: CaptureServerExceptionOptions
): Promise<void> {
  // Prevent duplicate reporting if error is already marked as captured
  if (error && typeof error === 'object' && (error as any).__posthog_captured) {
    return;
  }

  const client = getPostHogServerClient();
  if (!client) {
    return;
  }

  const errMessage = error instanceof Error ? error.message : String(error);
  const errName = error instanceof Error ? error.name : 'UnknownError';
  const reqPath = options?.request?.path || '';

  // Deduplication check
  cleanupOldErrorEntries();
  const dedupKey = `${errName}:${errMessage}:${reqPath}`;
  if (recentErrorsCache.has(dedupKey)) {
    return;
  }
  recentErrorsCache.set(dedupKey, Date.now());

  // Mark error object to prevent re-capture if caught further up
  if (error && typeof error === 'object') {
    try {
      (error as any).__posthog_captured = true;
    } catch {
      // In case error object is frozen
    }
  }

  // Resolve distinctId
  const distinctId =
    options?.distinctId ||
    extractDistinctIdFromHeaders(options?.request?.headers) ||
    'anonymous-server-user';

  // Sanitize properties
  const sanitizedProps = redactSensitiveData({
    ...options?.properties,
    service: 'pos-default',
    runtime: process.env.NEXT_RUNTIME || 'nodejs',
    environment: getDeploymentEnvironment(),
    surface: 'backend',
    path: options?.request?.path,
    method: options?.request?.method,
  });

  try {
    client.captureException(error, distinctId, sanitizedProps);
    await client.flush();
  } catch (captureErr) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[PostHog Server] Failed to capture exception:', captureErr);
    }
  }
}

/**
 * Handles errors caught by Next.js onRequestError instrumentation hook.
 */
export async function handleServerRequestError(
  err: unknown,
  request: {
    path?: string;
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
  },
  context: {
    routerKind?: 'Pages Router' | 'App Router';
    routePath?: string;
    routeType?: 'render' | 'route' | 'action' | 'proxy';
    renderSource?: string;
    revalidateReason?: string;
    renderType?: string;
  }
): Promise<void> {
  const distinctId = extractDistinctIdFromHeaders(request?.headers) || 'anonymous-server-user';

  await captureServerException(err, {
    distinctId,
    request,
    properties: {
      routerKind: context?.routerKind,
      routePath: context?.routePath,
      routeType: context?.routeType,
      renderSource: context?.renderSource,
      revalidateReason: context?.revalidateReason,
      renderType: context?.renderType,
    },
  });
}

/**
 * Schedules reliable flushing of OpenTelemetry logs and PostHog server exceptions
 * using Next.js after() to run right after the HTTP response completes.
 */
export function scheduleLogFlush(): void {
  try {
    // Dynamic import to prevent bundler issues in non-server contexts
    const { after } = require('next/server');
    if (typeof after === 'function') {
      after(async () => {
        await Promise.allSettled([
          flushLogs(),
          flushPostHogServerClient(),
        ]);
      });
    }
  } catch {
    // Graceful fallback if after() is not supported in the execution context
  }
}
