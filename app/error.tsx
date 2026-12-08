"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RootErrorBoundary({ error, reset }: ErrorProps) {
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && typeof posthog.captureException === "function") {
        posthog.captureException(error, {
          digest: error?.digest,
          source: "app/error.tsx",
        });
      }
    } catch (captureErr) {
      if (process.env.NODE_ENV === "development") {
        console.error("[PostHog] Failed to capture client boundary exception:", captureErr);
      }
    }
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#f0ebe8] p-8 text-center space-y-6">
        <div className="w-16 h-16 mx-auto rounded-full bg-red-50 flex items-center justify-center text-red-600">
          <span className="material-symbols-outlined text-3xl">error_outline</span>
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900">
            Something went wrong
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            An unexpected error occurred while loading this view.
          </p>
          {error?.digest && (
            <p className="mt-2 text-xs font-mono text-gray-400 bg-gray-50 py-1 px-2.5 rounded-lg inline-block border border-gray-100">
              Error Digest: {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl text-sm transition-colors shadow-sm cursor-pointer"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full sm:w-auto px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-xl text-sm transition-colors cursor-pointer"
          >
            Reload page
          </button>
        </div>
      </div>
    </div>
  );
}
