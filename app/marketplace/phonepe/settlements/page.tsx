import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeSettlementsView } from "../../../components/marketplace/PhonePeSettlementsView";

export const metadata: Metadata = {
  title: "PhonePe PG Settlements | PREST Marketplace",
  description: "PhonePe automated daily T+1 bank payouts and instant settlement reconciliation.",
};

export default function PhonePeSettlementsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Settlements...</span>
          </div>
        </div>
      }
    >
      <PhonePeSettlementsView embeddedInMarketplace={false} />
    </Suspense>
  );
}

