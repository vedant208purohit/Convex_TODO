import { Suspense } from "react";
import { Metadata } from "next";
import { PhonePeCredentialGuideView } from "../../../components/marketplace/PhonePeCredentialGuideView";

export const metadata: Metadata = {
  title: "Where to Find Your PhonePe API Credentials | PREST Marketplace",
  description: "Step-by-step developer guide for retrieving PhonePe Client ID, Client Version, and Client Secret.",
};

export default function PhonePeCredentialGuidePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#faf7f4]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">
              progress_activity
            </span>
            <span>Loading PhonePe Credential Guide...</span>
          </div>
        </div>
      }
    >
      <PhonePeCredentialGuideView embeddedInMarketplace={false} />
    </Suspense>
  );
}

