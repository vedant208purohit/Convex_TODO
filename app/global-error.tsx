"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorBoundary({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && typeof posthog.captureException === "function") {
        posthog.captureException(error, {
          digest: error?.digest,
          source: "app/global-error.tsx",
        });
      }
    } catch (captureErr) {
      if (process.env.NODE_ENV === "development") {
        console.error("[PostHog] Failed to capture global boundary exception:", captureErr);
      }
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b] font-sans">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#f0ebe8] p-8 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-50 flex items-center justify-center text-red-600">
            <span style={{ fontSize: "32px", lineHeight: "1" }}>⚠️</span>
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-gray-900">
              Application Error
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              A critical error occurred while initializing the application.
            </p>
            {error?.digest && (
              <p className="mt-2 text-xs font-mono text-gray-400 bg-gray-50 py-1 px-2.5 rounded-lg inline-block border border-gray-100">
                Digest: {error.digest}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => reset()}
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                padding: "10px 20px",
                borderRadius: "12px",
                fontWeight: 500,
                fontSize: "14px",
                border: "none",
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                backgroundColor: "#f3f4f6",
                color: "#374151",
                padding: "10px 20px",
                borderRadius: "12px",
                fontWeight: 500,
                fontSize: "14px",
                border: "none",
                cursor: "pointer",
              }}
            >
              Reload application
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
