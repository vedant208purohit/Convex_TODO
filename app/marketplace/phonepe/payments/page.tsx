import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePePaymentsView } from "../../../components/marketplace/PhonePePaymentsView";

export const metadata: Metadata = {
  title: "PhonePe PG Payments | PREST Marketplace",
  description: "Live restaurant transactions, payment methods, and PhonePe gateway telemetry.",
};

export default function PhonePePaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Payments...</span>
          </div>
        </div>
      }
    >
      <PhonePePaymentsView embeddedInMarketplace={false} />
    </Suspense>
  );
}

