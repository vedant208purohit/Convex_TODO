/**
 * Next.js Client-Side Instrumentation
 *
 * Initializes posthog-js before React hydration, configuring automatic
 * exception autocapture for unhandled errors and rejections.
 */

import posthog from 'posthog-js';

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

// NEXT_PUBLIC_DEFX_ENVIRONMENT is inlined at build time ("development" or
// "production"). Without it, a production build is reported as production.
function clientEnvironment(): 'development' | 'production' {
  const explicit = (process.env.NEXT_PUBLIC_DEFX_ENVIRONMENT || '').trim().toLowerCase();
  if (explicit) {
    return explicit === 'production' || explicit === 'prod' ? 'production' : 'development';
  }
  return process.env.NODE_ENV === 'production' ? 'production' : 'development';
}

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
        // Tag every browser event (including $exception) so error alerts can
        // be routed to the dev or prod Slack channel.
        ph.register({
          environment: clientEnvironment(),
          surface: 'web',
          service: 'pos-default',
        });
      },
    });
  } else if (process.env.NODE_ENV === 'development') {
    console.warn(
      '[PostHog Client] NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is not configured. Frontend error tracking is disabled.'
    );
  }
}
