import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import posthog from "posthog-js";
import RootErrorBoundary from "../app/error";
import GlobalErrorBoundary from "../app/global-error";

describe("React Error Boundaries", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    (globalThis as any).window = {};
    const internals = (React as any).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
    if (internals) {
      internals.H = {
        useEffect: (effect: () => void) => {
          effect();
        },
      };
    }
  });

  describe("RootErrorBoundary (app/error.tsx)", () => {
    it("renders fallback UI with error details and try again button", () => {
      const resetMock = vi.fn();
      const testError = Object.assign(new Error("Test client rendering crash"), {
        digest: "digest_12345",
      });

      const element = RootErrorBoundary({ error: testError, reset: resetMock });
      expect(element).toBeDefined();

      // Verify element structure contains key UI elements
      const json = JSON.stringify(element);
      expect(json).toContain("Something went wrong");
      expect(json).toContain("Error Digest: ");
      expect(json).toContain("digest_12345");
      expect(json).toContain("Try again");
      expect(json).toContain("Reload page");
    });

    it("captures exception using posthog.captureException with error digest", () => {
      (globalThis as any).window = {};
      const captureSpy = vi.spyOn(posthog, "captureException").mockImplementation(() => undefined as any);
      const resetMock = vi.fn();
      const testError = Object.assign(new Error("Component lifecycle crash"), {
        digest: "err_digest_999",
      });

      RootErrorBoundary({ error: testError, reset: resetMock });

      expect(captureSpy).toHaveBeenCalledWith(
        testError,
        expect.objectContaining({
          digest: "err_digest_999",
          source: "app/error.tsx",
        })
      );
    });
  });

  describe("GlobalErrorBoundary (app/global-error.tsx)", () => {
    it("renders fallback UI including html and body tags for root layout failure", () => {
      const resetMock = vi.fn();
      const testError = Object.assign(new Error("Root layout rendering failure"), {
        digest: "global_digest_456",
      });

      const element = GlobalErrorBoundary({ error: testError, reset: resetMock });
      expect(element).toBeDefined();

      // Check for html and body tags
      expect(element.type).toBe("html");
      const json = JSON.stringify(element);
      expect(json).toContain("Application Error");
      expect(json).toContain("Digest: ");
      expect(json).toContain("global_digest_456");
      expect(json).toContain("Try again");
      expect(json).toContain("Reload application");
    });
  });
});
