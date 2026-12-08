import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeIntegrationView } from "../../../components/marketplace/PhonePeIntegrationView";

export const metadata: Metadata = {
  title: "PhonePe PG Integration & Configuration | PREST Marketplace",
  description: "Connect your PhonePe Payment Gateway account to manage your payment activity from Marketplace.",
};

export default function PhonePeConnectPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe PG...</span>
          </div>
        </div>
      }
    >
      <PhonePeIntegrationView embeddedInMarketplace={false} />
    </Suspense>
  );
}

