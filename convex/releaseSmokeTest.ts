import { query } from "./_generated/server";

/**
 * Temporary release verification query for confirming child-store deployments
 * receive newly published pos-default releases through the standard pipeline.
 */
export const checkRelease = query({
  args: {},
  handler: async () => {
    return {
      success: true,
      message: "RK BRO RELEASE SMOKE TEST",
      environment: process.env.DEFX_ENVIRONMENT || process.env.NODE_ENV || "unknown",
      timestamp: Date.now(),
      marker: "rkbro-release-test-001",
    };
  },
});
