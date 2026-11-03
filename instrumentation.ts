/**
 * Next.js Server-Side Instrumentation
 *
 * Integrates OpenTelemetry logs and PostHog server-side error tracking
 * into the Next.js runtime lifecycle and onRequestError error hook.
 */

import type { Instrumentation } from 'next';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { getLoggerProvider } = await import('./lib/logger');
    const { getPostHogServerClient } = await import('./lib/posthog-server');

    // Pre-initialize singletons for the Node.js runtime
    getLoggerProvider();
    getPostHogServerClient();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context
) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { handleServerRequestError } = await import('./lib/posthog-server');
    await handleServerRequestError(err, request, context);
  }
};

