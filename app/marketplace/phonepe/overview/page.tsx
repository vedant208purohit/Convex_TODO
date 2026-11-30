import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeOverviewView } from "../../../components/marketplace/PhonePeOverviewView";

export const metadata: Metadata = {
  title: "PhonePe PG Overview | PREST Marketplace",
  description: "PhonePe Payment Gateway live operations, metrics and restaurant payments overview.",
};

export default function PhonePeOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Overview...</span>
          </div>
        </div>
      }
    >
      <PhonePeOverviewView embeddedInMarketplace={false} />
    </Suspense>
  );
}

