import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeSettingsView } from "../../../components/marketplace/PhonePeSettingsView";

export const metadata: Metadata = {
  title: "PhonePe PG Configuration & Settings | PREST Marketplace",
  description: "PhonePe Payment Gateway merchant credentials, payment methods, and settlement rules.",
};

export default function PhonePeSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Settings...</span>
          </div>
        </div>
      }
    >
      <PhonePeSettingsView embeddedInMarketplace={false} />
    </Suspense>
  );
}

