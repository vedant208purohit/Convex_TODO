import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeRefundsView } from "../../../components/marketplace/PhonePeRefundsView";

export const metadata: Metadata = {
  title: "PhonePe PG Refunds | PREST Marketplace",
  description: "PhonePe Payment Gateway refund history, analytics, and order refund processing.",
};

export default function PhonePeRefundsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Refunds...</span>
          </div>
        </div>
      }
    >
      <PhonePeRefundsView embeddedInMarketplace={false} />
    </Suspense>
  );
}

