import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeOnboardingView } from "../../../components/marketplace/PhonePeOnboardingView";

export const metadata: Metadata = {
  title: "PhonePe PG API Credentials | PREST Marketplace",
  description: "Enter your PhonePe merchant API credentials to configure integration.",
};

export default function PhonePeApiKeysPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#faf7f4]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe API Credentials...</span>
          </div>
        </div>
      }
    >
      <PhonePeOnboardingView initialStep={4} embeddedInMarketplace={false} />
    </Suspense>
  );
}

