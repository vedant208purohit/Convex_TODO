/**
 * Next.js Client-Side Instrumentation
 *
 * Initializes posthog-js before React hydration, configuring automatic
 * exception autocapture for unhandled errors and rejections.
 */

import posthog from 'posthog-js';

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

if (typeof window !== 'undefined') {
  if (token) {
    posthog.init(token, {
      api_host: host,
      defaults: '2026-05-30',
      capture_exceptions: {
        capture_unhandled_errors: true,
        capture_unhandled_rejections: true,
        capture_console_errors: false,
      },
      loaded: (ph) => {
        if (process.env.NODE_ENV === 'development') {
          // PostHog initialized successfully in development
        }
      },
    });
  } else if (process.env.NODE_ENV === 'development') {
    console.warn(
      '[PostHog Client] NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is not configured. Frontend error tracking is disabled.'
    );
  }
}
